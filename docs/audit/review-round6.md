# 第六轮独立代码审核报告

- 审核对象：`D:\wangpai\image-project`（main 分支）
- 审核基线：**HEAD = `3108881` `feat(api): /api/health 真摸数据库，库不通时返 503`**（证据主体采自 `6e92033`；收尾时仓库又前进 4 个提交，见 §0）
- 审核时间：本轮
- 环境：Windows 10/11 + PowerShell 5.1（本机无 `pwsh`）、`node v24.15.0`、`corepack 0.34.6`、pnpm 9.15.0
- 纪律：全程只读；唯一写入为本文件。临时实测全部使用 `$env:TEMP\wp-audit6` 下的库副本与 3294 / 3298 两个端口；未触碰 3200 / 3201 / 3202，未改动 `apps/var/wangpai.db`（实测结束后其 mtime 未变）。

## 0. 关于「基线在审核过程中前移」

开始审核时 `git status --short` 为 ` M scripts/api-check.mjs`，HEAD 为 `ff27f12`。审核期间仓库一直在动，前后落了六个提交：

```
3f7202b refactor(web-main): API 文档页 1965 行按章节拆到 apidocs/parts/
6e92033 test(api): api-check --self 自举实例，不再依赖本机已起服务
8ade572 test(web-canvas): 补 39 例画布几何单测，覆盖分组/吸附/连线方向
cee7932 test(web-main): 补 9 例文案字典单测，把「漏翻译」变成可断言的
403a732 feat(ops): 数据库热备份脚本 + README 补齐迁移/备份/恢复
3108881 feat(api): /api/health 真摸数据库，库不通时返 503
```

处理方式：**门禁、探针、SSRF、事务队列、迁移幂等这些重证据取自 `6e92033`；最后四个提交带来的变化我逐条重跑并回填了分数**（重跑项：`test:main` 37 例 / `test:canvas` 97 例、`README.md:161` 的审核报告索引、`/api/health` 实现、备份脚本）。早前基于 `ff27f12` 的初判已作废，更正见 §8。

审核收尾时 `git status --short` 只有一行：

```
?? docs/audit/review-round6.md        <- 本报告，唯一改动
```

工作树干净。审核中途出现的两个非本报告条目——未跟踪的 `apps/web-canvas/tests/media-size.test.ts` 与未提交的 `apps/api/src/server.js`（health 摸库那处）——都在收尾前被 `8ade572` / `3108881` 收进版本库并已跟踪：

```
$ git ls-files apps/web-canvas/tests
apps/web-canvas/tests/canvas-focus-viewport.test.ts
apps/web-canvas/tests/canvas-node-geometry.test.ts
apps/web-canvas/tests/image-thumbnail.test.ts
apps/web-canvas/tests/media-size.test.ts
apps/web-canvas/tests/model-selection.test.ts
```

因此「未跟踪文件导致本机与 CI 用例数不一致」这条扣分，在最终基线上**已消失**（中间基线曾记 0.25，现按 HEAD 计分）。我没有手工还原任何文件，也没有把这些改动算成自己的。

### 0.1 收尾时工作树上又出现两处**别人未提交**的改动

写完主体报告、做最后一次 `git status` 时，工作树变成：

```
 M apps/api/src/db.js        (51 行改动)
 M apps/api/src/v1-media.js  (69 行改动)
?? docs/audit/review-round6.md   <- 本报告
```

**这两处都不是我写的（我全程只写本文件）**，而且恰好是冲着本报告 §5 #1 与 #2 去的：

- `apps/api/src/v1-media.js` 新增 `expandIPv6()` 做真展开，注释里直接写「第六轮审核正是用 `[::ffff:127.0.0.1]` 与 `[::ffff:a9fe:a9fe]` 端到端打穿了 SSRF 防护」。
- `apps/api/src/db.js` 引入 `node:async_hooks` 的 `AsyncLocalStorage` 标记「当前异步上下文已在事务里」，事务内调用直接复用当前连接而不排队；并加 `SQLITE_TX_TIMEOUT_MS`（默认 30s）。

两者都是正确方向的修法，但**未提交、未跑测试、未进门禁**，因此**不计入本轮分数**（评分基线是 `3108881` 的已提交状态）。读到这份报告的人请注意：如果你在 `3108881` 之后的提交里看到这两处，§5 #1 / #2 应当相应撤销 —— 撤销后安全维度可回到 18.5/20、运行时回到 14.25/15，总分上限约 **90**，实际值取决于它们是否带回测试与门禁。
---

## 1. 总分

# 85.0 / 100（上一轮 74.5）

## 2. 八维分数

| 维度 | 满分 | 本轮 | 上一轮 | 变化 |
|---|---|---|---|---|
| 构建与启动 | 15 | **14.5** | 13.5 | +1.0 |
| 测试 | 15 | **13.0** | 11.0 | +2.0 |
| 安全 | 20 | **15.0** | 12.5 | +2.5 |
| 数据层 | 10 | **8.5** | 6.5 | +2.0 |
| 架构整洁 | 10 | **7.5** | 7.0 | +0.5 |
| 运行时质量 | 15 | **12.75** | 11.0 | +1.75 |
| 文档与合规 | 10 | **9.0** | 7.5 | +1.5 |
| 可运维性 | 5 | **4.75** | 4.0 | +0.75 |
| **合计** | **100** | **85.0** | 74.5 | **+10.5** |

### 2.1 构建与启动 —— 14.5 / 15

亲手跑完全部十道门（脚本 `%TEMP%\wp-audit6\gates.ps1`，日志 `%TEMP%\wp-audit6\gates.log`），**十条全绿**：

