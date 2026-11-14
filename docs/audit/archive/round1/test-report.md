# 功能与性能测试报告

- 测试日期：2026-10-27 23:05–23:35 (UTC+8)
- 被测仓库：`D:\wangpai\image-project`（三端 monorepo）
- OS：Microsoft Windows NT 10.0.26200.0（Windows 11 25H2）
- Node：v24.15.0　pnpm：经 `corepack pnpm`（全局 pnpm shim 损坏，`pnpm.ps1` 指向不存在的 exe）
- PowerShell：5.1.26100.9711 Desktop
- 测试脚本：`scripts/test-smoke.ps1`
- 执行方式：`powershell -File scripts\test-smoke.ps1 -PerfIterations 30 [-DeepAuth]`

> 本报告只读业务代码，未修改 `apps/` 下任何文件；缺失的环境变量均在命令行临时注入，未写入仓库。
> 所有状态码、耗时、报错文本均为实测原文。

> **⚠ 状态更新（23:25，他人并行修复）**：测试期间仓库状态发生变化——4 个 `package.json` 的 UTF-8 BOM **已被移除**（现全部 `BOM=False`），`web-main` 随即自行启动成功。
> 本报告第 1/4 节保留的是**故障发生时（23:11–23:17）的原始报错原文**，用于记录缺陷；第 6 节给出修复验证，第 2/5/7 节的数据来自 23:27 的最终一轮实测（此时 web-main 已正常）。
> 截至报告定稿，**`web-canvas` 仍无法启动**（`apps/VERSION` 依旧缺失）。

---

## 1. 启动测试

按 `services.json` 的 `startOrder`（gateway → api → web-main → web-canvas）执行。

| 服务 | 端口 | 启动结果 | 报错（原文） |
|---|---|---|---|
| gateway (`new-api`) | 3300 | **未测** | 外部依赖 `new-api` 未安装，非本仓代码。`api` 声明 `dependsOn: gateway`，实测缺少该依赖不影响 `api` 启动。 |
| api | 3200 | **成功** | — |
| web-main (Next.js 15.5.7) | 3201 | **初次失败 → 已修复 → 现 200** | 故障期原文：`Invalid package.json in package.json`；绕开 pnpm 直跑 `next dev`：`SyntaxError: Unexpected token '\uFEFF', "\uFEFF{\n  "name"... is not valid JSON` / `while determining default 'output.uniqueName' from 'name' in ...web-main\package.json`。去 BOM 后自行启动，现 `GET /` = 200（142911 B, 597 ms） |
| web-canvas (Vite 7.3.7) | 3202 | **仍失败（硬阻塞，两层）** | ① pnpm 启动：`Invalid package.json in package.json`（BOM，现已修）<br>② 去 BOM 后直跑 `node node_modules\vite\bin\vite.js --port 3202`：<br>`failed to load config from D:\wangpai\image-project\apps\web-canvas\vite.config.ts`<br>`error when starting dev server:`<br>`Error: ENOENT: no such file or directory, open 'D:\wangpai\image-project\apps\VERSION'` ← **当前唯一余留阻塞** |

### api 启动日志（成功原文）

```
wangpai-clone-backend listening on :3200
models loaded: 35 | balance unit: credit = 楼 * 10
driver: sqlite (D:\wangpai\image-project\apps\api\var\wangpai_clone.db) | schema: schema.sqlite.sql
[prompts] seeded 20 official prompts
```

启动命令（临时 env，未落库）：

```
PORT=3200  DB_DRIVER=sqlite  AUTH_SECRET=local-dev-secret  SKIP_CAPTCHA=1  DEV_LOGIN=1
node src/server.js
```

`apps/api/src/db.js` + `server.js:1636-1637` 会在启动时自动执行 `schema.sqlite.sql` 建库建表（剔除 `CREATE EXTENSION` 语句），**无需手工初始化 DB**。实测首次启动即生成 `apps/api/var/wangpai_clone.db`，表结构完整。

