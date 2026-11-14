# 王牌AI (wangpaiai.com) 复刻版 / reconstruction

对 `https://wangpaiai.com` 的逆向复刻：**首页为手写 React 组件重实现（可交互）**，**其余路由为从线上抓取的水合后 DOM 静态复刻**，并附带一套本地 API 层与站点资源。
Reverse-engineered reconstruction of `https://wangpaiai.com`: the homepage is a hand-written React re-implementation (interactive); the remaining routes are static captures of the hydrated DOM; plus a local API layer and the site's assets.

---

## 1. 运行 / Run

```bash
cd wangpaiai-replica
pnpm install          # 或 npm install
pnpm dev              # http://localhost:3000
# 生产模式：
pnpm build && pnpm start
```

> 注意：本机 3000 端口被系统保留（`EACCES`），必要时换端口：
> `next start -p 3210 -H 127.0.0.1`

要求 Node 18+（验证环境：Node 24.15 / Next 15.5.7 / React 19.1）。

---

## 2. 目录结构 / Layout

```
wangpaiai-replica/
├─ app/
│  ├─ layout.tsx                 # html/body、主题脚本、13 份原始样式表、全局 provider、Cookie 提示、客服浮窗
│  ├─ (marketing)/
│  │  ├─ layout.tsx              # 营销站外壳：SiteHeader + children + SiteFooter
│  │  └─ page.tsx                # 首页（手写重实现，/）
│  └─ api/                       # 本地 API 层（见 §4）
│     ├─ auth/session/route.ts
│     ├─ contact-settings/route.ts
│     ├─ support/unread/route.ts
│     ├─ notifications/route.ts
│     ├─ landing-video/[slug]/route.ts
│     └─ image/route.ts
├─ components/
│  ├─ SiteHeader.tsx             # 顶栏 + 两个 mega menu + Ctrl/⌘K 命令面板 + 移动菜单
│  ├─ SiteFooter.tsx             # 页脚 + 语言切换（中文/English）
│  ├─ CookieBanner.tsx           # 必要 Cookie 提示
│  ├─ AdminContactDock.tsx       # 右下角联系浮窗（微信 / Telegram / 在线客服）
│  ├─ icons.tsx                  # 图标：从站点 bundle 模块 99992 与抓取 DOM 逐字节移植
│  └─ sections/                  # 首页各区块（Hero / Create / Scale / Tools / UseCases / Team / FAQ / CTA）
├─ lib/
│  ├─ content.ts                 # 站点自带的 i18n 词典（zh/en），逐字转录
│  ├─ lang.tsx  auth.tsx         # LanguageProvider / AuthProvider
│  ├─ store.ts                   # 写侧接口的进程内存储（原站数据库不可观测）
│  └─ server-data.ts             # 会话与接口数据（抓取样本 + 本地签发的会话）
├─ data/                         # 抓取到的接口响应（会话、联系设置、通知、未读）+ 99 项素材数据
├─ public/
│  ├─ css/                       # 站点 13 份编译后样式表（原样）
│  ├─ fonts/                     # 站点自托管字体（Geist、KaTeX 等，61 个文件）
│  ├─ media/ logos/ ...          # 站点图片与视频（webp/webm/mp4/svg）
│  ├─ media-cache/ images/ ...   # 用户作品缩略图、页面动效素材
│  └─ pages/*.html               # 早期静态抓取快照（现已无路由使用，作参考留档）
└─ docs/
   ├─ differences.md             # 差异 / 未还原 / 技术限制
   ├─ recon.md                   # 侦查过程与证据清单
   ├─ PROGRESS.md                # 逐轮进度与像素 diff 覆盖率表
   └─ screenshots/               # 原站与复刻版对照截图
```

---

## 3. 复刻范围 / Scope