```
===== END typecheck      exit=0 secs=15 =====
===== END lint           exit=0 secs=16 =====
===== END test-api       exit=0 secs=9  =====
===== END test-main      exit=0 secs=4  =====
===== END test-canvas    exit=0 secs=6  =====
===== END check-coupling exit=0 secs=65 =====
===== END check-crossref exit=0 secs=1  =====
===== END check-env      exit=0 secs=0  =====
===== END build-main     exit=0 secs=82 =====
===== END build-canvas   exit=0 secs=61 =====
ALLDONE
```

启动也亲手验过：把 `apps/var/wangpai.db` 复制到 `%TEMP%\wp-audit6\live.db`，以 `PORT=3294 DB_DRIVER=sqlite SQLITE_PATH=<副本> LOG_DIR=<temp> DEV_LOGIN=1 SKIP_CAPTCHA=1` 起 `apps/api/src/server.js`，`/api/health` **0 秒即 200**，进程正常退出后端口立即释放：

```
api pid=29980
health 200 after 0s
...
port 3294 listening after kill: False
```

`build-main`（Next 15）产出：shared JS **103 kB**，最大页面 `/canvas/[id]` **195 kB**，`/generate` 114 kB，其余 103–116 kB —— 对一个画布类应用属正常水位，无异常膨胀。

扣 0.5：
- `engines` 只声明在根 `package.json`（`{"node":">=22"}`、`packageManager: pnpm@9.15.0`），三个子包 `apps/api|web-main|web-canvas/package.json` 的 `engines` 均为 `null`，单独 `cd apps/api && npm i` 不受约束。
- 本机实跑 `node v24.15.0`，文档与 CI 定位 22；本轮**未在 Node 22 上复跑**，属未验证项而非失败项，仅记轻扣。

### 2.2 测试 —— 13.0 / 15

实测用例总数（最终基线 `3108881` 重跑）：**后端 57（HTTP 契约 43 + 单测 14）、web-main 37（2 文件）、web-canvas 97（5 文件）**。

```
$ corepack pnpm --filter @wangpai/web-main  test   ->  Test Files 2 passed (2)   |  Tests 37 passed (37)
$ corepack pnpm --filter @wangpai/web-canvas test  ->  Test Files 5 passed (5)   |  Tests 97 passed (97)
```

后端 43 条契约覆盖面确实硬，逐条读过输出，包含：

```
跨用户访问他人作品 → 404（不是 403）
开放 API：scope 不足时 403 而不是 401
开放 API：缺参数/坏参数返回 4xx，不返回 5xx
CSRF：外部 Origin 的写请求被拒 403
登录限速：第 11 次起 429
magic-link：同一 token 并发消费只能成功一次（原子消费）
改密：弱口令被拒
上传：合法 PNG 200，伪装成 PNG 的文本 415
并发提交：5 个 /api/generate 同时打进来，全部成功且每个只扣一次钱
```

单测 14 条里针对本轮两个 P0 的直接回归：

```
tx(): 5 个并发事务全部成功（串行化生效）
tx(): 中途抛错必须整体回滚
pool.connect(): SQLite 下明确拒绝，避免绕过串行队列
query(): 普通写入不会被别人的事务回滚吞掉
启动对账：卡住的 processing 记录被判失败并全额退款（3644ms）
```

另有 6 道静态门（coupling / crossref / env / check-fk / schema diff 等）补位，这部分给足分。

扣 2.0：

- **-1.0 ｜ 两个前端仍然只有纯函数单测，零组件渲染、零 E2E**。`web-main` 两个测试文件是 `lib/__tests__/api-v1.test.ts`（28 例）与文案字典测试（9 例）；`web-canvas` 五个文件全是 `src/lib/` 下的几何/尺寸/键盘/模型选择的纯函数（`canvas-focus-viewport` / `canvas-node-geometry` / `image-thumbnail` / `media-size` / `model-selection`）。合计 **134 例里没有一例挂载 React**。而前端有 3238 行 + 1544 行 + 1393 行三处巨石（见 §2.5），水合、状态机、拖拽交互这些最易出错的部分测不到。
- **-1.0 ｜ 无覆盖率门**：`apps/api/package.json` 的 `test` 是 `node test/run.mjs && node --test test/db.test.mjs test/prompt.test.mjs test/reconcile.test.mjs`，没有 `--experimental-test-coverage`，也没有 c8 阈值；前后端都没有「低于 X% 就红」的约定。`check-crossref` 自报「76 条后端路由未被前端引用」，说明存在大块无人从任何角度触及的面。

（原本还有一条「43 例画布测试不在版本控制里」，在最终基线上已被 `8ade572` 修复：`git ls-files apps/web-canvas/tests` 现列出 5 个文件，那 43 例已跟踪。撤销该扣分。）

### 2.3 安全 —— 15.0 / 20

先说**真修好了的**（全部亲手复核，见 §3、§4 之外的条目）：

