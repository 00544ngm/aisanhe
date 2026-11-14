# @wangpai/api（后端）

依据 **实测契约** 写的后端复刻。行为对齐优先：**中文错误文案、状态码、字段名、幂等、计费口径、状态机**
全部照抄现网观测值。契约来源见仓库 `docs/` 下的融合计划与审计报告（本文件不再引用已废弃的
`01-api-reference.md` / `03-business-rules.md`）。

不是源码还原（拿不到服务端源码），是**黑盒行为复刻**：同一个前端指向它，交互应当一致。

## 快速开始

本仓库是 **pnpm workspace**，不要在本目录单独 `npm install`。

```powershell
# 在仓库根目录执行
corepack pnpm install

# 默认 SQLite，零外部依赖即可跑通
$env:DB_DRIVER='sqlite'
$env:AUTH_SECRET='local-dev-secret'                   # 生产必须换 64 位随机串；缺失会直接启动失败
corepack pnpm --filter @wangpai/api db:init:sqlite    # 建表（CREATE TABLE IF NOT EXISTS）
node apps/api/scripts/migrate.mjs                     # 补列迁移（老库必需，新库也会记录版本）
corepack pnpm --filter @wangpai/api dev               # 起服务（默认 :3200）
```

需要 PostgreSQL 时：

```powershell
$env:DB_DRIVER='pg'
$env:DATABASE_URL='postgres://<user>:<pass>@127.0.0.1:5433/wangpai_clone'
corepack pnpm --filter @wangpai/api db:init:pg
```

### 本地开发专用开关（越权级，默认关）

| 变量 | 作用 | 附加条件 |
|---|---|---|
| `DEV_LOGIN=1` | 开启 `/api/dev/login`、`/api/dev/users` | 还需 `NODE_ENV !== 'production'` **且** 请求来自回环地址 |
| `SKIP_CAPTCHA=1` | 跳过人机验证，仅对回环地址生效 | — |

这两项**故意不写进 `services.json`**：写进去等于「照仓库脚本起服务，任何能连到 3200 的人都是管理员」。

冒烟：

```powershell
# 健康检查
curl.exe -s http://127.0.0.1:3200/api/health

# 注册（需 SKIP_CAPTCHA=1 且回环）
curl.exe -s -X POST http://127.0.0.1:3200/api/auth/register `
  -H 'Content-Type: application/json' `
  -d '{"email":"demo@local.test","password":"Test1234!","name":"Demo"}'

# 带 cookie 取模型目录
curl.exe -s -b "wangpai_token=<上一步 Set-Cookie>" http://127.0.0.1:3200/api/generate/models
```

## 已实现（对齐现网）

| 域 | 端点 |
|---|---|
| 认证 | `auth/session` `auth/login` `auth/register` `auth/logout` `auth/send-code` `auth/magic-link/send\|consume` |
| 用户 | `user/profile`(GET/PUT/DELETE) `user/password`(PUT) `user/stats` `user/history`(GET/DELETE) `user/history/:id`(DELETE/PATCH) `user/data-export` |
| 生成 | `generate`(POST, **幂等+precheck**) `generate/:id` `generate/models` `generate/availability` `generate/history` `generate/status` `generate/trash`(GET/PUT) `generate/optimize-prompt` |
| 项目/空间 | `projects`(GET/POST) `projects/:id` `spaces` `spaces/:id` `spaces/:id/snapshot`(PUT) `spaces/:id/duplicate` `space-templates` |
| 上传 | `upload?purpose=reference\|avatar`(内容嗅探+扩展名归一) `upload/from-generation`(属主校验) |
| 运营 | `notifications?tab=` `notifications/read` `support` `support/messages` `redeem` `redeem/history` `contact-settings` `events`(SSE) |
| 管理端骨架 | `admin/users` `admin/stats` `admin/daily-report`（带 `requireAdmin`） |
| 静态 | `/uploads/*` `/media-cache/*`（带 `nosniff`） |

### 关键业务规则的落点

| 规则 | 代码位置 |
|---|---|
| 计费 precheck（402 + `stage:"precheck"`） | `app.post('/api/generate')`、`optimize-prompt` |
| 目录驱动计价（`priceTiers` 匹配 → `priceCredits` 兜底） | `priceCreditsOf()` |
| 幂等（`(user_id, scope, key)` 唯一 + 命中返回既有任务） | `idempotency_keys` + `POST /api/generate` |
| 状态机 `processing → done/failed` | `finishGeneration()`（**接上游队列替换这里**） |
| 媒体 5 天生命周期（`mediaExpiresAt`） | `plusDays(done, MEDIA_TTL_DAYS)` |
| 资源级属主校验**统一返回 404** | `generate/:id`、`projects/:id`、`spaces/:id`、`upload/from-generation` |
| 令牌吊销（`tokenVersion` 比对） | `requireAuth()` |
| 单位换算（网页积分 = 开放 API × 10） | `BALANCE_UNIT`（v1 层实现时用） |
| 兑换限速 1 次/分钟 | `rateLimit('redeem', ...)` |
| 导出 11 秒冷却 | `user/data-export` |
| SSE 事件按用户私有 | `bus.emit('u:'+userId, ...)` |

## 与现网的**有意差异**（可开关）

