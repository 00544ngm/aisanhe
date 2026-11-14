[CmdletBinding()]
param([switch]$SkipBuild)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Tools = 'D:\wangpai\.tools'
$env:PATH = (Join-Path $Tools 'node-v22.23.4-win-x64') + ';' + $env:PATH
$env:NODE_ENV = 'production'
$env:DB_DRIVER = 'pg'
$env:DEV_LOGIN = '0'
$env:SKIP_CAPTCHA = '0'
$env:ALLOW_SIMULATED_CHECKOUT = '0'
$env:NEXT_BUILD = '1'
$env:CRASH_EXIT = '1'

foreach ($name in @('DATABASE_URL', 'AUTH_SECRET', 'REDIS_URL', 'PUBLIC_ORIGINS', 'PUBLIC_BASE_URL', 'TURNSTILE_SECRET', 'MAIL_PROVIDER_URL')) {
  if (-not [Environment]::GetEnvironmentVariable($name)) { throw "生产环境缺少 ${name}；请通过部署环境注入，不要写入仓库。" }
}
if ($env:AUTH_SECRET.Length -lt 32 -or $env:AUTH_SECRET -in @('local-dev-secret', 'dev-only-change-me')) {
  throw 'AUTH_SECRET 必须是至少 32 字符的独立随机串。'
}
$publicBase = [string]$env:PUBLIC_BASE_URL
if (-not $publicBase.StartsWith('https://')) { throw 'PUBLIC_BASE_URL 必须使用 HTTPS。' }
$publicOrigins = [string]$env:PUBLIC_ORIGINS
foreach ($origin in $publicOrigins.Split(',')) {
  if (-not $origin.Trim().StartsWith('https://')) { throw ('PUBLIC_ORIGINS 含非 HTTPS 地址：' + $origin) }
}

function Test-Port($port) {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $client.Connect('127.0.0.1', $port)
    $client.Close()
    return $true
  } catch { return $false }
}

$pgHome = if ($env:PG_HOME) { $env:PG_HOME } else { Join-Path $Tools 'postgresql-17.11\pgsql' }
$database = [uri]$env:DATABASE_URL
if ($database.Host -in @('127.0.0.1', 'localhost')) {
  $port = if ($database.Port -gt 0) { $database.Port } else { 5432 }
  if (-not (Test-Port $port)) {
    $data = Join-Path $Root 'var\postgresql-data'
    if (-not (Test-Path $data)) { throw "本地 PostgreSQL 数据目录不存在：$data" }
    Start-Process -FilePath "$pgHome\bin\postgres.exe" -ArgumentList '-D', $data, '-p', $port -WorkingDirectory $Root -WindowStyle Hidden | Out-Null
  }
  $ready = $false
  foreach ($attempt in 1..30) {
    & "$pgHome\bin\pg_isready.exe" -h 127.0.0.1 -p $port | Out-Null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $ready) { throw 'PostgreSQL 未在 30 秒内就绪。' }
}

$redis = [uri]$env:REDIS_URL
if ($redis.Host -in @('127.0.0.1', 'localhost')) {
  $port = if ($redis.Port -gt 0) { $redis.Port } else { 6379 }
  if (-not (Test-Port $port)) {
    $env:DOTNET_ROOT = if ($env:DOTNET_ROOT) { $env:DOTNET_ROOT } else { Join-Path $Tools 'dotnet-10.0.14' }
    $garnet = Join-Path $Tools 'garnet-2.2.7\net10.0\GarnetServer.exe'
    $arguments = @('--bind', '127.0.0.1', '--port', $port, '-m', '256m', '-s', '64m', '--index', '16m', '--lua', '--lua-transaction-mode')
    Start-Process -FilePath $garnet -ArgumentList $arguments -WorkingDirectory (Join-Path $Root 'var') -WindowStyle Hidden | Out-Null
  }
  foreach ($attempt in 1..30) {
    if (Test-Port $port) { break }
    Start-Sleep -Seconds 1
  }
  if (-not (Test-Port $port)) { throw 'Garnet 未在 30 秒内就绪。' }
}

Push-Location (Join-Path $Root 'apps\api')
try { & node 'scripts\migrate.mjs' } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw '数据库迁移失败。' }

if (-not $SkipBuild) {
  Push-Location $Root
  try { & corepack pnpm build } finally { Pop-Location }
  if ($LASTEXITCODE -ne 0) { throw '生产构建失败。' }
}

$cfg = Get-Content (Join-Path $Root 'services.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$pidDir = Join-Path $Root 'var\pids'
$logDir = Join-Path $Root 'var\logs'
New-Item -ItemType Directory -Path $pidDir, $logDir -Force | Out-Null
foreach ($name in @('api', 'web-main', 'web-canvas')) {
  $svc = $cfg.services.$name
  if (Test-Port $svc.port) {
    Write-Host ('[SKIP] ' + $name + ' 已在 :' + $svc.port + ' 运行')
    continue
  }
  $env:PORT = "$($svc.port)"
  $cwd = Join-Path $Root $svc.cwd
  $command = 'corepack pnpm start'
  if ($name -eq 'api') { $command = 'node src/server.js' }
  $out = Join-Path $logDir "${name}.production.out.log"
  $err = Join-Path $logDir "${name}.production.err.log"
  $process = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "$command 1>`"$out`" 2>`"$err`"" -WorkingDirectory $cwd -WindowStyle Hidden -PassThru
  $process.Id | Set-Content (Join-Path $pidDir "${name}.pid")
  Write-Host ('[UP] ' + $name + ' :' + $svc.port)
}

Write-Warning '真实支付网关尚未接入，生产模拟入账已关闭；邮件使用 MAIL_PROVIDER_URL。'
Write-Host '生产启动流程结束。请逐个检查 /api/health 和 /api/ready，并验证第三方模型与支付渠道。'