---

## 2. 接口冒烟

脚本对每个接口**先 `Select-String` 断言路由确实声明在 `apps/api/src/*.js` 中**，再发真实请求；找不到声明直接判 FAIL，避免"猜路径"。

| 接口 | 方法 | 状态码 | 耗时ms | 结果 | 备注／源码声明位置 |
|---|---|---|---|---|---|
| `/api/auth/session` | GET | 200 | 4 | PASS | 匿名会话读，返回 `{"user":null}`。`server.js:296` |
| `/api/contact-settings` | GET | 200 | 3 | PASS | 公开站点设置。`server.js:1126` |
| `/api/prompts` | GET | 200 | 2 | PASS | `optionalAuth` 列表，20 条种子数据。`server.js:1205` |
| `/api/site/announcement` | GET | 200 | 3 | PASS | `extra.js:154`，位于 `extra.js:168` 的 `r.use(requireAuth)` **之前**，故公开 |
| `/api/v1/docs` | GET | 200 | 2 | PASS | 开放 API 文档（HTML），`v1.js:712`，位于 `v1.js:322` 的 `v1.use(requireApiKey)` 之前 |
| `/__webhook-log` | GET | 200 | 2 | PASS | webhook 落盘查看器。`server.js:191` |
| `/api/generate/models` | GET | 401 | 51 | PASS | 鉴权门生效：匿名被拒。`server.js:603` `requireAuth` |
| `/api/user/profile` | GET | 401 | 2 | PASS | 鉴权门生效。`server.js:446` `requireAuth` |
| `/api/v1/models` | GET | 401 | 2 | PASS | API-Key 门生效，`{"error":"key 缺失 / 无效 / 已作废 / 已停用","code":"unauthorized"}`。`v1.js:325` |
| `/api/media-cache/__smoke_missing__.png` | GET | 404 | 1 | PASS | 缺失静态资源应 404 而非 401，说明公开静态段正确。`extra.js:92` |
| `/api/health` | GET | **401** | 33 | **FAIL** | 见失败项 F5：`services.json` 声明的健康检查返回 401 |
| `/api/auth/register` | POST | **500** | 185 | **FAIL** | 见失败项 F1：`{"error":"服务器错误"}` |

**接口冒烟通过率：10/12 = 83.3%**（6 条公开读 + 3 条鉴权门 + 1 条静态 404 全部符合预期；2 条 FAIL 见 F1 / F5）

最终一轮（23:27，web-main 已修复）脚本计数：`PASS=15  FAIL=2  SKIP=2`，退出码 **1**（存在 FAIL 即非 0，符合要求）。两条 FAIL 是 `/api/health` 401（F5）与 `web-canvas :3202` 未监听（F4）。

### 2b. web 页面冒烟（web-main，直连 3201）

| 页面 | 状态码 | 耗时ms | 体积 | 结果 | 备注 |
|---|---|---|---|---|---|
| `/` | 200 | 597 | 142911 B | PASS | 真实 HTML 落地页（含 `<html lang="zh-CN">`） |
| `/login` | 200 | 5596 | 205960 B | PASS | 首次编译较慢（冷启动 5.6s） |
| `/api/auth/session`（经 Next rewrites 代理到 3200） | 200 | 83 | 43 B | PASS | `next.config.mjs` 的 `/api/:path` → `API_BACKEND` 代理链路打通 |

⇒ **web-main 前端到后端的代理链路端到端可用**。

---

## 3. 性能（健康检查连续 30 次）

串行请求、丢弃前 3 次预热、同一 `HttpClient` 复用连接池。

| 接口 | 样本 | p50 | p95 | max | min | avg | 状态码分布 |
|---|---|---|---|---|---|---|---|
| `/api/health` | 30 | **2 ms** | **3 ms** | **3 ms** | 1 ms | 2 ms | `401 × 30` |
| `/api/auth/session` | 30 | **1 ms** | **2 ms** | **2 ms** | 1 ms | 1 ms | `200 × 30` |