| 项 | 证据 |
|---|---|
| 外键运行期强制 | `apps/api/src/db.js:56-66` `PRAGMA foreign_keys = ON` 后**回读校验**，仍为 0 就 `throw new Error('SQLite 未能启用 foreign_keys…拒绝在无约束状态下运行')` |
| CSRF 兜底 | `apps/api/src/server.js:402-423`，仅拦写方法，外部 Origin → 403 `跨站请求被拒绝（Origin 与本站不一致）` |
| 安全响应头 | `apps/api/src/server.js:358-374` nosniff / `X-Frame-Options: DENY` / `Referrer-Policy: no-referrer` / `Permissions-Policy` / CORP；`/api`（除 docs）加 `default-src 'none'`；prod 加 HSTS |
| 静态目录 nosniff | `apps/api/src/server.js:675-681` `/uploads`、`/media-cache` |
| 上传嗅探 | `apps/api/src/routes/storage.js:25-31` 魔数表 + 流式落盘 + sha256 命名；SVG 不认 → 415 |
| 越权派生媒体 | `apps/api/src/routes/storage.js:112-121` 校验 `g.user_id === req.user.id` |
| JWT 撤销 | `apps/api/src/server.js:429-453` 校验 `claims.tokenVersion !== user.token_version` |
| 无明文密钥兜底 | `apps/api/src/server.js:38-45` 生产缺 `AUTH_SECRET` 直接 `throw new Error('AUTH_SECRET is required in production')` |
| `/api/v1` scope | `apps/api/src/v1.js:121-144` Bearer + `key_hash` + `revoked_at IS NULL`，缺 scope 返 **403 不是 401** |
| `/api/v1` 限速与配额 | `apps/api/src/v1.js:294-310` 按 `apiKey.id` 分桶；`:540-559` idempotency + `dailyCap` |
| 日志 PII 脱敏 | `apps/api/src/log.js:219-249` 键名正则 + 邮箱保留首字母掩盖 |
| 模拟收银台开关 | `apps/api/src/routes/payments.js:28-30`、`:84-85` 关闭时 501 |
| magic-link 原子消费 | `apps/api/src/routes/auth.js:247` 单条条件 UPDATE |
| dev 端点回环校验 | `apps/api/src/server.js:685-687` 仅 `DEV_ENDPOINTS_ENABLED` 时挂 `/__diag/boom`；`/__webhook-sink`、`/__webhook-log` 均有 `isLoopbackRequest()` |

扣 5.0，主因一条已端到端打穿的 SSRF 绕过：

**（1）-3.5 ｜ SSRF 守卫被 IPv4-mapped IPv6 绕过 —— 高危，已实证**

`apps/api/src/v1-media.js:143-152` 的 `isForbiddenIp()`：IPv4 分支覆盖 10/127/0/172.16-31/192.168/169.254/100.64-127/≥224，但 **IPv6 分支只判 `::1`、`fe80*`、`fc*`、`fd*`、`::`**，漏了 `::ffff:` 形式。`apps/api/src/v1-media.js:154-171` 的 `assertPublicUrl()` 对 `net.isIP(host) === 6` 直接交给 `isForbiddenIp`，于是映射地址全部放行。

纯函数探针（`%TEMP%\wp-audit6\probe-ssrf.mjs`）：

```
isIP=6 host=::ffff:7f00:1           isForbiddenIp=false assertPublicUrl=ALLOWED  <- http://[::ffff:127.0.0.1]:8080/x
isIP=6 host=::ffff:a9fe:a9fe        isForbiddenIp=false assertPublicUrl=ALLOWED  <- http://[::ffff:169.254.169.254]/latest/meta-data/
isIP=4 host=127.0.0.1               isForbiddenIp=true  assertPublicUrl=blocked(no private / loopback / metadata hosts)  <- http://127.0.0.1/
```

端到端探针（`%TEMP%\wp-audit6\probe-ssrf2.mjs`：本地 127.0.0.1:3298 上起一个返回 `INTERNAL-SECRET-MARKER` 的服务，再交给真实 `fetchPublic()` 去抓）：

```
listener on 127.0.0.1:3298
via [::ffff:127.0.0.1]: {"ok":true,"body":"INTERNAL-SECRET-MARKER"}
via 127.0.0.1         : {"ok":false,"why":"could not fetch url: no private / loopback / metadata hosts"}
```

同一个 `fetchPublic` 同时被 `/api/v1` 的「参考素材 URL」抓取和 `apps/api/src/webhook.js:66-74` 的投递前校验复用 —— 也就是说，一个持有 `generations:write` scope 的 key 可以把 `base_url`/素材 URL 写成 `http://[::ffff:a9fe:a9fe]/latest/meta-data/iam/security-credentials/` 拿云凭据，或打内网任何 HTTP 服务。修复方式明确：在 `assertPublicUrl` 入口先做 `::ffff:a.b.c.d` 解映射再判。

`webhook.js` 本身的质量是好的（`:89-101` `redirect:'manual'` + `AbortSignal.timeout(15_000)`；`:84` 带时间戳的 HMAC；`:14` 指数退避 8 次），所以扣的不是「没做守卫」，而是「守卫在最有价值的目标上失效」。

**（2）-0.75 ｜ 生产态不拒绝弱/占位 `AUTH_SECRET`**

`.env.example:42` 写着 `AUTH_SECRET=local-dev-secret`；`apps/api/src/server.js:40-45` 只判「有没有」，生产只要给了值就放行。照抄示例文件上线，就是一个仓库内公开的 16 字符 JWT 签名密钥，任意用户会话可伪造。建议在 production 下额外拒绝长度 < 32 或等于示例值的密钥。

**（3）-0.75 ｜ 头像上传错标扩展名与 MIME**

`apps/api/src/routes/storage.js:92`：

```js
const ext = purpose === 'avatar' ? 'jpg' : hit.ext;
```

PNG 头像会被存成 `.jpg`、`uploads` 表登记 `image/jpeg`（`MIME_OF[ext]`），配合 `/uploads` 的 `nosniff`，浏览器会直接拒绝渲染 —— 一个功能性安全降级（用户头像变裂图），不算漏洞但确实是缺陷。

### 2.4 数据层 —— 8.5 / 10

扎实的部分（全部实测）：

