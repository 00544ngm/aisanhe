# 第七轮代码审核报告（image-project）

审核人：独立第三方代码审核员
审核对象：`D:\wangpai\image-project`（Windows / PowerShell 5.1 / Node v24.15.0 / pnpm 9.15.0）
上一轮：`docs/audit/review-round6.md` 85.0/100

---

## §0 基线与工作树状态

| 项 | 值 |
|---|---|
| 审核起始 HEAD | `1fec470`（`1fec47098a2daa8b22f04c42c0f7868c02f195ad` "fix(api): 修第六轮审核的 SSRF 绕过与事务重入，并清掉 12 项小扣分"） |
| 审核起始工作树 | `git status --porcelain` 为空（干净） |
| 审核期间变化 | **HEAD 连跳 4 次**：`1fec470` → `2cd207a`（"fix(media): 修 HEIC/AVIF 与 MOV 被误嗅探成 mp4，补 9 例 v1-media 单测"）→ `65e8408`（"fix(upload): 补齐 GIF 嗅探，修正 MOV 与 HEIC/AVIF 误判"）→ `d1c703c`（"fix(upload): 两个上传入口共用 UPLOAD_MAX_MB 上限"）→ **`0e4a676`**（"fix(redeem): 兑换码剩余次数改为事务内原子占位，修并发超发"）＝最终 HEAD。累计 `git diff --stat 1fec470..0e4a676` = 9 文件 +255/-13（`.env.example`、`apps/api/package.json`、`src/extra.js`、`src/routes/notify.js`、`src/routes/storage.js`、`src/v1-media.js`、`test/api.test.mjs`、`test/run.mjs`、`test/v1-media.test.mjs`） |
| 审核期间未提交改动 | 审核中途出现过 `apps/api/src/extra.js`（SNIFF 加 gif、mov 前置、mp4 排除 heic/avif）与 `apps/api/test/api.test.mjs`（HEIC/AVIF/MOV 回归用例）；它们随后被作者提交为 `65e8408` / `d1c703c`，收尾时工作树除本报告外干净 |
| 计分口径 | 按 **已提交代码（HEAD=0e4a676）** 计分；审核中期观察到的未提交版本只作事实说明。**关键**：`git diff 1fec470..0e4a676 --numstat -- apps/api/src/v1.js` 为空、`-- apps/api/src/db.js` 也为空 —— 4 个新提交都没有碰这两个文件，所以 §2.3（SSRF）与 §2.6（事务）的结论对全部 5 个提交同时成立；前端文件在整个窗口零改动，§2.5 的行数对最终 HEAD 同样成立。 |
| 唯一写入的文件 | 本报告 `docs/audit/review-round7.md`。未执行 `git add/commit/push`、`checkout`、`stash`，未修改任何源码。 |
| 临时实例端口 | `3293`（自起 API 实例，PID 30548/21260，审核结束前 `Stop-Process -Force`，复测 `Test-NetConnection 127.0.0.1:3293` = False）；`3294`（我只用于 AUTH_SECRET 生产模式验证，进程自行退出）；`3295`/`3296`（只监听回环的诱饵服务，已关）。**未触碰 3200/3201/3202。** |
| 并发活动（重要） | 审核末尾发现 `3294` 有**非我启动**的监听（PID 30104，`node src/server.js`，创建时间 5:58:27）与仓库根目录新增的未跟踪文件 `_p.mjs`（内容是对 3294 打 `/api/dev/login` 再探测 `/api/user/stats?range=abc` 等参数边界的小脚本）。二者都不是我写的：`_p.mjs` 未被我创建/修改/删除，30104 未被我 kill。收尾 `git status --porcelain` = `?? _p.mjs` + `?? docs/audit/review-round7.md`（后者是我的报告）。 |
| 临时数据库 | `%TEMP%\wp-audit7\wangpai.db`（从 `apps/var/wangpai.db` 复制，442368 B）及 `tx-probe*.db`，全部在 `%TEMP%` 下，收尾已删。 |
| 说明 | `node scripts/api-check.mjs --self` 由脚本自身 `pickFreePort(3290)` 选端口（`scripts/api-check.mjs:261`），实际用了 `3290`，非我可控，仅此一次。 |

行号基准：以下所有 `文件:行号` 均以 **HEAD=0e4a676** 为准，行数用 `node` 按 `\n` 切分计数（等价 `wc -l`；PowerShell `Get-Content` 对这几个文件计数偏小，不可用作行数证据）。

---

## §1 总分

**总分：91.75 / 100**（上一轮 85.0，+6.75）

