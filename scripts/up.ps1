<#
.SYNOPSIS
  按 services.json 的依赖顺序拉起四个服务。
.DESCRIPTION
  - 已在运行的端口会跳过，不重复启动
  - PID 写入 var/pids/<service>.pid
  - 日志写入 var/logs/<service>.out.log
.EXAMPLE
  powershell -File scripts/up.ps1
  powershell -File scripts/up.ps1 -Only api,web-main
#>
[CmdletBinding()]
param(
  [string[]]$Only = @()
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$cfg  = Get-Content (Join-Path $Root 'services.json') -Raw -Encoding UTF8 | ConvertFrom-Json
# 本地密钥（var/ 已 gitignore）：每行 KEY=VALUE，覆盖 services.json 里的同名项
$secretFile = Join-Path $Root 'var\secrets.env'
if (Test-Path $secretFile) {
  foreach ($line in Get-Content $secretFile -Encoding UTF8) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    $eq = $trimmed.IndexOf('=')
    if ($eq -lt 1) { continue }
    $key = $trimmed.Substring(0, $eq).Trim()
    $val = $trimmed.Substring($eq + 1).Trim()
    if (-not [Environment]::GetEnvironmentVariable($key, 'Process')) {
      [Environment]::SetEnvironmentVariable($key, $val, 'Process')
    }
  }
}
$pidDir = Join-Path $Root 'var\pids'
$logDir = Join-Path $Root 'var\logs'
New-Item -ItemType Directory -Path $pidDir, $logDir -Force | Out-Null

function Test-Port($port) {
  try {
    $c = New-Object System.Net.Sockets.TcpClient
    $c.Connect('127.0.0.1', $port)
    $c.Close()
    return $true
  } catch { return $false }
}

