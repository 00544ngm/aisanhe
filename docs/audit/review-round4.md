# 第四轮独立审核

> **审核基线**：`3f93583`（审核开始时的 main，`git status` clean）。
> **审核期间仓库在持续变化**：HEAD 从 `3f93583` 一路推进到 `83ced05`（审核窗口内至少 5 个新提交），
> 且在我取证过程中出现过 `M apps/api/test/api.test.mjs`、`M apps/api/test/run.mjs`、
> 以及一次 `eslint` 报 `'createHash' is not defined`（no-undef ×2，随后自行消失）——**那是在改文件的半成品态，不是产品缺陷**。
> 因此：**代码级结论一律以 `3f93583` 为准**；标注「当前 HEAD」的条目单独写明。
> 我没有读 `docs/audit/` 下任何历史审核报告，也没有把 commit message 当证据；下面每条都是我自己跑出来或亲手读到的。

---

## 总分：67 / 100

安全与数据层的**历史硬伤基本都已真修**（后门、密钥、上传、退款幂等、magic-link 落库都有可复现证据），
但存在两个必须在上线前解决的实质问题：**生产库 41 张表零外键而质量门仍报「全部正常」**，
以及**主扣费链路 `/api/generate` 的事务写法在并发下必然互相踩踏**。分数卡在 67 不是文档或风格问题，是这两条。

---

## 分维度得分

| 维度 | 得分 | 满分 | 主要依据 |
|---|---|---|---|
| 构建与启动 | 12 | 15 | `verify` 在 `3f93583` 全绿（typecheck 2 app + eslint 0 问题 + 78 个测试）；`apps/web-canvas/dist` 分包后最大 chunk 916KB、`apps/web-main/.next-build/BUILD_ID` 存在，说明生产构建真跑过。扣分：CI 无 `build` 步骤；`apps/api` 无 typecheck（README 却说「三个 app 的 tsc」） |
| 测试 | 12 | 15 | 78 例全过（api 35 / web-main 28 / canvas 15），api 测试自举临时实例+临时 SQLite+自动清理，`smoke` 在安全默认下 **exit 0 / PASS=14 FAIL=0 SKIP=1**。扣分：主扣费链路的**并发路径零用例**（缺陷就是这样漏掉的）；web-main 只测纯逻辑，28 个 route.ts 与全部 React 组件零渲染测试 |
| 安全 | 13 | 20 | DEV_LOGIN 三重门实测 404、无硬编码密钥、上传流式限流+魔数嗅探、SSRF 双层且每跳重校验、API key 只存哈希、CSRF 实测 403、cookie `httpOnly/secure/SameSite=Lax`、JWT 校验 issuer/audience+tokenVersion。扣分：`SKIP_CAPTCHA` 无 NODE_ENV 守卫且文档谎称「仅回环生效」、`TURNSTILE_SECRET` 未文档化导致默认配置无法注册、限流是进程内内存态、无任何安全响应头（无 CSP/HSTS/X-Frame-Options）、日志无条件写邮箱 |
| 数据层 | 4 | 10 | 双 schema 27 处外键一致、`PRAGMA foreign_keys=ON` 带硬失败、WAL、ANY→IN 方言层、布尔列白名单、迁移有版本+回滚。扣分致命：**实库 `apps/var/wangpai.db` 41 张表、外键 0 处**；`health.ps1` 对同一状态输出「全部正常」exit 0；`db.js` 的 `pool.connect()` 桩绕过事务串行队列 |
| 架构整洁 | 6 | 10 | 后端 server.js 1786→604 行，routes/ 8 个域 + lib/，耦合门扫描 1904 文件零越界，新增 crossref 前端↔后端路由核对。扣分：前端仍是巨石（`CanvasEditor.tsx` **3969 行**、canvas `project.tsx` **3472 行**）；915 行 route.ts 默认被 rewrite 遮蔽 |
| 运行时质量 | 10 | 15 | async 路由抛错实测返回 500 且进程存活、404/401 语义正确、上传 413/415 正确、任务领取与退款幂等、卡死任务回收、启动复归崩溃遗留任务、日志轮转。扣分：`/api/generate` 手工事务并发互踩；`optimize-prompt` 收 2 积分却返回硬编码模板串；avatar 存成 `.jpg` 却回 `image/jpeg` 而字节是 PNG |
| 文档与合规 | 6 | 10 | README 诚实声明「没有 dotenv」；`.env.example` 逐项标 `[生效]/[P1]/[文档]`；NOTICE 5 节且 `apps/web-canvas/LICENSE` 为完整 MIT 正文；LICENSE 与 README 口径一致；代码里大量解释「为什么」的注释。扣分：README 现在指向 `docs/audit/{conformance-report,security-review,test-report}.md` 三个**已不存在的文件**（被移动到 `archive/round1/`）；`.env.example` 只列 24 个变量而代码实际读 39 个，漏掉 3 个安全相关变量 |
| 可运维性 | 4 | 5 | `up.ps1` 按 services.json 依赖序拉起并回填真实监听 PID（修掉了 cmd 包装层假 PID）；`health.ps1` 实测输出正确、25s 超时+重试、health≥400 计失败；`down.ps1`/`smoke` 齐备。扣分：外键健康检查只是「打印」不改退出码；无库备份/恢复脚本；进程无守护 |

