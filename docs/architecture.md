# 架构说明

这份文档只讲**结构**和**为什么这么切**。用法与命令看 [README](../README.md)，逐条业务规则看 [docs/](.) 下的其它文件。

> 这里写的每一条都能在代码里对上；如果发现对不上，说明文档过期了，请改文档而不是相信文档。

---

## 1. 运行拓扑

```
浏览器
  │
  ├─ :3201  apps/web-main        Next.js 15（App Router）：官网、工作台、管理端、API 文档
  │            └─ /api/*  ──rewrite──▶ :3200/api/*
  │
  ├─ :3202  apps/web-canvas      Vite + React：画布编辑器（无限画布 + 节点工作流）
  │
  └─ :3200  apps/api             Express：唯一的业务后端（REST + SSE + webhook 投递）
              └─ SQLite（默认） 或 PostgreSQL（DB_DRIVER=pg）

  :3300  gateway（services.json 里 enabled:false）  可选，走外部模型网关时才启用
```

**唯一的业务后端是 `apps/api`。** `apps/web-main/app/api/` 下有 28 个 `route.ts`，它们是
`API_PROXY=0` 时的**离线预览桩**，默认被 `next.config.mjs` 的 `beforeFiles` rewrite 遮蔽；
业务逻辑必须改后端，改桩等于改了一条永远不执行的分支（详见 `apps/web-main/app/api/README.md`）。

---

## 2. 后端分层

```
apps/api/src/
├── server.js            装配层：中间件、路由mount、静态目录、错误兜底。约 560 行
├── routes/              按业务域切的路由（只有一条 /api/health 故意留在 server.js）
│   ├── auth.js          /api/auth/* 与 /api/dev/*（一个工厂返回两个 Router）
│   ├── user.js          资料、改密、注销、统计、历史、收藏、导出
│   ├── generate.js      提交生成、轮询、删除、优化提示词
│   ├── workspace.js     项目 CRUD、空间 CRUD、快照、run-all、duplicate
│   ├── storage.js       上传（流式落盘）、从生成结果转存
│   ├── notify.js        通知、客服、兑换码、站点公告/投诉、SSE
│   ├── content.js       提示词库、对话、探索
│   └── payments.js      充值下单/支付/取消、邀请返利
├── lib/                 跨域复用的纯逻辑
│   ├── view.js          genOf(g) / makeProfileOf(q)：DB 行 → 对外 JSON 的投影
│   ├── password.js      passwordPolicyError(pw)：注册与改密共用同一套口令策略
│   ├── media-access.js  私有媒体属主校验与短期签名 URL
│   └── admin-permissions.js 管理角色与服务端接口权限映射
├── v1.js / v1-media.js  对外开放 API（Bearer key + scope）与其素材校验
├── admin.js / admin-content.js  管理端（用户、额度、内容）
├── team.js              组织与团队（owner/member、额度上限、成员作品）
├── pipeline.js          持久化生成队列、真实供应商、租约恢复、结算与 webhook
├── webhook.js           webhook 投递（HMAC 签名、指数退避、unref 定时器）
├── log.js               结构化日志（JSONL + 人类可读双通道、轮转、PII 脱敏）
└── db.js                双驱动适配器 + SQLite 事务串行队列
```

**依赖方向是单向的**：`server.js` → `routes/*` → `lib/*` / `db.js`。

`routes/*` 之间**不允许互相引用**；需要复用就下沉到 `lib/`。这条规则不是约定俗成，
而是 `scripts/check-coupling.ps1` 在 `verify` 里强制检查的（同时禁止 `apps/*` 之间反向依赖）。

### 为什么工厂函数 + 显式依赖注入

每个 `routes/*.js` 导出的是 `createXxxRouter({ requireAuth, q, tx, send, err, ... })`，
而不是在模块顶层 `import` 那些工具。原因有两个：

1. **可测试**：测试可以直接传假的 `q` / `tx`，不需要起服务也不需要真库。
2. **避免循环依赖**：`requireAuth` 需要 `db`，`db` 不该知道路由；注入把环切开。

代价是 `server.js` 里那段 mount 代码比较长 —— 这是**故意的**：所有路由到前缀的映射集中在
一处，`scripts/api-crossref.mjs` 就是靠读这一段来静态推导「前端调的路径后端到底有没有」。

---

## 3. 数据层

### 3.1 双驱动

`db.js` 把 SQLite（`node:sqlite`）和 PostgreSQL 包成同一副 PG 形状的接口：
`query(text, params) → { rows, rowCount }`、`tx(fn)`。上层业务代码不写方言差异。

方言转换全在 `toSqlite()` 里做：`$n → ?`、`= ANY($n) → IN (…)`、`now() → strftime(…)`、
`count(*) FILTER (WHERE x) → SUM(CASE WHEN x THEN 1 ELSE 0 END)`、剥离 `::type`、
布尔列 0/1 ↔ true/false。

**两份 schema 都是权威定义**，`scripts/check-fk.mjs` 强制它们的外键声明逐条一致
（当前 27 处）。SQLite 侧的 BOOLEAN 列名不是硬编码的，而是 `initSchema()` 从建表语句里
解析出来（`absorbBoolColumns`），避免「新增布尔列被静默漏掉」。

