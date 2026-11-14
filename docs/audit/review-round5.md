# 第五轮独立质量审核 · image-project

- **审核对象**：`D:\wangpai\image-project`（王牌 AI 复刻 monorepo）
- **审核日期**：2026-10-28
- **审核方式**：只读审核 + 自建探针实测；未修改任何源文件（除本报告），未执行 git add/commit/push
- **基线提交**：`49ae08c`（审核期间工作树被并发修改，详见「§0 基线说明」）
- **总分**：**74.5 / 100**（上一轮 67）

---

## 0. 基线说明（这段决定了本报告的效力）

审核过程中，**另一个进程在同一个工作树上持续写文件**。可观测到的变化序列：

| 时刻 | `git log -1` | 工作树状态 |
|---|---|---|
| 开场 | `b1a752a` | 仅 ` M README.md` |
| 中途 | `b1a752a` | 再增 5 个 modified + 2 个 untracked（`src/lib/prompt.js`、`test/prompt.test.mjs`） |
| 收尾 | `49ae08c` | `M components/pages/CanvasEditor.tsx` + `?? components/pages/canvas-editor/` |

因此本报告的判定规则是：**已提交代码计入评分；审核期间未提交的新增/半成品不计分，只做事实说明**。
所有行号均以收尾时 HEAD `49ae08c` 为准（`apps/api/src/server.js` 因新增安全响应头在审核期间变长，收尾时为 **561 行**；受影响的引用行号——`startPipeline`/`ensureContentTables`/路由挂载点——均已按 HEAD 重新核对）。

**一个意外收获**：收尾时我第二次跑 `npm run verify`，**EXIT=1**，69 条 TS 错误全部指向审核期间被写入的
`apps/web-main/components/pages/canvas-editor/node-view.tsx`（半成品文件，`return` 被当参数名等）。
这反过来证明了一件重要的事：**`verify` 不是假绿**——真出现语法错误它会立刻翻红。

---

## 1. 总分与八维评分

| 维度 | 满分 | 得分 | 一句话判据 |
|---|---:|---:|---|
| 构建与启动 | 15 | **13.0** | 两端 `build` 我实跑均 exit 0；`distDir` 分离经实测有效（build 后 3201/3202 仍 200）；扣 2 分因 build 不在 `verify`/CI 里 |
| 测试 | 15 | **10.5** | 后端 41+4+8 例、main 28 例、canvas 15 例，hermetic 做得很干净；但安全断言存在「诊断式放行」 |
| 安全 | 20 | **15.0** | 响应头/CSRF/限流/验证码三重门/注入面全部实测过硬；口令策略可被降级、magic-link 可重放、模拟收银台无生产开关 |
| 数据层 | 10 | **8.5** | 41 表 27 外键**逐表实测**、`foreign_key_check` 0 违规、双 schema 一致；扣分在 migrate 未接线 |
| 架构整洁 | 10 | **7.5** | `routes/` 拆分干净、耦合门有效；`v1/admin/extra/team` 四个 500~760 行大文件未拆 |
| 运行时质量 | 15 | **9.0** | `log.js` 是全仓库质量最高的模块；但普通 `query()` 会被卷进他人事务回滚（实测丢数据） |
| 文档与合规 | 10 | **7.5** | README/NOTICE/.env.example 质量高且诚实；4 处数字与事实不符 |
| 可运维性 | 5 | **3.5** | 脚本体系齐全、smoke 会红（实测 PASS=4/FAIL=12）；外键门禁在流水线上是死代码 |
| **合计** | **100** | **74.5** | |

---

## 2. 上一轮两个 P0 的复核

### P0-1「生产库 41 表零外键」→ **真修了（外键层面），但门禁没接上（判为半修）**

自己数的，不信注释：

```
apps/var/wangpai.db   →  41 张表 / 27 个外键列
PRAGMA foreign_key_check                              → 0 违规（开/关 foreign_keys 都是 0）
两份 schema 声明                                      → PG 27 处 / SQLite 27 处，逐表对齐
journal_mode                                          → wal
索引                                                  → 64（named 15 / auto 49）
```