---

## 扣分明细（按影响排序）

### P0（必须修，否则不可上线）

#### 1. 生产库 41 张表零外键，而「健康检查」输出「全部正常」

- **证据**
  - 把 `apps/var/wangpai.db`（含 `-wal`/`-shm`）三件套复制到 `%TEMP%` 后只读打开，逐表 `PRAGMA foreign_key_list`：
    ```
    表数量: 41
    外键总数: 0
    有外键的表: (空)
    integrity_check: {"integrity_check":"ok"}
    行数 users: 12 | projects: 27 | generations: 2 | payment_orders: 8 | api_keys: 5
    ```
  - 同一时间 `node scripts/check-fk.mjs` 说：「PG 版 27 处 / SQLite 版 27 处 / ✓ 两份 schema 外键声明完全一致」——
    **它比的是两份 schema 文本，不是实库**。
  - `scripts/health.ps1` 实跑输出（原样）：
    ```
    === 存量库检查 D:\wangpai\image-project\apps\var\wangpai.db ===
      表数 41
      已声明外键列 0 处
      ℹ 该库建于外键声明之前（SQLite 不支持后加外键），刷新 schema 才能带上约束
      fk_check 通过（无违规）
      ✓ 未发现孤儿引用
    全部正常
    HEALTH EXIT = 0
    ```
  - 代码层：`scripts/check-fk.mjs:137` `process.exit(bad ? 1 : 0);`，而 `0 处已声明外键` 不参与 `bad` 的判定（:98 只打印计数）。
- **影响**：这 41 张表在运行时没有任何引用完整性。删除用户不会级联、`generations.user_id` 可以指向不存在的用户；
  `db.js:62-66` 那段「PRAGMA foreign_keys 仍为 0 就拒绝启动」的硬失败**永远不会触发**，因为它检查的是开关，不是「有没有声明」。
  更糟的是三个门（`check-fk.mjs`、`health.ps1`、CI）对这个状态一致报绿，等于把最该拦住的东西拦不住。
- **修法**：写一条真正的重建型迁移 `2026xxxx_01_rebuild_with_fk`：`PRAGMA foreign_keys=OFF` → 建 `*_new`（带完整 FK）
  → `INSERT INTO new SELECT ...` → `DROP` 旧表 → `RENAME` → `PRAGMA foreign_key_check` → 记版本；失败整条回滚。
  同时把 `check-fk.mjs` 的 `--db` 分支改硬：`declared === 0` 且表数 > 5 → `exit 1`，并在 `health.ps1` 里如实计失败。

#### 2. `/api/generate` 的事务写法在并发下必然互踩（`pool.connect()` 绕过串行队列）