- **外键真在跑**：`apps/api/src/db.js:56-66` 的「PRAGMA 后回读 + 不符即 throw」是本轮最漂亮的修复之一；生产库实测 41 表 / 27 处外键 / 0 孤儿。
- **两份 schema 无实质漂移**：`node scripts/check-fk.mjs` 报 `PG 版 27 处 / SQLite 版 27 处 / ✓ 完全一致`。
- **迁移真幂等**：生产库副本连跑两次 → `已应用 2 条 / 共 2 条` 然后 `没有待执行的迁移`，均 `exit=0`；另外造了一个只含 7 张裸表的最小库强制真做 ALTER，输出 `+ users.site_id TEXT` … `+ generations.is_favorite INTEGER NOT NULL DEFAULT 0`、`[migrate] done, 2 条迁移已应用`、`exit=0`，第二次 `没有待执行的迁移` `exit=0`。**事务内自锁的老坑确认不再复现**。
- **索引覆盖良好**：运行库副本 `sqlite_master` 共 64 个索引（15 个显式 + 49 个 UNIQUE/PK autoindex）。`EXPLAIN QUERY PLAN` 实测热路径全部走索引：

```
api_keys by key_hash    -> SEARCH USING INDEX sqlite_autoindex_api_keys_2
users by email          -> SEARCH USING INDEX sqlite_autoindex_users_2
idempotency_keys        -> SEARCH USING INDEX sqlite_autoindex_idempotency_keys_1
generations history     -> SEARCH USING INDEX idx_generations_user
credit_logs by user     -> SEARCH USING INDEX idx_credit_logs_user
```

- `apps/api/src/db.js:216-235` 的 `pool.query` 真的转调串行 `query()`，`pool.connect()` 在 SQLite 下直接抛错 —— **没有旁路**。

扣 1.5：

- **-0.75 ｜ `apps/api/scripts/migrate.mjs` 的修复只兑现一半**：`:135` 在「没有待执行的迁移」分支仍是 `process.exit(0)`，只有 `:142` 改成了 `process.exitCode`。同一文件里的注释明确说 `process.exit` 会让 stdout 管道里的日志丢掉，那这条分支的日志照样会丢。另有 `:112-117` 的 `driver === 'pg' ? 'INSERT …' : 'INSERT …'` 两支字符串**字面完全相同**（死三元，读代码时极易误判成有方言差异）。
- **-0.5 ｜ `admin-content.js` 的 JSONB 写入**：`apps/api/src/admin-content.js:308-320` 对 `PUT /content/site-settings` 一律 `String(v)` 写库。PG 侧该列是 JSONB —— 传对象会存成 `"[object Object]"`，传 `null` 会撞 NOT NULL。
- **-0.25 ｜ `site_settings` 只在 PG DDL 里**：`apps/api/schema.sql` 有、`apps/api/schema.sqlite.sql` 没有，靠 `apps/api/src/admin-content.js:47` 运行期 `CREATE TABLE IF NOT EXISTS` 补，`apps/api/src/server.js:713` 在 listen 前 `await ensureContentTables()`。功能可用，但「两份 schema 是权威定义」这句话对这张表不成立。

### 2.5 架构整洁 —— 7.5 / 10

加分项是硬的：`check-coupling` 实测 `OK 扫描 1941 个文件，零越界引用`（耗时 65s，不是空跑）；`check-crossref` 把 205 条后端路由和 100 个前端 `/api` 路径对上了；`apps/api/src/lib/` 已抽出 `password.js`（20 行，`MIN_PASSWORD_LENGTH = 10`，注册与改密共用）、`prompt.js`、`view.js`。`CanvasEditor.tsx` 与 `ApiDocsV1Content.tsx` 的拆分是真的：前者 3969 → **1501** 行，后者 1965 → **117** 行（拆到 `apps/web-main/components/pages/apidocs/parts/{Intro,GettingStarted,Endpoints,Closing}.tsx`）。

扣 2.5：

- **-1.75 ｜ 前端仍有四处巨石**（`git ls-files` + 行数实测，均为**已跟踪**文件）：

```
apps/web-canvas/src/pages/canvas/project.tsx                        3238
apps/web-main/components/pages/canvas-editor/style.ts               1812   (纯样式表)
apps/web-canvas/src/components/agent/local-agent-panel.tsx          1544
apps/web-main/components/pages/CanvasEditor.tsx                     1501
apps/web-main/components/pages/GenerateVideoContent.tsx             1393
apps/web-main/components/pages/GenerateContent.tsx                  1393
apps/web-main/components/pages/GenerateImageContent.tsx             1093
apps/web-canvas/src/services/api/model-plugin.ts                     953
apps/web-main/components/pages/apidocs/parts/Endpoints.tsx           946
```

`CanvasEditor.tsx` 从上轮自称的 1589 减到 1501（减了 88 行），但旁路新增了 1812 行的 `canvas-editor/style.ts`，整体只是**位移**。`project.tsx` 3238 行是本仓库最大的单文件，且它是画布核心。`GenerateContent.tsx` 与 `GenerateVideoContent.tsx` 行数相同但内容不同（`git hash-object` 前缀 `5A80A16C…` vs `FEC284B2…`，首行分别是 `// Source capture: …main_generate.html` 与 `…main_generate_video.html`），确认是两份独立的抓站产物重写，不是复制 —— 但这恰好解释了为什么它们没法复用。`style.ts` 1812 行纯样式不计入「逻辑巨石」，故未按 4 处扣。

- **-0.75 ｜ 没有架构 / 取舍说明文档**：`docs/` 只有 7 个文件（`融合计划-v2.2.md`、`audit/README.md`、`audit/review-round4.md`、`audit/review-round5.md`、`archive/` 三份）。本报告 §6 列出的那些「刻意取舍」目前只散落在 README 段落和代码注释里，没有一处集中说明，新人无法判断哪些是设计、哪些是债。

### 2.6 运行时质量 —— 12.75 / 15

强证据：我在 3294 上起了一个**带真实库副本的完整实例**，让 `scripts/api-check.mjs --base http://127.0.0.1:3294` 全量打了一遍：

```
发现 145 条 API 路由（源码静态提取）
已通过 /api/dev/login 取得会话 cookie

✓ 290 次请求全部无 5xx、无「404 HTML」
```