| 项 | 现网实测行为 | 本骨架默认 | 开关 |
|---|---|---|---|
| 登出吊销 | **不吊销**（同一 token 仍可用 3 天） | 仍复刻现网（不吊销） | `STRICT_LOGOUT=1` 变成正确实现 |
| 人机验证 | Turnstile 强制 | 需 `TURNSTILE_SECRET`；本地可 `SKIP_CAPTCHA=1` | `SKIP_CAPTCHA` |
| 媒体访问控制 | `/media-cache/*` **匿名可读** | 同样匿名（便于对比） | 生产请改为签名 URL/属主校验 |
| `data-export` | 无二次验证 | 同样直接导出 | 生产建议加密码确认 |
| `contact-settings` | 匿名暴露管理员微信/TG | 读 DB，默认空值 | — |
| Origin 校验 | **无**（跨站 Origin 放行） | 同样未加 | 生产建议加 CSRF/Origin 校验 |

> 复刻"像"和复刻"安全"是两件事：上表每一行都能在两分钟内切开。默认按现网行为，方便做 A/B 对比。

## 数据库迁移

`schema.sqlite.sql` / `schema.sql` 用的是 `CREATE TABLE IF NOT EXISTS`，**老库不会因为
schema 文件改了而自动加列** —— 这就是之前 `table projects has no column named site_id`
那类 500 的来源。补列统一走迁移脚本：

```powershell
# 只看有哪些待执行
node scripts/migrate.mjs --status

# 应用（幂等：已应用的会跳过）
node scripts/migrate.mjs
```

机制：

- `schema_migrations(id, note, applied_at)` 记录已应用的迁移，可随时查历史
- 每条迁移整条包在 `tx()` 事务里；失败回滚且**不写版本记录**，所以下次重跑会重试
- 迁移清单在 `scripts/migrate.mjs` 的 `MIGRATIONS` 数组，**只追加不改历史条目**
  （改了历史会导致已应用的库和新库状态分叉）
- 每条迁移里的补丁是声明式的：`ALTER TABLE ... ADD COLUMN` 只在列缺失时执行，
  已存在就记为 skipped 但仍记录版本

## 结构化日志

`src/log.js`（零依赖，双通道）：

```powershell
$env:LOG_LEVEL='debug'      # debug | info | warn | error，默认 info
$env:LOG_DIR='../var/logs'  # 同时写 <name>.jsonl（机器读）与 <name>.log（人读）
$env:LOG_MAX_MB='50'        # 单文件轮转阈值
$env:LOG_KEEP_DAYS='14'     # 保留天数
```

请求级字段（reqId / method / path / status / ms / userId）挂在访问日志上；
`VAR_DIR` 同时是「sqlite 库文件」「上传目录」「媒体缓存」的唯一基准，避免多处各拼一遍路径。

## 未实现（TODO，按优先级）

1. **真实上游对接**：`finishGeneration()` 现在写占位 URL，需替换为供应商调用
   （实测线上 `optimize-prompt` 用 `gpt-5.6-sol`）
2. **画布快照**：`PUT /spaces/:id/snapshot` 目前只递增 revision，需落二进制快照
3. **真实发信**：`send-code` / `magic-link/send` 已接 `sendMail()` 通道
   （`MAIL_PROVIDER_URL` 或 `MAIL_DEV_LOG=1`），**两者都没配时返回 501 而不是假成功**；
   还差 magic token 落库 + `consume` 校验
4. **日志采集**：jsonl 已就绪，尚未接 Loki/ELK 之类的聚合端
5. **多进程部署**：`rateLimit` 与 `tx()` 的串行化都是进程内的，横向扩容前要换 Redis / 连接池

## 测试

```powershell
# 在仓库根目录
corepack pnpm --filter @wangpai/api test
```

`test/api.test.mjs` 是契约级冒烟（20 例），覆盖：鉴权 401、跨用户资源 404、
支付状态机、上传 415、团队越权 403、SSRF 纯函数、站点隔离、数据导出结构。

**注意它要求服务已在跑**（`TEST_BASE`，默认 `http://127.0.0.1:3200`）并且库里有
`demo@local.test` 种子 —— 也就是 `scripts/seed-dev.mjs` 跑过。不是 hermetic 测试，
换机器要先 `up.ps1` + seed。

## 与现网做差分对照

```bash
# 同一组请求分别打现网与本地，比对 (status, body 字段集合)
for ep in session profile stats projects spaces; do
  curl -s -b "$COOKIE" https://wangpaiai.com/api/$ep > /tmp/a.json
  curl -s -b "$COOKIE" http://127.0.0.1:3200/api/$ep > /tmp/b.json
  diff <(jq -S 'paths|join(".")' /tmp/a.json) <(jq -S 'paths|join(".")' /tmp/b.json)
done
```

**已知字段级差异**（现网 vs 本地，补平即可 1:1）：
- 数据类型：Prisma 用 `cuid`（25 字符），本地用 `c`+时间戳+hex（实现自由，长度不同即可）
- `updatedAt`：现网在多数对象里都有，本地部分响应缺省
- `Generation.referenceUrls`：现网是 **JSON 字符串**（不是数组），本地保持一致；`/api/generate/:id` 返回原始 JSONB 需再序列化
- `user.stats.trend`：现网按天补齐空档（实测有 9/16 起连续日期），本地只返回有数据的日期 → 需补零填充