逐表 `PRAGMA foreign_key_list` 分布：`team_applications` 3、`generations` 2、`notification_reads` 2、
`team_invites` 2、`team_members` 2，其余单列外键 17 张；0 外键 15 张（`users` 是被引用方，`jobs/prompts/
site_settings/announcements/...` 本身无父表，属正常，不该扣分）。

**新加的绊线确实会咬人**（构造 fixture 实测）：

| 输入 | 输出 | exit |
|---|---|---|
| 无参数 | `PG 版 27 处 / SQLite 版 27 处 ✓ 一致` | 0 |
| `--db zerofk.db`（8 表 0 外键） | `✖ 8 张表一处外键都没有…` + 修法提示 | **1** ✅ |
| `--db small.db`（3 表 0 外键） | 静默通过（`tables > 5` 阈值生效） | 0 |
| `--db apps/var/wangpai.db` | `表数 41 / 已声明外键列 27 处 / fk_check 通过` | 0 |

**但接线断了**：全仓库只有 `scripts/health.ps1:79` 带 `--db`。

- `package.json:27` → `"check:fk": "node scripts/check-fk.mjs"`（无 `--db`）
- `.github/workflows/ci.yml:59` → `run: node scripts/check-fk.mjs`（无 `--db`）

也就是说 `verify` 和 CI 只比对两份 DDL 文本，**永远不碰存量库**；`declared===0 && tables>5 → exit 1`
这条新分支在流水线上是死代码。下一轮若有人手滑跑了 `init-schema.mjs` 建出零外键库，CI 依然全绿。

### P0-2「`pool.connect()` 绕过事务串行队列」→ **半修（目标场景修好，同类漏洞还开着一扇门）**

自写并发探针（直接 import 真实 `apps/api/src/db.js`，`SQLITE_PATH` 指向 %TEMP% 副本）：

| 探针 | 期望 | 实测 | 结论 |
|---|---|---|---|
| A. 5 个并发 `tx()` | 全成功 | 全成功 | ✅ |
| B. 10 次并发各扣 10 分（初值 1000） | 900 | **900** | ✅ 无丢失提交 |
| C. tx 内写值后 throw | 回滚 | 回滚干净 | ✅ |
| D. `pool.connect()` | 被拒 | 抛 `pool.connect() 不支持 SQLite 驱动…` | ✅ |
| **E. tx 未提交期间用普通 `query()` 写入** | 成功落库 | **写进去又被别人的 ROLLBACK 一起回滚，静默丢数据** | ❌ |

探针 E 现场：事务 A 把 `k2` 改成 999 后 `sleep(60)` 再 throw；sleep 窗口内用普通
`db.query('UPDATE users SET credits=777 WHERE id=$1',['k1'])`。结果 `k1=100`（期望 777），
而 `k2` 正确回滚为 200。**根因是 `apps/api/src/db.js:151-157`：`query()` 不走 `sqliteTxChain`
（`db.js:160`、`:195-196` 只串行化 `tx()`），SQLite 单连接下普通写会落进另一个请求的
`BEGIN..COMMIT` 区间，然后被它的 `ROLLBACK` 吃掉。**

对照组排除「测试本身就是空转」：把 `db.js` 的 `const p = sqliteTxChain.then(run, run);` 换成
`const p = run();` 后，5 并发 tx 立刻报 4 个 `cannot start a transaction within a transaction`。
说明 `test/db.test.mjs` 那 4 例**有真实鉴别力**——只是没覆盖 E 这条路径。

> 结论：`generate.js`(2 处)/`notify.js`(1 处) 确实改成了 `db.tx()`，`pool.connect()` 也确实被堵死；
> 但「扣了款写了任务、结果被别人的事务回滚掉」这类账目错误**换个入口依然可复现**，且现网有 8 处
> 裸写正好踩在这条路径上（见 P0-2b）。

---

## 3. 扣分最重的三条

### ① 普通 `db.query()` 会被卷进他人事务并随之回滚 —— 静默丢数据（运行时质量 / 数据层）