| 路由 | 复刻方式 | 说明 |
| --- | --- | --- |
| `/` | **手写 React 组件** | 全部区块、顶栏两级菜单、命令面板(Ctrl K)、Cookie 提示、客服浮窗、FAQ 手风琴、模型跑马灯、案例轮播、Hero 表单 |
| `/pricing` `/workspace` `/generate`(`?type=video\|image\|audio`) `/history` `/assets` `/explore` `/explore/prompts` `/tools` `/canvas` `/chat` `/help` `/about` `/api-access` `/api-docs` `/settings` `/team` `/referral` | **React 组件**（抓取 DOM 自动转换 + 手工打磨） | 全部运行在 React 应用外壳 `AppFrame` 中：侧栏 + 顶栏 + 主题切换 + 折叠 + 公告窗；≤767px 自动切换为紧凑顶栏 + 抽屉侧栏 |
| `/blog` `/blog/zh` | **React 组件（独立布局）** | 原站博客自带粘性头尾，不属于应用外壳，放在 `(standalone)` 路由组 |
| `/console` `/login` | **跳转** | 非管理员访问 `/console`、已登录访问 `/login` 时，原站都会跳转；复刻版同样 `redirect('/')` / `redirect('/workspace')` |

**覆盖率与后续计划见 [docs/PROGRESS.md](docs/PROGRESS.md)**：冻结态逐页比对下 **22 条路由中 17 条差异 ≤ 0.3%、19 条 ≤ 1.8%**；
首页在中文与英文下均为 0.3%；深色主题与 390×844 移动端均已逐页比对。

中英双语：与原站一致，只有营销面跟随 `wangpai.lang`（页头、页脚、命令面板、Hero）。
命令面板的 24 段文案与 Hero 标题已逐字对齐（`recon/verify_i18n_final.mjs`），
且原站会按语言调整字号（英文标题 55px / 中文 48px，英文页脚标语 12px / 中文 14px），复刻版同步。

首页交互均为真实实现（不是截图）：表单以 `GET /generate?type=video&prompt=…` 提交，与线上行为一致；顶栏下拉、搜索面板键盘操作、跑马灯悬停播放预览、案例轮播、FAQ 展开、联系浮窗均可用。

应用内页面在转换出的版式之上叠加**交互状态机**，把抓取时的静态状态还原成可用流程。这些状态机不是猜的：
先用 `recon/tasks_dialogs.json` 在线上把每个控件点一遍抓下点击后的 DOM，再用 `recon/diff_states.mjs`
比对「点击前 vs 点击后」的文本，确定控件真正改变了什么，然后照此实现（详见 [docs/PROGRESS.md](docs/PROGRESS.md) §第三轮）。

| 状态机 | 覆盖 | 实测脚本 |
| --- | --- | --- |
| `PricingInteractive` | `/pricing` 档位 / 自定义金额校验 / 支付方式 / 订单摘要 / 支付按钮可用态 | `verify_pricing_flow.mjs` |
| `CanvasTabs` | `/canvas` 我的空间·已分享·模板（含两个空面板）+ `?tab=` 深链 | `verify_tabs.mjs` |
| `HistoryFilters` | `/history` 全部·个人·团队 + 项目搜索 + 空面板 + `?kind=&q=` | `verify_tabs.mjs` |
| `ApiKeysInteractive` | `/api-access` 创建 Key 表单展开/校验/提交→新行 + 计数 | `verify_apikey.mjs` |
| `ExploreFilters` | `/explore`、`/explore/prompts` pill 单选 + 搜索 + `?pill=&q=` | `verify_explore.mjs` |
| `AssetsGrid` | `/assets` 全部/视频/图片/音频/文本 筛选 + 搜索 + 24 条/页分页（99 项真实数据）+ 空面板 | `verify_assets.mjs` |
| `ExploreDetailDialog` | `/explore` 作品详情弹层：开/关、←→ 切换、50–160% 缩放、四个动作跳转 | `verify_explore_dialog.mjs` |
| `WorkspaceInteractive` | `/workspace` 创作卡点击/键盘跳转生成页 | `verify_workspace.mjs` |
| `SettingsInteractive` + `ToastHost` | `/settings` 开关与「未配置」Toast（文本逐字取自抓取） | `verify_settings.mjs` |
| `MasonryRelayout` | 工作台/素材/项目虚拟化网格的列数重算（随窗口变化） | 全量像素 diff |
| `SiteAnnouncement` | 「渠道通知」公告窗 + 「不再显示」持久化 | 全量像素 diff |
| `AppFrame` | 侧栏折叠、主题三态、≤767px 紧凑顶栏 + 抽屉侧栏 | 移动端像素 diff |

