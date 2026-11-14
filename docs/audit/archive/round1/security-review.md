# 安全与代码质量审查报告

**审查日期**：2026-10-27
**审查范围**：`apps/api`（19 个源文件 / 约 6.9k 行）、`apps/web-main`（Next.js 15 主站）、`apps/web-canvas`（Vite + React 画布）
**审查方式**：全量静态阅读 + 依赖审计（`corepack pnpm audit --json`）。只读审查，未修改 `apps/` 下任何文件。
**未覆盖**：运行时动态验证（未起服务打请求）、`apps/web-main/components/**` 的 120 个展示组件仅做 XSS 模式扫描、`docs/融合计划-v2.md` 的正确性。

> **关于已知问题（`pipeline.js` 退款）**：核对结论见 [中-#1](#中)，计划修法 **有一处会失效**，务必先看。

---

## 严重（必须修）

| # | 文件:行 | 问题 | 影响 | 修复建议 |
|---|---|---|---|---|
| S1 | `apps/api/src/server.js:27` | `const JWT_SECRET = process.env.AUTH_SECRET \|\| 'dev-only-change-me'` —— 生产兜底为硬编码常量 | 未设 `AUTH_SECRET` 时，任何人可用公开字符串签出 `{userId, email, isAdmin, tokenVersion}` 全字段合法的 JWT，直接以 **任意用户 / 管理员** 身份调用全部 `/api/*` | 启动时 `if (!process.env.AUTH_SECRET) { console.error(); process.exit(1) }`；顺带校验长度 ≥32，禁止 fallback |
| S2 | `apps/api/src/server.js:28` | `const DATABASE_URL = process.env.DATABASE_URL \|\| 'postgres://sanhe_aigc_user:Aa4453287@127.0.0.1:5433/sanhe_aigc'` —— 真实数据库口令明文写进源码并已 commit/push 到 GitHub | 私有仓库一旦扩大可见范围或泄漏，数据库直接沦陷；且该常量在 `server.js` 内 **从未被使用**（`db.js:21` 自己读 `process.env`），属纯泄漏死代码 | ① 立即从 git 历史中清除（`git filter-repo`）并 **轮换该数据库口令**；② 改为 `const DATABASE_URL = process.env.DATABASE_URL`（无兜底）；③ 提交 `gitleaks`/`pre-commit` 钩子 |
| S3 | `apps/api/src/server.js:1457-1476` | `/api/payments/orders` 下单：`price`、`coins` 全部取自 `req.body`，服务端**不查任何价目表**，直接写进 `payment_orders` | 客户端提交 `{price: 0.01, coins: 9999999}` 即完成充值，金额与到账额度均由攻击者决定，等于印钞 | 只接受 `planId`/`packageId`，`price`/`coins` 一律由服务端按价目表查出；落库前断言 `coins === PLANS[planId].coins` |
| S4 | `apps/api/src/server.js:1478-1497` | `/api/payments/orders/:id/pay`：确认为"已支付"完全由客户端触发，**无第三方回调验签**、无 `status='pending'` 条件、无事务，且 L1487 `UPDATE users SET credits = $2` 写的是读出来的绝对余额 | ①不付钱即可给自己充值；②并发点两次 pay，两个请求都读到旧余额 → **丢失更新**，或两次都入账 → 分数翻倍 | 删除该端点，改为支付渠道 webhook + 验签；若必须保留，用 `UPDATE payment_orders SET status='paid' WHERE id=$1 AND status='pending'` 拿 `rowCount` 做幂等闸门，并改为 `credits = credits + $2`，全程在一个 `tx()` 内。对照正确写法：**`server.js:1499-1506` 的 cancel 就带了 `AND status='pending'`** |
| S5 | `apps/api/src/server.js:905-958` | `POST /api/spaces/:id/run-all`（一键跑全画布）：插入 `generations` 时 `cost_credits` 硬编码为 `0`（L940），**无余额校验、无日限额**；`model` 直接取自用户可控的 `space.snapshot`（L937），`site_id` 兜底为硬编码 `'demo'`（L943） | 任意登录用户可无限次免费生成，并自选任意模型 id 绕过定价 —— 计费体系在此端点完全失效 | 计费走与 `server.js:650` 相同的 `charge()`；`model` 必须过服务端模型白名单（`data/models.json`）并回填真实单价；`site_id` 缺失应直接 400 而非兜底 |
| S6 | `apps/api/src/extra.js:119-141` | `/api/image/*` **无需登录**（挂载点在 `extra.js` 根 router，`requireAuth` 只作用于 `/media/*`），`req.query.url` 经 `publicOrNo()` 校验后 `fetch(..., { redirect: 'follow' })`（L137）**不校验重定向目标**，且把上游响应体原样回传（L141） | ① 攻击者自建 `https://evil/a` 返回 `302 Location: http://127.0.0.1:5433/` 即绕过全部内网过滤；② `publicOrNo` 未处理 IPv4-mapped IPv6（`isForbiddenIp` L47-49 只比对 `::1`/`fe80`/`fc`/`fd`），`http://[::ffff:127.0.0.1]:5433/` 直接命中本机；③ 响应体回传 = **完整读取型 SSRF**，可直接把 `169.254.169.254` 元数据、本机 PG/Redis 响应打印给攻击者 | `redirect: 'manual'` 并逐跳重新校验 `Location`；`publicOrNo` 增加 `ip.startsWith('::ffff:')` → 取后半段再走 IPv4 分支，并解析 `0x7f000001`/十进制 IP 形态；出口用白名单域名而非黑名单；该路由加 `requireAuth` |
| S7 | `apps/web-main/app/api/auth/login/route.ts:27` | `if (account.password && body.password && account.password !== body.password)` —— 三个条件串成 `&&`，`body.password` 缺失或为 `""` 时整个校验被短路 | `POST {"email":"297449102@qq.com"}`（不带 password 字段）即登录成功，返回该账号的 email / credits / isAdmin 并种下会话 Cookie —— **空密码认证绕过** | 改为 `if (!body.password \|\| account.password !== body.password) return 401`。前置默认值 `body.password ?? ''` 已使该字段恒可比较，不要依赖 truthiness 做鉴权 |

---

## 高

| # | 文件:行 | 问题 | 影响 | 修复建议 |
|---|---|---|---|---|
| H1 | `apps/api/src/db.js:152-166`（配合 `db.js:96-102`） | sqlite 驱动是**模块级单连接**（`sqliteDb` 单例），`tx()` 用 `db.exec('BEGIN')`；而 `db.js:164` 的 `pool.connect()` 只是包了一层 `query`，`server.js:638`/`server.js:1103` 的 `client.query('BEGIN')` 走的是同一个共享连接 —— 两个并发请求的 `BEGIN…COMMIT` 会在同一连接上交错 | sqlite 模式下「事务」实际没有隔离：A 的 `BEGIN` 到 `COMMIT` 之间可能插入 B 的全部写语句，A 回滚会把 B 的写入一起回滚。所有依赖事务的扣费/退款/兑换码逻辑在 sqlite 下都是不可靠的 | ① 用 `better-sqlite3` 的 `db.transaction()` 或显式串行化（单进程内用一个 Promise 队列包住 `tx()`）；② SQLite 必须设 `PRAGMA journal_mode=WAL` + `busy_timeout`；③ 生产只允许 pg，sqlite 仅限本地单用户 |
| H2 | `apps/api/src/server.js:113-125` | `charge()` 内 `UPDATE users SET credits = credits - $2 ... RETURNING credits` **没有 `WHERE credits >= $2`**，也**不检查 `rowCount`**；用户不存在时 `rows[0].credits` 直接抛 TypeError | 并发下单可把余额扣成负数（透支）；负余额用户还能继续调用需要正余额的接口，因为 `server.js:633` 的预检读的是 `requireAuth` 快照而非实时值 | `UPDATE users SET credits = credits - $2 WHERE id = $1 AND credits >= $2 RETURNING credits`，`rowCount === 0` 时抛 `insufficient_credits`；`server.js:633` 的预检改为在事务内读取 |
| H3 | `apps/api/src/server.js:622-654` | 幂等键先 `SELECT` 查空（L622-630）再在事务里 `INSERT ... ON CONFLICT DO NOTHING`（L651-654）；冲突时**不检查是否真的插入了**，仍然执行 `charge()` | 两个并发同 `Idempotency-Key` 请求都能通过查空，第二条 INSERT 被静默丢弃但扣费照扣 → **同一请求扣两次费**，这正是幂等键要防的事 | `INSERT` 用 `RETURNING id`，`rowCount === 0` 即视为重复请求，直接返回已存在的那条 generation，不扣费；或用 `ON CONFLICT DO NOTHING` 后 `if (!inserted) return early` |
| H4 | `apps/api/src/server.js:174-191` | `/__webhook-sink`（POST，1mb raw）与 `/__webhook-log`（GET）**无条件挂载**、无鉴权、无限流，且数据存在进程内存 | 任何人可写入任意条回调并读取全部历史（含回调里的签名/任务明细/上游错误），既是信息泄漏也是内存放大 DoS | 整个 `__webhook-*` 路由用 `if (process.env.NODE_ENV !== 'production')` 包住；或加 `requireAdmin` + 固定上限环形缓冲 |
| H5 | `apps/api/src/server.js:350-370`、`server.js:361` | `DEV_LOGIN=1` 时注册 `/api/dev/login`（凭任意 email 直接签发会话）与 `/api/dev/users`（列出全部用户邮箱与额度）；L361 `res.redirect(to.startsWith('http') ? to : to)` 两个分支字面完全相同 → **开放重定向** | 误配一个环境变量（或 `.env` 被拷进生产）即全站沦陷；开放重定向可被用于钓鱼/SSO token 窃取 | `dev` 路由用 `app.get(...)` 仅在 `NODE_ENV !== 'production'` 下注册；重定向改为白名单：`const safe = to.startsWith('/') && !to.startsWith('//') ? to : '/login'` |
| H6 | `apps/api/src/server.js:972-1012` | `/api/upload` 用 `for await (const c of req)` 直接把裸流读进内存，**没有任何字节上限**（`express.json({limit:'2mb'})` 只作用于 JSON content-type，完全绕开） | 单个 `multipart/form-data` 或 `application/octet-stream` 请求即可打爆进程内存（DoS）；`extra.js:81` 的 `MAX_UPLOAD` 检查在该路由里不存在 | 加累计计数：`total += c.length; if (total > MAX_UPLOAD) { req.destroy(); return err(res, 413, ...) }`；或统一接入 `busboy` 并设 `limits.fileSize` |
| H7 | `apps/api/src/server.js:330-345` | `/api/auth/login` 只校验 captcha，**没有任何速率限制**（对比 `send-code` 有 `rateLimit`）；且 `server.js:319` `SKIP_CAPTCHA=1` 时 captcha 恒真 | 可对任意邮箱无成本暴力破解；配合 H8 的注册弱密码策略，弱口令账号极易被撞开 | 复用 `server.js:85` 的桶：`rateLimit(\`login:${email}\`, 5, 60_000)` + `rateLimit(\`login-ip:${clientIp}\`, 20, 60_000)`；`SKIP_CAPTCHA` 只允许 dev |
| H8 | `apps/api/src/pipeline.js:68`、`:92`、`:112` | `callWangpaiV1` 把 `provider.base_url` 直接 `new URL(...).origin` 后拼成 fetch 目标，**不校验协议、不校验内网地址**，并附带 `Authorization: Bearer ${key}`（`pipeline.js:58-64` 还主动伪装浏览器 UA/Origin/Referer） | admin 侧一旦能把 `providers.base_url` 改为 `http://127.0.0.1:5433` 或 `http://169.254.169.254`，服务端会**带着上游密钥**去打内网 —— SSRF + 密钥外泄同时发生 | 抽出统一的 `assertPublicHttpUrl()`（勿再复制第 4 份 `isForbiddenIp`），在取 `origin` 前校验；禁止 `file:`/`gopher:`/内网段；出站 key 只在域名命中白名单时才附带 |
| H9 | `apps/api/src/pipeline.js:172-181` | `cacheRemote(url)` 对**上游响应里给出的任意 URL** 直接 `fetch`，无协议/内网过滤，随后 `writeMedia` 落盘 | 二次 SSRF：上游（或中间人）返回的 `resultUrl` 可指向内网服务，服务端会把内网响应当图片写进 `var/media-cache` 并由 `/media-cache/*` 公开回读 → 可把内网响应持久化成可下载文件 | 同上 `assertPublicHttpUrl()`；并限制 `content-type` 为 `image/*`/`video/*`、`content-length` ≤ 预算，超限中止 |
| H10 | `apps/api/src/v1.js:304-322` | 三个限流中间件（`/generations`、`/credits`、`/uploads`）注册在 `v1.use(requireApiKey)` **之前**（L322 才挂鉴权），因此限流读到的 `req.apiKey` 恒为 `undefined`，桶 key 全部退化为 `'anon'` | 所有 API 用户**共享同一个 30 次/分钟**的桶：正常业务第 31 个请求就 429（功能阻断）；反过来单个匿名攻击者也能把全站 API 打成 429（DoS） | 把 `v1.use(requireApiKey)` 提到所有限流之前；桶 key 用 `req.apiKey.id`；未鉴权请求应由 `requireApiKey` 直接 401，不进桶 |
| H11 | `apps/api/src/v1.js:639` | v1 生成接口扣费 `UPDATE users SET credits = credits - $2 WHERE id = $1 RETURNING credits`，同样**缺 `WHERE credits >= $2`**、不查 `rowCount` | 与 H2 同源：API Key 通道也可把余额扣成负数，且 `v1.js:621` 的预检是独立查询，存在 TOCTOU | 与 H2 合并修，抽一个 `chargeTx()` 给 web 与 v1 共用 |
| H12 | `apps/api/src/v1.js:392` | `UPDATE users SET credits = $2, updated_at = $3 WHERE id = $1` —— 把读出来的余额**按绝对值回写** | 并发下丢失更新：两次充值/调整只生效一次，且可能与同时发生的扣费互相覆盖 | 改为增量：`credits = credits + $2`；若必须记绝对值，先在同一事务内 `SELECT ... FOR UPDATE`（pg）/ 串行化（sqlite） |
| H13 | `apps/api/src/extra.js:171-198` | `/media/*`（需登录）与 S6 同一套逻辑：`publicOrNo` 后 `redirect:'follow'`（L177），且 L181 `arrayBuffer()` 先全量读入才检查 `buf.length > 8MB` | 登录用户即可 SSRF 读内网（重定向绕过同上）；响应先完整落内存再判长度 → 大文件内存 DoS | 同 S6 修法；大小限制改在 `res.body` 流式计数，超限 `res.body.cancel()` |
| H14 | `apps/web-canvas/src/services/api/model-plugin.ts:118`、`:127`、`:148` | `const runner = new Function(...)` 直接编译执行 **LLM 生成 / 用户粘贴** 的模型调用脚本，并把 `apiKey` 作为参数注入脚本作用域（L127、L148） | 脚本在页面主上下文运行，可 `localStorage.getItem('canvas-agent-token')`（见 `use-agent-store.ts:159`）、可读取注入的渠道 `apiKey`、可向任意域发起请求 → 一条恶意脚本即可窃取全部渠道密钥并把用户画布数据外发 | 脚本执行必须隔离：放进 `new Worker(blobURL)` 或 `<iframe sandbox="allow-scripts">`；`apiKey` 不注入作用域，改由宿主侧代理 `http.*` 并只允许白名单 origin；执行前显式提示「脚本将获得网络访问」 |
| H15 | `apps/web-canvas/src/lib/agent/agent-url-bootstrap.ts:10` | `const token = params.get('agentToken')?.trim() \|\| ''` —— 从 URL 参数接收本地 Agent 的 `endpoint` 与 `token`，并写入 store（`use-agent-store.ts:158-159` 持久化到 localStorage） | 攻击者构造 `https://canvas/#agentToken=xxx&agentUrl=http://evil` 诱导点击，画布即连上攻击者 Agent 并把后续 Codex 工具调用、`revealAgentLocalFile`（`canvas-agent.ts:79`）的本地路径全部发给对方；token 一旦写入 localStorage 即长期生效 | 不信任 URL 中的 endpoint/token：仅允许 `http://127.0.0.1` / `localhost` 且端口在已知集合内；需要用户在 UI 上确认一次（"接受来自此链接的连接"）；`agentToken` 只接收一次性、用过即失效的值 |
| H16 | `apps/web-canvas/src/stores/use-agent-store.ts:159`（配合 `apps/web-canvas/src/services/api/canvas-agent.ts:46`、`:119`） | `localStorage.setItem('canvas-agent-token', token)` 明文持久化；且 `postState`/`fetchAgentJson` 把 token 拼进 **URL query**（`?token=`） | token 明文落盘（同源任意脚本/`new Function` 脚本可读）；query 形式会把 token 带进浏览器历史、`Referer`、本地代理/杀软日志 | token 改用 `Authorization: Bearer` 头；持久化改 `sessionStorage` 或不持久化（每次由 Agent 重新下发） |
| H17 | `apps/web-main/package.json:14`（`"next": "15.5.7"`） | 锁定的 Next.js 版本命中 **3 条 critical**，其中 `>=13.4.0 <15.5.24` 是「**Unauthenticated Remote Code Execution on windows-hosted servers**」，另两条是 Image Optimization API 的未授权 RCE（AVIF `<15.5.24`、SVG `<=15.5.27`） | 本项目在 Windows 上开发/部署（`extra.js:33` 还硬编码了 `D:\` 路径），当前版本**直接落在 Windows RCE 的受影响区间内**，未授权即可执行任意代码 | 升级到 `next@>=15.5.28`（或当前 15.5.x 最新），锁版本并加 Renovate/Dependabot；升级后复测 `next.config.mjs` 的 rewrites 行为 |
| H18 | `apps/api/package.json:1`、`apps/web-main/package.json:1`、`apps/web-canvas/package.json:1`、`package.json:1` | 四个 `package.json` 均带 **UTF-8 BOM**（`EF BB BF`），`JSON.parse` 直接报 `SyntaxError: Unexpected token '﻿'` | `corepack pnpm` 对所有命令报 `Invalid package.json in package.json` —— **dev/build/audit/test 全部不可用**，本报告的依赖审计是靠「去掉 BOM 后复制到临时目录」跑出来的 | 用 `Set-Content -Encoding utf8NoBOM`（或 `prettier`/`editorconfig` 配 `charset = utf-8`）重写四个文件；加 `.gitattributes` 与 CI 校验脚本 |

---

## 中

| # | 文件:行 | 问题 | 影响 | 修复建议 |
|---|---|---|---|---|
| M1 | `apps/api/src/pipeline.js:334-362`、`:351` | **已知问题复核**：`pipeline.js:337` 起已经是 `await tx(async (c) => {…})`，L338-341 的 `UPDATE generations` 与 L350 的 `INSERT credit_logs … 'refund'` **本来就在同一事务内** —— 任务书里"两条语句无事务包裹"的前提不成立。真正的缺陷是 **幂等闸门缺失**：L338-341 的 `UPDATE generations SET status='failed' … WHERE id=$1` 没有 `AND status='processing'`，重复调用就重复退款 | `failAndRefund` 有三条并发/重复触发路径：①`pipeline.js:435` runJob 的 catch；②`pipeline.js:459` tick 的 stuck 扫描（`status='running' AND started_at < now-5min`），若①已提交事务但 `pipeline.js:356` 的 `UPDATE jobs SET status='failed'` 尚未落库，tick 仍看到该 job 为 running → 二次退款；③`server.js:677-681` `FAIL_ALL=1` 时 `finishGeneration` 直接调用。**同一任务可退多次款** | 修法三步：① `UPDATE generations SET status='failed', error=$2 WHERE id=$1 **AND status='processing'**`，`rowCount === 0` 立即 return（这是真正的闸门，比索引更关键）；② 给 `credit_logs` 加部分唯一索引（见 M2 的 kind 更正）后 INSERT 用 `ON CONFLICT DO NOTHING`；③ 把 `pipeline.js:356` 的 jobs 更新挪进同一个 `tx()` |
| M2 | `apps/api/schema.sqlite.sql`（`credit_logs` 建表段，约 L200-215） | **计划修法的索引条件写错了**：代码里扣费的 `kind` 实际取值是 `'generate'`（`server.js:650`、`v1.js:645`）、`'optimize-prompt'`（`server.js:737`）、`'redeem'`（`server.js:1104`）、`'recharge'`（`server.js:1490`）、`'refund'`（`pipeline.js:351`）、`'admin'`（`admin.js`）、`'referral'` —— **根本不存在 `'charge'` 这个值**。计划里的 `ON credit_logs(ref_id, kind) WHERE kind IN ('charge','refund')` 不会覆盖任何一行扣费记录 | 索引建了等于没建：`generate` 行不受约束，「一任务一扣费」仍然可被破坏；上线后以为修好了、实际只挡了退款那一半 | 索引改为 `CREATE UNIQUE INDEX … ON credit_logs(ref_id, kind) WHERE kind IN ('generate','refund')`；同时给 `('redeem', ref_id)` 单独建唯一索引；pg 与 sqlite 两份 schema 都要加，并先写迁移脚本消除存量重复行 |
| M3 | `apps/api/src/server.js:449-459` | `PUT /api/user/profile` 的白名单含 `email`，改邮箱**不需要当前密码、不需要验证邮件**；值也不做格式校验，`avatar` 接受任意字符串 | 会话被盗后攻击者可把邮箱改成自己的 → 随后走「忘记密码」完成账号接管；`avatar` 若被前端直填 `href`/`src`，还是存储型 XSS 的落点 | 改邮箱单独端点 + 旧密码校验 + 新邮箱验证信 + 冷却期；`avatar` 只接受本域 `/avatars/` 前缀或 `https://` 白名单域 |
| M4 | `apps/api/src/server.js:955-957` | `catch (e) { err(res, 500, String(e?.message \|\| e)) }` —— 把内部错误原文回显给客户端 | 泄漏 SQL 语句、表名、文件路径、栈顶信息；同文件 `server.js:1630-1634` 的兜底错误中间件反而是脱敏的（统一 `FAIL.server`）→ 说明错误处理策略不统一 | 统一走 `err(res, 500, 'server_error')`，细节只进 `console.error` 与服务端日志；本文件内的所有 `String(e.message)` 都要改 |
| M5 | `apps/api/src/server.js:519-531` | `Math.min(Number(req.query.limit \|\| 20), 100)`、`Math.max(Number(req.query.page \|\| 1), 1)` —— 非数字入参得 `NaN`，`NaN` 被绑进 `LIMIT`/`OFFSET` 参数 | `?limit=abc` → 数据库报 `NaN` 非法参数 → 500；`?page=1e9` → 深分页全表扫描（DoS） | `const limit = Math.max(1, Math.min(Number(req.query.limit) \|\| 20, 100))`，并对 `Number.isFinite` 失败回落默认值；`page` 加上限（如 1000） |
| M6 | `apps/api/src/server.js:1092-1117` | `/api/redeem` 的 `used_count >= max_uses` 判断（L1098）在**事务外**；事务内只做 `used_count = used_count + 1`，没有 `WHERE used_count < max_uses` | 并发提交同一兑换码可超发：10 个请求同时读到 `used_count=0`，全部通过检查，全部成功兑换 | 事务内条件更新：`UPDATE redemption_codes SET used_count = used_count + 1 WHERE id=$1 AND used_count < max_uses RETURNING ...`，`rowCount === 0` 时回滚 |
| M7 | `apps/api/src/server.js:1385-1397` | `/api/explore` 公开列出**全站用户**的 `prompt` / `result_url`，判据只有 `WHERE g.result_url IS NOT NULL`，无隐私开关、无过期时间 | 用户以为私有生成的作品被动的对外公开（含提示词原文），属于隐私面设计缺陷 | 增加 `generations.is_public`（默认 0）+ 用户主动勾选；已有数据不默认发布 |
| M8 | `apps/api/src/server.js:1126-1144` | SSE `/api/events` 每条连接 `setInterval(15s)` 且**无连接数上限**（按 user 无上限、无背压） | 单用户可开成千上万条连接耗尽 fd / 定时器；`req.on('close')` 清理正确但没有准入控制 | 每 user 最多 1-2 条（Map 记录并踢掉旧的）；`res.on('close')` 时清 `clearInterval` |
| M9 | `apps/api/src/server.js:1265-1270` | `POST /api/prompts/:id/use` **未鉴权**、无限流，直接 `uses = uses + 1` | 可脚本刷榜，让指定提示词占据热门位（业务数据污染） | 加 `requireAuth` + `rateLimit(\`prompt-use:${userId}\`, 30, 60_000)`，或按 `(user_id, prompt_id)` 去重 |
| M10 | `apps/api/src/server.js:1616-1622` | `/uploads`、`/media-cache` 用 `express.static`，只设了 `X-Content-Type-Options: nosniff`，**没有 CSP、没有 Cross-Origin-Resource-Policy、没有 Content-Disposition** | 上传目录里若落入可解析的 HTML/SVG，在同源下直接被渲染（`nosniff` 只挡嗅探，不挡已知 MIME）；`extra.js:35-39` 的 MIME 表里 `json` 会被当作 `application/json` 内联返回 | 静态目录加 `Content-Security-Policy: default-src 'none'` + `Content-Disposition: attachment`（媒体除外）+ `Cross-Origin-Resource-Policy: cross-origin` 仅对媒体 |
| M11 | `apps/api/src/server.js:1627` | `app.get('/__diag/boom', async () => { throw new Error('intentional') })` —— 诊断路由留在生产代码里 | 可被用来验证错误处理是否回显内部信息（配合 M4 即可探测）；也是明显的调试残留 | 删除，或 `if (process.env.NODE_ENV !== 'production')` 包裹 |
| M12 | `apps/api/src/pipeline.js:489` | 启动时执行 `UPDATE jobs SET status='pending' WHERE status='running'` —— 把所有 running 重置为 pending | 多实例部署时，B 实例启动会把 **A 实例正在跑**的任务重置 → 同一 generation 被执行两次（重复调用上游 = 重复计费/重复退款） | 加实例 id：`UPDATE jobs SET status='pending' WHERE status='running' AND runner_id = $1`，或改用 `locked_until` 租约 |
| M13 | `apps/api/src/pipeline.js:431-432` | 重试分支只把 job 置回 `pending`，**不清 `started_at`**，且 `attempts` 用的是读到的旧值 `job.attempts + 1`（`pipeline.js:390`）再写回 | 下一次 stuck 扫描（`pipeline.js:459` 判据含 `started_at < now-5min`）会把刚置回 pending 的 job 误判为卡死 → 直接 failAndRefund，重试形同虚设 | 重试时 `SET started_at = NULL, attempts = attempts + 1, error = NULL`；用 DB 侧 `attempts = attempts + 1 RETURNING attempts` 取代读旧值 |
| M14 | `apps/api/src/extra.js:33` | `const FRONTEND_PUBLIC = process.env.FRONTEND_PUBLIC \|\| 'D:\\wangpai\\wangpaiai-replica\\public'` —— 硬编码作者本机的 Windows 绝对路径 | 部署到任何非该路径的机器上 `/api/image` 的回退分支直接失效；也泄漏了本机目录结构 | 改为可选环境变量，缺省时禁用该回退分支（返回 404 而非抛错） |
| M15 | `apps/api/src/extra.js:143-149`、`:193` | 路径校验用 `file.startsWith(root)` —— **前缀碰撞**：`root = …\var`，则 `…\var-evil\x` 也通过 | `normalize` + 去掉前导 `../` 后实际可利用性很低，但一旦哪天拼进 `..%2f` 以外的编码变体就成洞 | 统一改 `path.relative(root, file)` 后判断 `!rel.startsWith('..') && !path.isAbsolute(rel)` |
| M16 | `apps/api/src/db.js:93` | `.replace(/date_trunc\('day'\s*,\s*[^)]+\)::date/gi, 'substr(created_at,1,10)')` —— 方言改写把**列名硬编码成 `created_at`** | 任何对其它时间列做 `date_trunc` 的查询在 sqlite 下都会静默读到 `created_at` → 统计数字错但不报错 | 正则捕获列名：`/date_trunc\('day',\s*([\w.]+)\)::date/gi` → `substr($1,1,10)`；或按方言维护两份显式 SQL |
| M17 | `apps/api/src/team.js:118-120`、`:425-426`、`:537-538` | 改角色/审核入组时都是**两条独立 `q()`**：先 `UPDATE team_members` 再 `UPDATE users SET org_role`（或先 `INSERT team_members` 再 `UPDATE users`），**无事务** | 中途失败会导致 `team_members.role` 与 `users.org_role` 不一致 —— 权限判定（`team.js:37` 用 `req.org.role`，`team.js:77` 用 `org_role`）两处读不同来源，会出现"能进后台但看不到成员"或反之 | 两条语句包进 `tx()`；`users.org_role` 最好直接删掉，只保留 `team_members.role` 单一事实源 |
| M18 | `apps/api/src/team.js:167-169` | 移除成员只挡了 `target.role === 'owner'`，**不禁止 admin 移除其他 admin、也不禁止移除自己** | 组织内任一 admin 可把其它 admin 全部踢掉（横向权限互删），留下单点控制 | 加：`if (target.role === 'admin' && req.org.role !== 'owner') return 403`；`req.params.id === req.user.id` 时要求二次确认 |
| M19 | `apps/api/src/team.js:264-275`、`:323` | 邀请码 `maxUses` 直接取自 `req.body`，**无上限校验**（可传 `1e9`）；`SELECT * FROM team_invites WHERE code = $1 AND revoked_at IS NULL` 未按 `org_id` 限定，若 code 无全局唯一约束则可能命中别的组织 | 超长有效邀请码扩大爆破/外泄面；跨组织 code 碰撞会把用户塞进错误的组织 | `maxUses` clamp 到 `[1, 100]`；`code` 建全局唯一索引，校验语句加 `ORDER BY created_at` 并在结果 >1 时报错而非取首条 |
| M20 | `apps/api/src/v1.js:696` | `if (!g \|\| g.api_key_id !== req.apiKey.id) return 404` —— 详情按 **api_key_id** 而非 user_id 过滤（注释自承"复刻现网不一致行为"） | 不是跨用户 IDOR（无法读他人数据），但用户**轮换/吊销 Key 后永久失去自己历史任务的访问权**；按 user 与按 key 的统计口径也对不上 | 改为 `g.user_id !== req.apiKey.userId`，保留 `api_key_id` 仅作展示字段 |
| M21 | `apps/web-main/lib/store.ts:94`、`apps/web-main/app/api/auth/register/route.ts:32` | `password: 'wangpai-demo'` 与 `password: body.password \|\| ''` —— **明文口令**存在进程级 `globalThis.__wangpaiStore`，`Account` 类型的 `password` 字段还随对象扩散（`login/route.ts:31` 必须手工写 `password: undefined` 才能不外泄） | 任何一次 `console.log(account)`、错误序列化、或新加的返回字段都会把明文口令带出去；注册用户的真实口令同样明文驻留 | 该 stub 应当整体下线（见 M22）；若保留，只存 `sha256(salt+pw)` 且 `Account` 拆成 `PublicAccount`（无 password）与内部记录两个类型 |
| M22 | `apps/web-main/app/api/auth/login/route.ts:32-38` | 会话 Cookie 值写死为 `stub.${account.id}`（**无签名、无随机性、可预测**），且 `secure: false` | `store.ts:89` 的默认 id `cmq1wz9g40047ioyvv9nuuinv` 是硬编码的 → 该 Cookie 值可被任意人手工构造；`secure:false` 让 Cookie 在 HTTPS 站点也允许明文传输。**缓解事实**：`lib/server-data.ts:46-49` 的 `resolveSession` 是转发给后端 `/api/auth/session` 校验 JWT，`stub.*` 不是合法 JWT，所以默认配置下**伪造不成立**；但 `API_PROXY=0` 回退到本地桩时（`next.config.mjs:23-35`）鉴权判断就落到这套桩上 | 删除本地桩登录（统一走后端）；保留期至少改 `secure: process.env.NODE_ENV === 'production'`、`sameSite:'strict'`，并改用后端签发的 JWT |
| M23 | `apps/web-main/next.config.mjs:4` | `eslint: { ignoreDuringBuilds: true }` | 构建期不跑 lint，`react/no-danger`、`no-eval`、`react-hooks/exhaustive-deps` 等规则全部失效 —— 这也是为什么 `GenerateFlow.tsx:165` 的 `innerHTML` 拼接能一路合进来 | 改为 `false`，把既有告警批量修掉或写 `eslint-disable` 逐条留痕 |
| M24 | `apps/web-main/next.config.mjs`（全文件无 `headers()`） | 全站**没有任何安全响应头**：无 `Content-Security-Policy`、`X-Frame-Options`/`frame-ancestors`、`Referrer-Policy`、`Permissions-Policy`、`Strict-Transport-Security` | 点击劫持、Referer 泄漏（配合 H16 的 `?token=` 尤其危险）、第三方脚本无约束；`app/layout.tsx:74` 已用内联主题脚本，却没有 nonce/hash 机制 | 加 `async headers()` 一次性下发；CSP 从 `default-src 'self'; frame-ancestors 'none'` 起步，主题内联脚本改 nonce |
| M25 | `apps/web-canvas/src/stores/use-config-store.ts:435`（持久化路径 `src/lib/localforage-storage.ts:15-23`） | 渠道 `apiKey` 随配置整体持久化，`localforage` 不可用时**回退到 `localStorage`** | 渠道密钥明文长期驻留浏览器存储，任何同源脚本（含 H14 的 `new Function` 脚本、任何未来 XSS）可直接批量导出 | 密钥不落盘（仅内存 + 每次会话重新输入），或至少加密后存 `IndexedDB` 并在 UI 明示；禁止回退到 `localStorage` |
| M26 | `apps/api/src/server.js:579-600` | `/api/user/data-export` 一次性导出全量 `generations` / `credit_logs` / `redemptions`，含**未脱敏 email/phone**，仅 11 秒冷却 | 会话被盗后攻击者可直接拉走完整个人数据（比逐条翻更高效）；无审计日志、无二次认证 | 导出前要求重新验证密码；结果异步生成 + 邮件通知；写 `audit_logs` |

---

## 低 / 建议

| # | 文件:行 | 问题 | 影响 | 修复建议 |
|---|---|---|---|---|
| L1 | `apps/api/src/extra.js:63-73`、`apps/api/src/server.js:976-982`、`apps/api/src/v1-media.js`（SNIFF 常量）、`apps/api/src/v1.js`（同类魔数判断） | 同一份"文件魔数嗅探表"被**复制了 4 份**，且 `extra.js:67` 用 `/^.{4}ftyp/`、`server.js:980` 用 `/....ftyp/`（可在任意位置匹配） | 修一处漏三处；`server.js` 那版的弱校验让任意前缀垃圾 + `ftyp` 都能冒充 mp4 | 抽 `src/lib/sniff.js` 单一实现，统一锚定 `^` |
| L2 | `apps/api/src/extra.js:41-49`、`apps/api/src/v1.js`（`isForbiddenIp` 副本）、`apps/api/src/v1-media.js`（副本） | `isForbiddenIp` 被复制 3 份，且三份都**没有** IPv4-mapped IPv6 分支（`::ffff:127.0.0.1`） | 修一处漏三处 —— S6 的绕过正是靠这个缺口 | 抽 `src/lib/net-guard.js`，补 `::ffff:` 归一化后再走 IPv4 判定 |
| L3 | `apps/api/src/server.js:85-93` | `rateBuckets` 一个裸 `Map`，只在 `rateLimit()` 被调用时顺手删过期项，**永不整体清理** | 长期运行后按 `email`/`ip` 为 key 无限增长（内存泄漏），且可被用来放大（每次请求换不同 email 即可撑大 Map） | `setInterval(() => { for (const [k,v] of rateBuckets) if (v.resetAt < Date.now()) rateBuckets.delete(k) }, 60_000).unref()` |
| L4 | `apps/api/src/server.js:136-137` | `process.on('unhandledRejection'/'uncaughtException')` 只 `console.error` 而不退出 | Promise rejection 未被处理时进程会带着半损状态继续跑（尤其在 H1 事务错乱之后） | 记录后 `process.exitCode = 1` 并在 5s 内 `server.close()` 退出，交给进程管理器重启 |
| L5 | `apps/api/src/server.js:1642-1649` | 无 `SIGTERM`/`SIGINT` 处理，无 `server.close()`、无 sqlite WAL checkpoint | 发布重启时 SSE 连接硬断、事务可能停在 `BEGIN` 状态 | 加优雅关闭：停止接收新连接 → 等 in-flight → `PRAGMA wal_checkpoint(TRUNCATE)` → 退出 |
| L6 | `apps/api/src/server.js:1104` | 兑换码用 `charge(client, req.user.id, -rc.amount, ...)` **借负 delta 表示加钱** | `charge()` 语义是"扣"，负数是"加"，一个符号写错就是反向刷钱；可读性/可维护性差 | 拆成 `charge()` 与 `grant()` 两个函数，各自断言符号与 `rowCount` |
| L7 | `apps/api/src/server.js:1648-1649` | 启动日志打印 `dbFile` 绝对路径与 driver | 泄漏部署目录结构 | 只打印 driver 与 basename；路径信息走 debug 级 |
| L8 | `apps/api/src/admin.js:600` | 批量发码：`for` 循环里逐个 `await q(INSERT)`，**无事务** | 100 个码发到第 60 个失败 → 前 60 个已入库、接口报错，调用方无法判断该重试还是该作废 | 单条 `INSERT ... VALUES (...),(...)` 或整段包 `tx()` |
| L9 | `apps/web-main/lib/store.ts:120` | `makeId()` 用 `Math.random().toString(36)` 生成 id | 非密码学随机；若被用于 magic link / 邀请码则可用状态推断预测 | 敏感标识改 `crypto.randomUUID()` / `randomBytes(16)` |
| L10 | `apps/web-main/lib/store.ts:80-84` | `try { JSON.parse(fs.readFileSync(...)) } catch { /* ignore */ }` —— 读取 `data/session.json` 失败时**静默降级为空 store** | cwd 不对或文件缺失时，登录/注册静默变形而不报错，排查困难 | 至少 `console.warn` 一次；生产环境该文件缺失应当显式失败 |
| L11 | `apps/api/src/db.js:73-88`、`apps/api/src/server.js:544-553` | `= ANY($1)` 展开成 `IN (?,?,…)`，**数组长度无上限**（`ids` 直接来自 body） | 超过 SQLite 变量上限时报错 500；也是构造大 SQL 的成本放大点 | 入口处 `if (ids.length > 200) return err(res, 400, ...)` |
| L12 | `apps/web-main/components/pages/PricingInteractive.tsx:232`、`:247` | `row.innerHTML = \`…¥${o.price}…${o.coins}…${methodLabel(o.method)}…\`` —— 用模板串拼 DOM，数据来自 `/api/payments/orders` | 当前该接口返回的都是服务端生成的数字/枚举，实际风险低；但一旦 `method`/备注字段回显用户输入即成存储型 XSS | 改 `React.createElement`/JSX 渲染（数据已在 state 里），或对每个插值做 `textContent` 赋值 |
| L13 | `apps/web-main/components/pages/GenerateFlow.tsx:165`、`:183`、`:193` | `badge.innerHTML = \`<span>${text}</span>…\``、`<button>` 等 3 处动态 `innerHTML` | 同上：`text` 目前是内部常量，属"等着被污染的写法" | 同上，改 JSX |
| L14 | `apps/api/src/v1.js:749`（`PLAYGROUND_HTML` 内的示例脚本） | 文档页示例把 `$('key').value.trim()` 拼进 `Authorization` 头，且 `v1.js:706-710` 以 `text/html` + `Content-Disposition: attachment` 下发 | 因是 `attachment` 下载而非内联渲染，当前无 XSS；但示例代码本身是"请把用户输入直接拼进头"的坏示范 | 示例改为 `encodeURIComponent`/模板并加注释说明该值不可信 |

---

## 依赖漏洞

> 说明：四个 `package.json` 都带 BOM，`corepack pnpm` 所有命令直接失败（见 H18）。审计是把 `package.json`（去 BOM）+ 各自的 `pnpm-lock.yaml` 复制到临时目录后跑 `corepack pnpm audit --json` 得到的。

| 包 | critical | high | moderate | low | 依赖总数 | 结论 |
|---|---|---|---|---|---|---|
| `apps/api` | 0 | 0 | 0 | 0 | 99 | **干净** |
| `apps/web-main` | **3** | **19** | 17 | 2 | — | **不可上线** |
| `apps/web-canvas` | 0 | 3 | 6 | 2 | — | 中高优先修 |

**`apps/web-main` 的 3 条 critical（全部来自 `next@15.5.7`）**：

1. `>=13.4.0 <15.5.24` —— **Unauthenticated RCE on windows-hosted servers**
2. `>=10.0.0 <15.5.24` —— Unauthenticated RCE in Image Optimization API（AVIF）
3. `>=10.0.0 <=15.5.27` —— Unauthenticated RCE in Image Optimization API（SVG）

→ 统一升级到 `next@>=15.5.28` 即可覆盖三条。第 1 条与本项目"在 Windows 上开发部署"的事实直接冲突，优先级最高。

**`apps/web-main` 的 19 条 high**，与本项目实际相关的四组：
- **Middleware/Proxy 绕过**（`>=15.2.0 <15.5.18`、`>=15.4.0 <15.5.16`、`>=12.2.0 <15.5.16`、`>=13.4.13 <15.5.16`）：本项目没有 `middleware.ts`，但 `next.config.mjs:12-43` 的 rewrites 承担同样的路由改写职责 —— 升级后必须重测 `/api/:path*` 的代理是否仍按预期排除 `/api/v1/docs`。
- **rewrites SSRF**（`>=12.0.0 <15.5.21`，"attacker-controlled destination hostname"）：与 `next.config.mjs:32` 的 rewrite 直接同类。
- **Server Actions DoS / RSC 反序列化 DoS**（多条 `>=13.0.0 <15.5.21`）：当前未用 Server Actions，升级后若启用需重新评估。
- **sharp/libvips**（`<0.35.0`、`<0.35.4`、`<0.35.5`）：`package.json:25-29` 显式把 `sharp` 放进 `ignoredBuiltDependencies`，实际是否加载取决于 `next/image` 用法；升级 Next 时会一并拉高。
- 另有 `postcss <=8.5.17`（sourceMappingURL 路径穿越读任意 `.map`）1 条 high，随 Next 升版解决。

**`apps/web-canvas` 的 3 条 high**（均为传递依赖）：
- `zod <4.6.6`（超大受限集合校验内存耗尽）
- `body-parser >=2.0.0 <2.4.0`（压缩体尾部字节 DoS）
- `undici >=7.18.0 <7.30.1`（多余 content-encoding 未处理错误 DoS）

来源是 `package.json:20` 的 `shadcn@^4.7.0` 与 `@ant-design/pro-components@3.0.0-beta.3`。建议把 `shadcn`（CLI 工具）从 `dependencies` 移到 `devDependencies`，`pro-components` 的 beta 版替换为稳定版；并用 `pnpm.overrides` 抬 `zod`/`undici`/`body-parser`。moderate 里 `prismjs <1.30.0`（DOM Clobbering）与 `ip-address <=10.7.3`（单长串 O(n²) 卡死）也顺手 override。

---

## 结论

**总量**：严重 7 条、高 18 条、中 26 条、低 14 条。

**必须先修的 3 件事（按性价比排序）**

1. **`apps/api/src/server.js:27` + `:28`（S1/S2）**：一个硬编码 JWT 兜底密钥 + 一个明文数据库口令。前者让全站鉴权形同虚设，后者已经进了 git 历史。**动作：轮换数据库口令 → 从 git 历史清除 → 两个常量都改成"缺环境变量就退出"**。10 分钟能改完，风险敞口最大。
2. **`apps/api/src/server.js:1457-1497`（S3/S4）**：充值金额与"已支付"状态全部由客户端决定。这不是加固问题，是**账目对不上**的问题。**动作：删掉自助 pay 端点，只接受服务端价目表 + 渠道回调验签；保留期先用 `WHERE status='pending'` 的 `rowCount` 做幂等闸门（同文件 `:1499-1506` 的 cancel 就是正确写法）**。
3. **`apps/api/src/extra.js:119-141` + `:171-198`（S6/H13）**：未鉴权的读穿型 SSRF，靠 `redirect:'follow'` 与 `::ffff:127.0.0.1` 就能绕过现有全部过滤。**动作：`redirect:'manual'` 逐跳复检 + 修 `isForbiddenIp` 的 v4-mapped 分支 + 给 `/api/image/*` 加 `requireAuth`**。

**关于已知问题（退款并发）**：`pipeline.js:337` 已有事务，任务书里"无事务"的前提需要更正（M1）。真正要补的是 `UPDATE generations … AND status='processing'` 的幂等闸门；而计划里的唯一索引 `WHERE kind IN ('charge','refund')` **会失效**，因为代码中不存在 `'charge'` 这个 kind（实际是 `'generate'`），必须改成 `('generate','refund')`（M2）。先改索引再改代码，否则会误以为已修好。

**部署前还需要单独确认的三项**（本次静态审查无法定论）：`apps/api` 的 `AUTH_SECRET`/`DATABASE_URL`/`DEV_LOGIN`/`SKIP_CAPTCHA` 四个环境变量在生产环境的实际取值；`apps/web-canvas` 的模型插件脚本是否对所有用户开放（决定 H14 的暴露面）；`apps/web-main` 是否长期以 `API_PROXY=0` 运行（决定 M22 的桩鉴权是否会真正生效）。
