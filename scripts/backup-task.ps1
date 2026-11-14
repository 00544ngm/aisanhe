# Wrapper for the daily backup task: log everything to var/logs/backup-task.log.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $root 'var\logs\backup-task.log'
New-Item -ItemType Directory -Force -Path (Split-Path $log) | Out-Null
$stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
"[${stamp}] backup start" | Out-File -FilePath $log -Append -Encoding utf8
try {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'scripts\backup.ps1') -DatabaseUrl 'postgres://postgres@127.0.0.1:5432/sanhe' *>> $log
  "[$((Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))] backup exit=$LASTEXITCODE" | Out-File -FilePath $log -Append -Encoding utf8
  exit $LASTEXITCODE
} catch {
  "[$((Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))] backup error: $($_.Exception.Message)" | Out-File -FilePath $log -Append -Encoding utf8
  exit 1
}
