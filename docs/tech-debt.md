# 已知技术债

这份清单只记「知道有问题、但这一轮没动」的东西，每条都写清为什么不修、修的时候怎么做。
不是为了免责，是为了让下一个改到这些文件的人知道坑在哪。

## 1. 前端四个超大组件（第 6、7 轮审核连续扣分）

| 文件 | 行数 | 内容 |
|---|---|---|
| `apps/web-canvas/src/pages/canvas/project.tsx` | 3472 | 画布页面：节点/连线/视口/工具栏/导出/协作全在一个组件里 |
| `apps/web-main/components/pages/CanvasEditor.tsx` | 1589 | 同一套画布的 web-main 版本（`CanvasEditorInner` 单体 1530 行） |
| `apps/web-canvas/src/components/agent/local-agent-panel.tsx` | 1604 | Agent 对话面板：`LocalAgentPanel` 单体 1328 行 + 276 行辅助函数 |
| `apps/web-canvas/src/components/pages/GenerateVideoContent.tsx` | 1397 | 视频生成页 |

**为什么不拆**：这四个都是画布/编辑器类组件，状态高度耦合（视口、选中集、拖拽会话、撤销栈、
异步任务队列互相引用）。当前仓库**没有任何组件级或 E2E 测试**——`apps/web-canvas` 的 97 个用例
全是纯函数（媒体尺寸、节点几何、模型选择）。在没有回归兜底的情况下拆 1500 行的单体组件，
拆错的后果是白屏或悄悄丢功能（比如撤销栈只恢复了一半状态），而 CI 不会红。

**拆分路径**（按顺序做，别跳步）：

1. 先给要拆的组件补**行为测试**：用 vitest + `@testing-library/react` 挂载 `CanvasEditor`，
   断言「拖一个节点 → nodes 数量+1 且能被撤销」「选中两个 → 组合后 group 里有两个子节点」
   这类**可观测行为**，而不是快照。
2. 再按**状态切片**抽，一次只抽一个：视口（zoom/pan）→ 选中集（selection）→ 拖拽会话（drag）→
   撤销栈（history）。每抽一个跑一遍第 1 步的测试。
3. 抽出来的用自定义 hook 而不是 Context：这些状态大多是单组件私有，Context 会引入
   渲染范围问题（画布节点数上千，一次多余的 re-render 就是明显卡顿）。
4. `project.tsx` 最后动。它是 web-canvas 的入口页，拆坏了整个画布不可用。

## 2. 共享限流的外部告警

登录、注册、兑换、导出与开放 API 已统一走 Redis/Garnet 原子滑动窗口，开发无 Redis 时才使用本地桶。
生产 Redis 故障默认失败关闭，不会无限制放行。双实例实测同一 Key 在 A 返回 202、B 返回 429。

剩余工作：把 Redis 不可用、队列积压和供应商失败率接入真实告警渠道，并定期做缓存故障演练。
当前只有健康/就绪接口、管理台状态和服务端日志，不等于外部告警已经触达。

## 3. 移动端（`apps/web-*` 只在桌面宽度下完整可用)

`AdminContactDock`、画布工具栏等多处按 `wideLayout` 判断，窄屏直接 `return null`。
这是复刻范围取舍（原站移动端是独立站点），不是 bug，但没有响应式兜底：
手机上访问画布页会看到残缺 UI。

## 4. 多实例任务仍需真实环境压测

`jobs` 已持久化，并带 `worker_id`、`lease_expires_at`、心跳续租和过期结果栅栏；实例启动只回收
租约过期或旧版无租约的任务，不再重置全部 running 任务。生产模式也不会把上游失败静默替换为本地渲染。

剩余边界：还需要在 PostgreSQL 双实例环境实际验证租约竞争、进程崩溃和上游超时；Redis 共享限流
与独立 worker 部署尚未完成，不能仅凭单实例自动化测试宣称多实例验收完成。