| 维度 | 满分 | 本轮 | 上轮 | 变化 | 扣分要点 |
|---|---|---|---|---|---|
| 构建与启动 | 15 | **15.00** | 15.00 | 0 | 无 |
| 测试 | 15 | **13.50** | 13.00 | +0.50 | 无覆盖率门禁（-1.0）；两个测试文件写死端口且 teardown 不可靠，实测「第一次绿、之后必红」（-0.5）；组件/E2E 缺失按 §6 已文档化取舍处理，不扣 |
| 安全 | 20 | **16.50** | 15.00 | +1.50 | SSRF 仅在点名的 `v1-media.js` 修好，同一 payload 经 `v1.js:57-71` 仍端到端打通（-3.5）；AUTH_SECRET、头像扩展名已修 |
| 数据层 | 10 | **9.25** | 8.00 | +1.25 | site-settings 的 PG `jsonb` 仍收纯字符串（-0.25）；事务 `AsyncLocalStorage` 上下文泄漏导致游离写被别人的 ROLLBACK 吞掉（-0.5） |
| 架构整洁 | 10 | **8.25** | 8.25 | 0 | 前端巨石未拆且更大（-1.75）；架构取舍文档已补 |
| 运行时质量 | 15 | **14.50** | 12.50 | +2.00 | `tx()` 超时只让调用方拿到错误，底层链被永久占住、后续所有 SQL 不再执行（-0.5） |
| 文档与合规 | 10 | **9.75** | 8.50 | +1.25 | `README.md:75` test:api「66 例」与实测 77 例不符（-0.25） |
| 可运维性 | 5 | **5.00** | 4.25 | +0.75 | 无 |
| **合计** | **100** | **91.75** | 85.00 | +6.75 | 本轮共扣 8.25 |

---

## §2 八维详解

### 2.1 构建与启动 15/15

自行执行（非引用 README）：

| 命令 | 结果 |
|---|---|
| `corepack pnpm typecheck` | EXIT 0（`apps/web-main`、`apps/web-canvas` 各自 `tsc --noEmit` 通过） |
| `corepack pnpm lint` | EXIT 0，`eslint .` 无输出 |
| `corepack pnpm build` | EXIT 0；`apps/web-main` 产出 19 条路由，共享 JS 103 kB，`/canvas/[id]` 页面 92.6 kB / First Load 195 kB |
| `node scripts/api-check.mjs --self` | EXIT 0：自举实例 `127.0.0.1:3290`，临时库在 `%TEMP%`；静态提取 **145 条** API 路由；`/api/dev/login` 取到会话；**290 次请求全部无 5xx、无「404 HTML」** |

四项 engines 声明齐全（根与 `apps/api`、`apps/web-main`、`apps/web-canvas` 均 `"node": ">=22"`），Node 24 下无引擎告警。上表四个门禁在最终 HEAD=`0e4a676` 上复跑一致：`typecheck`/`lint`/`build`/`check`×4 全部 EXIT 0，`api-check --self` 145 路由 / 290 请求全绿。

### 2.2 测试 13.50/15

| 门禁 | 实测（HEAD=d1c703c / 0e4a676） |
|---|---|
| `corepack pnpm test:api` | EXIT 0，45（`test/api.test.mjs`）+ 32（`db/prompt/reconcile/ssrf/v1-media`）= **77 例全过**（`2cd207a` 时为 43+32=75，两个新提交各加 1 例） |
| `corepack pnpm test:main` | EXIT 0，**37 例**（`content.test.ts` 9 + `api-v1.test.ts` 28） |
| `corepack pnpm test:canvas` | EXIT 0，**97 例**（geometry 39 / media-size 43 / model-selection 8 / focus-viewport 4 / image-thumbnail 3） |

上一轮点名的 SSRF 回归测试确实存在且真的被执行：`apps/api/test/ssrf.test.mjs`（103 行，9 例，含「IPv4-mapped 必须拆出内嵌 IPv4 再判」）与 `apps/api/test/v1-media.test.mjs`（151 行，9 例，全是媒体嗅探）都在 `apps/api/package.json` 的 `test` 脚本里。

**扣分一（-1.0）**：没有任何覆盖率门禁。`apps/*/package.json`、`apps/*/vitest.config.*`、根 `vitest.config.*` 中 `coverage|threshold` **零命中**；`--coverage`、`c8`、`istanbul` 均无。76 条后端路由无前端引用由 `scripts/api-crossref.mjs` 每次输出（属信息性提示，按第六轮 §6.10 不计分）。

**扣分二（-0.5，本轮新发现，可复现）**：测试套件「第一次绿、之后必红」。两个测试文件把端口写死且 teardown 不可靠：

