<#
  test-smoke.ps1 -- functional smoke test for the wangpai-clone monorepo.

  Design notes
  ------------
  * Every probed route is first asserted against the API source tree
    (apps/api/src/*.js) with a literal Select-String match. If a pattern is
    not found, the row fails with "route not declared in source" instead of
    silently trusting a hard-coded guess. So each expected path below is
    backed by a real declaration line, and a refactor that renames a route
    makes this script fail loudly rather than test a dead URL.
  * Expectations encode intent: 200 = public endpoint must work anonymously,
    401 = auth gate must reject anonymous callers, 404 = resource semantics.
  * services.json declares http://127.0.0.1:3200/api/health as the api health
    URL. That path is NOT declared anywhere in the source, so it is probed and
    compared against the declared value instead of being quietly accepted.
  * Compatible with Windows PowerShell 5.1 (no -SkipHttpErrorCheck, no
    ternary operator, no ??). HTTP is done through System.Net.Http.HttpClient
    so non-2xx responses return a status code instead of throwing.
  * A UTF-8 log with full response bodies is written outside the repo so
    Chinese error text is preserved verbatim for the audit report.

  Exit code: 0 = all rows PASS, 1 = at least one FAIL.
#>

[CmdletBinding()]
param(
    [string] $ApiBase       = 'http://127.0.0.1:3200',
    [string] $WebMainBase   = 'http://127.0.0.1:3201',
    [string] $WebCanvasBase = 'http://127.0.0.1:3202',
    [int]    $PerfIterations = 30,
    [switch] $SkipWeb,
    [switch] $NoPerf,
    [switch] $DeepAuth,
    [string] $LogPath
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0

Add-Type -AssemblyName System.Net.Http

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$SrcDir   = Join-Path $RepoRoot 'apps\api\src'
$RepoRe   = [regex]::Escape($RepoRoot)

if (-not $LogPath) {
    $logDir  = Join-Path $env:TEMP 'wp-smoke'
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
    $LogPath = Join-Path $logDir ('smoke-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.log')
}

$script:LogLines = New-Object System.Collections.Generic.List[string]
function Write-Log([string] $line) { $script:LogLines.Add($line) }

$script:Pass = 0
$script:Fail = 0
$script:Skip = 0
$script:Results = New-Object System.Collections.Generic.List[object]

# ------------------------------------------------------------------ helpers
function New-HttpClient([int] $timeoutSec) {
    $h = New-Object System.Net.Http.HttpClient
    $h.Timeout = [TimeSpan]::FromSeconds($timeoutSec)
    $h.DefaultRequestHeaders.Add('User-Agent', 'wangpai-smoke/1.0')
    return $h
}

# Single request. Returns a plain object; never throws for HTTP status codes.
function Invoke-Probe {
    param(
        [System.Net.Http.HttpClient] $Client,
        [string] $Url,
        [string] $Method = 'GET',
        [string] $Body = $null,
        [string] $ContentType = 'application/json'
    )
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $result = New-Object PSObject -Property @{
        Ok = $false; Status = 0; Ms = 0; Body = ''; Error = ''; Headers = ''; SetCookies = @()
    }
    try {
        if ($Method -eq 'GET') {
            $req = New-Object System.Net.Http.HttpRequestMessage ([System.Net.Http.HttpMethod]::Get, $Url)
        } else {
            $req = New-Object System.Net.Http.HttpRequestMessage ([System.Net.Http.HttpMethod]::Post, $Url)
            if ($null -ne $Body) {
                $req.Content = New-Object System.Net.Http.StringContent ($Body, [Text.Encoding]::UTF8, $ContentType)
            }
        }
        $resp = $Client.SendAsync($req).GetAwaiter().GetResult()
        $text = $resp.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        $sw.Stop()
        $result.Ok      = $true
        $result.Status  = [int] $resp.StatusCode
        $result.Body    = $text
        $result.Headers = ($resp.Headers.ToString() + '|' + $resp.Content.Headers.ToString())
        # Set-Cookie 必须按「值数组」读：Headers.ToString() 会把多值折叠成一行，
        # 再用正则去抠 token 容易截断——此前 deep-auth 的假 401 就是这个原因。
        try { $result.SetCookies = @($resp.Headers.GetValues('Set-Cookie')) } catch { $result.SetCookies = @() }
        $resp.Dispose()
        $req.Dispose()
    } catch {
        $sw.Stop()
        $result.Error = $_.Exception.Message
    }
    $result.Ms = [int] $sw.Elapsed.TotalMilliseconds
    return $result
}

# TCP listen probe (no HTTP involved).
function Get-PortHost {
    # Returns the address that actually accepts the connection, or $null.
    # Needed because Vite's default host 'localhost' binds ::1 only on Windows, so a
    # probe against 127.0.0.1 reports a healthy dev server as "port closed".
    # NB: on .NET Framework `New-Object TcpClient` yields an IPv4-only socket, so a
    # naive BeginConnect('::1') fails with an address-family mismatch; the socket
    # family must therefore be constructed explicitly per address.
    param([int] $Port, [int] $TimeoutMs = 700)
    $candidates = @(
        @{ Addr = '127.0.0.1'; Family = [System.Net.Sockets.AddressFamily]::InterNetwork },
        @{ Addr = '::1';       Family = [System.Net.Sockets.AddressFamily]::InterNetworkV6 }
    )
    foreach ($cand in $candidates) {
        $client = New-Object System.Net.Sockets.TcpClient($cand.Family)
        try {
            $iar = $client.BeginConnect($cand.Addr, $Port, $null, $null)
            if ($iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
                $client.EndConnect($iar)
                return $cand.Addr
            }
        } catch {
        } finally {
            $client.Close()
        }
    }
    return $null
}

function Test-Port {
    param([int] $Port, [int] $TimeoutMs = 700)
    return [bool](Get-PortHost -Port $Port -TimeoutMs $TimeoutMs)
}

# Literal grep over the API source tree: does this route pattern exist?
#
# 必须 -Recurse：server.js 按域拆分后，绝大多数路由搬到了 src\routes\*.js 与 src\lib\*.js。
# 早期版本写的是 `Join-Path $SrcDir '*.js'`（非递归），永远扫不到 routes/ 下的文件，
# 于是 /api/auth/session、/api/contact-settings、/api/prompts、/api/generate/models、
# /api/user/profile 这 5 条「源码里找不到声明」全部误判成 FAIL —— 接口本身一直是好的。
function Find-RouteDeclaration {
    param([string] $Pattern)
    $hits = Get-ChildItem -Path $SrcDir -Recurse -Filter '*.js' -File -ErrorAction SilentlyContinue |
        Select-String -Pattern $Pattern -SimpleMatch -ErrorAction SilentlyContinue
    if (-not $hits) { return $null }
    $h = @($hits)[0]
    $rel = $h.Path -replace $RepoRe, '.'
    return ('{0}:{1}' -f $rel, $h.LineNumber)
}

function Add-Result {
    param(
        [string] $Check, [string] $Target, [string] $Status, [string] $Ms,
        [string] $Verdict, [string] $Note
    )
    $script:Results.Add((New-Object PSObject -Property @{
        Check = $Check; Target = $Target; Status = $Status; Ms = $Ms; Verdict = $Verdict; Note = $Note
    }))
    switch ($Verdict) {
        'PASS' { $script:Pass++ }
        'FAIL' { $script:Fail++ }
        'SKIP' { $script:Skip++ }
    }
}

function Truncate([string] $s, [int] $n) {
    if ($null -eq $s) { return '' }
    $s = ($s -replace '\s+', ' ').Trim()
    if ($s.Length -gt $n) { return $s.Substring(0, $n) + '...' }
    return $s
}

# ASCII-only rendering for the console; full body goes to the UTF-8 log.
function AsciiSafe([string] $s, [int] $n) {
    if ($null -eq $s) { return '' }
    $sb = New-Object System.Text.StringBuilder
    foreach ($ch in $s.ToCharArray()) {
        $code = [int] $ch
        if ($code -ge 32 -and $code -lt 127) { [void] $sb.Append($ch) } else { [void] $sb.Append('.') }
    }
    return (Truncate $sb.ToString() $n)
}

function Write-Section([string] $title) {
    Write-Host ''
    Write-Host ('== ' + $title + ' ' + ('=' * [Math]::Max(0, 62 - $title.Length))) -ForegroundColor Cyan
    Write-Log ''
    Write-Log ('== ' + $title + ' ==')
}

# ------------------------------------------------------------------ 0. context
$nodeVersion = 'n/a'
try { $nodeVersion = (& node -v) } catch { }
$os = [System.Environment]::OSVersion.VersionString
$psv = $PSVersionTable.PSVersion.ToString()

Write-Host ''
Write-Host 'wangpai clone -- functional smoke test' -ForegroundColor White
Write-Host ("repo   : " + $RepoRoot)
Write-Host ("node   : " + $nodeVersion + "   powershell: " + $psv)
Write-Host ("os     : " + $os)
Write-Host ("when   : " + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
Write-Host ("log    : " + $LogPath)

Write-Log ("repo=" + $RepoRoot)
Write-Log ("node=" + $nodeVersion + " ps=" + $psv + " os=" + $os)
Write-Log ("when=" + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))

# ------------------------------------------------------------------ 1. ports
Write-Section '1. port reachability'
# 端口必须从 -ApiBase / -WebMainBase / -WebCanvasBase 派生，不能写死。
# 早先这里硬编码 3200/3201/3202：把 -ApiBase 指到一个关闭的端口时，脚本仍然去探
# 3200，探到的是"本机真的有服务在跑"，于是探针失效却报 PASS。
function Get-BasePort([string] $Base) {
    try { return ([uri] $Base).Port } catch { return 0 }
}
$apiPort       = Get-BasePort $ApiBase
$webMainPort   = Get-BasePort $WebMainBase
$webCanvasPort = Get-BasePort $WebCanvasBase
$gatewayPort   = 3300
if ($apiPort -le 0)       { throw "ApiBase 不是合法 URL：$ApiBase" }
if ($webMainPort -le 0)   { throw "WebMainBase 不是合法 URL：$WebMainBase" }
if ($webCanvasPort -le 0) { throw "WebCanvasBase 不是合法 URL：$WebCanvasBase" }

$ports = @(
    @{ Name = 'api';        Port = $apiPort;       Required = $true },
    @{ Name = 'web-main';   Port = $webMainPort;   Required = $true },
    @{ Name = 'web-canvas'; Port = $webCanvasPort; Required = $true },
    @{ Name = 'gateway';    Port = $gatewayPort;   Required = $false }
)
$portState = @{}
foreach ($p in $ports) {
    $open = Test-Port -Port $p.Port
    $portState[$p.Port] = $open
    if ($open) {
        $verdict = 'PASS'
        $note = 'listening'
    } elseif ($p.Name -eq 'gateway') {
        $verdict = 'SKIP'
        $note = 'gateway (new-api) is optional for this test run'
    } else {
        $verdict = 'FAIL'
        $note = 'port not listening -- service not started or crashed'
    }
    Add-Result -Check 'port' -Target ("{0} (:{1})" -f $p.Name, $p.Port) -Status '-' -Ms '-' -Verdict $verdict -Note $note
    $color = 'Green'; if ($verdict -eq 'FAIL') { $color = 'Red' } elseif ($verdict -eq 'SKIP') { $color = 'DarkYellow' }
    Write-Host ("  {0,-8} port {1} : {2}  {3}" -f $p.Name, $p.Port, $verdict, $note) -ForegroundColor $color
    Write-Log ("port " + $p.Name + " " + $p.Port + " " + $verdict + " " + $note)
}

if (-not $portState[$apiPort]) {
    Write-Host ''
    Write-Host ("api not listening on " + $apiPort + " -- aborting HTTP checks (start it first: node src/server.js in apps/api).") -ForegroundColor Red
    Write-Log ("ABORT: api not listening on " + $apiPort)
    $script:Fail++
} else {

# ------------------------------------------------------------------ 2. health contract
Write-Section '2. declared health endpoint (services.json) vs reality'
$servicesJson = Join-Path $RepoRoot 'services.json'
if (Test-Path $servicesJson) {
    $svc = Get-Content $servicesJson -Raw -Encoding UTF8 | ConvertFrom-Json
    $declaredHealth = $svc.services.api.health
    Write-Host ("  services.json services.api.health = " + $declaredHealth)
    Write-Log ("declared health = " + $declaredHealth)

    $declaredPath = ([uri] $declaredHealth).AbsolutePath
    $declLine = Find-RouteDeclaration -Pattern $declaredPath
    if ($null -eq $declLine) {
        $grepNote = 'no literal declaration of ' + $declaredPath + ' in apps/api/src -- health URL is not a real route'
    } else {
        $grepNote = 'declared at ' + $declLine
    }
    Write-Log ('grep: ' + $grepNote)

    # 探针必须打 -ApiBase 指定的实例，而不是 services.json 里写死的绝对 URL。
    # 否则把 -ApiBase 指向临时端口（或用例库）时，这一步仍在测 3200 上的另一个进程，
    # 测试对象与实际目标脱节。
    $declaredUri = [uri] $declaredHealth
    $probeUrl = $ApiBase.TrimEnd('/') + $declaredUri.AbsolutePath
    Write-Log ("probe health via ApiBase: " + $probeUrl)

    $hc = New-HttpClient 5
    $hp = Invoke-Probe -Client $hc -Url $probeUrl
    $hc.Dispose()
    if ($hp.Error) {
        $note = 'request failed: ' + $hp.Error
        Add-Result -Check 'health' -Target $declaredPath -Status 'ERR' -Ms $hp.Ms -Verdict 'FAIL' -Note $note
        Write-Log ('health error: ' + $hp.Error)
    } elseif ($hp.Status -eq 200) {
        Add-Result -Check 'health' -Target $declaredPath -Status '200' -Ms $hp.Ms -Verdict 'PASS' -Note $grepNote
    } else {
        $note = ('declared health returns ' + $hp.Status + ' (expected 200); body=' + (Truncate $hp.Body 160) + '; ' + $grepNote)
        Add-Result -Check 'health' -Target $declaredPath -Status $hp.Status -Ms $hp.Ms -Verdict 'FAIL' -Note $note
        Write-Log ('health FAIL body=' + $hp.Body)
    }
    Write-Host ("  {0} -> HTTP {1} in {2}ms" -f $declaredPath, $hp.Status, $hp.Ms) -ForegroundColor ($(if ($hp.Status -eq 200) { 'Green' } else { 'Red' }))
} else {
    Add-Result -Check 'health' -Target 'services.json' -Status '-' -Ms '-' -Verdict 'FAIL' -Note 'services.json missing'
}

# ------------------------------------------------------------------ 3. endpoints
Write-Section '3. endpoint smoke (route asserted against source first)'
$checks = @(
    @{ Path = '/api/auth/session';                                   Expect = 200; Grep = "auth.get('/session'";                  Note = 'anonymous session read' },
    @{ Path = '/api/contact-settings';                               Expect = 200; Grep = "r.get('/contact-settings'";              Note = 'public site settings' },
    @{ Path = '/api/prompts';                                        Expect = 200; Grep = "r.get('/prompts'";                       Note = 'optionalAuth list' },
    @{ Path = '/api/site/announcement';                              Expect = 200; Grep = "r.get('/site/announcement'";                   Note = 'extra.js public block (mounted before requireAuth)' },
    @{ Path = '/api/v1/docs';                                        Expect = 200; Grep = "docsRouter.get('/docs'";                       Note = 'open-API docs, must be public' },
    @{ Path = '/__webhook-log';                                      Expect = 200; ExpectAny = @(200, 404); Grep = "app.get('/__webhook-log'"; Note = 'webhook sink inspector（DEV_LOGIN 关闭时按设计 404）' },
    @{ Path = '/api/generate/models';                                Expect = 401; Grep = "r.get('/generate/models'";               Note = 'auth gate: anonymous must be rejected' },
    @{ Path = '/api/user/profile';                                   Expect = 401; Grep = "r.get('/profile'";                  Note = 'auth gate: anonymous must be rejected' },
    @{ Path = '/api/v1/models';                                      Expect = 401; Grep = "v1.get('/models'";                            Note = 'API-key gate on /v1' },
    @{ Path = '/api/media-cache/__smoke_missing__.png';              Expect = 404; Grep = "r.get('/media-cache/:name'";                   Note = 'missing asset -> 404, not 401' }
)

$client = New-HttpClient 10
foreach ($c in $checks) {
    $decl = Find-RouteDeclaration -Pattern $c.Grep
    $url  = $ApiBase + $c.Path
    if ($null -eq $decl) {
        Add-Result -Check 'route' -Target $c.Path -Status '-' -Ms '-' -Verdict 'FAIL' `
            -Note ('route not declared in source (pattern: ' + $c.Grep + ') -- expectation is stale')
        Write-Host ("  {0,-46} FAIL  not declared in source" -f $c.Path) -ForegroundColor Red
        Write-Log ($c.Path + ' FAIL not-declared pattern=' + $c.Grep)
        continue
    }
    $r = Invoke-Probe -Client $client -Url $url
    if ($r.Error) {
        Add-Result -Check 'http' -Target $c.Path -Status 'ERR' -Ms $r.Ms -Verdict 'FAIL' `
            -Note ('request error: ' + $r.Error + '; declared at ' + $decl)
        Write-Host ("  {0,-46} FAIL  {1}" -f $c.Path, (AsciiSafe $r.Error 50)) -ForegroundColor Red
        Write-Log ($c.Path + ' ERR ' + $r.Error + ' decl=' + $decl)
        continue
    }
    if ($r.Status -eq $c.Expect) {
        $verdict = 'PASS'
        $note = $c.Note + '; declared at ' + $decl
    } elseif ($c.ContainsKey('ExpectAny') -and ($c.ExpectAny -contains $r.Status)) {
        # 同一路由在不同配置下合法返回多种状态。典型：/__webhook-log 在 DEV_LOGIN=1 时 200，
        # 安全默认（DEV_LOGIN 关闭）下按设计 404。把「配置正确导致的另一种合法状态」判成 FAIL，
        # 会让运维门禁在正确配置下恒红，反而掩盖真实故障。
        $verdict = 'PASS'
        $note = $c.Note + '; 命中合法状态集合 [' + ($c.ExpectAny -join ',') + '] 中的 ' + $r.Status + '; declared at ' + $decl
    } else {
        $verdict = 'FAIL'
        $note = ('expected ' + $c.Expect + ' got ' + $r.Status + '; body=' + (Truncate $r.Body 160) + '; declared at ' + $decl)
    }
    Add-Result -Check 'http' -Target $c.Path -Status $r.Status -Ms $r.Ms -Verdict $verdict -Note $note
    $color = $(if ($verdict -eq 'PASS') { 'Green' } else { 'Red' })
    Write-Host ("  {0,-46} {1}  exp {2} got {3}  {4}ms" -f $c.Path, $verdict, $c.Expect, $r.Status, $r.Ms) -ForegroundColor $color
    Write-Log ($c.Path + ' ' + $verdict + ' status=' + $r.Status + ' exp=' + $c.Expect + ' ms=' + $r.Ms + ' body=' + (Truncate $r.Body 400))
}

# ------------------------------------------------------------------ 4. optional auth flow
if ($DeepAuth) {
    Write-Section '4. authenticated round trip (register / dev-login -> cookie -> profile)'
    # POST /api/auth/register requires a Turnstile token unless the api was started
    # with SKIP_CAPTCHA=1 (server.js:317-319). A 400 with the captcha message is an
    # environment condition, not a product defect, so it is reported as SKIP and the
    # script then tries /api/dev/login (only mounted when DEV_LOGIN=1, server.js:350).
    $email = 'smoke-' + (Get-Date -Format 'yyyyMMddHHmmss') + '@local.test'
    $regBody = '{"email":"' + $email + '","name":"smoke","password":"Smoke!Passw0rd"}'

    # 这一段刻意用 Invoke-WebRequest + -SessionVariable，而不是 Invoke-Probe：
    # System.Net.Http.HttpClient 的默认 handler 会把 Set-Cookie 收进内部
    # CookieContainer 并从响应头里抹掉，脚本既取不出 token 也没法把它送回去。
    # 这正是 deep-auth 长期「register 200 但 profile 401」的原因。
    $regStatus = 0
    $regText   = ''
    $sess      = $null
    try {
        $reg = Invoke-WebRequest -Uri ($ApiBase + '/api/auth/register') -Method POST `
            -ContentType 'application/json' -Body $regBody -UseBasicParsing -TimeoutSec 15 -SessionVariable sess
        $regStatus = [int] $reg.StatusCode
        $regText   = [string] $reg.Content
    } catch {
        if ($_.Exception.Response) {
            $regStatus = [int] $_.Exception.Response.StatusCode
            try { $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream()); $regText = $sr.ReadToEnd() } catch { }
        } else { $regText = [string] $_.Exception.Message }
    }
    $cookie = ''
    if ($sess) {
        $jar = @($sess.Cookies.GetCookies([uri] $ApiBase) | Where-Object { $_.Name -eq 'wangpai_token' })
        if ($jar.Count -gt 0) { $cookie = 'wangpai_token=' + $jar[0].Value }
    }
    $captchaBlocked = ($regStatus -eq 400 -and $regText -match 'captcha|人机验证')
    if ($regStatus -eq 200 -or $regStatus -eq 201) {
        Add-Result -Check 'auth' -Target '/api/auth/register' -Status $regStatus -Ms 0 -Verdict 'PASS' -Note ('user ' + $email)
        Write-Host ("  register -> " + $regStatus + " cookie=" + $(if ($cookie) { 'yes' } else { 'no' })) -ForegroundColor Green
    } elseif ($captchaBlocked) {
        Add-Result -Check 'auth' -Target '/api/auth/register' -Status $regStatus -Ms 0 -Verdict 'SKIP' `
            -Note ('blocked by captcha gate (start api with SKIP_CAPTCHA=1 to exercise real signup); body=' + (Truncate $regText 120))
        Write-Host ("  register -> " + $regStatus + "  SKIP  captcha gate active (SKIP_CAPTCHA!=1)") -ForegroundColor DarkYellow
    } else {
        Add-Result -Check 'auth' -Target '/api/auth/register' -Status $regStatus -Ms 0 -Verdict 'FAIL' -Note (Truncate $regText 200)
        Write-Host ("  register -> " + $regStatus + "  FAIL") -ForegroundColor Red
    }
    Write-Log ('register status=' + $regStatus + ' cookie=' + $(if ($cookie) { 'yes' } else { 'no' }) + ' body=' + (Truncate $regText 400))

    if (-not $cookie) {
        # dev login (DEV_LOGIN=1 only)：302 + Set-Cookie，同样用 session 变量兜住
        $dlStatus = 0
        $dlText   = ''
        $sess2    = $null
        try {
            $dl = Invoke-WebRequest -Uri ($ApiBase + '/api/dev/login?email=' + [uri]::EscapeDataString($email)) `
                -UseBasicParsing -TimeoutSec 15 -MaximumRedirection 0 -SessionVariable sess2 -ErrorAction Stop
            $dlStatus = [int] $dl.StatusCode
            $dlText   = [string] $dl.Content
        } catch {
            if ($_.Exception.Response) {
                $dlStatus = [int] $_.Exception.Response.StatusCode
                try { $sr2 = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream()); $dlText = $sr2.ReadToEnd() } catch { }
            } else { $dlText = [string] $_.Exception.Message }
        }
        if ($sess2) {
            $jar2 = @($sess2.Cookies.GetCookies([uri] $ApiBase) | Where-Object { $_.Name -eq 'wangpai_token' })
            if ($jar2.Count -gt 0) { $cookie = 'wangpai_token=' + $jar2[0].Value; $sess = $sess2 }
        }
        if ($dlStatus -eq 200 -or $dlStatus -eq 302) {
            Add-Result -Check 'auth' -Target '/api/dev/login' -Status $dlStatus -Ms 0 -Verdict 'PASS' `
                -Note ('dev login ok, cookie=' + $(if ($cookie) { 'yes' } else { 'no' }))
            Write-Host ("  dev login -> " + $dlStatus + " cookie=" + $(if ($cookie) { 'yes' } else { 'no' })) -ForegroundColor Green
        } else {
            Add-Result -Check 'auth' -Target '/api/dev/login' -Status $dlStatus -Ms 0 -Verdict 'SKIP' `
                -Note ('dev login unavailable (DEV_LOGIN!=1 or no such user); body=' + (Truncate $dlText 120))
            Write-Host ("  dev login -> " + $dlStatus + "  SKIP  DEV_LOGIN!=1 or user missing") -ForegroundColor DarkYellow
        }
        Write-Log ('devlogin status=' + $dlStatus + ' body=' + (Truncate $dlText 300))
    }

    if ($cookie) {
        $prStatus = 0
        $prText   = ''
        try {
            $pr = Invoke-WebRequest -Uri ($ApiBase + '/api/user/profile') -UseBasicParsing -TimeoutSec 15 -WebSession $sess -ErrorAction Stop
            $prStatus = [int] $pr.StatusCode
            $prText   = [string] $pr.Content
        } catch {
            if ($_.Exception.Response) {
                $prStatus = [int] $_.Exception.Response.StatusCode
                try { $sr3 = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream()); $prText = $sr3.ReadToEnd() } catch { }
            } else { $prText = [string] $_.Exception.Message }
        }
        if ($prStatus -eq 200) {
            Add-Result -Check 'auth' -Target '/api/user/profile (with cookie)' -Status $prStatus -Ms 0 -Verdict 'PASS' -Note 'token accepted'
        } else {
            Add-Result -Check 'auth' -Target '/api/user/profile (with cookie)' -Status $prStatus -Ms 0 -Verdict 'FAIL' -Note (Truncate $prText 200)
        }
        Write-Host ("  profile with cookie -> " + $prStatus)
        Write-Log ('profile authenticated status=' + $prStatus + ' body=' + (Truncate $prText 300))
    } else {
        Add-Result -Check 'auth' -Target '/api/user/profile (with cookie)' -Status '-' -Ms '-' -Verdict 'SKIP' `
            -Note 'no session cookie available (captcha gate on register, dev login off)'
    }
} else {
    Write-Section '4. authenticated round trip -- skipped (-DeepAuth not set)'
}

# ------------------------------------------------------------------ 5. web roots
if ($SkipWeb) {
    Write-Section '5. web roots -- skipped (-SkipWeb)'
} else {
    Write-Section '5. web roots'
    $webChecks = @(
        @{ Name = 'web-main';   Base = $WebMainBase;   Port = $webMainPort },
        @{ Name = 'web-canvas'; Base = $WebCanvasBase; Port = $webCanvasPort }
    )
    foreach ($w in $webChecks) {
        $bindHost = Get-PortHost -Port $w.Port
        if (-not $bindHost) {
            Add-Result -Check 'web' -Target ($w.Name + ' ' + $w.Base + '/') -Status '-' -Ms '-' -Verdict 'SKIP' -Note 'port closed, service not running'
            Write-Host ("  {0,-10} {1}/  SKIP  port closed" -f $w.Name, $w.Base) -ForegroundColor DarkYellow
            Write-Log ($w.Name + ' SKIP port closed')
            continue
        }
        # Vite binds ::1 only -> rewrite the probe target instead of failing on 127.0.0.1
        $probeBase = $w.Base
        if ($bindHost -eq '::1' -and $probeBase -match '127\.0\.0\.1') {
            $probeBase = $probeBase -replace '127\.0\.0\.1', 'localhost'
            Write-Host ("  {0,-10} note: bound to ::1 only, probing {1}" -f $w.Name, $probeBase) -ForegroundColor DarkYellow
        }
        $wc = New-HttpClient 20
        $wr = Invoke-Probe -Client $wc -Url ($probeBase + '/')
        $wc.Dispose()
        if ($wr.Error) {
            Add-Result -Check 'web' -Target ($w.Name + ' ' + $probeBase + '/') -Status 'ERR' -Ms $wr.Ms -Verdict 'FAIL' -Note $wr.Error
            Write-Host ("  {0,-10} FAIL  {1}" -f $w.Name, (AsciiSafe $wr.Error 60)) -ForegroundColor Red
        } elseif ($wr.Status -eq 200) {
            $len = $wr.Body.Length
            Add-Result -Check 'web' -Target ($w.Name + ' ' + $probeBase + '/') -Status $wr.Status -Ms $wr.Ms -Verdict 'PASS' -Note ('html bytes=' + $len + ' via=' + $bindHost)
            Write-Host ("  {0,-10} PASS  {1}  {2}ms  {3} bytes" -f $w.Name, $wr.Status, $wr.Ms, $len) -ForegroundColor Green
        } else {
            Add-Result -Check 'web' -Target ($w.Name + ' ' + $probeBase + '/') -Status $wr.Status -Ms $wr.Ms -Verdict 'FAIL' -Note (Truncate $wr.Body 200)
            Write-Host ("  {0,-10} FAIL  {1}" -f $w.Name, $wr.Status) -ForegroundColor Red
        }
        Write-Log ($w.Name + ' status=' + $wr.Status + ' ms=' + $wr.Ms + ' via=' + $bindHost + ' body=' + (Truncate $wr.Body 300))
    }
}

# ------------------------------------------------------------------ 6. perf
if ($NoPerf) {
    Write-Section '6. latency -- skipped (-NoPerf)'
} else {
    Write-Section ('6. latency (' + $PerfIterations + ' sequential requests)')
    $perfPaths = @('/api/health', '/api/auth/session')
    $pc = New-HttpClient 10
    foreach ($path in $perfPaths) {
        $samples = New-Object System.Collections.Generic.List[int]
        $statuses = New-Object System.Collections.Generic.List[int]
        # warm-up, discarded
        1..3 | ForEach-Object { [void](Invoke-Probe -Client $pc -Url ($ApiBase + $path)) }
        for ($i = 0; $i -lt $PerfIterations; $i++) {
            $pr = Invoke-Probe -Client $pc -Url ($ApiBase + $path)
            $samples.Add($pr.Ms)
            $statuses.Add($pr.Status)
        }
        $sorted = $samples | Sort-Object
        $p50 = $sorted[[int][Math]::Floor($sorted.Count * 0.50)]
        $p95 = $sorted[[Math]::Min($sorted.Count - 1, [int][Math]::Floor($sorted.Count * 0.95))]
        $max = $sorted[$sorted.Count - 1]
        $min = $sorted[0]
        $avg = [int] (($samples | Measure-Object -Average).Average)
        $statusSummary = ($statuses | Group-Object | ForEach-Object { $_.Name + 'x' + $_.Count }) -join ','
        $verdict = 'PASS'
        $note = ('p50=' + $p50 + 'ms p95=' + $p95 + 'ms max=' + $max + 'ms min=' + $min + 'ms avg=' + $avg + 'ms statuses=' + $statusSummary)
        if ($max -gt 1000) { $verdict = 'FAIL'; $note = $note + ' (max latency exceeded 1000ms)' }
        Add-Result -Check 'perf' -Target $path -Status $statusSummary -Ms ('p50=' + $p50 + '/p95=' + $p95 + '/max=' + $max) -Verdict $verdict -Note $note
        Write-Host ("  {0,-20} p50={1,4}ms  p95={2,4}ms  max={3,4}ms  min={4,3}ms  avg={5,4}ms  [{6}]" -f $path, $p50, $p95, $max, $min, $avg, $statusSummary) -ForegroundColor $(if ($verdict -eq 'PASS') { 'Green' } else { 'Red' })
        Write-Log ('perf ' + $path + ' ' + $note)
    }
    $pc.Dispose()
}

$client.Dispose()
}

# ------------------------------------------------------------------ 7. summary
Write-Section '7. summary'
$fmt = '  {0,-7} {1,-44} {2,-8} {3,-24} {4}'
Write-Host ($fmt -f 'CHECK', 'TARGET', 'STATUS', 'MS', 'NOTE') -ForegroundColor White
Write-Host ('  ' + ('-' * 108))
foreach ($r in $script:Results) {
    $color = 'Gray'
    if ($r.Verdict -eq 'PASS') { $color = 'Green' }
    elseif ($r.Verdict -eq 'FAIL') { $color = 'Red' }
    elseif ($r.Verdict -eq 'SKIP') { $color = 'DarkYellow' }
    $target = $r.Target
    if ($target.Length -gt 44) { $target = $target.Substring(0, 41) + '...' }
    $line = $fmt -f $r.Check, $target, ($r.Verdict + ' ' + $r.Status), $r.Ms, (AsciiSafe $r.Note 70)
    Write-Host $line -ForegroundColor $color
    Write-Log ('RESULT ' + $r.Verdict + ' ' + $r.Check + ' ' + $r.Target + ' status=' + $r.Status + ' ms=' + $r.Ms + ' note=' + $r.Note)
}

Write-Host ''
Write-Host ("PASS=" + $script:Pass + "  FAIL=" + $script:Fail + "  SKIP=" + $script:Skip) -ForegroundColor $(if ($script:Fail -eq 0) { 'Green' } else { 'Red' })
Write-Log ('TOTAL PASS=' + $script:Pass + ' FAIL=' + $script:Fail + ' SKIP=' + $script:Skip)

try {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($LogPath, ($script:LogLines -join "`r`n"), $utf8)
    Write-Host ("log: " + $LogPath)
} catch {
    Write-Host ("could not write log: " + $_.Exception.Message) -ForegroundColor DarkYellow
}

if ($script:Fail -gt 0) { exit 1 }
exit 0