$started = @()
foreach ($name in $cfg.startOrder) {
  if ($Only.Count -gt 0 -and $Only -notcontains $name) { continue }
  $svc = $cfg.services.$name
  if (-not $svc) { Write-Warning "services.json 缺少 $name"; continue }

  if (Test-Port $svc.port) {
    Write-Host "[SKIP] $name 已在 :$($svc.port) 运行" -ForegroundColor DarkGray
    # 已在跑的服务也要把真实监听 PID 记下来，否则 down.ps1 无从下手
    $conn0 = Get-NetTCPConnection -LocalPort $svc.port -State Listen -ErrorAction SilentlyContinue |
             Select-Object -First 1
    if ($conn0 -and $conn0.OwningProcess -gt 4) {
      $conn0.OwningProcess | Set-Content (Join-Path $pidDir "$name.pid")
    }
    continue
  }

  $cwd = Join-Path $Root $svc.cwd
  if (-not (Test-Path $cwd)) {
    Write-Host "[MISS] $name 目录不存在: $($svc.cwd)" -ForegroundColor Yellow
    continue
  }

  # 服务级环境变量
  if ($svc.env) {
    foreach ($k in $svc.env.PSObject.Properties.Name) {
      Set-Item -Path "Env:$k" -Value $svc.env.$k
    }
  }
  # api 默认环境
  if ($name -eq 'api') {
    if (-not $env:PORT)          { $env:PORT = "$($svc.port)" }
    if (-not $env:DB_DRIVER)     { $env:DB_DRIVER = 'sqlite' }

    # AUTH_SECRET：绝不能用可预测的固定串 —— AUTH_SECRET 是签发 JWT 的密钥，
    # 写死成 'local-dev-secret' 等于任何拿到源码的人都能伪造任意用户的会话。
    # 首次运行生成 32 字节随机密钥并落盘到 var\.dev-secret（var/ 已 gitignore），
    # 之后复用：重启不会把所有人踢下线，密钥也不进仓库。
    if (-not $env:AUTH_SECRET) {
      $secretFile = Join-Path $Root 'var\.dev-secret'
      if (Test-Path $secretFile) {
        $env:AUTH_SECRET = (Get-Content $secretFile -Raw).Trim()
      } else {
        $bytes = New-Object byte[] 32
        $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        $rng.GetBytes($bytes)
        $rng.Dispose()
        $env:AUTH_SECRET = (($bytes | ForEach-Object { $_.ToString('x2') }) -join '')
        Set-Content -Path $secretFile -Value $env:AUTH_SECRET -NoNewline -Encoding ASCII
        Write-Host "  [SECRET] 首次运行，已生成随机 AUTH_SECRET -> var\.dev-secret" -ForegroundColor DarkYellow
      }
    }

    # SKIP_CAPTCHA：Turnstile 需要真实 site key，本地没有，跳过才能登录。
    # 但它等于关掉人机验证，所以生产环境一律拒绝：宁可不启动，也不静默降级成无验证码。
    if ($env:NODE_ENV -eq 'production') {
      Write-Host "  [FATAL] NODE_ENV=production 时拒绝使用本 dev 启动脚本（它会跳过人机验证）。" -ForegroundColor Red
      Write-Host "          生产请直接 node src/server.js 并显式配置 AUTH_SECRET / 真实 Turnstile 密钥。" -ForegroundColor Red
      exit 1
    }
    if (-not $env:SKIP_CAPTCHA) { $env:SKIP_CAPTCHA = '1' }
    Write-Host "  [DEV]  SKIP_CAPTCHA=1（本地无 Turnstile site key）—— 仅限开发环境" -ForegroundColor DarkYellow

    # DB 落在项目根 var/，不污染 apps/api
    if (-not $env:SQLITE_PATH)   { $env:SQLITE_PATH = '../var/wangpai.db' }

    if (-not $env:REDIS_URL) { $env:REDIS_URL = 'redis://127.0.0.1:6379' }
    $garnet = 'D:\wangpai\.tools\garnet-2.2.7\net10.0\GarnetServer.exe'
    if ($env:REDIS_URL -eq 'redis://127.0.0.1:6379' -and -not (Test-Port 6379) -and -not (Test-Path $garnet)) {
      # 接收环境不一定带随包工具目录：此时退回进程内限流，而不是直接中止启动。
      Write-Host "  [WARN] 未找到本地 Garnet（$garnet），本次不设 REDIS_URL，限流退回进程内" -ForegroundColor Yellow
      Remove-Item Env:REDIS_URL -ErrorAction SilentlyContinue
    }
    if ($env:REDIS_URL -eq 'redis://127.0.0.1:6379' -and -not (Test-Port 6379)) {
      $env:DOTNET_ROOT = 'D:\wangpai\.tools\dotnet-10.0.14'
      $arguments = @('--bind', '127.0.0.1', '--port', '6379', '-m', '256m', '-s', '64m', '--index', '16m', '--lua', '--lua-transaction-mode')
      Start-Process -FilePath $garnet -ArgumentList $arguments -WorkingDirectory (Join-Path $Root 'var') -WindowStyle Hidden | Out-Null
      foreach ($attempt in 1..20) {
        if (Test-Port 6379) { break }
        Start-Sleep -Milliseconds 500
      }
      if (-not (Test-Port 6379)) { throw 'Garnet 启动失败，请检查 D 盘运行时与端口。' }
    }

    if (-not $env:UPSTREAM_PROXY_URL -and (Test-Port 10808)) { $env:UPSTREAM_PROXY_URL = 'http://127.0.0.1:10808' }
    if (-not $env:UPSTREAM_PROXY_HOSTS) { $env:UPSTREAM_PROXY_HOSTS = 'wangpaiai.com' }

    $providerSecrets = 'D:\wangpai\.tools\secrets\wangpai-providers.json'
    if (-not (Test-Path $providerSecrets)) {
      # 交接包自带同一份备份；没有随包工具目录时用它，避免供应商 key 全部缺失。
      $providerSecrets = Join-Path $Root 'config\wangpai-providers.json'
    }
    if (Test-Path $providerSecrets) {
      $providerConfig = Get-Content $providerSecrets -Raw -Encoding UTF8 | ConvertFrom-Json
      foreach ($key in $providerConfig.PSObject.Properties.Name) {
        if (-not [Environment]::GetEnvironmentVariable($key)) { Set-Item -Path "Env:$key" -Value $providerConfig.$key }
      }
    }
  }

  # 启动前先跑迁移。
  # initSchema() 只有 CREATE TABLE IF NOT EXISTS —— 表已存在时它什么也不做，
  # 所以 schema 新增的列永远补不上，只能靠手工 ALTER。migrate.mjs 早就写好
  # （版本表 + 单事务 + 幂等），但此前 up/verify/CI 都没调用它，等于摆设。
  if ($name -eq 'api') {
    $mig = Join-Path $cwd 'scripts\migrate.mjs'
    if (Test-Path $mig) {
      Write-Host "  [MIGRATE] 检查并应用数据库迁移..." -ForegroundColor DarkGray
      Push-Location $cwd
      try { & node 'scripts\migrate.mjs' } finally { Pop-Location }
      if ($LASTEXITCODE -ne 0) {
        Write-Host "  [FATAL] 数据库迁移失败，已中止启动（先修好迁移再起服务）" -ForegroundColor Red
        exit 1
      }
    }
  }

  $outLog = Join-Path $logDir "$name.out.log"
  $errLog = Join-Path $logDir "$name.err.log"

  Write-Host "[UP]   $name  :$($svc.port)  ($($svc.cmd))" -ForegroundColor Green
  # 注意：不能用 -RedirectStandardOutput —— 常驻服务会让调用方永久等待管道关闭。
  # 改由 cmd 自己重定向到文件。
  $cmdLine = "$($svc.cmd) 1>`"$outLog`" 2>`"$errLog`""
  $p = Start-Process -FilePath 'cmd.exe' `
        -ArgumentList '/c', $cmdLine `
        -WorkingDirectory $cwd `
        -WindowStyle Hidden `
        -PassThru
  $p.Id | Set-Content (Join-Path $pidDir "$name.pid")
  $started += $name
}