- `apps/api/test/run.mjs:11` 自举实例写死 `PORT=3299`（不像 `scripts/api-check.mjs:213-228` 那样真探测空闲端口）。实测一次 `corepack pnpm test:api` 报 `EXIT=1` + `[test] 自举失败： Error: no such table: users` —— 新实例 bind 失败，探针连到的是**上一个临时库已被删除的旧服务**，报错完全指错方向。
- `apps/api/test/reconcile.test.mjs:20` 写死 `const PORT = 3295;`，`:101-102` 只 `srv.kill()` 再等 200ms。实测连跑三次：**第 1 次 `P1 F0`（通过），第 2、3 次 `P0 F1`**，每次都留下一个仍在监听 3295 的孤儿 `node src/server.js`（用 `Get-NetTCPConnection -LocalPort 3295` 抓到 PID 29212、11260）。第二次起新实例 `listen EADDRINUSE`（只在它自己的 stderr 里），测试却把失败报成 `AssertionError: 超时的 processing 记录必须被判失败`（`:110`）——把人往业务代码方向带。杀掉孤儿、端口空出来后立刻恢复 `P1 F0`。

也就是说 `corepack pnpm test:api` 在干净环境可通过（77 例），但**同一台机器连跑第二次就可能红**，且红的信息是假的。这不是被测代码的回归：`reconcile.test.mjs` 的断言与 `routes/generate.js:230-255` 的 `reconcileStuckGenerations`（`age > STUCK_MS` 判失败 + `failAndRefund`）逻辑正确，端口空出后行为完全符合预期。

**不扣分说明（相对上一轮 -1.0 的回调）**：上一轮扣「无组件测试、无 E2E」。本轮该取舍已写入 `docs/architecture.md:144`「前端不做组件级测试｜只覆盖纯函数，成本最低｜画布交互改动频繁时该补 jsdom + testing-library」，理由与触发条件都写明；按「已文档化且站得住的取舍不扣分」处理，其风险在 2.5 的巨石扣分中体现，不重复计。

### 2.3 安全 16.5/20

**已修（本轮核实为真修）**

- AUTH_SECRET 弱值拒绝：`apps/api/src/server.js:38-41` 建弱值集合（含 `.env.example` 里的示例值 `local-dev-secret`），`:42-51` 在生产下对「缺失 / 弱值 / 长度 < 32」直接 throw。E2E：`NODE_ENV=production AUTH_SECRET=local-dev-secret node src/server.js` → **exit 1，栈顶 server.js:51**；换 64 位强密钥 → 正常 `server.listening`。
- 头像扩展名：`apps/api/src/routes/storage.js:25-34` 按真实字节嗅探，`:95-102` 落盘与返回 URL 都用嗅探出的 `ext`（不再强制 `jpg`），`:109` MIME 随 `ext` 走。

**未修（-3.5，核心问题）**：SSRF 守卫有**三份同源实现**，第六轮点名的那一份修了，另外两份没修。

| 守卫 | 位置 | 现状 |
|---|---|---|
| v1-media（被点名） | `apps/api/src/v1-media.js:181-210` | 已重写：`isForbiddenIpv4`（`:181`）/`isForbiddenIpv6`（`:188`）展开 `::ffff:hhhh:hhhh` 内嵌 IPv4；`:204` 导出 `isForbiddenIp`；`:212` `assertPublicUrl`；调用方 `apps/api/src/webhook.js:12` |
| v1 对外 API | `apps/api/src/v1.js:57-71` | **一字未改**，IPv6 分支只有 `low === '::1' \|\| startsWith('fe80') \|\| startsWith('fc') \|\| startsWith('fd') \|\| low === '::'` |
| extra 匿名路由 | `apps/api/src/extra.js:51-76` | 半修：补了 `::(ffff:)?点分` 与 `::ffff:hhhh:hhhh`，仍漏 `0:0:0:0:0:0:0:1` / `::0:1`（但经 WHATWG URL 规范化后不可达，见下） |

单元级判定（`%TEMP%\wp-audit7\probe-ssrf.mjs`：把 `extra.js:51-76`、`v1.js:57-71` 原文抽出来求值，并 `import` 真实 `v1-media.js`；`true` = 拦截）：

| 输入 | v1-media | extra.js | v1.js |
|---|---|---|---|
| `127.0.0.1` / `169.254.169.254` / `::1` / `fe80::1` / `fd00::1` / `::` | true | true | true |
| `::ffff:127.0.0.1`、`::ffff:7f00:1`、`::ffff:a9fe:a9fe` | true | true | **false** |
| `0:0:0:0:0:0:0:1`、`::0:1` | true | **false** | **false** |
| `::ffff:0:127.0.0.1` | **false**（修好的文件里仍有 fail-open） | true | false |