`apps/api/src/db.js:151-157` 的 `query()` 不参与 `sqliteTxChain` 排队，而 SQLite 是单连接。
实测（探针 E）：一个慢事务内 `await sleep(60)`，窗口期内的普通写 `UPDATE users SET credits=777`
**返回成功但最终落值是 100**——它被那个事务的 ROLLBACK 一并撤销了。

踩在这条路径上的现网写入点（grep 实测，共 8 处）：

- `apps/api/src/pipeline.js:382`（`jobs` → failed）、`:387`（→ cancelled）、`:440`（→ pending 重试）、`:497`（启动时 running → pending 复位）
- `apps/api/src/admin-content.js:247`（`landing_videos`）、`:290`（`announcements`）、`:359`（`content_blocks`）

后果举例：用户提交生成 → 事务扣款成功 → 同一时刻 pipeline 的重试计数或后台 `jobs` 状态迁移被卷进
另一个请求的事务回滚 → **任务状态回退/丢更新**，而日志里一切都是 200。
修法方向（评估用，不代改）：让 `query()` 可选地走同一条链（或对写语句强制 `tx()`），并在
`test/db.test.mjs` 补一条「open tx 期间普通写」的断言——现在这 4 例覆盖不到。

### ② 外键门禁在流水线上是死代码（可运维性 / 数据层）

`scripts/check-fk.mjs` 的 `--db` 分支本身是好的（零外键 fixture 实测 exit 1），但 `verify` 与 CI
都不带 `--db`（`package.json:27`、`.github/workflows/ci.yml:59`），只有 `scripts/health.ps1:79` 带。
于是「41 表零外键」这个上一轮的 P0，**只要没人手动跑 health.ps1，回潮了也没人知道**。
把 P0 修在代码里却不接到门禁上，等于只修了一半——这是本轮扣分最重的可运维性项。
同类缺口：`apps/api/scripts/migrate.mjs`（156 行，写得很规范：版本表 + 事务 + 幂等 + `--status`）
在 `up.ps1` / `verify` / CI 里**一次都没被调用**，只有 `package.json:17` 的手动入口
`db:migrate`；而 `initSchema()` 用的是 `CREATE TABLE IF NOT EXISTS`，**加不了列**，老库只能靠人记得跑 migrate。

### ③ 安全面：口令可被降级、magic-link 可重放、模拟收银台没有生产开关（安全）

三处都能用两句话复现：

- **口令策略降级**：注册要求 ≥10 位且含字母+数字（`apps/api/src/routes/auth.js:155`），改密只查
  `String(newPassword).length < 8`（`apps/api/src/routes/user.js:46`）。先注册合规口令，再改成 8 位纯数字即通过。
- **一次性登录链接可重放**：`apps/api/src/routes/auth.js:243-248` 是 `SELECT ... used_at IS NULL` 之后
  再 `UPDATE ... SET used_at`，无事务、无原子条件更新；两个并发请求可同时通过校验，同一 token 双花。
- **自助入账无环境闸门**：`apps/api/src/routes/payments.js:74-110` 允许任意登录用户把**自己的**
  pending 订单直接置为 `paid` 并加飞行币。幂等闸门（`status='pending'` + 事务）做得很规范，
  但**没有任何环境开关**；`credit_logs.meta` 里会留 `via:'checkout-sim'`，事后可追，事前不拦。

配套的「做对了」的部分见 §5，那部分不该扣分。

---

## 4. 问题清单

### P0（数据/门禁完整性，建议本轮必修）

| # | 位置 | 问题 | 证据 |
|---|---|---|---|
| P0-1 | `apps/api/src/db.js:151-157` | `query()` 不排队，普通写会被他人事务 ROLLBACK 吞掉 | 探针 E：写入 777，实测 100 |
| P0-2 | `package.json:27`、`.github/workflows/ci.yml:59`、`scripts/health.ps1:79` | 存量库外键检查没进门禁，`--db` 分支在 CI 里是死代码 | 零外键 fixture 手动跑 exit 1，CI 里永远只跑「两份 DDL 一致」 |

