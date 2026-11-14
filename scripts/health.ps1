<#
.SYNOPSIS
  检查四服务端口 + 健康接口 + 耦合规则。
.DESCRIPTION
  输出一行一服务；末尾自动跑 check-coupling.ps1。
  退出码：全部正常 0，有异常 1。
.EXAMPLE
  powershell -File scripts/health.ps1
#>
[CmdletBinding()]
param()

$Root = Split-Path -Parent $PSScriptRoot
$cfg  = Get-Content (Join-Path $Root 'services.json') -Raw -Encoding UTF8 | ConvertFrom-Json

function Test-Port($port) {
  try {
    $c = New-Object System.Net.Sockets.TcpClient
    $c.Connect('127.0.0.1', $port)
    $c.Close()
    return $true
  } catch { return $false }
}

$fail = 0
Write-Host "`n=== 服务健康 ===" -ForegroundColor Cyan
foreach ($name in $cfg.startOrder) {
  $svc = $cfg.services.$name
  $up = Test-Port $svc.port
  $httpCode = '-'
  $ms = '-'

  if ($up -and $svc.health) {
    # dev 模式首次访问要现场编译（实测 10~15s），5s 必然误报；给 25s + 一次重试
    foreach ($attempt in 1..2) {
      try {
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $r = Invoke-WebRequest -Uri $svc.health -TimeoutSec 25 -UseBasicParsing -ErrorAction Stop
        $sw.Stop()
        $httpCode = $r.StatusCode
        $ms = $sw.ElapsedMilliseconds
        break
      } catch {
        $httpCode = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 'ERR' }
        if ($attempt -lt 2) { Start-Sleep -Milliseconds 1500 }
      }
    }
    # health 没拿到 2xx 就是真异常，不能只标 ERR 还判「全部正常」
    if ($httpCode -eq 'ERR' -or [int]$httpCode -ge 400) { $fail++ }
  }

  if ($up) {
    Write-Host ("  {0,-12} :{1,-5} UP    health={2,-4} {3}ms" -f $name, $svc.port, $httpCode, $ms) -ForegroundColor Green
  } else {
    Write-Host ("  {0,-12} :{1,-5} DOWN" -f $name, $svc.port) -ForegroundColor Red
    $fail++
  }
}

# 耦合检查
Write-Host "`n=== 耦合检查 ===" -ForegroundColor Cyan
$coupling = Join-Path $PSScriptRoot 'check-coupling.ps1'
if (Test-Path $coupling) {
  & powershell -NoProfile -File $coupling
  if ($LASTEXITCODE -ne 0) { $fail++ }
} else {
  Write-Host '  (未找到 check-coupling.ps1)' -ForegroundColor DarkGray
}

Write-Host ''

# 外键：①两份 schema 声明是否一致 ②存量库是否真的有外键（老库可能一处都没有）
Write-Host "=== 外键与存量库 ===" -ForegroundColor Cyan
$root = Split-Path $PSScriptRoot -Parent
$fkScript = Join-Path $root 'scripts\check-fk.mjs'
$dbFile = Join-Path $root 'apps\var\wangpai.db'
if (Test-Path $fkScript) {
  if (Test-Path $dbFile) {
    & node $fkScript --db $dbFile
  } else {
    & node $fkScript
  }
  if ($LASTEXITCODE -ne 0) { $fail++ }
} else {
  Write-Host '  (未找到 check-fk.mjs)' -ForegroundColor DarkGray
}

Write-Host ''
if ($fail -eq 0) {
  Write-Host '全部正常' -ForegroundColor Green
  exit 0
} else {
  Write-Host "有 $fail 项异常" -ForegroundColor Red
  exit 1
}