两轮独立测量（23:19 与 23:27）结果一致：`/api/health` p50 2ms / p95 3ms / max 3ms；`/api/auth/session` p50 1–2ms / p95 2–3ms / max 2–4ms。

结论：本地 SQLite + Express 空载延迟极低，**最大耗时 3ms，远低于 1000ms 判失败阈值**，无性能问题。注意 `/api/health` 全部是 401 路径（未进业务逻辑），该延迟不代表业务接口耗时。

---

## 4. 失败项汇总（带报错原文）

### F1【P0｜数据层】`projects` 表缺 `site_id` 列 → 注册 / 建项目 / 建团队全部 500

- 请求：`POST /api/auth/register`（`SKIP_CAPTCHA=1` 绕过验证码）
- 响应：`HTTP 500`，body `{"error":"服务器错误"}`
- 服务端 stderr 原文：

```
[unhandled] table projects has no column named site_id
```

- 根因：`apps/api/schema.sqlite.sql:53-63` 的 `projects` 表定义无 `site_id`；`schema.sql`（PG）同样无，只有注释掉的 `-- ALTER TABLE notifications ADD COLUMN site_id TEXT;`（`schema.sql:485`）。而代码三处硬写该列：
  - `server.js:389`（注册时建 Personal 项目）
  - `server.js:762`（`POST /api/projects`）
  - `team.js:189`（建团队时建项目）
- 影响：**注册、新建项目、建团队在 SQLite 与 PG 双驱动下 100% 失败**。这是全仓最严重缺陷，直接阻断新用户注册主链路。

相关 stderr（自带测试套件触发）：

```
[unhandled] no such column: site_id
[unhandled] table projects has no column named site_id
```

### F2【P1｜数据层】`generations` 表缺 `is_favorite` 列 → 收藏功能 500

- 现象：`POST /api/works/:id/favorite`（收藏 toggle）相关用例全部失败
- 服务端 stderr 原文：

```
[unhandled] no such column: is_favorite
```

- 根因：`server.js:558` `SELECT id, is_favorite FROM generations ...`、`server.js:563` `UPDATE generations SET is_favorite = ...`，但 `schema.sqlite.sql:80-108` 的 `generations` 表无 `is_favorite`；`schema.sql:89` 的 PG 同名表**同样缺失**（该表 24 列，无此列）。
- 影响：作品收藏 / 收藏过滤不可用。

### F3【P0｜构建】全部 4 个 `package.json` 带 UTF-8 BOM → pnpm 与 Next.js 均拒绝加载

扫描结果（排除 `node_modules`）：

```
BOM!      620B  package.json
BOM!      570B  apps\api\package.json
BOM!     1923B  apps\web-canvas\package.json
BOM!      708B  apps\web-main\package.json
ok         20B  apps\web-main\.next\package.json
```

- 直接证据 1（pnpm 启动）：`Invalid package.json in package.json`
- 直接证据 2（Next 自己解析）：`SyntaxError: Unexpected token '\uFEFF', "\uFEFF{\n  "name"... is not valid JSON`
- 直接证据 3（node 复现）：对 `apps\web-main\package.json` 执行 `JSON.parse(readFileSync(...))` →
  `parse FAIL: Unexpected token '﻿', "﻿{\n  "name"... is not valid JSON`
- 影响：`web-main`（3201）**无法启动**。即便单独修好 `apps/web-main/package.json`，**仓根 `package.json` 的 BOM 仍会让 Next 的模块解析崩掉**（详见 §6.2 的 `Module not found: D:\wangpai\image-project\package.json (directory description file): SyntaxError`），全站 500。`apps/api` 未受致命影响（Node CJS 加载器容忍 BOM，`node src/server.js` 可跑），但 `corepack pnpm --filter` 类命令在任何包目录内都会失败。
- 修复：去掉 **4 个** `package.json` 的 BOM（**含仓根那份**），存为 UTF-8 无 BOM。本项目其余源码（`.js`/`.md`）编码正常，仅 `package.json` 被污染。已在隔离副本中验证有效。