### P1

| # | 位置 | 问题 |
|---|---|---|
| P1-1 | `apps/api/src/routes/user.js:46` | 改密只要求 8 位，注册要求 10 位+复杂度 → 策略可降级 |
| P1-2 | `apps/api/src/routes/user.js:30-31` | `email` 在 profile 白名单里，无格式/重复校验；撞 `UNIQUE` 抛错走 500 而非 400 |
| P1-3 | `apps/api/src/routes/auth.js:243-248` | magic-link consume 先查后改，无原子条件更新 → 并发双花 |
| P1-4 | `apps/api/src/routes/notify.js:92-96` | 兑换码 `used_count >= max_uses` 校验在事务之外（TOCTOU），`wp_redemptions_user_code` 唯一索引只挡同用户同码 |
| P1-5 | `apps/api/src/routes/payments.js:74-110` | 自助置为已付并入账，无生产环境开关 |
| P1-6 | `apps/api/test/api.test.mjs:482-484` | 12 次内没出现 429 就 `t.diagnostic` 早退，用例仍记 PASS —— **限流被关掉时这条安全断言是绿的** |
| P1-7 | `apps/api/src/routes/generate.js:136` | 响应已发出后才 `setTimeout(...,1500)` 入队；该窗口内进程重启 → 生成永久卡 `processing`，钱已扣，无对账任务 |
| P1-8 | `apps/api/src/server.js:710-712` | `startPipeline(1000)` 先于 `await ensureContentTables()` 执行，且后者缩进为 2 空格（异常痕迹），首 tick 可能撞到未建的表 |
| P1-9 | `apps/api/scripts/migrate.mjs`（无调用点） | 迁移脚本规范但未接 `up.ps1`/`verify`/CI；`initSchema()` 无法补列 |
| P1-10 | `apps/api/src/routes/notify.js:35-40` | `for` 循环里逐条 `await q()` 插入已读记录，N+1 写且无事务 |

### P2

| # | 位置 | 问题 |
|---|---|---|
| P2-1 | `.gitignore:51` | GBK 乱码行 `# ��ʱ commit message…`，整个文件非合法 UTF-8（885 B） |
| P2-2 | `NOTICE.md:64` | 声称 `shared/` 为原创目录，实际仓库**无此目录** |
| P2-3 | `NOTICE.md:54` | 依赖表列 `better-sqlite3`，`pnpm-lock.yaml` 里 0 处引用（实际用 `node:sqlite`） |
| P2-4 | `scripts/_pay-ssrf-check.ps1` | 全仓库零引用（`scripts/*.ps1`、`*.mjs`、`package.json` 均无） |
| P2-5 | `scripts/test-smoke.ps1:221-224`、`:247` | 端口 3200/3201/3202 写死在预检里，`-ApiBase` 无法整体重定向到隔离栈 |
| P2-6 | `scripts/test-smoke.ps1:273` | health 探针打 `$declaredHealth`（services.json 的绝对 3200），忽略 `-ApiBase` |
| P2-7 | `apps/api/src/server.js:2`、`:8` | 文件头注释仍写「Express + Postgres」「未覆盖：团队组织、管理端、开放 API v1」，而这三块早已实现并在 `:646-649`、`:667-668` 挂载 |
| P2-8 | `README.md:63` | 「CI 里跑的也是这些」与 `ci.yml` 不符——CI 不跑 `check:crossref`、`check:env`、`verify` 聚合、`smoke`、`build` |
| P2-9 | `README.md:75` | `test:api` 写「35 例」，实测 41 例（+ db 4 例 + prompt 8 例） |
| P2-10 | `README.md:82`、`:91-92` | 只把 `check:routes`/`smoke` 标为「需服务在跑」，漏了 `check:api`；而 `verify` 也不含 `check:api` |

---

## 5. 不该扣分的设计取舍（明确记下，下一轮请勿再提）