145 路由 × 2 种身份 = 290 次真实请求，**零 5xx、零「404 HTML」**。这比任何静态阅读都有说服力。

配套的几处也逐条读过：`apps/api/src/server.js:691-703` 的错误中间件按 `status` 分流，4xx 打 `log.warn('request.rejected')` + 原样回传，只有真 5xx 才 `log.error('[unhandled]')`，`entity.parse.failed` 特判成「请求体不是合法 JSON」；`apps/api/src/server.js:258-286` 用 monkey-patch `express.Router` 给每个 handler 包 `.catch(next)`，堵住了 Express 4 不捕获 async 异常的老坑；`apps/api/src/routes/notify.js:132-143` 的 SSE 在 `req.on('close')` 里 `clearInterval(ping)` + `bus.off`，无长连接泄漏；`apps/api/src/routes/generate.js:229-243` 的启动对账按 `STUCK_MS = 10 * 60_000` 判失败并 `failAndRefund`，`apps/api/src/server.js:720` 在 listen 回调里 `.catch(log.error)`。

扣 2.25：

- **-1.5 ｜ 事务串行队列没有重入检测，也没有超时 —— 自锁会永久挂死整条链**

`apps/api/src/db.js:152-214` 的 `sqliteTxChain` 只做了「排队 + 清空」，没有「当前是否已在事务内」的标记，也没有 `Promise.race` 超时。探针 `%TEMP%\wp-audit6\probe-selflock.mjs` 三项**各 3 秒全部超时**：

```
A tx 内调模块级 query():   超时（永久自锁）
B tx 内嵌套 tx():          超时（永久自锁）
C 自锁后普通 query():      超时（永久自锁）
```

后果不是「一个请求 500」，而是**此后所有请求永久 pending**，不报错、不超时、日志无痕，进程因事件循环空转甚至可能 `exit 0`（这正是上一轮 migrate.mjs 那个「静默 exit 0」的成因）。`apps/api/scripts/migrate.mjs:72-77` 的注释已经把这个坑写下来了，但只防住了 migrate 一条路径。

我逐一核对了现存全部 7 处 `tx(` 调用点（`apps/api/src/routes/generate.js:106,206`、`apps/api/src/routes/notify.js:102`、`apps/api/src/admin.js:103`、`apps/api/src/pipeline.js:339`、`apps/api/src/v1.js:379,616`），**当前没有一个是错的**：事务体内只用 `c.query` / `charge(c, …)`；`apps/api/src/admin.js:26` 的 `audit()` 虽然内部用模块级 `q()`，但调用点是 `:106`，在 `tx` 于 `:105` 关闭之后；`apps/api/src/v1.js:616-641` 的事务块只含 `c.query`，`webhooks.enqueue` 在 `:643-645`、`enqueue(id)` 在 `:648`。所以这是**待爆的雷而非当下故障**，按「设计缺少护栏」扣。

- **-0.5 ｜ 崩溃处理器只记日志、永不退出**（`apps/api/src/log.js:274-284`）

```js
process.on('uncaughtException', (err) => {
  log.error('process.uncaughtException', { err });
  // 不退出：让运维看到日志后决定；Node 默认行为是退出，这里显式保留进程
});
```

注释态度是清楚的，但把 `uncaughtException` 吞掉意味着一个状态已不确定的进程继续对外服务（可能带着半提交的内存态/悬挂的串行链）。至少应区分「进程级不可恢复」与「请求级」，前者退出让 supervisor 拉起。

- **-0.25 ｜ `webhook_deliveries` 缺复合索引**：`SELECT id FROM webhook_deliveries WHERE generation_id=… AND status='pending'` 的 `EXPLAIN QUERY PLAN` 是 `SCAN webhook_deliveries`，是全库唯一一处 SCAN。小表，故只记轻微。


### 2.7 文档与合规 —— 9.0 / 10

主体是好的：`README.md` 160 行，`corepack pnpm verify` 一行跑完所有门的说法与 `package.json` 一致；`check:fk` 的描述（「两份 schema 一致 + 实体检查默认存量库，零外键即失败」）与实测行为完全吻合；`check-coupling`（1900+ 文件，实测 1941）、`check:crossref`（100 个路径，实测 100）、`test:api` 57 例（实测 57）都对得上；「CI 是 `verify` 的超集，只多在 Linux 上重建一次空库」与 `.github/workflows/ci.yml` 逐条对得上；「`check:routes` / `smoke` 不进 CI」也对得上。`NOTICE.md`（2845B）与 `LICENSE`（1379B）都在，README `:9` 与 `:158` 的许可表述一致。

`.env.example` 这一项要给高分：`check-env` 实测「源码读取 38 个 / `.env.example` 列出 51 个 / ✓ 所有被读取的环境变量都已文档化」，双向对齐、零漂移（早先怀疑的 `VITE_BASE` 也在清单内）。「没有引入 dotenv」在 `.env.example` 里写明，属已声明的取舍。

扣 1.0：

- **-0.5 ｜ `README.md:81` 的数字过期**：写 `check:env` 覆盖「36 个变量」，实测输出 `源码读取 38 个`、`.env.example` 列出 51 个。三个数字没有一个能和 36 对上。
- **-0.5 ｜ `README.md:77` 的用例数严重滞后**：写 `test:canvas` 「15 例」，最终基线实跑 **97 例**（5 个文件）。同一张表里 `test:api` 的 57 例是对的，说明不是风格问题，是没跟着改。

（原本还有一条「文档索引把 round4 写成最近一轮」，在最终基线上已被修好 —— `README.md:161` 现在写 `review-round5.md | 最近一轮独立审核报告（74.5/100）`，`:162` 把 round4 降为「上一轮」。撤销该扣分。）

### 2.8 可运维性 —— 4.75 / 5