端到端（`%TEMP%\wp-audit7\probe-e2e2.mjs`，诱饵只监听 `127.0.0.1:3296` 返回真实 1×1 PNG；API key 写入临时库副本；实例端口 3293，库为 `%TEMP%` 副本）：

```
POST /api/v1/uploads {"url":"http://[::ffff:127.0.0.1]:3296/p.png"}
→ 200 {"url":"https://wangpaiai.com/uploads/156048438bc0.png","bytes":69,"contentType":"image/png","kind":"image"}
   诱饵日志：>> 诱饵命中: GET /p.png from 127.0.0.1
POST /api/v1/uploads {"url":"http://[::ffff:7f00:1]:3296/p.png"}  → 200（同上）
POST /api/v1/uploads {"url":"http://127.0.0.1:3296/p.png"}        → 400 could not fetch url: no private / loopback / metadata hosts
```

即：**同一个 payload 仍在 `v1.js:439-441` 打穿，且读到的内网内容被落盘并换出公开 URL**（读穿放大，比第六轮的「拿到响应」更严重）。`[::ffff:a9fe:a9fe]`（云元数据）在守卫处放行，本机不可路由故连接超时，放到云主机上即是元数据地址。同类调用点还有 `v1.js:531`（`callbackUrl`）、`:576` 与 `:598`（参考视频/参考图抓取）、`:97`（`fetchPublic` 逐跳校验）。

补充事实（正面的）：`extra.js` 的单元级漏点实际不可达——WHATWG URL 会先规范化：`[::ffff:127.0.0.1]` → `[::ffff:7f00:1]`、`[0:0:0:0:0:0:0:1]` → `[::1]`、`[::0:1]` → `[::1]`、`127.1` / `2130706433` → `127.0.0.1`。实测 `/api/image/*?url=` 7 种写法（含 `[::ffff:127.0.0.1]`、`[::ffff:a9fe:a9fe]`、`127.0.0.1`、`[0:0:0:0:0:0:0:1]`）全部 502「目标地址不在允许范围内」。所以本轮唯一可用的打穿点是 `v1.js` 这一份。

### 2.4 数据层 9.25/10

已修：迁移脚本（`apps/api/scripts/migrate.mjs:112-114` 死三元删除并留注释，`:133`/`:141`/`:142` 全改 `process.exitCode`，`:164` 有 `main().catch`）；`site_settings` 双库 DDL（`apps/api/schema.sql:224-228` PG、`apps/api/schema.sqlite.sql:234-238` SQLite，各有种子）；`webhook_deliveries` 复合索引（`schema.sql:495`、`schema.sqlite.sql:403`：`(generation_id, status)`）。

扣分：

1. **-0.25**：`admin-content.js:315-317` 把非对象值 `String(v)` 写进 PG 的 `value JSONB`，`dark`/纯中文这类值在 PostgreSQL 上会以 `invalid input syntax for type json` 失败（SQLite 侧 `value TEXT` 无此问题）。本机无 PG，**仅代码推断，未实测**，故只扣 0.25。
2. **-0.5**：事务上下文泄漏。`apps/api/src/db.js:161` `const txContext = new AsyncLocalStorage();`、`:173-174` `const active = txContext.getStore(); if (active) return runOne(active, text, params);`、`:224` `txContext.run(db, () => fn(...))`。`txContext.run` 的作用域结束后，**在 tx 回调里 fire-and-forget 出去的异步任务仍能读到旧 store**。探针 `%TEMP%\wp-audit7\probe-tx7b.mjs`：tx1 内 `setTimeout(120)` 派生一个不 await 的 `db.query()`，tx2 持锁 300ms 后抛错回滚 → 游离写返回 `rowCount=1`，最终值却是 `555`（自己写的 4242 被 tx2 的 ROLLBACK 吞掉）。这正是 `db.js:155-159`、`:175-183` 注释自称已闭合的「静默丢数据」类，残留一个窄口（需业务代码在 tx 内不 await 写库；当前 8 处裸写都在 tx 外，故不是已发生的 bug，是没关死的门）。

### 2.5 架构整洁 8.25/10

**-1.75（未修，且比上一轮更大）**。实测行数（`node` 按 `\n` 计数，worktree 与 `git show HEAD:` 一致）：

| 文件 | 本轮 | 上一轮 |
|---|---|---|
| `apps/web-canvas/src/pages/canvas/project.tsx` | **3472** | 3238 |
| `apps/web-canvas/src/components/agent/local-agent-panel.tsx` | **1603** | 1544 |
| `apps/web-main/components/pages/CanvasEditor.tsx` | **1588** | 1501 |
| `apps/web-main/components/pages/canvas-editor/style.ts` | **1948** | 1812（纯样式，不计入巨石） |
| `apps/web-main/components/pages/GenerateContent.tsx` | **1397** | 1393 |
| `apps/web-main/components/pages/GenerateVideoContent.tsx` | **1397** | 1393 |
| `apps/api/src/v1.js` | **853** | 757 |
| `apps/api/src/extra.js` | **616**（含未提交 +7） | — |