- **证据**（`%TEMP%\wp-probe\probe1.mjs`，直接 import `apps/api/src/db.js` + `initSchema('apps/api/schema.sqlite.sql')`）
  ```
  [probe] schema initialized, driver = sqlite
  [A] 期间调用 db.tx() => THROW: cannot start a transaction within a transaction
  [B] 3 个并发 pool.connect()+BEGIN 的结果:
       {"tag":"req1","ok":false,"error":"cannot commit - no transaction is active"}
       {"tag":"req2","ok":false,"error":"cannot start a transaction within a transaction"}
       {"tag":"req3","ok":false,"error":"cannot start a transaction within a transaction"}
  [C] 3 个并发 db.tx() 的结果:
       {"tag":"tx1","ok":true} {"tag":"tx2","ok":true} {"tag":"tx3","ok":true}
  ```
  - 根因：`apps/api/src/db.js:200-212` 在 sqlite 下把 `pool.connect()` 实现成 `{ query, release: () => {} }`，
    **完全不进入 `db.js:160-198` 的 `sqliteTxChain` 串行队列**；而 `db.js:196` 自己的注释就写着「并发叠 BEGIN 会抛
    "cannot start a transaction within a transaction"，且先 COMMIT 会把后一个事务一起提交」。
  - 使用方：`apps/api/src/routes/generate.js:98-130`（扣费 + 建 generation + 入队）与
    `apps/api/src/routes/generate.js:184-211`（`optimize-prompt` 扣 2 积分）都是 `pool.connect()` + 手写 `BEGIN/COMMIT`。
  - 默认驱动就是 sqlite（`db.js:21` `process.env.DB_DRIVER || 'sqlite'`），即默认部署中招。
- **影响**：两个用户同时提交 → 至少一个 500；`req1` 的 `cannot commit - no transaction is active` 说明
  **A 请求的 COMMIT 把 B 请求尚未完成的写入一并提交了**——失败/退款逻辑对不上的账会直接落库。
- **修法**：把两处改成 `db.tx(async (c) => { ... })`（`db.tx` 已实现 pg/sqlite 双分支且 sqlite 走串行队列）；
  或让 `pool.connect()` 返回的 `query` 也经过 `sqliteTxChain`。之后补一条并发用例：`Promise.all` 发 5 个
  `/api/generate`，断言「无 500、余额恰好扣 5 次」。这一条同时补上测试维度最关键的空白。

### P1

#### 3. `SKIP_CAPTCHA` 没有生产环境守卫，而文档声称「仅回环地址生效」

- **证据**：`apps/api/src/routes/auth.js:23` `if (process.env.SKIP_CAPTCHA === '1') return true;` —— 无 `NODE_ENV` 判断、无回环判断。
  对比 `apps/api/src/server.js:225-226` `DEV_ENDPOINTS_ENABLED = DEV_LOGIN === '1' && NODE_ENV !== 'production'` + `isLoopbackRequest`（`server.js:220`）。
  `.env.example:78` 却写「SKIP_CAPTCHA=1 跳过人机验证（**仅回环地址生效**）」——**这句是假的**。
- **影响**：生产环境误继承一个 `SKIP_CAPTCHA=1`（容器环境变量、CI 变量外溢、运维照抄本地配置）即全站验证码失效，
  批量注册/撞库的第一道闸直接没有。DEV_LOGIN 做了三重门，说明作者知道该怎么做，这一处漏了。
- **修法**：`auth.js:23` 改成与 DEV_LOGIN 同构的三重门（`NODE_ENV !== 'production' && isLoopbackRequest(req)`），
  并把 `.env.example:78` 的括注改成与代码一致；两者不一致时以代码为准。

#### 4. `TURNSTILE_SECRET` 完全未文档化 —— 照仓库配置部署，没人能注册

- **证据**：`%TEMP%\wp-probe\probe3.mjs` 不设 `SKIP_CAPTCHA` 时：
  ```
  [register 无 captcha] 400 {"error":"人机验证失败，请重试"}
  ```
  `auth.js:25-31` 用 `process.env.TURNSTILE_SECRET || ''` 去请求 Cloudflare siteverify，空 secret 必然 `success:false`。
  而 `.env.example` 全文（88 行）**没有 `TURNSTILE_SECRET` 这一项**；代码共读 39 个环境变量，文档只列 24 个，
  漏掉的里面还包括 `PUBLIC_ORIGINS`（`server.js:269-292` CORS/CSRF 白名单）与 `WEBHOOK_ALLOW_LOCAL`（`webhook.js:16`、`v1.js:529`，允许 webhook 打 127.0.0.1）。
