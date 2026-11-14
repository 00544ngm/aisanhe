# 王牌 AI 项目交接书

## 1. 交接范围

本交接包包含当前项目的源码、数据库结构、迁移脚本、管理后台、模型供应商配置、当前 SQLite 数据、用户上传文件和生成媒体。

不包含 `node_modules`、构建产物、运行日志、临时测试数据库、进程 PID、备份目录和临时恢复目录。首次接收后需按本文安装依赖和运行时。

**本包包含 API Key 等敏感配置，属于机密交接材料。请勿上传到公开仓库、群聊或公开网盘。传输后应限制接收人，并尽快轮换交接中使用的密钥。**

## 2. 项目组成

- `apps/api`：Express 后端，负责账号、权限、项目、生成、计费、上传、开放 API、后台管理、队列和日志。
- `apps/web-main`：Next.js 主站，包含首页、生成、项目、聊天、设置、充值展示、CMS 和管理后台。
- `apps/web-canvas`：Vite + React 画布，包含节点编辑、任务执行和结果展示。
- `apps/api/schema.sql`：PostgreSQL 数据结构。
- `apps/api/schema.sqlite.sql`：SQLite 数据结构。
- `apps/api/scripts/migrate.mjs`：版本化数据库迁移。
- `scripts`：开发启动、生产启动、健康检查、备份、监控和压测脚本。
- `docs/production-roadmap.md`：改造计划与实际验收记录。

## 3. 当前功能状态

- 用户、项目、空间、聊天附件、历史、收藏、设置和 API Key 已接通。
- CMS 支持草稿、发布、下线和历史版本恢复，主要页面、博客、导航、页脚、API 文档和邀请页已接入。
- 模型、提示词、用户、组织、供应商、站点、公告、客服和审计支持后台管理。
- 管理员分为超级管理员、内容、客服、财务和审计角色，后端逐接口鉴权。
- 用户媒体采用属主或短期签名 URL 访问，不再匿名公开。
- 数据导出与管理员高危操作要求本人密码二次验证。
- 单用户生成并发与上传日配额已启用。
- PostgreSQL、SQLite、Garnet 共享限流、持久化任务租约和失败恢复已验证。
- 生产模式不会把供应商失败静默替换为本地占位生成。

支付、真实邮件和正式服务器部署未纳入本次交接验收，不能视为已经完成。

## 4. 当前供应商

| 供应商 | 状态 | 说明 |
|---|---|---|
| dragon3api 主域名 | 已验证启用 | 新 key 真实生成成功，目录 105 个模型 |
| dragon3api CF 备用域名 | 已验证启用 | 备用域名真实生成成功 |
| 火山主 key | 已验证启用 | 真实生成成功，目录 53 个模型 |
| 火山备用 key | 已验证启用 | 独立真实生成成功 |
| wangpaiai | 已验证启用 | 通过本机 10808 HTTP 代理访问，目录 36 个模型 |

wangpaiai 的真实模型 `wp_6b4279201440` 已加入本地目录，已验证 1024×576 的 16:9 日落海面图。管线使用 `aspect_ratio` 传参，不再错误发送 `ratio`。

供应商密钥备份位于：

- `config/env.txt`
- `config/wangpai-providers.json`

这些文件来自当前已确认的运行配置。原 `.env` 受敏感文件保护，未直接复制；`env.txt` 是按当前运行配置重建的备份。首次启动使用的会话密钥由 `scripts/up.ps1` 自动生成并保存在接收环境的私有 `var` 目录。

## 5. 接收环境要求

推荐全部放在 D 盘，避免把运行数据写入系统盘。

- Windows x64。
- Node.js 22，当前使用 `D:\wangpai\.tools\node-v22.23.4-win-x64`。
- pnpm 9.15，通过 Corepack 执行。
- PostgreSQL 17.11（生产或多实例推荐）。
- Garnet 2.2.7，支持 Redis RESP 协议。
- .NET Runtime 10.0.14（Garnet 依赖）。
- 可选 FFmpeg（视频抽帧和本地媒体处理）。