其余页面级的标签/弹窗/向导仍在逐页补齐，进度见 [docs/PROGRESS.md](docs/PROGRESS.md)。

---

## 4. 本地 API 层 / API layer

线上观测到的接口（`recon` 阶段通过线上请求与 bundle 静态分析获得）与本地实现：

| 接口 | 本地实现 | 数据来源 |
| --- | --- | --- |
| `GET /api/auth/session` | `{user, clientIp}`；带 `wangpai_token` 时返回登录态，认识本复刻签发的 `stub.<id>` | `data/session.json` + `lib/store.ts` |
| `POST /api/auth/login` | 校验本地账号并下发 `wangpai_token`（演示账号 `297449102@qq.com` / `wangpai-demo`）；密码错误 → 401 | `lib/store.ts` |
| `POST /api/auth/register` | 创建账号并直接登录；重复邮箱 → 409 | `lib/store.ts` |
| `POST /api/auth/logout` | 清除会话 Cookie | — |
| `POST /api/auth/send-code` · `PUT` 校验 | 签发/校验 6 位验证码（离线固定 `000000`，随响应回显） | `lib/store.ts` |
| `POST /api/auth/magic-link/send` · `/consume` | 生成/消费一次性登录链接（离线把链接回显在响应里） | `lib/store.ts` |
| `GET /api/contact-settings` | 微信 / Telegram / 在线客服配置 | `data/contact-settings.json` |
| `GET /api/support/unread?viewer=…` | `{unreadCount}` | `data/support-unread.json` |
| `GET/POST /api/support/messages` · `POST /api/support/read` | 客服会话读写 + 已读 | `lib/store.ts` |
| `GET /api/notifications?tab=inbox\|whatsNew` · `POST /api/notifications/read` | 通知列表与已读 | `data/notifications-inbox.json` + store |
| `GET /api/site/announcement` | 「渠道通知」公告窗内容（原端点未在线上观测到，按渲染载荷推断） | 代码内固定 |
| `POST /api/site/complaints` | 举报提交；GET 与原站一致返回 405 | `lib/store.ts` |
| `GET/POST /api/feedback`、`POST /api/feedback/upload` | 反馈列表/提交/截图上传（≤5MB，仅图片） | `lib/store.ts` + `public/uploads` |
| `POST /api/keys`、`GET /api/keys` | API Key 列表与创建（端点**未被观测到**，按接入页表单与表格列推断） | `lib/store.ts` |
| `GET /api/landing-video/[slug]?inline=1` | 首页背景片流式输出，支持 Range（206），未知 slug → 404 | `public/media/hero/hero-1.mp4` 等 |
| `GET /_next/image?url=…` | 把线上图片优化器 URL 映射到本地资源 | `public/**` |

写侧状态保存在 `lib/store.ts` 的**进程内存储**（原站的数据库 schema 不可观测），进程重启后回到抓取时的初始值。
全部接口经 `recon/verify_stubs.mjs` 实测，含 401/409/405/413/415/206/404 分支。

---

## 5. 方法与证据 / Method & evidence

1. **运行时观测**（REA / Chrome DevTools Protocol）
   - `capture_browser_scenario`（launch + connect）拿到首页首屏截图、DOM、网络清单、控制台错误。
   - 逐路由抓取“水合后 DOM”，生成静态复刻页。
2. **静态分析**（REA `analyze_web_bundle`）
   - 29 个脚本 → 分块图、路由/接口候选、厂商指纹（Next.js App Router / React）。
   - 从站点 bundle 模块 `99992` 逐字移植图标，从模块 `30708` 逐字转录 i18n 词典。
3. **接口探测**（带 `wangpai_token` Cookie）
   - 得到 `session`、`contact-settings`、`support/unread`、`notifications` 响应样本。

原始证据文件保留在 `../recon/`（抓取截图、DOM、网络清单、CSS、bundle 片段、解析脚本）。

---

## 6. 差异、未还原与限制

见 [docs/differences.md](docs/differences.md)。