1. **41 表里 15 张 0 外键**：`users` 是被引用方；`jobs/prompts/site_settings/announcements/...` 本身没有父表可指。这是数据模型形状，不是偷懒。
2. **SQLite 用单连接 + JS 串行队列，不上连接池/better-sqlite3**：单写者模型是对的，`PRAGMA foreign_keys=ON` 还带读回校验（`db.js:62-66`，为 0 直接拒绝启动）。别建议换库。
3. **模拟收银台与模拟生成链路**：复刻项目没有真实支付渠道/模型供应商，这是明写的取舍（`payments.js:69-70` 注释、`credit_logs.meta.via='checkout-sim'`）。本报告扣的只是「缺生产开关」，不是「存在模拟」。
4. **不引 dotenv**：`README.md:99-101` 说得很清楚，`.env` 只是给人看的清单，真实生效靠 `up.ps1` 注入 `services.json` 的 env。这是取舍，不是缺陷。
5. **`check:env` 报的 13 个「文档有、代码未读」变量**：`.env.example` 里逐条标了 `[P1]` 并写明「当前源码零引用」——文档没撒谎，是扫描器的必然提示。
6. **`api.test.mjs` 里的 `t.diagnostic` 软跳过**：`:82`、`:368` 已由 `run.mjs` 预置数据（demo 有作品、团队有 member）实质消除，且注释自认过这段历史。只扣 `:482-484` 那条安全断言（P1-6）。
7. **`var/` 与 `apps/var/` 里的运行期垃圾**（30 MB 上传件、`.bak-*` WAL、若干 0 字节调试日志）：`gitignore` 实测全覆盖（`apps/var/wangpai.db` ← `.gitignore:11`），`git ls-files` 零命中。不入库就不扣分。
8. **`apps/web-canvas` 派生自 MIT 的 infinite-canvas**：`apps/web-canvas/LICENSE` 保留 MIT 原文与 `Copyright (c) 2026 basketikun`，`NOTICE.md:10-19` 逐条说明义务。合规义务已履行。
9. **`security headers` 用 20 行手写中间件而不是 helmet**：`server.js:333-360` 注释说明了原因（helmet 默认 CSP 会挡掉 Next HMR websocket 与本地静态资源）。实测响应头齐全（见 §6），这个选择是对的。
10. **`distDir: NEXT_BUILD ? '.next-build' : '.next'`**（`apps/web-main/next.config.mjs:12`）：实测 build 后 3201 仍返回 200、`next dev` 不受影响——dev/build 互踩这个老问题**已经真修好了**，不该再提。
11. **`verify` 里没有 `smoke`**：`smoke` 需要三服务在跑，`README.md:82` 已明说，CI 里也写了注释。分层门禁是对的；扣分只针对「build 也不在门里」。
12. **`extra.js` 用 `next('router')` 让 `/v1` 落到开放 API 路由**（`extra.js:270`）：写法别扭，但 `/api/v1` 是独立挂载点，这是避免前缀互抢的可行解。

---

## 6. 实测记录（可复现）

### 6.1 质量门

```powershell
# 基线 b1a752a + 中途工作树（此时无语法错误）
npm run verify            → EXIT=0
  api : ℹ tests 41 / pass 41 / fail 0 / skipped 0 / duration 899ms
  db  : ℹ tests 4  / pass 4  / fail 0
  main: Tests 28 passed (28)        canvas: Tests 15 passed (15)
  耦合: OK 扫描 1910 个文件，零越界引用
  外键: PG 27 处 / SQLite 27 处 ✓ 一致
  交叉: 后端 205 条路由 / 前端引用 100 个 ✓ 全部命中（另 76 条无人引用，仅提示）
  环境: 读取 36 个 / 文档 49 个 ✓ 全部文档化（另 13 个 [P1] 占位）

# 收尾时（HEAD 49ae08c + 另一个进程写入的半成品文件）
npm run verify            → EXIT=1
  69 × error TS 全部来自 apps/web-main/components/pages/canvas-editor/node-view.tsx
  → 说明门禁对语法错误是真红，不是假绿
```