- **影响**：新部署者按文档配完，注册接口恒定 400；他唯一的出路是打开 `SKIP_CAPTCHA=1`（见 P1-3），
  于是把安全闸永久关掉。两个缺陷会互相放大。
- **修法**：`.env.example` 补 `TURNSTILE_SECRET` / `TURNSTILE_SITE_KEY` / `PUBLIC_ORIGINS` / `WEBHOOK_ALLOW_LOCAL` / `MAIL_PROVIDER_URL` / `INITIAL_CREDITS` / `OPTIMIZE_MODEL` / `FFMPEG_PATH` / `API_PROXY` / `API_BACKEND` 并标 `[生效]`；
  再写个 `scripts/check-env.mjs`：扫源码里的 `process.env.X` 与 `.env.example` 做双向差集，纳入 `verify`。

#### 5. 限流是进程内内存态，多实例部署等于没有

- **证据**：`apps/api/src/server.js:112` `const rateBuckets = new Map();`、`server.js:115` `function rateLimit(bucket, key, max, windowMs)`；
  登录 `10 次/邮箱 + 30 次/IP`（`auth.js:100-128`）、注册 `3 次/邮箱 + 10 次/IP`（`auth.js:131-171`）
  全部命中这个进程内 Map；`v1.js:47-48` 的 `buckets`/`rateLimited` 是另一份同样形态的内存 Map。
- **影响**：单机单进程（当前 `services.json` 的模型）是有效的；一旦按常规做法起 2 个 api 实例或做滚动重启，
  攻击者拿到的额度直接翻倍/清零重来。这不是「将来才要修」的问题，因为它同时意味着**重启即绕过**。
- **修法**：把 `rateLimit` 抽成接口，默认内存实现保留，pg 驱动下改用 `rate_limits(key, window_start, hits)` 表做一次
  `INSERT ... ON CONFLICT DO UPDATE` 计数；或者至少在 `services.json`/README 里显式声明「必须单实例」。

#### 6. 前端两个巨石文件，比被拆掉的 server.js 还大

- **证据**（`Get-ChildItem` 统计源文件行数）：
  ```
  3969  apps\web-main\components\pages\CanvasEditor.tsx
  3472  apps\web-canvas\src\pages\canvas\project.tsx
  1652  apps\web-main\components\pages\ApiDocsV1Content.tsx
  1603  apps\web-canvas\src\components\agent\local-agent-panel.tsx
  ```
- **影响**：后端用 6 个提交把 1973 行的 server.js 拆到 604 行，前端却有单个 3969 行的组件；
  这类文件无法被单元测试覆盖（所以 web-main 的 28 个用例只能测 `lib/api-v1*.ts`），也解释了「0 渲染测试」。
- **修法**：按「状态 / 交互 / 渲染」三段拆 `CanvasEditor.tsx`：把画布事件与历史栈抽成 `useCanvasHistory`、
  `useCanvasShortcuts` 两个 hook（可纯逻辑单测），把工具条/属性面板/右键菜单拆成独立组件；
  先做到单文件 ≤ 800 行，再补 5 个 hook 级用例。这一条是「测试维度上不去」的真正卡点。

#### 7. `optimize-prompt` 收 2 积分，返回的是硬编码模板串

- **证据**：`apps/api/src/routes/generate.js:184-211` 在 `pool.connect()` 事务里扣 `OPTIMIZE_COST = 2` 之后，
  所谓「优化」是拼一段固定英文 `, centered composition, soft natural light, clean minimal background, refined product photography`。
- **影响**：这是**计费名不副实**——用户付费换到的不是模型调用。同类产品里这属于会被投诉/退款的那类问题；
  且它与 P0-2 共用同一段危险的事务写法。
- **修法**：要么接真模型（`OPTIMIZE_MODEL` 环境变量已经在读，说明设计上留了口子），要么不扣费并把接口标注为「本地规则改写」。

### P2

#### 8. 没有任何安全响应头
- **证据**：全仓 grep `helmet|Content-Security-Policy|Strict-Transport|X-Frame-Options|X-XSS` → **零命中**；
  只有静态目录设了 `X-Content-Type-Options: nosniff`（`server.js:555`、`server.js:558`）。
