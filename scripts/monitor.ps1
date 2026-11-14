# Load service env (SMTP etc.) from services.json, then run scripts/monitor.mjs.
# Used by the Windows scheduled task "SanHe Monitor" every 5 minutes.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$cfgPath = Join-Path $root 'services.json'
if (Test-Path $cfgPath) {
  $cfg = Get-Content $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $apiEnv = $cfg.services.api.env
  foreach ($p in $apiEnv.PSObject.Properties) {
    if (-not [Environment]::GetEnvironmentVariable($p.Name, 'Process')) {
      [Environment]::SetEnvironmentVariable($p.Name, [string]$p.Value, 'Process')
    }
  }
}
if (-not $env:MONITOR_API_BASE) { $env:MONITOR_API_BASE = 'http://127.0.0.1:3200' }
if (-not $env:ALERT_EMAIL) { $env:ALERT_EMAIL = '3831339313@qq.com' }
Set-Location $root
node scripts/monitor.mjs
exit $LASTEXITCODE