真修好的：

- `scripts/health.ps1:72-81` 的外键门带 `--db` 打真库，`:79` `& node $fkScript --db $dbFile`，`:81` 才回退裸跑 → **健康检查不会再对零外键库报绿**。
- `scripts/up.ps1:104-109` 在启动 api 前先 `& node 'scripts\migrate.mjs'`，`:102` 的注释解释了「schema 新增列永远补不上」的历史坑。
- `scripts/test-smoke.ps1:27-30` 参数化了 `-ApiBase/-WebMainBase/-WebCanvasBase`，`:221-231` 用 `Get-BasePort` 派生端口并 `throw` 非法 URL，`:286-287` health 探针改打 `-ApiBase`。`:221-223` 的注释把旧 bug 说得很清楚（把 `-ApiBase` 指到关闭端口时仍去探 3200，于是「探针失效却报 PASS」）—— 这正是 P0-1 里「三道门一致报绿」的同类病根，现在被拔掉了。
- 限流计数落盘：`apps/api/src/server.js` 的 `RATE_FILE=var/rate-buckets.json`、`RATE_PERSIST_MS=15_000`、键 sha256 前 16 位（不落明文邮箱）、`loadRateBuckets` / `scheduleRatePersist`（`timer.unref?.()`）/ `process.once('exit', () => persistRateBuckets(true))`。
- 备份：`apps/var/wangpai.db.bak-2026-10-27T20-46-07-405Z` 实物存在。

最终基线上又多了两样真东西：`403a732` 加了数据库热备份脚本（`README.md:145` 说明为什么不能直接复制 WAL 库，要用 `VACUUM INTO`；`:147` `npm run db:backups` 只列备份；`:152-153` 写了 `scripts/rebuild-db.mjs` 重建老库与「删 `-wal`/`-shm` 再 up」的恢复步骤），`3108881` 把 `/api/health` 从固定 `ok:true` 改成真的 `await dbQuery('SELECT 1')`、库不通返 **503** 并带 `db.latencyMs`/`mem`。两条都是可运维性的实质加分。

扣 0.25：

- **-0.25 ｜ `scripts/api-check.mjs` 的 `--self` 选端口不做占用检测**：端口取 `3290 + (process.pid % 8)`，只保证「大概率不和 3200-3202 撞」，既没 `net.createServer().listen()` 试绑，也没检测上一次残留实例。真撞上时 `bootstrap` 会连到别人的服务上跑断言（最坏情况：对着别人正在用的 3290 端口跑 290 次写请求）。

---

## 3. P0-1 复核结论：**真修**

上轮判「半修」的理由是「`check-fk.mjs --db` 的绊线有效，但 `package.json` 的 `check:fk` 与 CI 都没带 `--db`，那条分支在流水线里是死代码」。本轮自己重跑，**这个理由已经不成立**。

### 3.1 代码层（`scripts/check-fk.mjs`，HEAD 版本）

```
DEFAULT_DB = path.join(ROOT, 'apps/var/wangpai.db')
const dbIdx = process.argv.indexOf('--db');            // :70
const explicitDb = …                                    // :71
const dbPath = explicitDb || (fs.existsSync(DEFAULT_DB) ? DEFAULT_DB : null);   // :72-73
```

无参时打印 `[check-fk] 未指定 --db，自动检查默认存量库`；判定式在 `:117-121`：

```js
if (fkCols === 0 && tables.length > 5) { bad += 1; … }
```

末尾 `process.exit(bad ? 1 : 0)`。

### 3.2 探针 A：造一个零外键库，裸跑（不带 `--db`）

在 `%TEMP%\wp-audit6\fk\` 复制出一个假 ROOT（`scripts/check-fk.mjs` + `apps/api/schema*.sql` + `apps/var/wangpai.db`），用 `mkzerofk.mjs` 把库改造成 41 张表、0 外键，然后**裸跑**：

```
$ node scripts/check-fk.mjs
PG 版 27 处 / SQLite 版 27 处 / ✓ 完全一致
表数 41
已声明外键列 0 处
✖ 41 张表一处外键都没有
EXIT=1
```

→ **不带参数时确实会检查存量库，且零外键时 exit 1。** 绊线活着。

### 3.3 探针 B：在真仓库裸跑

```
$ node scripts/check-fk.mjs
[check-fk] 未指定 --db，自动检查默认存量库
存量库检查 D:\wangpai\image-project\apps\var\wangpai.db
表数 41
已声明外键列 27 处
fk_check 通过
✓ 未发现孤儿引用
EXIT=0
```

→ 生产库本身已经从「41 表零外键」重建为带 27 处外键、零孤儿。

### 3.4 三道门是否都有效

| 门 | 位置 | 是否带 --db / 是否真检查 |
|---|---|---|
| `check:fk` | `package.json` → `node scripts/check-fk.mjs` | 无参，但**默认回落到存量库**（探针 A 已证） |
| `health.ps1` | `scripts/health.ps1:79` `& node $fkScript --db $dbFile` | 带，打真库 |
| CI | `.github/workflows/ci.yml` 两步：裸跑一次 + `--db "${{ runner.temp }}/ci.db"` 一次 | 两步都有 |

三道门不再有死代码。

**结论：P0-1 = 真修。** 上轮的扣分理由（流水线死路）已被彻底消除，本轮不再为此扣分。

---

## 4. P0-2 复核结论：**真修**

上轮判「半修」的理由是「`tx()` 这一路修好了，普通 `query()` 还开着」。

### 4.1 代码层（`apps/api/src/db.js`）

```js
let sqliteTxChain = Promise.resolve();                    // :152

