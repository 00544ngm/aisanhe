$ErrorActionPreference = 'Continue'
$api = 'http://127.0.0.1:3200'

function Body($ex) {
  try { (New-Object System.IO.StreamReader($ex.Exception.Response.GetResponseStream())).ReadToEnd() } catch { '' }
}

"=== 1) SSRF 拦截的响应体 ==="
try { (Invoke-WebRequest "$api/api/image/x.png?url=http://127.0.0.1:3200/api/health" -UseBasicParsing).StatusCode }
catch { "$($_.Exception.Response.StatusCode.value__) : $(Body $_)" }

"`n=== 2) 注册测试账号 ==="
$email = "paytest$(Get-Random -Maximum 99999)@local.test"
$reg = @{ email = $email; password = 'Test1234!'; name = 'PayTest' } | ConvertTo-Json
try {
  $r = Invoke-WebRequest "$api/api/auth/register" -Method POST -Body $reg -ContentType 'application/json' -UseBasicParsing -SessionVariable sess
  "register $($r.StatusCode)  email=$email"
} catch { "register ERR $($_.Exception.Response.StatusCode.value__) : $(Body $_)" }

"`n=== 3) 会话确认 ==="
try { $s = Invoke-WebRequest "$api/api/auth/session" -UseBasicParsing -WebSession $sess; "session $($s.StatusCode) : $($s.Content)" } catch { "session ERR $($_.Exception.Response.StatusCode.value__)" }

"`n=== 4) 充值：客户端塞 coins=999999 ==="
$order = @{ price = 10; coins = 999999; method = 'wechat' } | ConvertTo-Json
try {
  $o = Invoke-WebRequest "$api/api/payments/orders" -Method POST -Body $order -ContentType 'application/json' -UseBasicParsing -WebSession $sess
  $j = $o.Content | ConvertFrom-Json
  "order $($o.StatusCode)  price=$($j.order.price)  coins=$($j.order.coins)  credits=$($j.order.credits)"
  $oid = $j.order.id
} catch { "order ERR $($_.Exception.Response.StatusCode.value__) : $(Body $_)" }

"`n=== 5) 支付一次 ==="
try {
  $p1 = Invoke-WebRequest "$api/api/payments/orders/$oid/pay" -Method POST -UseBasicParsing -WebSession $sess
  $j1 = $p1.Content | ConvertFrom-Json
  "pay#1 $($p1.StatusCode)  balance=$($j1.balance)  balanceCoins=$($j1.balanceCoins)"
} catch { "pay#1 ERR $($_.Exception.Response.StatusCode.value__) : $(Body $_)" }

"`n=== 6) 重复支付同一订单（幂等闸门）==="
try {
  $p2 = Invoke-WebRequest "$api/api/payments/orders/$oid/pay" -Method POST -UseBasicParsing -WebSession $sess
  "pay#2 $($p2.StatusCode) ！！！重复入账成功，幂等失效"
} catch { "pay#2 $($_.Exception.Response.StatusCode.value__) : $(Body $_)   <- 期望被拒" }

"`n=== 7) 余额复核 ==="
try { $me = Invoke-WebRequest "$api/api/auth/session" -UseBasicParsing -WebSession $sess; "session: $($me.Content)" } catch {}
