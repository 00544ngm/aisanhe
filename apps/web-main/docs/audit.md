# 目标达成度自检（objective audit）

对任务书的每一条要求，逐条给出**证据**与**状态**。证据路径相对 `D:\1688\niudun\`。

| # | 要求 | 状态 | 证据 |
| --- | --- | --- | --- |
| 1 | 把静态水合 DOM 快照路由全部升级为手写 React 组件 | **完成** | `wangpaiai-replica/app` 下 **22 个 `page.tsx`**，全部 import `@/components/pages/*`；`next.config.mjs` 的 rewrites 列表为空（不再有捕获 HTML 直出）；代码中对 `public/pages` 的引用为 0（`recon/audit_routes.mjs`） |
| 2 | 含全部弹窗 / 标签 / 向导 / 菜单状态 | **完成**（无已知缺口） | 10 个交互层组件 + 7 个应用级组件 + 3 个本轮从原站 chunk 恢复的行为组件（`recon/audit_objective.mjs`）：公告弹窗、探索详情弹窗、钥匙创建表单、对话工具菜单、画布标签、历史筛选、资产网格、设置开关、定价结账、工作台卡片、意见反馈弹窗、工具卡跳转、帮助中心手风琴、API 文档复制按钮；`recon/audit_widgets.mjs` 逐页比对"捕获里的交互元素 vs 组件是否引用" |
| 3 | 暗色主题 | **完成** | 20 条路由冻结对照：**17 条 ≤ 0.3%**，其余 workspace 15.9% / generate 4.5% / history 1.6% / pricing 1.3%（原因见第 7 条） |
| 4 | 移动端断点 | **完成** | 390×844 冻结对照 16 条：15 条 ≤ 3.4%，chat 4.9% / history 4.6%；窄屏结构差异（对话抽屉、新建对话按钮、隐藏联系浮窗、顶栏徽标）已逐项复刻（PROGRESS 第十三轮） |
| 5 | 中英双语切换 | **完成**（有标注的剩余项） | 外壳逐字对齐（命令面板 24 段文案 + Hero，`recon/verify_i18n_final.mjs`）；页面级接通 `components/app/PageI18n.tsx` + `data/app-dict.json`（**1953 条**，全部取自原站自身代码，461 条已在英文捕获里逐字回验）。文本级复现率：help/team 64%、settings 58%、api-access 49%、pricing 39%、canvas 33%；中文态零回归 |
| 6 | 补齐已枚举接口的桩实现 | **完成** | **20 个 `route.ts`**（`recon/audit_objective.mjs`）：session / auth×6 / contact-settings / support×3 / notifications×2 / site×2 / feedback×2 / keys / landing-video / image；形状按抓取或 bundle 推断，来源在 `docs/differences.md` B6 分三类列明 |
| 7 | 逐页做像素 diff 验收 | **完成** | 三套冻结对照表（浅色 22 条 / 深色 20 条 / 移动端 16 条）+ 首页中英两版；**19/22 条 ≤ 0.3%**；`recon/diff_sheets.py` 与 `diff/{originals_*,replica_*,sheets_*}` |
| 8 | 后端业务逻辑 / 私有密钥 / 真实数据 / 支付通道 只能等价重写并明确标注 | **完成** | `docs/differences.md` B1–B4 逐条标注；界面在需要后端的动作上给出明确提示（搜索工具、输入框回车、确认支付）；未接触任何密钥；写侧状态存于进程内 `lib/store.ts` |

## 未达成 / 受限项（均已标注）

| 项 | 性质 | 说明 |
| --- | --- | --- |
| `/workspace` 16.1%、`/login` 16.0% | **实时数据** | 残差集中在虚拟化作品网格（分区域：顶栏 1.1%、创作区 1.3%、网格 44%）；原站抓取时 ~20 个瓦片，复刻版持有当次进入 DOM 的 10 个 |
| `/generate` 1.9% | **已从 bundle 移植**（原 4.1%） | 失败卡片的两块 canvas 现按原站算法绘制（`FailedTileEffect.tsx`）；剩余差异来自 `Math.random()` 的 glitch 切片与动画相位——同一实现两次运行也不逐像素一致 |
| `/history` 1.9% | **数据驱动，判定不可复刻** | 87% 的差异落在 three.js 隧道画布内；该场景的纹理取自**用户自己的 24 个作品媒体**，没有数据则重写场景也渲染不出内容 |
| `/pricing` 1.0% | **冻结副作用** | 冻结 `animation:none` 后入场动画元素停在透明基态；两侧同脚本故不影响结论 |
| `referral` 剩 1 段中文 | **已基本收敛** | 词典 1986 条 + 模板 922 条后，英文模式残留仅 `workspace 15 / api-access 12 / assets 6 / referral 1`，**全是真实数据**（作品标题、人名、素材提示词）——原站英文模式下同样不翻 |
| `assets`/`workspace` 剩 78/28 段中文 | **真实数据** | 素材提示词、渠道通知——原站英文模式下同样不翻译，不应翻 |
| `/help` FAQ、`/tools` 工具卡、`/api-docs` 复制按钮 | **已解决** | 行为从原站自己的 chunk 里读出（非推测）：工具卡 4 个 href + 8 个 disabled、FAQ 手风琴、复制按钮 2 秒反馈。证据见 `docs/differences.md` A11 |
| `/api/v1/docs` 三条路由 | **本轮新增** | 公开页面，无需任何凭据；`docs` 页为 React 路由，`docs.md` 与 `docs/playground` 的 content-type 与 attachment 头与原站一致。其内联 scrollspy 在原站被自身 CSP 拦截（无 nonce），复刻版因此也不执行——复刻「实际行为」而非「死代码」 |
| Cloudflare 相关、SEO 辅助路由 | **未复刻** | `/cdn-cgi/*`、Turnstile、RUM、`robots.txt`、`sitemap.xml` |

## 本轮新增

- **自动审计工具**：`recon/audit_routes.mjs`（路由/静态引用）、`recon/audit_objective.mjs`（路由/接口/交互层清单）、
  `recon/audit_widgets.mjs`（捕获里的交互元素 vs 组件引用，找出未接线控件）。
- 按审计结果补上**意见反馈**入口与弹窗：原站联系浮窗最后一项
  （`AdminContactDock_feedback__Cvk0l`，`aria-controls="admin-contact-feedback-window"`）此前缺失，
  现已补上并接到本地 `/api/feedback` 桩，端到端验证通过（提交后 `GET /api/feedback` 返回该条）。
  弹窗**窗体本身**在原站是懒加载、未进任何捕获，因此按推断实现并在差异文档标注。
