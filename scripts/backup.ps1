# Daily backup: PG when DATABASE_URL is set, SQLite otherwise. Keeps 7 days.
# Usage: powershell -File scripts/backup.ps1 [-DatabaseUrl "postgres://..."]
param([string]$DatabaseUrl = $env:DATABASE_URL)

$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'var\backups'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'

function Find-PgTool([string]$name) {
  $candidates = @()
  if ($env:PG_BIN) { $candidates += (Join-Path $env:PG_BIN "$name.exe") }
  $candidates += (Join-Path 'D:\postsql\postgresql-18.4-1-windows-x64-binaries\pgsql\bin' "$name.exe")
  $candidates += (Join-Path 'D:\postsql\bin' "$name.exe")
  foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
  return $name
}

if ($DatabaseUrl) {
  $pgDump = Find-PgTool 'pg_dump'
  $out = Join-Path $dir "sanhe-$stamp.sql"
  & $pgDump --no-owner --no-privileges -f $out $DatabaseUrl
  if ($LASTEXITCODE -ne 0) { Write-Error "pg_dump failed ($LASTEXITCODE)"; exit 1 }
} else {
  $db = Join-Path $root 'apps\var\wangpai.db'
  if (-not (Test-Path $db)) { Write-Error "missing $db"; exit 1 }
  Copy-Item $db (Join-Path $dir "wangpai-$stamp.db")
}

Get-ChildItem $dir -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) } | Remove-Item -Force
Write-Output "backup ok -> $dir"