`/canvas/[id]` 的 First Load 195 kB（`pnpm build` 输出）印证这块体积是真实用户成本。`v1.js` 涨到 853 行、且同时承载守卫 + 抓取 + 生成 + 幂等，是 2.3 那个 SSRF 漏修的结构性原因（同一份守卫要改三处，改一处就以为改完了）。

已修：`docs/architecture.md`（9.1 KB）落地，含运行拓扑、后端分层、数据层双驱动与串行队列、前端、`## 5. 刻意取舍`（:132，表头「取舍｜为什么｜代价 / 何时该改」，9 行）、`## 6. 要加一个新业务域`（:150）。

### 2.6 运行时质量 14.5/15

上一轮三项探针全部复测（`%TEMP%\wp-audit7\probe-tx7.mjs`，`SQLITE_TX_TIMEOUT_MS=1500`）：

| 探针 | 上轮 | 本轮 |
|---|---|---|
| 事务内调模块级 `query()` | 3s 挂死 | **2 ms 返回 OK 900** |
| 事务内嵌套 `tx()` | 3s 挂死 | **2 ms 返回 OK 901** |
| 事务持锁时外部 `query()` | 3s 挂死 | **204 ms 返回，最终值 777（未被回滚吞）** |

**-0.5（新发现，同一机制的残余）**：`tx()` 的「超时」只保护调用方，不回收链。`db.js:240-252` 用 `Promise.race([queued, timeout])` 把错误交给调用方，但 `db.js:237-238` 的 `sqliteTxChain = queued.then(...)` 仍挂在那个**永不 settle** 的 `run()` 上。探针 `%TEMP%\wp-audit7\probe-tx6.mjs`（常驻进程，`SQLITE_TX_TIMEOUT_MS=1000`）：

```
① 调用方被拒 @1004ms: SQLite 事务超过 1000ms 未结束…
② 后续 query 2.5s 仍未返回 → 整条链被永久占住
```

也就是说：一次忘记 `await`/回调卡死，服务不会崩，但**此后所有 SQL 全部静默排队永不执行**——比抛错更难查。`db.js:163-165` 的注释「链随后面的请求仍会正常排队」在这里会误导：确实排上了，但永远不放行。另注 `:246` `timer.unref()` 使纯脚本场景下超时定时器不撑事件循环（探针里表现为进程直接 `unsettled top-level await` 退出，exit 13）。

已修：`apps/api/src/log.js:288-292` `uncaughtException` 记日志后**无条件 `process.exit(1)`**；`:294-300` `unhandledRejection` 默认只记日志、`CRASH_EXIT=1` 才退出，`:`276-286 写明了两种策略的理由。`webhook_deliveries` 复合索引见 2.4。

### 2.7 文档与合规 9.75/10

已修：`README.md` 的六个数字我逐行核对——`:76` test:main 37 ✓、`:77` test:canvas 97 ✓、`:78` check 1900+ 文件（实测 1948）✓、`:79` check:fk 27 处 ✓、`:80` crossref 100 个路径 ✓、`:81` check:env 40 个变量（源码实读 40）✓、`:92` smoke 205 条（crossref 后端路由 205）✓。

**-0.25**：`README.md:75` 仍写「后端契约 43 例 + 数据层 5 例 + 提示词 8 例 + 重启对账 1 例 + SSRF 防护 9 例｜66 例」，而 `corepack pnpm test:api` 实测 **75 例**（`test/v1-media.test.mjs` 的 9 例——`sniffMedia` 3、`parseIsoBmffMeta` 2、`validateReferenceVideo` 3、`uploadBudget` 1——没进这句合计）。与上一轮 #13 同类，量级更小。

`LICENSE` 为私有协议（`Copyright (c) 2026 … All rights reserved.`），已在 `docs/architecture.md:141` 记为刻意取舍，不扣分。`docs/` 现为 `architecture.md`、`融合计划-v2.2.md`、`audit/`（round4/5/6 + README 索引）。

### 2.8 可运维性 5/5

