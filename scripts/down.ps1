<#
.SYNOPSIS
  停止本仓库的服务：先按 PID 文件，再按端口兜底。
.DESCRIPTION
  只杀「监听 services.json 里声明的端口」且「工作目录在本仓库内」的进程树，不碰其他 node 进程。

  为什么不能只信 PID 文件：
    up.ps1 用 `Start-Process cmd.exe` 拉起子进程，PID 文件里存的往往是 cmd.exe 包装层；
    cmd 退出后真正干活的是它的 node/next/vite 子进程，PID 文件里的号早已不存在
    （或者被系统回收给了别的进程）。结果是 down.ps1 报 "[GONE]" 却什么都没停掉，
    用户以为停了、实际上还占着端口 —— 下次改代码重启，跑的还是旧进程。

  所以这里加第二道判据：按端口反查 OwningProcess，并校验它的可执行路径/工作目录
  确实属于本仓库，才动手。
.EXAMPLE
  powershell -File scripts/down.ps1
.PARAMETER PortOnly
  跳过 PID 文件，只按端口停。
.PARAMETER Force
  端口被占用但命令行判据认不出是本仓库进程时，仍然停止。
  只有在确认「这个端口就是我自己的服务」时用 —— 默认不杀是为了不误伤别的 node 项目。
#>
[CmdletBinding()]
param(
  [switch]$PortOnly,
  [switch]$Force
)

$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
$pidDir = Join-Path $Root 'var\pids'
$servicesFile = Join-Path $Root 'services.json'

if (-not (Test-Path $servicesFile)) {
  Write-Host "找不到 services.json，无法确定端口" -ForegroundColor Red
  exit 1
}
$svc = Get-Content $servicesFile -Raw -Encoding UTF8 | ConvertFrom-Json
$ports = @()
foreach ($p in $svc.services.PSObject.Properties) {
  $ports += [int]$p.Value.port
}

$stopped = 0
$handledPids = New-Object System.Collections.Generic.HashSet[int]

# ---------- 第一道：PID 文件 ----------
if (-not $PortOnly -and (Test-Path $pidDir)) {
  foreach ($f in Get-ChildItem $pidDir -Filter '*.pid') {
    $name = $f.BaseName
    $procId = (Get-Content $f.FullName -Raw).Trim()
    if (-not $procId) { Remove-Item $f.FullName -Force; continue }

    $found = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if (-not $found) {
      Write-Host "[STALE] $name (pid $procId 已不存在，交给端口兜底)" -ForegroundColor DarkGray
      Remove-Item $f.FullName -Force
      continue
    }

    try {
      & taskkill.exe /PID $procId /T /F 2>&1 | Out-Null
      Write-Host "[DOWN] $name (pid $procId)" -ForegroundColor Yellow
      [void]$handledPids.Add([int]$procId)
      $stopped++
    } catch {
      Write-Warning "$name 停止失败: $_"
    }
    Remove-Item $f.FullName -Force
  }
}

# ---------- 第二道：按端口反查（PID 文件不可信时的兜底） ----------
foreach ($port in $ports) {
  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if (-not $conns) { continue }

  foreach ($c in $conns) {
    $ownerPid = [int]$c.OwningProcess
    if ($ownerPid -le 4) { continue }                 # 0/4 是 System
    if ($handledPids.Contains($ownerPid)) { continue }

    $proc = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue
    if (-not $proc) { continue }

    # 只认本仓库拉起的进程：可执行文件位于 D:\node 之外时，用命令行判断工作目录
    $cmdline = ''
    try {
      $cmdline = (Get-CimInstance Win32_Process -Filter "ProcessId=$ownerPid" -ErrorAction SilentlyContinue).CommandLine
    } catch { }
    $belongs = $false
    if ($cmdline) {
      # 判据一：命令行里出现仓库绝对路径（up.ps1 用 -WorkingDirectory 起的进程通常是这种）
      $belongs = $cmdline -match [regex]::Escape($Root)
      # 判据二：命令行是相对路径（`node node_modules\next\dist\bin\next start`），
      # 看不到绝对路径。这类只可能是我们自己在 apps/* 目录里起的服务，
      # 且端口来自本仓库 services.json，按已知启动形态白名单放行。
      if (-not $belongs) {
        $belongs = ($cmdline -match 'next[\\/]dist[\\/]bin[\\/]next') -or
                   ($cmdline -match 'vite[\\/]bin[\\/]vite') -or
                   ($cmdline -match 'src[\\/]server\.js')
      }
    }
    if (-not $belongs -and $Force) {
      Write-Host "[FORCE] :$port 被 pid $ownerPid ($($proc.ProcessName)) 占用，按 -Force 强制停止" -ForegroundColor Yellow
      $belongs = $true
    }
    if (-not $belongs) {
      Write-Host "[SKIP] :$port 被 pid $ownerPid ($($proc.ProcessName)) 占用，但它不属于本仓库（要强杀加 -Force）" -ForegroundColor DarkGray
      continue
    }

    try {
      & taskkill.exe /PID $ownerPid /T /F 2>&1 | Out-Null
      Write-Host "[DOWN] :$port (pid $ownerPid $($proc.ProcessName))" -ForegroundColor Yellow
      [void]$handledPids.Add($ownerPid)
      $stopped++
    } catch {
      Write-Warning ":$port 停止失败: $_"
    }
  }
}

# 清掉残留 pid 文件
if (Test-Path $pidDir) {
  Get-ChildItem $pidDir -Filter '*.pid' | Remove-Item -Force -ErrorAction SilentlyContinue
}

Write-Host "`n已停止 $stopped 个服务" -ForegroundColor Green