### 6.2 构建（在真实仓库内跑，写的是 gitignore 覆盖的产物目录）

```powershell
cd apps\web-main; set NEXT_BUILD=1 && next build     → EXIT=0（20 条路由全部产出，.next-build 344 文件）
cd apps\web-canvas; vite build                        → EXIT=0（dist 24 文件 / 3.88 MB，built in 43.58s）

# build 之后，正在跑的 dev 服务是否被踩：
http://127.0.0.1:3201/  → 200 (147128 B)     ← next dev 未受影响
http://127.0.0.1:3202/  → 200                ← vite dev 未受影响
http://127.0.0.1:3200/api/health → 200 {"ok":true,...}
```

### 6.3 隔离启动（端口 3296，生产库**副本**，未触碰 3200/3201/3202）

```
PORT=3296  SQLITE_PATH=%TEMP%\wpaudit5\boot.db（apps/var/wangpai.db 的副本）  NODE_ENV=test
/api/health                → 200
headers                    → nosniff / X-Frame-Options: DENY / Referrer-Policy: no-referrer
                             X-Powered-By:（空，已 disable）
/api/v1/models  (无 key)    → 401        /api/admin/stats  (匿名) → 401
/api/v1/docs    (公开)      → 200        /api/prompts       (公开) → 200
PUT /api/user/profile + Origin: https://evil.example → 403（CSRF 兜底生效）
```

### 6.4 smoke 是否假绿

`-ApiBase` 指到关闭的 3297/3298 后跑 `scripts/test-smoke.ps1`：**EXIT=1，PASS=4 FAIL=12 SKIP=1**，
且每一行都先在源码里 `Select-String` 验证路由声明存在（输出里有 `declared at .\apps\api\src\server.js:656`）。
smoke 本身可信；可信度缺口只在「端口写死、`-ApiBase` 只覆盖一部分检查」（P2-5/6）。

### 6.5 清理

临时目录 `%TEMP%\wpaudit5` 已删；3296/3297/3298 全部 `open=False`；未对 3200/3201/3202 写入任何业务数据。

---

## 7. 与上一轮相比的真实变化

| 项 | 上一轮 | 本轮实测 |
|---|---|---|
| 存量库外键 | 41 表 0 外键 | **41 表 27 外键，0 违规** |
| `pool.connect()` | 三条路由绕过串行队列 | **已改 `db.tx()`，SQLite 下直接抛错** |
| 新增并发用例 | 无 | `test/db.test.mjs` 4 例，**经对照组证伪非空转** |
| 事务串行化的漏洞面 | 会话式事务 | **普通 `query()` 仍可被卷进他人事务（E 探针）** |
| dev/build 互踩 | 存在 | **已修（distDir 分离，实测有效）** |
| 安全响应头 / CSRF | 未核实 | **齐全，实测 403/头部** |
| 外键门禁接线 | — | **未接（verify/CI 均无 `--db`）** |
| 后端用例 | 40 | **41 + 4 db + 8 prompt** |

净变化：**67 → 74.5**。修掉的两个 P0 各兑现了一半到全部；同时新增一个同族 P0（普通 `query()` 被吞），
所以分数涨幅（+7.5）小于「两个 P0 全闭环」应得的幅度。

---

## 8. 下一轮只做三件事的建议

1. 让 `query()` 与 `tx()` 共用 `sqliteTxChain`（或写语句强制走 `tx()`），并在 `test/db.test.mjs` 补
   「open tx 期间普通写不被回滚」的用例——顺带把 `pipeline.js` 那 5 处裸写收进去。
2. `check:fk` 进 `verify`/CI 时带 `--db`（CI 里先用 `init-schema.mjs` 造库再跑），并让 `migrate.mjs --status`
   成为 `up.ps1` 的启动前置。
3. `user.js:46` 复用注册的口令策略；`auth.js:243` 改成
   `UPDATE magic_links SET used_at=now() WHERE token=$1 AND used_at IS NULL RETURNING *` 单语句；
   给 `payments.js` 的自助入账加一个生产环境开关（默认关）。