export function query(text, params = []) {                // :154-176
  if (driver === 'pg') return runOne(pool, text, params);
  const run = async () => runOne(await ensureSqlite(), text, params);
  const p = sqliteTxChain.then(run, run);
  sqliteTxChain = p.then(() => {}, () => {});
  return p;
}
```

普通 `query()` 已挂在 `sqliteTxChain` 上；`tx()`（`:178-214`）传给回调的是裸 `runOne`（`{ query: (t, v) => runOne(db, t, v) }`），所以事务内自调用不会自己把自己排到队尾。旁路也补上了：`pool.query` 转调 `query()`（`:216-235`），`pool.connect()` 在非 pg 下直接抛错（`:231-233`，文案「pool.connect() 不支持 SQLite 驱动：单连接下会话式事务会与其他请求互相踩踏。请改用 db.tx(fn)。」）。

### 4.2 探针：同进程内 `db.tx()` 与普通 `db.query()` 并发，制造让出点

`%TEMP%\wp-audit6\probe-tx-query.mjs`：临时库 `users(u1, credits=100)`；`tx` 内先 `c.query('UPDATE users SET credits=$1', [900])`，`await sleep(60)` 制造让出点，再 `throw`；让出点期间从外部发一条**普通** `db.query('UPDATE users SET credits=$1', [777])`。

```
txOutcome="boom: deliberate rollback"
queryError=null
queryRowCount=1
finalCredits=777
PASS: 普通 query() 排在事务之后，写入存活
```

→ 普通 `query()` **没有**被那个事务的 ROLLBACK 吞掉。这正是上轮判半修的那条路径，现在闭合了。

`apps/api/test/db.test.mjs` 里也有对应用例并通过：`query(): 普通写入不会被别人的事务回滚吞掉`、`pool.connect(): SQLite 下明确拒绝，避免绕过串行队列`、`tx(): 5 个并发事务全部成功（串行化生效）`。

**结论：P0-2 = 真修。** 本轮不再为「静默丢数据」扣分。但请注意 §2.6 第一项：这条队列**没有重入护栏**，`tx` 内一旦误用模块级 `query()` 就会永久自锁（探针已证），所以它是「修好了这个洞，旁边还有一道悬崖」，按设计护栏不足另扣 1.5。

---

## 5. 逐项扣分清单（含行号）

| # | 维度 | 扣分 | 位置 | 问题 |
|---|---|---|---|---|
| 1 | 安全 | -3.5 | `apps/api/src/v1-media.js:143-152`、`:154-171` | `isForbiddenIp` 的 IPv6 分支漏 `::ffff:` 映射；`assertPublicUrl` 对 `isIP===6` 直通。已端到端打穿 127.0.0.1 与 169.254.169.254 |
| 2 | 运行时 | -1.5 | `apps/api/src/db.js:152-214` | `sqliteTxChain` 无重入检测、无超时；事务内误用 `query()`/嵌套 `tx()` → 整链永久挂死（3 项探针各 3s 超时） |
| 3 | 架构整洁 | -1.75 | `apps/web-canvas/src/pages/canvas/project.tsx`(3238)、`apps/web-canvas/src/components/agent/local-agent-panel.tsx`(1544)、`apps/web-main/components/pages/CanvasEditor.tsx`(1501)、`GenerateVideoContent.tsx`/`GenerateContent.tsx`(各 1393) | 前端巨石只挪了位置（`canvas-editor/style.ts` 1812 行同步长出来），核心画布页仍 3238 行 |
| 4 | 测试 | -1.0 | `apps/web-main/lib/__tests__/`、`apps/web-canvas/tests/` | 134 例前端测试全是纯函数，0 例组件渲染、0 例 E2E；3238/1544/1393 行的巨石无任何交互覆盖 |
| 5 | 测试 | -1.0 | `apps/api/package.json` 的 `test` 脚本 | 无覆盖率阈值；`check-crossref` 自报 76 条后端路由无前端引用，未覆盖面未知 |
| 6 | 数据层 | -0.75 | `apps/api/scripts/migrate.mjs:135`、`:112-117` | `process.exit(0)` 只改了一半；`driver === 'pg' ? … : …` 两支字符串完全相同（死三元） |
| 7 | 安全 | -0.75 | `apps/api/src/server.js:40-45` + `.env.example:42` | production 只判 `AUTH_SECRET` 是否存在，不拒绝示例里的 `local-dev-secret` |
| 8 | 安全 | -0.75 | `apps/api/src/routes/storage.js:92` | `purpose === 'avatar' ? 'jpg' : hit.ext` → PNG 头像落成 `.jpg`/`image/jpeg`，配 nosniff 变裂图 |
| 9 | 架构整洁 | -0.75 | `docs/` 全目录 | 无架构/取舍说明文档；「刻意取舍」只能从 README 段落和代码注释里拼 |
| 10 | 运行时 | -0.5 | `apps/api/src/log.js:274-284` | `uncaughtException` / `unhandledRejection` 只记日志永不退出，状态已不确定的进程继续服务 |
| 11 | 数据层 | -0.5 | `apps/api/src/admin-content.js:308-320` | `PUT /content/site-settings` 一律 `String(v)` 写 PG JSONB：对象变 `[object Object]`，`null` 撞 NOT NULL |
| 12 | 文档 | -0.5 | `README.md:81` | 写 `check:env` 覆盖「36 个变量」，实测源码读取 38 / `.env.example` 51 |
| 13 | 文档 | -0.5 | `README.md:77` | 写 `test:canvas` 15 例，最终基线实跑 97 例 |
| 14 | 构建启动 | -0.5 | `apps/api/package.json`、`apps/web-main/package.json`、`apps/web-canvas/package.json` | 三处 `engines` 均为 null，只有根 `package.json` 声明 `node >=22`；本机实跑 v24.15.0，Node 22 未复验 |
| 15 | 数据层 | -0.25 | `apps/api/schema.sql` vs `apps/api/schema.sqlite.sql` | `site_settings` 只在 PG DDL 里，SQLite 侧靠 `apps/api/src/admin-content.js:47` 运行期建表 |
| 16 | 运行时 | -0.25 | `webhook_deliveries` 上 `SELECT id … WHERE generation_id=$1 AND status='pending'` | 全库唯一 SCAN，缺 `(generation_id, status)` 复合索引；小表，仅记轻微 |
| 17 | 可运维 | -0.25 | `scripts/api-check.mjs`（`--self` 端口 `3290 + pid % 8`） | 不做端口占用检测，撞上残留实例会对别人的服务跑 290 次写请求 |

合计扣分：3.5+1.5+1.75+1.0+1.0+0.75+0.75+0.75+0.75+0.5+0.5+0.5+0.5+0.5+0.25+0.25+0.25 = **15.0** → **85.0 / 100**。
---

## 6. 不该扣分的取舍（已声明，本轮未扣）

以下都是复刻站/单机部署的**刻意设计**，且都在文档或代码注释里写明了理由，按评分口径不扣分：

1. **不引入 `dotenv`** —— `.env.example` 明确写了这一取舍，配置由 `scripts/*.ps1` 与 `services.json` 注入。实测 `check-env` 双向对齐，没有因此漏读变量。
2. **模拟收银台** —— `apps/api/src/routes/payments.js:28-30` 的 `ALLOW_SIMULATED_CHECKOUT` 三态开关（`'1'` 强制开、`'0'` 强制关、production 默认关）语义正确，`:84-85` 关闭时明确 501 而不是假装成功。假支付是产品设计，不是缺陷。
3. **单进程内存限速** —— `rateBuckets` 是进程内 Map，但已落盘（`var/rate-buckets.json`，15s 一次 + `exit` 刷盘）、键做了 sha256 截断（不落明文邮箱）、有惰性回收。多副本部署时不准，但这是单机复刻站的既定形态，且落盘已把「重启清零」这个真痛点解决。
4. **私有 `LICENSE`** —— `LICENSE`（1379B）与 `NOTICE.md`（2845B）都在，README `:9` / `:158` 表述一致（自有代码 All rights reserved）。不是「忘选协议」。
5. **`apps/web-main/app/api/` 的 28 个本地桩** —— 实测 28 个 `route.ts`，`.env.example:129` 写明「`API_PROXY=0` 关掉 rewrite，改由 `app/api/**/route.ts` 的 28 个本地桩接管（离线预览用）」。这是离线可演示能力，已声明。
6. **`GenerateContent.tsx` 与 `GenerateVideoContent.tsx` 行数相同** —— 实测内容不同（`git hash-object` 前缀 `5A80A16C…` vs `FEC284B2…`，首行注释分别指向 `main_generate.html` / `main_generate_video.html`）。不是复制粘贴充行数。
7. **`canvas-editor/style.ts` 1812 行** —— 纯样式表，不计入「逻辑巨石」口径（否则会被重复扣一次）。
8. **`site_settings` 由运行期建表** —— 这条我**记了 0.25 轻扣**，因为它让「两份 schema 是权威定义」这句话不成立；但功能上 `apps/api/src/server.js:713` 在 listen 前就 `ensureContentTables()`，不会漏表。
9. **`agent.local-agent-panel.tsx` 在 canvas 侧还有一份** —— 与 web-main 侧的 `CanvasEditor` 是不同入口的不同实现，不是重复代码；只是两边都偏大。
10. **`check-crossref` 报「76 条后端路由未被前端引用」** —— 这是信息性提示（管理端/开放 API 的路由本就不该被前端引用），非失败项，不扣。

## 7. 本轮没有做到的事（限制声明）

- **没有在 Node 22 上复跑门禁**（本机只有 v24.15.0），CI 的 Node 22 行为未独立验证。
- **没有在浏览器里实测两个前端**（水合警告、状态 bug、chunk 懒加载行为均未观察）；前端结论只基于 `next build` / `vite build` 通过 + 产物体积 + 静态阅读。
- **没有跑 `scripts/api-check.mjs --self`**：其内部端口是 `3290 + (pid % 8)`，会随机落到本次任务禁用的 3295 等端口，故改用等价方式——自己在 3294 上起实例 + `--base`，得到同样强度的 290 次真实请求结论。
- **没有跑 `scripts/test-smoke.ps1` 全量**：它要求 3200/3201/3202 三个服务同时在跑，本次纪律不允许触碰。改为静态核对（`-ApiBase` 派生、health 探针改打 `-ApiBase`、`up.ps1` 迁移前置）。
- 因此 `test-smoke.ps1` / `up.ps1` 的「运行时」正确性为**静态确认 + 代码注释自证**，不是实测通过。

## 8. 更正记录（审核过程中的自我修正）

| 早前判断 | 更正后 | 依据 |
|---|---|---|
| 「`api-check --self` 只存在于未提交改动，`check:api` 是空中楼阁」 | **作废**。`--self` 已在 HEAD `6e92033` | `git show HEAD:scripts/api-check.mjs` 第 24 行、第 296 行 |
| 「工作树有未提交的 `M scripts/api-check.mjs`，交付不干净」 | **作废**。该改动已被 commit 收走，当前 HEAD 干净 | 两次 `git status --short` 对比 |
| 「`ApiDocsV1Content.tsx` 1965 行仍是巨石」 | **作废**。已降到 117 行 | `git ls-files` 行数实测 + 读取内容确认拆到 `apidocs/parts/` |
| 「运行库 41 表 vs DDL 38 表 = 严重漂移」 | **降级为轻度**。差额主要是运行期 `CREATE TABLE IF NOT EXISTS` | `apps/api/src/admin-content.js:47`、`apps/api/src/server.js:713` |