- **影响**：无 HSTS（生产 https 下可被降级）、无 CSP、无 frame-ancestors（点击劫持）。Next 侧默认也不设。
- **修法**：api 加一个 6 行的中间件设 HSTS/CSP/`X-Frame-Options: DENY`/`Referrer-Policy`；web-main 用 `headers()` 做同样的事。

#### 9. 日志无条件写邮箱（PII）
- **证据**：`apps/api/src/routes/auth.js:62` `log.info('mail.sent', { to, subject })`；`auth.js:116` `log.warn('auth.login.failed', { email: emailKey, ip: ipKey })`。
  `apps/api/src/log.js` 里没有任何 redact 逻辑（grep `redact|mask` 零命中）。
- **影响**：jsonl 日志里长期留存用户邮箱 + IP，属于可直接被外部拿去做画像/撞库的资产。
- **修法**：`log.js` 加 `REDACT_KEYS = ['to','email','password','token','authorization','cookie']`，序列化前把值换成
  `sha256(v).slice(0,8)`；需要排查时靠哈希对齐，不落明文。

#### 10. avatar 上传把 PNG 字节存成 `.jpg`
- **证据**：`apps/api/src/routes/storage.js:92` `const ext = purpose === 'avatar' ? 'jpg' : hit.ext;`
  —— 嗅探（`:85-90`）已经判定是 png，扩展名却被强制改成 jpg，随后按 `image/jpeg` 回包。
- **影响**：MIME 与实际字节不符；某些严格校验的客户端/CDN 会拒收；也污染了「内容寻址去重」的语义。
- **修法**：删掉那个三元表达式，一律用 `hit.ext`；如确实需要统一头像格式，就在落盘前真转码。