当前工具目录约定为 `D:\wangpai\.tools`，供应商配置在 `D:\wangpai\.tools\secrets\wangpai-providers.json`。交接包内对应备份在 `config` 目录。

## 6. 启动步骤

将项目解压到 `D:\wangpai\_pack`，然后：

```powershell
cd D:\wangpai\_pack
# 将 D 盘 Node.js 加入当前 shell
$env:PATH = "D:\wangpai\.tools\node-v22.23.4-win-x64;$env:PATH"

# 安装依赖（已在 D 盘 pnpm store 中）
corepack pnpm install

# 将 config/wangpai-providers.json 放到
# D:\wangpai\.tools\secrets\wangpai-providers.json

# 开发环境启动
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/up.ps1

# 健康检查
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/health.ps1
```

默认端口：

- API：`3200`
- 主站：`3201`
- 画布：`3202`
- 本地 Garnet：`6379`
- 本地 PostgreSQL 测试实例：`55432`

就绪接口：`http://127.0.0.1:3200/api/ready`；监控命令：`node scripts/monitor.mjs`。

`up.ps1` 会执行迁移，并自动使用本地 Garnet 和代理。检测到 `127.0.0.1:10808` 时，只给 `wangpaiai.com` 注入 HTTP 代理，其他供应商保持直连。若代理不同，请设置 `UPSTREAM_PROXY_URL` 和 `UPSTREAM_PROXY_HOSTS`，不要修改系统代理。

## 7. 数据库与媒体

当前默认数据库为 `apps/var/wangpai.db`。启动前建议先执行：

```powershell
corepack pnpm db:backup
corepack pnpm db:migrate
```

生产多实例推荐 PostgreSQL，设置 `DB_DRIVER=pg` 和 `DATABASE_URL`。Garnet/Redis 使用 `REDIS_URL`。生产环境必须显式配置高强度 `AUTH_SECRET`、`PUBLIC_ORIGINS`、`PUBLIC_BASE_URL`、`TURNSTILE_SECRET`，并关闭开发登录和模拟验证码跳过。

上传文件在 `apps/var/uploads`，生成产物在 `apps/var/media-cache`。媒体接口需要属主登录或有效签名，不能仅把目录直接暴露给匿名用户。

## 8. 备份与恢复

SQLite：

```powershell
corepack pnpm db:backup
```

PostgreSQL 与媒体：

```powershell
$env:DATABASE_URL = "postgresql://用户:密码@127.0.0.1:55432/数据库名"
corepack pnpm backup:production
```

已验证数据库 dump 可读取、媒体归档可解压，独立恢复库与源库行数一致。恢复生产数据前必须停止写入，并先保留当前库的额外备份。

## 9. 验证命令

```powershell
corepack pnpm verify
corepack pnpm build
node scripts/monitor.mjs
```

已完成的实际验证：

- SQLite 后端 90 项测试，后续供应商相关测试继续通过。
- PostgreSQL 54 项契约测试及独立配额测试。
- 主站 37 项、画布 97 项测试。
- 294 次 API 巡检无 5xx，三端构建通过。
- 双实例同一 Key 在 A 返回 202、B 返回 429。
- 活动租约不被第三实例接管，过期任务自动恢复。
- 双实例 400 次并发零失败，P95 34ms。
- dragon 主备、火山主备和 wangpaiai 均完成真实生成并人工查看产物。

## 10. 安全与后续事项

- 交接包包含密钥，接收后请限制访问权限并尽快轮换。
- 不要提交 `config/env.txt`、`config/wangpai-providers.json`、真实 `.env`、数据库或媒体到公开仓库。
- 日志仅保留在服务端，不输出供应商签名 URL、密码或完整密钥。
- 生产支付、真实邮件、域名 HTTPS、集中日志与外部告警仍需另行配置和验收。
- 正式上线前仍需进行正式数据迁移、生产压测和上线演练。