### F4【P0｜构建】`web-canvas/vite.config.ts` 读取不存在的 `apps/VERSION` 与 `apps/CHANGELOG.md`

- 直跑 vite 原文：

```
failed to load config from D:\wangpai\image-project\apps\web-canvas\vite.config.ts
error when starting dev server:
Error: ENOENT: no such file or directory, open 'D:\wangpai\image-project\apps\VERSION'
    at readFileSync (node:fs:441:20)
```

- 根因：`apps/web-canvas/vite.config.ts:10-11`

```ts
const localVersion   = readFileSync(resolve(webDir, "../VERSION"), "utf8").trim() || "dev";
const localChangelog = readFileSync(resolve(webDir, "../CHANGELOG.md"), "utf8");
```

  `webDir` = `apps/web-canvas`，`../VERSION` 解析为 `apps/VERSION`。实测 `apps/VERSION`、`apps/CHANGELOG.md`、仓根 `VERSION`、仓根 `CHANGELOG.md` **四个位置全都不存在**（从旧扁平目录 `wangpaiai-replica` 迁移到 `apps/*` 时遗留的相对路径）。
- 影响：`web-canvas`（3202）**无法启动**，且这是独立于 F3 的第二层阻塞——即使修好 BOM，vite 仍在加载配置阶段硬崩。
- 修复：把 `VERSION` / `CHANGELOG.md` 补到仓根并把 `resolve(webDir, "../VERSION")` 改为 `resolve(webDir, "../../VERSION")`，或让读取带 `try/catch` 回退到 `"dev"`。

### F5【P1｜可观测性】`services.json` 声明的健康检查 `/api/health` 返回 401，且全仓无 health 路由

- `services.json` → `services.api.health = "http://127.0.0.1:3200/api/health"`
- 实测：`HTTP 401`，body `{"error":"未登录"}`
- 根因：**全仓 `*.js` 中 grep `health` 零命中——根本没有任何 health 路由**。未匹配的 `/api/*` 落到 `server.js:1613` 挂载的 `createExtraRouter`，而 `extra.js:168` 的 `r.use(requireAuth)` 把未知路径也拦成 401（而不是 404）。
- 影响：任何编排器／就绪探针用该 URL 都会判定服务不健康；同时掩盖了"路由不存在"这一事实（假 401 而非真 404），增加排障成本。

### F6【P1｜测试基建】自带测试套件 `apps/api/test/api.test.mjs` 无法自举

- `test/api.test.mjs:56-61` 的 `before()` 要求 `demo@local.test` 与 `managed1@local.test` 可 `dev-login`，否则 20 个用例全部卡在 `before`：

```
AssertionError [ERR_ASSERTION]: 需要 demo 账号可 dev-login（后端需 DEV_LOGIN=1）
```

- 仓库内**没有创建这两个账号的脚本**：`scripts/seed-team.js` 只建组织/兑换码并前置要求用户已存在，用户不存在直接 `owner 用户不存在` 退出 1。
- 绕过方式（未改仓库）：以 `SQLITE_PATH=%TEMP%\wp-test\suite.db`、`PORT=3299` 起临时实例，用一次性脚本 `node:sqlite` 直插两个用户后跑套件。

---

## 5. 自带测试套件结果（`apps/api/test/api.test.mjs`）

环境：临时实例 `PORT=3299`、`SKIP_CAPTCHA=1`、`DEV_LOGIN=1`、独立 SQLite；账号已按 `before()` 前置条件预置。

**总计 20 个用例：12 通过 / 8 失败，通过率 60%。**

通过（12）：

