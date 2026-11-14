# `app/api/**/route.ts` —— 本地桩（默认被遮蔽）

## 这 28 个文件现在不走

`next.config.mjs` 在 `beforeFiles` 阶段把 `/api/:path*` 全部 rewrite 到后端
（默认 `http://127.0.0.1:3200`）：

```js
// next.config.mjs
{ source: '/api/:path((?!v1/docs$).*)', destination: `${API_BACKEND}/api/:path*` }
```

`beforeFiles` 的优先级高于文件系统路由，所以这些 `route.ts` **永远不会被命中**。
浏览器看到的 `/api/*` 全部由 `apps/api` 应答。

## 它们为什么还留着

`API_PROXY=0` 时 rewrite 会让位，这套桩接管 `/api/*`：

```powershell
# 只想跑前端、不启动后端时（比如调样式）
$env:API_PROXY='0'
corepack pnpm --filter @wangpai/web-main dev
```

用途是「前端独立预览 / 离线演示」，不是第二套业务实现。
**任何业务逻辑变更都必须改 `apps/api`，不要改这里** —— 否则本地预览和真实后端会分叉。

## 判断标准

| 场景 | 该改哪里 |
|---|---|
| 真实接口行为、错误文案、状态码 | `apps/api/src/**` |
| 只影响 `API_PROXY=0` 的纯前端演示 | 本目录 |
| 两者都变 | 先改 `apps/api`，再同步这里的桩 |

## 历史

这些文件是 P0 阶段「前后端并行起步」的产物：先按实测契约把 28 个端点在前端写死返回，
让页面能独立跑起来；后端就位后加了 rewrite，它们随即退化成回退路径。
保留（而非删除）是因为 `API_PROXY=0` 的离线预览确实用得上。