- `corepack pnpm check` EXIT 0：扫描 **1948 个文件**，零越界引用。
- `corepack pnpm check:fk` EXIT 0：PG 27 处 / SQLite 27 处完全一致；存量库 `apps/var/wangpai.db` 41 张表、27 个外键列、零孤儿。
- `corepack pnpm check:crossref` EXIT 0：后端 205 条路由，前端引用的 100 个 `/api` 路径全部命中（76 条未被前端引用属开放 API，信息性）。
- `corepack pnpm check:env` EXIT 0：源码读 40 个 / `.env.example` 53 个；13 个「文档有、代码未读」全部是运维或未来变量（`API_PORT`、`GATEWAY_*`、`STORAGE_ROOT`、`VITE_API_BASE` 等），且「所有被读取的变量都已文档化」。
- `scripts/api-check.mjs --self`：端口改为真探测（`:213-228` `pickFreePort`、`:259-261` 注释与调用），不再按 pid 取模；本轮实测 3290 自举、290 请求全绿。
- 运维脚本齐备：`backup-db.mjs`（`db:backup` / `db:backups`）、`up.ps1` / `down.ps1` / `health.ps1`、`rebuild-db.mjs`、`route-check.ps1`、`test-smoke.ps1`。
- 观察（不扣分）：`scripts/_pay-ssrf-check.ps1` 下划线前缀的私有脚本混在 `scripts/` 里，未被任何 `package.json` 脚本引用。

---

## §3 上一轮 17 条扣分逐条复核

| # | 上轮扣分 | 结论 | 本轮证据 |
|---|---|---|---|
| 1 | SSRF IPv4-mapped 绕过 -3.5 | **半修**（仍按 -3.5 计） | `v1-media.js:181-210` 已重写且 `webhook.js:12` 已改用它；但 `v1.js:57-71` 旧逻辑一字未改，`POST /api/v1/uploads {"url":"http://[::ffff:127.0.0.1]:3296/p.png"}` 仍 **200** + 落盘 + 诱饵命中；`[::ffff:a9fe:a9fe]` 放行 |
| 2 | 事务串行链无重入护栏/超时 -1.5 | **真修**（三项探针 2/2/204 ms）；残余另计 -0.5 | `db.js:161/173-174/218/237-238/240-252`；新探针 `probe-tx6.mjs` 证明超时后链被永久占住 |
| 3 | 前端巨石 -1.75 | **未修（且更大）** | `project.tsx` 3238→**3472**、`local-agent-panel.tsx` 1544→**1603**、`CanvasEditor.tsx` 1501→**1588**、`GenerateVideoContent.tsx` 1393→**1397** |
| 4 | 无组件/E2E 测试 -1.0 | **未修，但已文档化为取舍 → 本轮不扣** | `docs/architecture.md:144`；全仓 `*.test.tsx / *.spec.tsx / *.spec.ts / *.cy.ts` 仍零命中 |
| 5 | 无覆盖率阈值 -1.0 | **未修**（-1.0 维持） | 三处 `package.json` + `vitest.config.*` 中 `coverage\|threshold` 零命中 |
| 6 | `migrate.mjs` 死三元 + `process.exit` -0.75 | **真修** | `scripts/migrate.mjs:112-114`、`:133`、`:141-142`、`:164` |
| 7 | AUTH_SECRET 不拒示例值 -0.75 | **真修** | `server.js:38-51`；`NODE_ENV=production AUTH_SECRET=local-dev-secret` → exit 1 抛在 `:51`；强密钥正常起 |
| 8 | 头像强制 `.jpg` -0.75 | **真修** | `routes/storage.js:25-34`（SNIFF 表）、`:95-102`（ext 取嗅探结果）、`:109`（MIME） |
| 9 | 无架构取舍文档 -0.75 | **真修** | `docs/architecture.md:132`（`## 5. 刻意取舍`，9 行表 + 「何时该改」列） |
| 10 | `uncaughtException` 不退出 -0.5 | **真修** | `log.js:288-292` 无条件 `process.exit(1)`；`:294-300` unhandledRejection 走 `CRASH_EXIT`；`:276-286` 注释说明理由 |
| 11 | site-settings 只收对象 -0.5 | **半修 → 0.25** | `admin-content.js:308-322` 已支持任意 key/value 与对象 JSON 化；但 PG `value JSONB`（`schema.sql:224-228`）仍收裸字符串，未实测 |
| 12 | `README.md:81` 36 变量 -0.5 | **真修** | `README.md:81` 现写 40，与 `check:env` 实读 40 一致 |
| 13 | `README.md:77` test:canvas 15 例 -0.5 | **真修** | `README.md:77` 现写 97，实跑 97 |
| 14 | 三个子包 engines 为 null -0.5 | **真修** | 四份 `package.json` 均 `"node": ">=22"` |
| 15 | `site_settings` 仅 PG DDL -0.25 | **真修** | `schema.sql:224-228` + `schema.sqlite.sql:234-238`，两边都有种子；`schema.sql:260-262` 注明重复 DDL 已删 |
| 16 | `webhook_deliveries` 缺复合索引 -0.25 | **真修** | `schema.sql:495`、`schema.sqlite.sql:403` |
| 17 | api-check 端口 `3290+pid%8` -0.25 | **真修** | `scripts/api-check.mjs:213-228` 真 bind 探测、`:259-261` 注释与调用 |