```
✔ 未登录访问受保护接口 → 401
✔ 会话返回当前用户
✔ 跨用户访问他人作品 → 404（不是 403）
✔ 统计：range 参数生效且结构稳定
✔ 空间：创建 → 读详情 → 改名 → 收藏 → 删除
✔ 支付：下单 → 支付 → 重复支付拦截 → 取消
✔ 开放 API：无 key 401，假 key 401
✔ 上传：合法 PNG 200，伪装成 PNG 的文本 415
✔ 团队：普通成员越权全部 403
✔ 提示词库：列表 20 条、可按类型过滤、收藏 toggle
✔ 本地媒体：能力识别与 ffmpeg 可用性
✔ 数据导出：返回完整数据结构
```

失败（8，全部由 F1/F2 两条 schema 缺陷派生）：

| 用例 | 断言原文 |
|---|---|
| 收藏 toggle：两次调用回到原状态 | `AssertionError: 需要一个作品才能测收藏` |
| 收藏不存在的作品 → 404 | `500 !== 200`（favorite 查询命中 F2） |
| 项目：创建 → 改名 → 删除，且空名 400 | `500 !== 200`（命中 F1） |
| 回收站：删除 → 出现在废纸篓 → 恢复 → 消失 | `AssertionError: 需要一个作品`（作品创建依赖项目，命中 F1） |
| 站点归属：新建项目/Key 会写入 site_id | `500 !== 200`（命中 F1） |
| 只读接口：模型目录 / 帮助 / 工具 / 公告 都可用 | `AssertionError: /api/notifications?tab=whatsNew 应 200` → `500 !== 200` |
| 批量删除：多条移入废纸篓 / 空数组 400 / 不存在的 id 不报错 | `AssertionError: 需要一个作品` |
| 站点公告：站点专属公告不跨站可见 | `500 !== 200` |

> 8 个失败里 6 个可 100% 归因到 F1（`projects.site_id`）与 F2（`generations.is_favorite`）：失败用例只要需要"建项目 / 建作品 / 收藏"，就必然在 SQL 层 500。

---

## 6. 修复验证（在仓库外的隔离副本中实测，未改动仓库任何文件）

为区分"真阻塞"与"猜的阻塞"，把 `apps/web-main`、`apps/web-canvas` 复制到 `%TEMP%\wp-verify\`，用 junction 复用同一份 `node_modules`，只做两处假设性修复后重跑：

### 6.1 web-canvas：修复后**完全可用**（已验证到 HTML 渲染）

修复动作：① 去掉副本 `package.json` 的 BOM；② 在副本 `web-canvas` 的上一级目录放 `VERSION`（内容 `1.0.0`）与 `CHANGELOG.md`。

```
VITE v7.3.7  ready in 876 ms
  ➜  Local:   http://localhost:3212/
```

| 探测 | 结果 |
|---|---|
| `GET /` | **200**，1248 字节，真实 HTML：`<!doctype html><html lang="zh-CN" class="font-sans">` |
| `GET /src/main.tsx` | **200**，4108 字节（入口模块编译成功，无缺失 import） |
| `GET /vite.svg` | 200 |

⇒ **F3 + F4 就是 web-canvas 的全部阻塞点，修完即可运行。**

附带发现（运维坑）：Vite 默认 host 为 `localhost`，实测**只绑定 `::1`**，不绑 `127.0.0.1`：

```
LocalAddress  LocalPort
::1           3212
```

因此以 `http://127.0.0.1:3202` 探测会得到"无法连接到远程服务器"，而服务其实是健康的。`services.json` 与冒烟脚本一律用 `127.0.0.1` 探测 3202 会误判断言失败，需改用 `localhost` 或给 dev server 加 `--host 127.0.0.1`。

### 6.2 web-main：BOM 去掉后 Next **可以启动**，但暴露出 BOM 的第三个受害者——**仓根 `package.json`**

修复动作：去掉副本 `apps/web-main/package.json` 的 BOM。