### 3.2 单连接串行队列（最容易踩的坑）

SQLite 只有一条连接、一个事务上下文。由此产生两个必须成对理解的约束：

1. **`tx()` 必须串行**。两个并发请求各自 `BEGIN`，node:sqlite 直接抛
   `cannot start a transaction within a transaction`；更糟的是先 `COMMIT` 的那个会把
   对方还没提交的事务**一起提交掉**。所以 `tx()` 走一条 Promise 链（`sqliteTxChain`）。
2. **普通 `query()` 也必须走同一条链**。否则它在别人的 `BEGIN` 之后、`COMMIT` 之前执行，
   就被算进那个事务里；那个事务回滚时，这条语句**早已"成功返回"**，写入却一起消失，
   而且没有任何报错。实测：事务内 `sleep(60ms)` 期间写 `credits=777`，返回
   `rowCount=1`，最终落值仍是 100。

队列不能自己等自己，所以：

- `tx()` 回调里的 `query()` 用 `AsyncLocalStorage` 判断出「已在事务上下文」，直接走当前
  连接，不排队；
- 嵌套 `tx()` 复用外层事务（SQLite 没有真正的嵌套事务）；
- 事务超过 `SQLITE_TX_TIMEOUT_MS`（默认 30s）时给调用方一个明确报错，
  而不是让整条链永久挂死。

`pool.connect()` 在 SQLite 下**故意抛错**：会话式事务绕不过队列，留着就是一扇后门。

---

## 4. 前端

| | `apps/web-main` | `apps/web-canvas` |
|---|---|---|
| 构建 | Next.js App Router | Vite |
| 负责 | 官网、登录、工作台、历史、项目、管理端、API 文档 | 画布编辑器、素材、图片/视频生成面板 |
| 状态 | `lib/store.ts` + Server Component 取数 | zustand（`src/stores/`） |
| 测试 | `lib/__tests__/*.test.ts`（vitest，纯逻辑） | `tests/*.test.ts`（vitest，纯逻辑 + 几何计算） |

两个 app 都会调 `/api/*`，但**都不允许直连数据库**；`apps/*` 之间也不允许相互 import
（`check-coupling.ps1` 扫描）。画布侧需要后端数据时同样走 HTTP。

`next.config.mjs` 里的 `distDir` 按 `NEXT_BUILD` 切换（`.next` / `.next-build`）：
`next build` 与 `next dev` 共用同一个目录会互相踩（dev 读不到 `prerender-manifest.json`，
表现为登录后所有 SSR 页面 500）。

---

## 5. 刻意取舍

这些是**选过的**，不是没做完。列在这里是为了避免下一轮审核（或下一个人）重复提出。

| 取舍 | 为什么 | 代价 / 何时该改 |
|---|---|---|
| 不引入 dotenv | 配置由 `scripts/*.ps1` 读 `services.json` 注入，只有一份真相 | 想改成纯 `.env` 时要同时改运维脚本 |
| 模拟收银台 | 复刻站没有真实支付通道 | 生产必须 `ALLOW_SIMULATED_CHECKOUT=0`（默认在 production 下就是关的，关时返 501 而不是假装成功） |
| 本地桶作为开发回退 | 无 Redis 的本地开发无需额外中间件 | 生产使用 Redis/Garnet 共享滑动限流，缓存故障默认失败关闭 |
| 私有 LICENSE | 自用复刻，未选开源协议 | 若要开源需先清理第三方边界（见 `NOTICE.md`） |
| 28 个 `app/api/**/route.ts` 桩 | `API_PROXY=0` 时能离线演示 | 它们被 rewrite 遮蔽，改它们不生效 |
| SQLite 不加外键约束到存量库 | SQLite 不支持 `ALTER TABLE ADD CONSTRAINT` | 已提供 `scripts/rebuild-db.mjs` 重建；新库天然带 27 处外键 |
| 前端不做组件级测试 | 只覆盖纯函数，成本最低 | 画布交互改动频繁时该补 jsdom + testing-library |
| 生成任务是模拟执行器 | 没有真实模型通道 | 接真实 provider 时替换 `pipeline.js`，其余不动 |
| 日志 PII 脱敏在写入侧 | 保证日志文件与控制台同时干净 | 若接外部采集，仍需在采集侧再脱一次 |

---

## 6. 要加一个新业务域

1. 新建 `apps/api/src/routes/<域>.js`，导出 `createXxxRouter(ctx)`；
2. 需要的工具从 `ctx` 解构（`q`、`tx`、`send`、`err`、`requireAuth`…），**不要**在模块顶层 import `db.js`；
3. `server.js` 里 `app.use('/api/<域>', createXxxRouter({ ... }))`，注意顺序：更具体的
   前缀必须排在兜底 `/api` 之前，否则会被兜底的 `requireAuth` 拦成 401；
4. 跑 `corepack pnpm verify` —— `check:crossref` 会核对前端引用，`check:env` 会核对
   新用到的环境变量有没有写进 `.env.example`；
5. 起服务跑 `corepack pnpm check:api`（全量路由巡检）确认新路由不是 5xx 也不是
   「404 + HTML」（后者说明声明了但没挂载到该路径）。