# 等待端口就绪
if ($started.Count -gt 0) {
  Write-Host "`n等待端口就绪..." -ForegroundColor DarkGray
  $deadline = (Get-Date).AddSeconds(45)
  do {
    $pending = @()
    foreach ($name in $started) {
      $svc = $cfg.services.$name
      if (-not (Test-Port $svc.port)) { $pending += "$name(:$($svc.port))" }
    }
    if ($pending.Count -eq 0) { break }
    Start-Sleep -Seconds 2
  } while ((Get-Date) -lt $deadline)

  if ($pending.Count -gt 0) {
    Write-Host "`n[WARN] 超时未就绪: $($pending -join ', ')" -ForegroundColor Yellow
    Write-Host "       查看 var/logs/*.err.log" -ForegroundColor DarkGray
  } else {
    Write-Host "[OK]   全部就绪" -ForegroundColor Green
  }

  # PID 回填：Start-Process 拿到的是 cmd.exe 包装层的 PID，cmd 退出后真正干活的
  # node/next/vite 子进程还活着，PID 文件就成了假记录（down.ps1 报 GONE 却什么都没停）。
  # 端口一就绪就用 OwningProcess 覆盖成真实监听进程，down.ps1 才有准头。
  foreach ($name in $started) {
    $svc = $cfg.services.$name
    $conn = Get-NetTCPConnection -LocalPort $svc.port -State Listen -ErrorAction SilentlyContinue |
            Select-Object -First 1
    if ($conn -and $conn.OwningProcess -gt 4) {
      $conn.OwningProcess | Set-Content (Join-Path $pidDir "$name.pid")
    }
  }
}

Write-Host "`n运行 powershell -File scripts/health.ps1 查看状态" -ForegroundColor Cyan
