<#
.SYNOPSIS
  巡检 web-main 的全部页面路由（按 app/**/page.tsx 自动发现，不靠手写清单）。
.DESCRIPTION
  为什么自动发现：
    手写路由清单很容易和实际代码脱节 —— 我第一版手抄了官方站的路由名
    （/projects、/community、/register、/models …），跑出来 15 个 404，
    看着像回归，实际是那些页面本来就没实现（复刻版用 /history、/explore 等命名）。
    从 page.tsx 反推路由，才只会测到真实存在的页面。

  同时校验「侧栏链接是否有死链」：读 AppShell.tsx 里的 href，逐个请求。
.EXAMPLE
  powershell -File scripts/route-check.ps1
  powershell -File scripts/route-check.ps1 -Base http://127.0.0.1:3201
#>
[CmdletBinding()]
param(
  [string]$Base = 'http://127.0.0.1:3201'
)

$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
$appDir = Join-Path $Root 'apps\web-main\app'

if (-not (Test-Path $appDir)) { Write-Host "找不到 $appDir" -ForegroundColor Red; exit 1 }

function Get-HttpCode([string]$url) {
  $code = (& curl.exe -s -o NUL -w '%{http_code}' -m 30 $url)
  if (-not $code) { return '000' }
  return $code
}

# ---------- 1. 从 page.tsx 反推路由 ----------
$routes = @()
Get-ChildItem $appDir -Recurse -Filter 'page.tsx' | ForEach-Object {
  # 相对 app/ 的目录 → URL；（group）目录不参与 URL
  $rel = $_.DirectoryName.Substring($appDir.Length).Replace('\', '/')
  $segments = $rel -split '/' | Where-Object { $_ -ne '' -and $_ -notmatch '^\(.*\)$' }
  $url = '/' + ($segments -join '/')
  if ($url -eq '/') { $url = '/' }
  $routes += $url
}
$routes = $routes | Sort-Object -Unique

# 动态路由（/canvas/[id] 这类）没法用字面量请求 —— 直接打会得到 000，
# 但那不代表路由坏了。单列出来提示「需实参」，不计入失败。
$dynamic = @($routes | Where-Object { $_ -match '\[' })
$routes  = @($routes | Where-Object { $_ -notmatch '\[' })

Write-Host "=== 页面路由（自动发现 $($routes.Count) 条）===" -ForegroundColor Cyan
if ($dynamic.Count -gt 0) {
  Write-Host ("  动态路由 {0} 条（需实参，未直接探测）：{1}" -f $dynamic.Count, ($dynamic -join ', ')) -ForegroundColor DarkGray
}
$bad = @()
foreach ($r in $routes) {
  $code = Get-HttpCode "$Base$r"
  if ($code -match '^[23]') {
    Write-Host ("  {0,-24} {1}" -f $r, $code) -ForegroundColor DarkGray
  } else {
    Write-Host ("  {0,-24} {1}" -f $r, $code) -ForegroundColor Red
    $bad += "$r -> $code"
  }
}

# ---------- 2. 侧栏链接死链检查 ----------
$shell = Join-Path $Root 'apps\web-main\components\app\AppShell.tsx'
$hrefs = @()
if (Test-Path $shell) {
  $text = Get-Content $shell -Raw -Encoding UTF8
  $hrefs = [regex]::Matches($text, "href:\s*'([^']+)'") | ForEach-Object { $_.Groups[1].Value } |
           Where-Object { $_ -like '/*' } | ForEach-Object { ($_ -split '\?')[0] } | Sort-Object -Unique
}
if ($hrefs.Count -gt 0) {
  Write-Host "`n=== 侧栏链接（$($hrefs.Count) 条）===" -ForegroundColor Cyan
  foreach ($h in $hrefs) {
    $code = Get-HttpCode "$Base$h"
    if ($code -match '^[23]') {
      Write-Host ("  {0,-24} {1}" -f $h, $code) -ForegroundColor DarkGray
    } else {
      Write-Host ("  {0,-24} {1}" -f $h, $code) -ForegroundColor Red
      $bad += "sidebar $h -> $code"
    }
  }
}

Write-Host ''
if ($bad.Count -gt 0) {
  Write-Host "发现 $($bad.Count) 个异常：" -ForegroundColor Red
  $bad | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  exit 1
}
Write-Host "全部正常" -ForegroundColor Green