#### 11. 28 个 `route.ts`（915 行）默认不可达，且是一套独立的内存实现
- **证据**：`apps/web-main/next.config.mjs` 的 `rewrites().beforeFiles` 里
  `{ source: '/api/:path((?!v1/docs$).*)', destination: '${API_BACKEND}/api/:path*' }` 默认生效；
  文件自述「因此本地 app/api/* 的桩不再被命中。设 API_PROXY=0 即可回退到本地桩」。
  `apps/web-main/app/api/**/route.ts` 共 28 个、合计 915 行，实现是 `lib/api-v1-server.ts` 的内存版（`state()`，无 DB、无网络）。
- **影响**：同一套 v1 契约有两份实现（Express 真实现 + Next 内存 mock），任何一侧改契约另一侧不会红。
  若线上误设 `API_PROXY=0`，`/api/v1` 会由内存 mock 接管 —— 没有真计费、没有真鉴权落库。
- **修法**：把 28 个 route.ts + `lib/api-v1-server.ts` 标 `@deprecated` 并挪进 `apps/web-main/stubs/`（不进 build），
  或直接删掉、把 `API_PROXY=0` 这条退路改为「打到本地 3200」。

#### 12. CI 不跑 `build`
- **证据**：`.github/workflows/ci.yml` 步骤为 checkout → corepack enable → setup-node(22, cache pnpm) →
  `install --frozen-lockfile` → typecheck → `eslint .` → api/web-main/web-canvas 三套测试 → `check-coupling.ps1` → `check-fk.mjs`；**无 `pnpm -r build`**。
- **影响**：`next build` 特有的失败（服务端/客户端边界、dynamic import、`distDir` 切换）在 CI 里永远看不见，
  只有人本地跑才发现。
- **修法**：加一步 `NEXT_BUILD=1 corepack pnpm -r build`（`next.config.mjs` 已经把 build 输出指向 `.next-build`，不会污染 dev 的 `.next`）。

#### 13. 文档漂移三处
- `README.md:145-147` 链接到 `./docs/audit/conformance-report.md`、`security-review.md`、`test-report.md`
  —— 当前 `Test-Path` 全部 **False**（三个文件已随 `fb17f53` 移入 `docs/audit/archive/round1/`）。
  这是审核窗口内**新引入的回归**。
- `README.md:73` 写「三个 app 的 `tsc --noEmit`」，但 `apps/api/package.json` 没有 `typecheck` 脚本，
  根脚本是 `pnpm -r --if-present run typecheck`（`--if-present` 会静默跳过 api）。
- `README.md:89` 写「临时 SQLite、随机端口 3299」——3299 是写死的常量，不是随机端口。

#### 14. 错误处理与健康检查的重复
- `scripts/health.ps1` 在同一个脚本里内联调用 `check-coupling.ps1` 与 `check-fk.mjs`，等于第三份重复的口径；
  同一段逻辑改一处要改三处。且 `=== 外键一致性 ===` 这个标题会被打印两次（`health.ps1:73` 与 `check-fk.mjs` 各打一次）。
- **修法**：`health.ps1` 只做进程/端口/health，把质量门留给 `npm run verify`；`check-fk.mjs` 去掉重复标题。

---

## 上轮遗留项的复核结果

| # | 历史问题 | 结论 | 我的证据 |
|---|---|---|---|
| 1 | 退款/扣款幂等 | **已修** | `apps/api/src/pipeline.js:335-370`：`UPDATE generations SET status='failed' ... WHERE id=$1 AND status NOT IN ('failed','cancelled','done')`，`if (!upd.rowCount) return;` 后再退款，退款与 `credit_logs` 同事务。`payments.js:74-110` 的「重复支付」用同样手法（`WHERE status='pending'` + `rowCount` 判断）。实测用例「支付 → 重复支付拦截」在 35 例里通过 |
| 2 | `DEV_LOGIN` / `SKIP_CAPTCHA` 后门 | **部分修** | DEV_LOGIN 已闭合：`server.js:225-226` 要求 `DEV_LOGIN==='1' && NODE_ENV!=='production'`，`server.js:421` 才挂载路由。探针实测未设变量时 `/api/dev/users` `/api/dev/login` 均 **404**。但 `SKIP_CAPTCHA`（`auth.js:23`）**没有**生产/回环守卫，见 P1-3 |
| 3 | 硬编码密钥与明文数据库口令 | **已修** | `server.js:41` 生产缺 `AUTH_SECRET` 直接抛错；`db.js:74` pg 缺 `DATABASE_URL` 抛出「源码不再内置明文连接串」。全仓 grep 无硬编码连接串 |
| 4 | 上传无大小上限 | **已修** | `storage.js:40-44` 先按 `content-length` 预判 413；`:57-69` **流式**累加，超限即 `ws.destroy()`；`:85-96` 魔数嗅探（png/jpg/webp/gif/mp4），SVG 天然被拒；实测用例「伪装 PNG 文本 → 415」「空请求 → 400」通过 |
| 5 | `server.js` 单文件过大 | **已修** | 现在 604 行（read 工具权威计数），路由落到 `routes/`（auth 294 / payments 214 / storage 124 / generate 214 / …）+ `lib/`。**但前端出现同等规模的新巨石**（3969 行，见 P1-6） |
| 6 | smoke 在安全默认配置下恒红 | **已修** | 我起临时实例（不设 DEV_LOGIN、不设 SKIP_CAPTCHA，PORT=3297）后实跑 `scripts\test-smoke.ps1 -ApiBase http://127.0.0.1:3297 -SkipWeb -NoPerf`：`PASS=14  FAIL=0  SKIP=1`，`SMOKE EXIT = 0`。脚本显式把「captcha 闸生效导致的 400」和「DEV_LOGIN 关闭导致的 404」判为 SKIP（`test-smoke.ps1:377-384`、`:299` 的 `ExpectAny`） |
| 7 | 28 个 `route.ts` 被 rewrite 遮蔽 | **未修（转为「已文档化+已加纯逻辑用例」）** | `next.config.mjs` 的 `beforeFiles` 仍是 `source: '/api/:path((?!v1/docs$).*)'`；28 个 route.ts（915 行）默认不可达。变化是它现在被注释显式承认（「设 API_PROXY=0 即可回退到本地桩」），且 `apps/web-main/lib/__tests__/api-v1.test.ts` 28 例覆盖了其背后的纯逻辑。见 P2-11 |
| 8 | magic-link/send 不落库 | **已修** | `auth.js:220-223` `INSERT INTO magic_links(token,user_id,expires_at)`，发信失败则 `DELETE`；`:235-247` consume 校验 `used_at IS NULL AND expires_at > now()` 并写 `used_at`。实测库里 `magic_links` 表存在（列 `token,user_id,expires_at,used_at,created_at`） |
| 9 | 存量库没有外键 | **未修（新库已修，老库 0 处）** | 见 P0-1：实库 41 表 / 外键 0 处；`schema.sqlite.sql` 声明 27 处；`migrate.mjs` 只有 `ALTER TABLE ADD COLUMN` 能力，无法给存量库补外键 |