回收合计：真修 12 条（#2/#6/#7/#8/#9/#10/#12/#13/#14/#15/#16/#17），半修 2 条（#1/#11），未修 2 条（#3/#5），#4 转文档化取舍。另新增 3 条计分项（`tx` 超时后链被永久占住 -0.5、ALS 上下文泄漏 -0.5、测试固定端口假失败 -0.5）与 1 条并入项（`v1-media` 对 `::ffff:0:*` fail-open，计入 #1 的 -3.5）。

---

## §4 本轮新发现（不重复计分，已含于 §1）

1. **事务超时后整条 SQL 链被永久占住**（-0.5，运行时）：`db.js:163-165` 注释与 `:237-238` 实现不符，探针 `probe-tx6.mjs` ②。
2. **事务 `AsyncLocalStorage` 上下文泄漏导致游离写被别人的 ROLLBACK 吞掉**（-0.5，数据层）：`db.js:161/173-174/224`，探针 `probe-tx7b.mjs`。
3. **`v1-media.js:181-210` 对 `::ffff:0:127.0.0.1`（IPv4-translated 形式）仍 fail-open**（并入 2.3 的 -3.5，未额外计）：单元探针三份里唯一 false。
4. **测试写死端口 + teardown 泄漏，导致「第二次起必红」**（-0.5，测试）：`apps/api/test/run.mjs:11` 写死 3299、`apps/api/test/reconcile.test.mjs:20` 写死 3295、`:101-102` 只 `srv.kill()` + 200ms；实测三次 `P1 F0 / P0 F1 / P0 F1`，并留下监听 3295 的孤儿进程。

非缺陷观察：`scripts/_pay-ssrf-check.ps1` 未被任何脚本引用；`apps/var/rate-buckets.json` 在实例启动时会被写（已在 `.gitignore`，`git status` 未被污染）。

---

## §5 本轮扣分清单（含行号）

| # | 维度 | 扣分 | 位置 | 一句话 |
|---|---|---|---|---|
| 1 | 安全 | -3.5 | `apps/api/src/v1.js:57-71`（用点 `:73`、`:97`、`:439-441`、`:531`、`:576`、`:598`） | 第六轮点名的 `v1-media.js:181-210` 修了，但同一守卫在 `v1.js` 原封不动，`[::ffff:127.0.0.1]` 打 `/api/v1/uploads` 仍 200 并换出公开 URL |
| 2 | 架构整洁 | -1.75 | `apps/web-canvas/src/pages/canvas/project.tsx`（3472）、`local-agent-panel.tsx`（1603）、`apps/web-main/components/pages/CanvasEditor.tsx`（1588）、`GenerateVideoContent.tsx`（1397） | 前端巨石未拆，四个文件比上一轮更大 |
| 3 | 测试 | -1.0 | `apps/*/package.json`、`apps/*/vitest.config.*` | 无覆盖率门禁（`coverage\|threshold` 零命中） |
| 3b | 测试 | -0.5 | `apps/api/test/run.mjs:11`、`apps/api/test/reconcile.test.mjs:20`、`:101-102` | 写死 3299 / 3295 且 teardown 只等 200ms，重复跑必留孤儿端口，第二次起报假失败 |
| 4 | 运行时质量 | -0.5 | `apps/api/src/db.js:163-165`、`:237-238`、`:240-252` | `tx()` 超时只让调用方报错，底层链永久占用，之后所有 SQL 不再执行 |
| 5 | 数据层 | -0.5 | `apps/api/src/db.js:161`、`:173-174`、`:224` | `AsyncLocalStorage` 上下文未随 tx 结束清除，游离写会落进别人的事务被 ROLLBACK 吞掉 |
| 6 | 数据层 | -0.25 | `apps/api/src/admin-content.js:315-317` + `apps/api/schema.sql:224-228` | PG 的 `value JSONB` 收裸字符串会报 json 语法错（SQLite 侧无此问题；未实测） |
| 7 | 文档与合规 | -0.25 | `README.md:75` | 写「66 例」，实测 77 例（漏 `test/v1-media.test.mjs` 的 9 例与两个新用例） |

合计 **8.25** → 91.75/100。

---

## §6 不该扣分的取舍（本轮明确认可）

