# 王牌 AI · image-project

对 [wangpaiai.com](https://wangpaiai.com)（「王牌AI」）的**功能复刻 + 工程化重构**。
不是镜像抓站，而是按实测契约重写一份可自托管、可维护的实现，并把画布、网关、
任务队列这几块原本耦合在一起的东西拆成独立进程。

> 本仓库是**学习与自用**项目。第三方源码的复用与依赖许可见 [NOTICE.md](./NOTICE.md)。

---

## 目录结构

```
image-project/
├── apps/
│   ├── api/          后端（Node + Express，:3200）SQLite / PostgreSQL 双驱动
│   ├── web-main/     主站（Next.js 15 App Router，:3201）
│   └── web-canvas/   无限画布（Vite + React Flow，:3202）
├── docs/             融合计划、审计报告、契约文档
├── scripts/          运维脚本（up / down / health / smoke / check-coupling）
├── var/              运行期数据（SQLite 库、上传文件、日志、PID）—— 不入库
└── services.json     端口与依赖序的唯一来源
```

## 快速开始

**前置**：Node ≥ 22、pnpm（仓库用 `corepack` 固定版本，无需全局安装）。

```powershell
# 1. 装依赖（一次即可，约 4 分钟）
corepack pnpm install

# 2. 一次拉起三个服务（后台运行，日志与 PID 落在 var/）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\up.ps1

# 3. 看健康状态
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\health.ps1

# 4. 全部停掉
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\down.ps1
```

起来之后：

| 服务 | 地址 | 说明 |
|---|---|---|
| 主站 | http://127.0.0.1:3201 | 首页 / 工作台 / 生成 / 项目 |
| 画布 | http://127.0.0.1:3202/canvas | 无限画布 |
| 后端 | http://127.0.0.1:3200/api/health | 业务 API |

> 主站的 `/api/*` 通过 `next.config.mjs` 的 rewrite 反代到 3200，所以浏览器只需访问 3201。

### 只想起单个服务

```powershell
corepack pnpm --filter @wangpai/api dev
corepack pnpm --filter @wangpai/web-main dev
corepack pnpm --filter @wangpai/web-canvas dev
```

## 质量门

一条命令跑全部静态与单元门（提交前必跑）：

```powershell
corepack pnpm verify            # typecheck + lint + 三套测试 + 耦合 + 外键 + 前后端交叉核对
```

拆开看：

| 命令 | 作用 | 用例/规模 |
|---|---|---|
| `corepack pnpm typecheck` | 三个 app 的 `tsc --noEmit` | — |
| `corepack pnpm lint` | ESLint flat config，只拦真错不管风格 | — |
| `corepack pnpm test:api` | 后端契约 46 例 + 数据层并发/回滚 7 例 + 提示词 8 例 + 重启对账 1 例 + SSRF 防护 10 例 + 上传嗅探 9 例 | 81 例 |
| `corepack pnpm test:main` | web-main 单测（`lib/api-v1.ts` 等纯逻辑） | 37 例 |
| `corepack pnpm test:canvas` | web-canvas 单测（vitest）：媒体尺寸、节点几何、模型选择 | 97 例 |
| `corepack pnpm check` | 模块耦合：`apps/*` 之间禁止反向依赖 | 扫 1900+ 文件 |
| `corepack pnpm check:fk` | 两份 schema 的外键声明必须一致，并实体检查默认存量库（零外键即失败） | 27 处 + 实库 |
| `corepack pnpm check:crossref` | 前端引用的 `/api` 路径必须都能在后端找到 | 100 个路径 |
| `corepack pnpm check:env` | 代码读到的每个 `process.env.X` 都必须在 `.env.example` 里出现 | 40 个变量 |

`.github/workflows/ci.yml` 跑的是上面 `verify` 的超集，**只多在 Linux 上重建一次空库**：
`init-schema` 建库 → `migrate` 应用迁移 → `check:fk --db` 验证新库真有外键。
需要真起 Next/Vite 的 `check:routes` 与 `smoke` 不在 CI 里（各要十几分钟且易超时），是本地门禁。

需要服务已经在跑的两条（所以不进 `verify`，也不进 CI）：

```powershell
corepack pnpm check:routes     # 页面路由 SSR 巡检
corepack pnpm smoke            # 接口冒烟 + 全量路由存活（205 条 × 2 种身份）
```

- `@wangpai/api` 的测试是**自举**的：`test/run.mjs` 自己起一个临时实例（临时 SQLite、随机端口 3299），
  跑完自动清理，不依赖「你本机已经有一个服务在跑」。
- `check:api`（`scripts/api-check.mjs`）从源码静态抠出所有路由声明再逐条打真实请求，
  专抓两类问题：5xx，以及「路由声明存在但没挂载到该路径」（表现为 404 + HTML）。
- `scripts/check-coupling.ps1` 守架构边界：`web-main` 不许 import `web-canvas` 或 `api/src`，
  反之亦然。越界即 exit 1。
- 审核记录见 [`docs/audit/`](docs/audit/)。

## 配置

复制 `.env.example` 为 `.env` 后按需修改。**注意**：本项目**没有引入 dotenv**，
`.env` 只是给人看的清单 —— 实际生效的是启动时的真实环境变量
（`scripts/up.ps1` 会读 `services.json` 的 `env` 段并注入）。

关键变量：

| 变量 | 作用 | 缺省 |
|---|---|---|
| `PORT` | api 监听端口 | `3200` |
| `DB_DRIVER` | `sqlite` / `pg` | `sqlite` |
| `SQLITE_PATH` | SQLite 文件路径 | `apps/var/wangpai.db` |
| `AUTH_SECRET` | JWT 签名密钥，**生产必须设置**，缺失即启动失败 | — |
| `UPLOAD_MAX_MB` | 上传体积上限 | `50` |
| `LOG_LEVEL` / `LOG_DIR` | 结构化日志级别与目录 | `info` / `var/logs` |

### 本地开发才用的两个开关

这两个是**越权级开关**，默认关，且**不写进 `services.json`**：

- `DEV_LOGIN=1`：开启 `/api/dev/login`、`/api/dev/users`。同时要求 `NODE_ENV !== 'production'`
  且请求来自回环地址，才会真正响应。
- `SKIP_CAPTCHA=1`：跳过人机验证。

```powershell
$env:DEV_LOGIN='1'; $env:SKIP_CAPTCHA='1'
corepack pnpm --filter @wangpai/api dev
```

## 数据库

```powershell
# 建表（两套驱动都走同一个脚本，按 DB_DRIVER 选 schema）
corepack pnpm --filter @wangpai/api db:init:sqlite

# PostgreSQL
$env:DATABASE_URL='postgres://user:pass@host/db'
corepack pnpm --filter @wangpai/api db:init:pg

# 补列 / 追加索引（版本表记录已应用条目，重复执行安全）
corepack pnpm --filter @wangpai/api migrate

# 热备份（VACUUM INTO，WAL 模式下直接复制文件可能拿到未 checkpoint 的旧内容）
npm run db:backup            # 写到 apps/var/backups/，默认保留最近 7 份
npm run db:backups           # 只列出现有备份
```

两份 schema 保持字段级同步：`apps/api/schema.sql`（PG）与 `apps/api/schema.sqlite.sql`（SQLite）。
`node scripts/check-fk.mjs --db apps/var/wangpai.db` 会逐表数实际声明的外键并查孤儿；
`node scripts/rebuild-db.mjs` 用于把老库（SQLite 不支持后加外键）重建成带约束的新库，会先备份。
恢复时先 `scripts/down.ps1`，再把备份复制成 `apps/var/wangpai.db`、删掉同目录的 `-wal` / `-shm`，最后 `scripts/up.ps1`。

## 文档

| 文件 | 内容 |
|---|---|
| [docs/architecture.md](./docs/architecture.md) | **架构说明：分层、依赖方向、数据层串行队列、刻意取舍** |
| [docs/融合计划-v2.2.md](./docs/融合计划-v2.2.md) | 整体方案、阶段划分、验收标准 |
| [docs/audit/README.md](./docs/audit/README.md) | 审核时间线（第 1~7 轮评分与口径变化） |
| [docs/audit/review-round7.md](./docs/audit/review-round7.md) | 最近一轮独立审核报告（91.75/100） |
| [docs/audit/review-round6.md](./docs/audit/review-round6.md) | 上一轮独立审核报告（85.0/100） |
| [docs/audit/review-round5.md](./docs/audit/review-round5.md) | 上一轮独立审核报告（74.5/100） |
| [docs/audit/review-round4.md](./docs/audit/review-round4.md) | 上一轮独立审核报告（67/100） |
| [docs/audit/archive/round1/security-review.md](./docs/audit/archive/round1/security-review.md) | 安全审计（第1轮，已过时） |
| [docs/audit/archive/round1/test-report.md](./docs/audit/archive/round1/test-report.md) | 测试与冒烟结果（第1轮，已过时） |
| [docs/tech-debt.md](./docs/tech-debt.md) | **已知技术债：为什么不修、什么时候必须修、修的时候按什么顺序** |
| [apps/api/README.md](./apps/api/README.md) | 后端接口与数据模型细节 |
| [NOTICE.md](./NOTICE.md) | 第三方许可与合规说明 |

## 许可

自有代码 **All rights reserved**（私有项目）。
被复用的第三方源码与 npm 依赖各自的许可，逐条列在 [NOTICE.md](./NOTICE.md)。
