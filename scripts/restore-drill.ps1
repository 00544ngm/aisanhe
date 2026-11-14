# Backup restore drill: restore the newest PG dump into a throwaway database,
# compare key row counts and credit balance, then drop it.
# Usage: powershell -File scripts/restore-drill.ps1 [-DatabaseUrl "..."] [-Dump "path.sql"] [-Keep]
param(
  [string]$DatabaseUrl = $(if ($env:DATABASE_URL) { $env:DATABASE_URL } else { 'postgres://postgres@127.0.0.1:5432/sanhe' }),
  [string]$Dump,
  [switch]$Keep
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'var\backups'

function Find-PgTool([string]$name) {
  $candidates = @()
  if ($env:PG_BIN) { $candidates += (Join-Path $env:PG_BIN "$name.exe") }
  $candidates += (Join-Path 'D:\postsql\postgresql-18.4-1-windows-x64-binaries\pgsql\bin' "$name.exe")
  $candidates += (Join-Path 'D:\postsql\bin' "$name.exe")
  foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
  return $name
}

$psql = Find-PgTool 'psql'
$createdb = Find-PgTool 'createdb'
$dropdb = Find-PgTool 'dropdb'

# Parse postgres://user:pass@host:port/db (fallback to local defaults).
$hostName = '127.0.0.1'
$port = 5432
$user = 'postgres'
$sourceDb = 'sanhe'
if ($DatabaseUrl -match '^postgres(?:ql)?://(?:(?<user>[^:@/]+)(?::[^@/]*)?@)?(?<host>[^:/]+)(?::(?<port>\d+))?/(?<db>[^?]+)') {
  $hostName = $Matches['host']
  $port = [int]$Matches['port']
  $user = $Matches['user']
  $sourceDb = $Matches['db']
}
$serverArgs = @('-w', '-h', $hostName, '-p', $port, '-U', $user)
Write-Output "source: $user@$hostName`:$port/$sourceDb"

if (-not $Dump) {
  $Dump = (Get-ChildItem $dir -Filter 'sanhe-*.sql' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
}
if (-not $Dump -or -not (Test-Path $Dump)) { Write-Error "no dump found in $dir"; exit 1 }
Write-Output "dump: $Dump ($([math]::Round((Get-Item $Dump).Length/1MB,2)) MB)"

$stamp = Get-Date -Format 'yyyyMMddHHmmss'
$targetDb = "sanhe_restore_$stamp"

function Invoke-Scalar([string]$db, [string]$sql) {
  $out = & $psql @serverArgs -d $db -t -A -v ON_ERROR_STOP=1 -c $sql
  if ($LASTEXITCODE -ne 0) { throw "psql failed: $sql" }
  return ($out | Out-String).Trim()
}

$checks = @(
  @{ name = 'tables';  sql = "select count(*) from information_schema.tables where table_schema='public'" },
  @{ name = 'users';   sql = 'select count(*) from users' },
  @{ name = 'credits'; sql = 'select coalesce(sum(credits),0) from users' },
  @{ name = 'logs';    sql = 'select count(*) from credit_logs' },
  @{ name = 'gens';    sql = 'select count(*) from generations' },
  @{ name = 'keys';    sql = 'select count(*) from api_keys' }
)

Write-Output "creating $targetDb ..."
& $createdb @serverArgs $targetDb
if ($LASTEXITCODE -ne 0) { Write-Error "createdb failed"; exit 1 }

try {
  Write-Output "restoring ..."
  & $psql @serverArgs -d $targetDb -q -v ON_ERROR_STOP=1 -f $Dump | Out-Null
  if ($LASTEXITCODE -ne 0) { Write-Error "restore failed ($LASTEXITCODE)"; exit 1 }

  $bad = 0
  foreach ($c in $checks) {
    $src = Invoke-Scalar $sourceDb $c.sql
    $dst = Invoke-Scalar $targetDb $c.sql
    $ok = ($src -eq $dst)
    if (-not $ok) { $bad++ }
    "{0,-8} source={1,-10} restore={2,-10} {3}" -f $c.name, $src, $dst, $(if ($ok) { 'OK' } else { 'MISMATCH' }) | Write-Output
  }

  if ($bad -gt 0) { Write-Output "DRILL FAILED: $bad mismatch(es)"; exit 1 }
  Write-Output "DRILL PASSED"
} finally {
  if ($Keep) {
    Write-Output "kept $targetDb (drop manually: dropdb -h $hostName -U $user $targetDb)"
  } else {
    & $dropdb @serverArgs $targetDb | Out-Null
    Write-Output "dropped $targetDb"
  }
}