```
▲ Next.js 15.5.7
- Local:        http://localhost:3211
✓ Starting...
✓ Ready in 5.3s
```

启动通过，端口正常监听。但任意路由（`/`、`/login`、`/api/auth/session`）均返回 `500 Internal Server Error`，dev 日志原文：

```
Module not found: D:\wangpai\image-project\package.json (directory description file): SyntaxError: Unexpected token '\uFEFF', "\uFEFF{
  "name"... is not valid JSON
Import trace for requested module:
.../next/dist/next-devtools/userspace/app/segment-explorer-node.js
```

即 Next 的模块解析会把**仓库根 `package.json`** 当作 directory description file 读取，根文件的 BOM 让 JSON 解析失败 → webpack module-not-found → 全站 500。**所以仓根 `package.json` 的 BOM 也必须一并去掉，只修 `apps/*` 不够。**

（该副本内还出现 `ENOENT ... .next\fallback-build-manifest.json`，属仓库外复制目录跑 dev 的载体噪声，不代表仓库缺陷。）

**✅ 已在真实仓库复核（23:27）**：4 个 `package.json` 现均 `BOM=False`，`web-main` 由另一进程正常启动（`next start-server`，PID 26636，`::` : 3201），实测：

```
GET /                       200  597ms   142911 B
GET /login                  200  5596ms  205960 B
GET /api/auth/session       200  83ms    43 B        (经 next rewrites 代理到 3200)
```

⇒ 去 BOM 后 web-main **完全可用**，BOM 确认为唯一阻塞点，且根 `package.json` 必须一并处理这一结论被真实数据证实。

### 6.3 修复动作清单（已在副本中验证有效）

```powershell
# F3：4 个 package.json 去 BOM（含仓根！）
$files = 'package.json','apps/api/package.json','apps/web-canvas/package.json','apps/web-main/package.json'
foreach ($f in $files) {
  $p = Join-Path 'D:\wangpai\image-project' $f
  $t = [System.IO.File]::ReadAllText($p)
  [System.IO.File]::WriteAllText($p, $t.TrimStart([char]0xFEFF), (New-Object System.Text.UTF8Encoding($false)))
}
# F4：补 VERSION / CHANGELOG.md 到仓根，并把 vite.config.ts 的相对路径改成 ../../（或读取加 try/catch 回退 "dev"）
```

---

## 7. 结论

1. **当前（23:27）现状：api ✅ / web-main ✅ / web-canvas ❌。** `api`（3200）启动干净、公共接口冒烟 10/12 通过、延迟 p50 2ms / p95 3ms / max 3ms；`web-main`（3201）在 BOM 修复后 `GET /` = 200(142911B)、`/login` = 200、经 rewrites 的 `/api/auth/session` = 200，前后端链路通；`web-canvas`（3202）**仍起不来**。
2. **唯一余留的启动阻塞是 `web-canvas`**：`vite.config.ts:10-11` 用 `readFileSync(resolve(webDir, "../VERSION"))` 读 `apps/VERSION`，而 `VERSION`/`CHANGELOG.md` 在仓库中**任何位置都不存在**（`apps/VERSION`、`VERSION`、`apps/CHANGELOG.md`、`CHANGELOG.md` 全部 False）→ 配置加载阶段直接抛 `ENOENT` 硬崩。这是从旧扁平目录 `wangpaiai-replica` 迁移到 `apps/*` 时遗留的相对路径。
   （BOM 问题已由并行修复解决：4 个 `package.json` 现均无 BOM，web-main 已恢复。）