---

## 不该扣分的设计取舍

- **`db.js` 用 130 行手写 SQL 方言层（`ANY`→`IN`、`now()`、`FILTER`、`date_trunc`）而不是引入 ORM/Kysely**：
  这个项目要同时跑 sqlite 与 pg 又不想背 ORM，代价可控；而且它把「哪些 PG 语法不支持」写在注释里，比隐式失败好。
- **布尔列用「白名单 + 从 `schema.sql` 解析补齐」**（`db.js:31-47`）：看起来 hack，但它精准解决了「新增 BOOLEAN 列被静默漏掉」这个真问题。
- **JWT 不 pin `algorithms`**：`jsonwebtoken` v9 下 secret 类型已限定 HS 系列，`issuer`/`audience` 都校了，风险可忽略。
- **`secure` 由 `x-forwarded-proto` 推导而非硬编码 true**（`server.js:384-392`）：注释里点名了硬编码会让本地 http 登录后所有鉴权接口返回未登录，这是踩过坑换来的正确写法。
- **`.env.example` 里显式写「本项目没有 dotenv，`.env` 不会被自动读取」**：比做成「看起来能配其实不生效」诚实得多。
- **`services.json` 作为端口/依赖序唯一来源，却刻意不写 `DEV_LOGIN`**：并在文件里写出理由（写进去等于「照脚本起服务，任何能连到 3200 的人都是管理员」）。这个取舍是对的。
- **web-canvas 手工分包（vendor-react / vendor-antd / vendor-editor / vendor-rich / vendor-misc）**：产物印证了最大 chunk 916KB，不是嘴上说的。
- **28 个 route.ts 保留而不是删掉**：如果团队真的要用 `API_PROXY=0` 做离线预览，保留 mock 是合理产品决策 ——
  只是它该从 build 里移出去（P2-11 的反而是「放哪儿」的问题，不是「该不该有」）。
- **`/api/generate` 用 `Idempotency-Key` 回放而不是「事务+唯一索引」**：在单机 sqlite 下够用，且回放的是对象的**当前状态**，
  语义比「返回第一次的响应快照」更接近真实产品。

---

## 如果要把分数提到 90+，最高杠杆的 5 件事