| 取舍 | 依据 | 为什么不扣 |
|---|---|---|
| 不引入 dotenv | `docs/architecture.md:138` | 配置由 `scripts/*.ps1` 读 `services.json` 注入，且 `check:env`（EXIT 0）保证「被读取的都必须文档化」，单一真相成立 |
| 模拟收银台 | `docs/architecture.md:139` | 复刻站无真实支付通道；生产默认关（关时 501 而非假装成功），行为诚实 |
| 单进程内存限速 | `docs/architecture.md:140` | 单机部署；已落盘 `var/rate-buckets.json`，重启不清零；代价写明「多副本时不准」 |
| 私有 LICENSE | `LICENSE:1-3`、`docs/architecture.md:141` | 自用复刻未选开源协议，属选择而非缺漏 |
| 28 个 `app/api/**/route.ts` 离线桩 | `docs/architecture.md:142` | `API_PROXY=0` 时离线演示用，被 rewrite 遮蔽；`build` 全绿 |
| SQLite 存量库不加外键约束 | `docs/architecture.md:143` | SQLite 不支持 `ALTER TABLE ADD CONSTRAINT`；已提供 `scripts/rebuild-db.mjs`，新库天然 27 处外键，`check:fk` 零孤儿 |
| 前端不做组件级测试 | `docs/architecture.md:144` | 已写明只覆盖纯函数与「何时该补 jsdom + testing-library」；本轮不扣（风险计入 #2 的巨石） |
| 生成任务是模拟执行器 | `docs/architecture.md:145` | 无真实模型通道；替换点在 `pipeline.js`，边界清楚 |
| 日志 PII 在写入侧脱敏 | `docs/architecture.md:146` | 保证日志文件与控制台同时干净；接外部采集时已注明需再脱一次 |
| `unhandledRejection` 默认不退出 | `apps/api/src/log.js:276-286`、`:294-300` | async 路由无统一 try/catch，硬退会把可恢复错误升级成宕机；提供 `CRASH_EXIT=1` 严格模式 |

---

## §7 限制声明

1. **只读边界**：除本文件外未写入任何仓库文件；未 `git add/commit/push`，未 `checkout/stash`。临时实例、临时库、探针脚本都在 `%TEMP%\wp-audit7\` 下，收尾已杀进程、删目录。
2. **工作树中途变化（重要）**：审核开始时 HEAD=`1fec470`、工作树干净。审核期间作者连续提交 4 次：`2cd207a` → `65e8408` → `d1c703c` → `0e4a676`（最终 HEAD）。`git diff --stat 1fec470..0e4a676` = 9 个文件 +255/-13，全部在 `apps/api`（`extra.js`、`routes/notify.js`、`routes/storage.js`、`v1-media.js`、`test/*`、`package.json`）与 `.env.example`。按约定以**已提交代码**计分；审核中期一度出现的未提交改动（`extra.js` 的嗅探顺序、`api.test.mjs` 的回归用例）后来被并入上述提交，未单独加分。**`git diff 1fec470..0e4a676 -- apps/api/src/v1.js` 与 `-- apps/api/src/db.js` 均为空**：SSRF 与事务两条结论对全部 5 个提交同时成立；前端文件在整个窗口零改动，2.5 的行数对最终 HEAD 同样成立。门禁在 `2cd207a`/`d1c703c`/`0e4a676` 三个点上复跑，结果一致（除 2.2 描述的固定端口互撞）。
3. **未实测的部分**：PostgreSQL 路径（本机无 PG，`admin-content.js` 的 jsonb 问题为代码推断）；浏览器端 UI 与画布交互（无组件/E2E 测试可用，未做人工点测）；真实模型 provider 通道（项目本身为模拟执行器）。
4. **未覆盖的攻击面**：仅针对第六轮点名的 SSRF 与事务链做了定向探针，未做全量渗透；`/api/media/*`、`/api/media-ext`、`/api/upload*` 等未逐条 fuzz。
5. **计数器差异**：PowerShell `Get-Content` 对 `project.tsx` 等文件计数偏小（3238/1549 之类的旧数字即由此产生），本报告行数统一用 `node` 按 `\n` 切分，与 `wc -l` 口径一致。
6. **端口纪律**：自起实例只用 3293/3294/3295/3296；`api-check.mjs --self` 与 `apps/api/test/run.mjs`/`reconcile.test.mjs` 分别自选 3290、3299、3295，属脚本内部行为，非我指定。全程未触碰 3200/3201/3202。审核中为复现 2.2 的端口冲突，我用 `Stop-Process` 清掉过两个**由测试自己遗留**的孤儿 `node src/server.js`（PID 29212、11260，监听 3295），以及我自己起的临时实例；收尾时 3290/3293/3295/3296 零监听。**3294 在收尾时仍有监听（PID 30104，5:58:27 启动）与仓库根的 `_p.mjs`，二者都属并发作者活动，不是我起的，我未终止也未删除。**