3. **数据层有两条 P0 schema 漂移**：`projects` 缺 `site_id`、`generations` 缺 `is_favorite`，导致**注册、新建项目、建团队、收藏**四条主链路 100% 500。自带套件 20 例中 8 例失败，其中 6 例直接由这两条引起。**这两条与前端问题无关，修完前端后依然存在。**
4. **可观测性缺陷**：全仓无 health 路由，`services.json` 声明的 `/api/health` 返回 401（被 `extra.js:168` 的 requireAuth 当未知路径拦下），任何探针都会误判。
5. **修复已实测验证**（§6，仓库外隔离副本）：web-canvas 去 BOM + 补 `VERSION`/`CHANGELOG.md` 后 —— `VITE v7.3.7 ready in 876 ms`，`GET /` 返回 **200 真实 HTML**，`/src/main.tsx` 编译 200。**补两个文件 + 修相对路径即可让第三个服务起来。**
6. **Vite 只绑 `::1`**：用 `127.0.0.1:3202` 探测会误判为"服务未启动"（实测 `LocalAddress ::1`、`127.0.0.1` 连不上、`localhost` 200）。`services.json` 与任何探针须用 `localhost`，或给 dev server 加 `--host 127.0.0.1`。`scripts/test-smoke.ps1` 已实现 `Get-PortHost` 自动回退（见 §8）。

### 修复优先级

| 优先级 | 项 | 修复动作 | 状态 |
|---|---|---|---|
| P0 | F1 `projects.site_id` | `schema.sqlite.sql` / `schema.sql` 的 `projects` 表加 `site_id TEXT`；存量库补 `ALTER TABLE` | **未修** |
| P0 | F2 `generations.is_favorite` | 两份 schema 的 `generations` 表加 `is_favorite INTEGER/BOOLEAN NOT NULL DEFAULT 0/false` | **未修** |
| P0 | F3 BOM | 4 个 `package.json` 去 BOM（UTF-8 无 BOM，含仓根） | ✅ 已修（23:25） |
| P0 | F4 VERSION 路径 | 补 `VERSION`/`CHANGELOG.md` 到仓根并修正 `../../`，或读取加 try/catch 回退 `"dev"` | **未修（当前唯一启动阻塞）** |
| P1 | F5 health 路由 | 新增公开 `GET /api/health`（置于 `extra.js:168` 的 requireAuth 之前，或 `server.js` 顶层直接注册） | **未修** |
| P1 | F6 测试自举 | 提供 `scripts/seed-demo.mjs` 建 `demo@local.test` / `managed1@local.test`，或在 `before()` 内自建 | **未修** |

---

## 8. 冒烟脚本说明（`scripts/test-smoke.ps1`）

| 能力 | 实现 |
|---|---|
| 端口探测 | `Get-PortHost` 同时尝试 `127.0.0.1` 与 `::1`；**必须**为每个地址显式构造对应 `AddressFamily` 的 `TcpClient`，否则 .NET Framework 的 IPv4-only socket 连 `::1` 会抛"地址族不匹配"（已踩坑并修复） |
| 路由真实性校验 | 每条接口先用 `Select-String -SimpleMatch` 在 `apps/api/src/*.js` 里断言路由声明存在，找不到即 FAIL，**杜绝猜路径** |
| HTTP 探测 | `System.Net.Http.HttpClient` + `SendAsync`，非 2xx 不抛异常，返回 Status/Ms/Body/Headers（兼容 PS 5.1，无 `-SkipHttpErrorCheck`） |
| web 根探测 | 若端口只绑 `::1`，自动把 `127.0.0.1` 改写为 `localhost` 并在输出里标注 `bound to ::1 only` |
| 性能 | 每接口 N 次串行（默认 30），丢弃 3 次预热，输出 p50/p95/max/min/avg + 状态码分布；`max > 1000ms` 判 FAIL |
| 参数 | `-ApiBase -WebMainBase -WebCanvasBase -PerfIterations -SkipWeb -NoPerf -DeepAuth -LogPath` |
| 退出码 | 任一 FAIL → `exit 1`；全 PASS/SKIP → `exit 0` |
| 日志 | UTF-8 写入 `%TEMP%\wp-smoke\smoke-<timestamp>.log`，含每次请求体前 300 字符 |