| # | 事项 | 预期加分 | 工作量 | 具体做法 |
|---|---|---|---|---|
| 1 | **给存量库补外键（重建型迁移）+ 把外键门改硬** | **+6**（数据层 4→9，可运维性 +0.5） | 1.5 人日 | 新增 `2026xxxx_01_rebuild_with_fk`：`PRAGMA foreign_keys=OFF` → 按 `schema.sqlite.sql` 建 `*_new` → `INSERT INTO new SELECT` → `DROP`/`RENAME` → `PRAGMA foreign_key_check` → 写版本；`check-fk.mjs` 的 `--db` 分支在「表数>5 且 declared===0」时 `exit 1`；`health.ps1` 同步计失败。跑完后 `health.ps1` 应打印「已声明外键列 27 处」 |
| 2 | **修 `pool.connect()` 事务漏洞 + 补并发用例** | **+6**（运行时 10→13，测试 +1.5，安全 +0.5） | 0.5 人日 | `generate.js:98-130` 与 `:184-211` 改 `db.tx()`；给 `db.js:200-212` 的 `connect()` 返回对象加注释警告或直接实现 `BEGIN/COMMIT` 走 `sqliteTxChain`；新增用例：`Promise.all` 发 5 个 `/api/generate`，断言无 500 且余额精确扣 5 次；再补一条 `optimize-prompt` 并发用例 |
| 3 | **前端巨石拆分 + 首批渲染/hook 测试** | **+4.5**（架构 6→8.5，测试 12→13.5） | 3 人日 | `CanvasEditor.tsx`(3969) 拆为 `useCanvasHistory`/`useCanvasShortcuts`/`useCanvasSelection` 三个 hook + 4 个展示组件，目标单文件 ≤800 行；`web-canvas/src/pages/canvas/project.tsx`(3472) 同样处理；每个 hook 补 2-3 条纯逻辑用例（jsdom + fake timers），本轮可先只做 web-main 侧 |
| 4 | **安全收口三件套：SKIP_CAPTCHA 守卫 + env 双向校验 + 响应头** | **+3.5**（安全 13→16，文档 6→6.5） | 0.5 人日 | ① `auth.js:23` 改成 `NODE_ENV!=='production' && isLoopbackRequest(req) && SKIP_CAPTCHA==='1'`；② `.env.example` 补 `TURNSTILE_SECRET`/`PUBLIC_ORIGINS`/`WEBHOOK_ALLOW_LOCAL` 等 11 项并加 `scripts/check-env.mjs`（源码 `process.env.X` 与 `.env.example` 双向差集）纳入 `verify`；③ api 加 HSTS/CSP/`X-Frame-Options: DENY`/`Referrer-Policy` 中间件，web-main 用 `headers()` 对齐 |
| 5 | **CI 补 `build` + 修文档三处漂移 + 限流外置** | **+2.5**（构建 12→14，文档 6→8，可运维 4→4.5） | 0.5 人日 | ① `ci.yml` 加 `NEXT_BUILD=1 corepack pnpm -r build`；② `README.md:145-147` 三个链接改指 `docs/audit/archive/round1/`；`:73` 改「两个 app（api 为纯 JS，无 tsc）」；`:89` 的「随机端口 3299」改为「固定 3299」；③ `rateLimit` 抽接口，pg 驱动下用 `rate_limits` 表计数（sqlite 保留内存实现），并在 `services.json` 注释「必须单实例」 |

**合计**：67 + 6 + 6 + 4.5 + 3.5 + 2.5 = **89.5 ≈ 90**。若只做前两件（1 人日），可先到 **79**，且那两条正好是「敢不敢上线」的分界线。

---

### 附：本次审核执行过的命令（可复现）

```powershell
git status --porcelain; git log --oneline -8
npm run verify                                    # 3f93583：exit 0，35+28+15 例全过
cmd /c "corepack pnpm exec eslint . 2>&1"          # 输出长度 0 → 0 problem
node scripts/check-fk.mjs                          # PG 27 / SQLite 27 ✓
corepack pnpm --filter @wangpai/api test           # tests 35 pass 35 fail 0
powershell -File scripts\health.ps1                # 三服务 UP + 存量库 0 外键 + 全部正常（exit 0）
# 临时实例（%TEMP% 库 + 3297/3298/3296 端口）实跑：
#   probe1  db.tx() vs pool.connect() 并发对比
#   probe2  真实例 HTTP：注册 200 / 匿名 401 / 未知路径 404 / 恶意 Origin 403
#   probe3  DEV_LOGIN 未设 → /api/dev/* 404；SKIP_CAPTCHA 未设 → 注册 400
#   probe4  复制实库三件套只读：41 表 / 0 外键 / integrity ok
#   probe5  async 路由抛错 → 500 且进程存活
#   scripts\test-smoke.ps1 -ApiBase http://127.0.0.1:3297 -SkipWeb -NoPerf → PASS=14 FAIL=0 SKIP=1, exit 0
```

所有临时文件位于 `%TEMP%\wp-probe\`、`%TEMP%\wp-smoke\`、`%TEMP%\wp-dbcopy-*`、
`%TEMP%\wp-probe-api-*`、`%TEMP%\wp-probe-dev-*`、`%TEMP%\wp-probe-boom-*`，审核结束即删除；
仓库内唯一写入是本文件。`var/`、`apps/var/` 全程只读（实库是**复制**到 `%TEMP%` 后才打开的）。
