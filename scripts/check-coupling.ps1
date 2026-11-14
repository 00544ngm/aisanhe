<#
.SYNOPSIS
  耦合检查：模块间禁止越界 import。
.DESCRIPTION
  判定规则来自 docs/融合计划-v2.md §1.1：
    - 一个模块只能通过 HTTP 调用另一个应用，不能 import 其源码
    - shared/ 只放契约与类型，无运行时代码
  命中即 exit 1。
.EXAMPLE
  powershell -File scripts/check-coupling.ps1
  powershell -File scripts/check-coupling.ps1 -Verbose
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot

# ---------- 规则表 ----------
# from: 检查范围（相对根）；to: 禁止出现的 import 目标正则；why: 依据
$Rules = @(
  @{ from = 'apps/web-main';   to = 'apps[\\/]web-canvas';        why = '主站不得引用画布源码' },
  @{ from = 'apps/web-main';   to = 'apps[\\/]api[\\/]src';       why = '主站只能走 HTTP 调后端' },
  @{ from = 'apps/web-canvas'; to = 'apps[\\/]api[\\/]src';       why = '画布只能走 HTTP 调后端' },
  @{ from = 'apps/web-canvas'; to = 'apps[\\/]web-main';          why = '画布不得引用主站源码' },
  @{ from = 'apps/api';        to = 'apps[\\/]web-(main|canvas)'; why = '后端不得依赖前端' },
  @{ from = 'apps';            to = '[\\/]gateway[\\/](?!\.\.)';  why = '网关是独立进程，不是库' },
  @{ from = 'shared';          to = 'from\s+[''"]\.\./\.\./apps'; why = 'shared 只放契约与类型，不得反向依赖 apps' }
)

$sourceExt = @('*.ts','*.tsx','*.js','*.jsx','*.mjs','*.cjs')

$violations = @()
$scanned = 0

foreach ($rule in $Rules) {
  $scope = Join-Path $Root $rule.from
  if (-not (Test-Path $scope)) { continue }

  $files = Get-ChildItem $scope -Recurse -File -Include $sourceExt -ErrorAction SilentlyContinue |
    Where-Object {
      $_.FullName -notmatch '\\(node_modules|\.next|dist|\.git)\\' -and
      $_.Name -notmatch '^(next|vite|tailwind|postcss)\.config\.'
    }

  foreach ($f in $files) {
    $scanned++
    $hits = Select-String -Path $f.FullName -Pattern $rule.to -ErrorAction SilentlyContinue
    foreach ($h in $hits) {
      # 排除注释行
      $line = $h.Line.Trim()
      if ($line -match '^\s*(//|/\*|\*|#)') { continue }
      $violations += [pscustomobject]@{
        File   = $f.FullName.Replace("$Root\", '')
        Line   = $h.LineNumber
        Rule   = $rule.why
        Code   = $line.Substring(0, [Math]::Min(100, $line.Length))
      }
    }
  }
}

if ($violations.Count -eq 0) {
  Write-Host "  OK  扫描 $scanned 个文件，零越界引用" -ForegroundColor Green
  exit 0
}

Write-Host "  发现 $($violations.Count) 处越界引用" -ForegroundColor Red
$violations | ForEach-Object {
  Write-Host ("    {0}:{1}  [{2}]" -f $_.File, $_.Line, $_.Rule) -ForegroundColor Yellow
  Write-Host ("      {0}" -f $_.Code) -ForegroundColor DarkGray
}
exit 1
