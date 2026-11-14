# 侦查记录与证据清单（recon）

所有原始证据位于工作区 `../recon/`。本文按阶段列出做了什么、得到什么证据、以及 REA 返回的结论边界。

## 1. 目标与工具

- 目标：`https://wangpaiai.com`（Next.js App Router + React 19 + Tailwind v4，Cloudflare 前置）
- 工具：**REA**（本会话 MCP 服务器 `rea`，提供 CDP 浏览器观测、静态 bundle 分析、证据比对等工具）+ 自建 CDP 驱动脚本（用于整页截图、DOM 抓取、表达式求值）
- 凭据：用户提供的 `wangpai_token` Cookie（`D:\Desktop\1.txt`）

## 2. 阶段与证据

| 阶段 | 手段 | 关键产物 |
| --- | --- | --- |
| 首屏运行时观测 | REA `capture_browser_scenario`（launch） | 截图 `recon/home_settle.png`；网络清单 `recon/network.txt`（108 条请求）；控制台/页面错误 |
| 二次观测（connect，带 Cookie） | REA `capture_browser_scenario`（connect 到本地 CDP 9222） | `recon/c2_settle.html`（水合后首页 DOM，138 KB）；存储键与哈希；接口调用清单 |
| 菜单/搜索面板状态 | REA `capture_browser_scenario` + click 动作 | `recon/steps/03_open-creative.html`（创意套件面板，四列：图像/视频/音频/工作流）、`05_open-resources.html`（资源面板）、`08_w3.html`（Ctrl K 命令面板） |
| 静态 bundle 分析 | REA `analyze_web_bundle` | 29 个脚本、分块图、接口候选 20 条、厂商指纹（Next.js / React） |
| 图标与词典移植 | 站点 bundle 模块 `99992`（chunk 92053）、模块 `30708`（chunk 86766） | `components/icons.tsx`、`lib/content.ts` |
| 接口探测 | Node `fetch` + Cookie | `recon/probe/*.bin`（21 个路由 HTML、7 个接口响应） |
| 样式与资源 | HTTP 下载 | `recon/css/`（13 份样式表）、`public/media/**`、`public/fonts/**`（61 个字体） |
| 逐路由水合 DOM | 自建 CDP 脚本 | `recon/dom_raw/*.html` → `public/pages/*.html` |
| 视觉验证 | 自建 CDP 截图 + PIL 裁剪比对 | `recon/shots/**`（首页/价格页/工作台/工具页等） |

## 3. 观测到的接口（线上）

页面运行时实际发起：

```
GET  /api/contact-settings
GET  /api/auth/session
GET  /api/support/unread?viewer=cmq1wz9g40047ioyvv9nuuinv
GET  /api/landing-video/hero-1?inline=1     -> 206 video/mp4 (7.1 MB)
GET  /api/landing-video/hero-2?inline=1     -> 206 video/mp4 (2.7 MB)
```

bundle 静态分析另枚举：

```
/api/auth/send-code, /api/auth/magic-link/send, /api/auth/magic-link/consume,
/api/auth/login, /api/auth/register, /api/auth/logout,
/api/feedback, /api/feedback/upload,
/api/notifications?tab=inbox|whatsNew, /api/notifications/read,
/api/site/complaints, /api/support/messages, /api/support/read
```

## 4. 组件树（来自 RSC 载荷）

```
html > body > BrandProvider > LanguageProvider > ToastProvider > SWRConfigProvider
     > AuthProvider(initialAuthed=true) > ThemeProvider > SidebarProvider
     > [ SiteHeader, main(
            HeroSection, ModelTrustStrip,
            div[ CreateAnythingTabs, LatestModelsMarquee, HeroCreatorProof,
                 ScaleWhenReady, PickAToolRail, UseCasesGrid, MadeWithWangpai ],
            TeamPlansSection, FaqSection, CtaBanner ),
         SiteFooter, CookieBanner, AdminContactDock, ReferralRefCapture ]
```

## 5. 证据边界（REA 明示）

- 事件序列记录的是**接收顺序**，不推断同时刻的因果。
- 网络报文只有在显式选择时才保留；响应体是**浏览器解码后**的字节，非压缩线上字节。
- 静态 bundle 结论属于**观测或有界推断**，REA 不执行抓取到的 JavaScript；字符串拼接的路由/接口可能仍未知。
- 一次 `capture_browser_scenario` 以 `cleanup_incomplete` 结束（浏览器清理超时），其结果只作为 `partial_observation` 使用。
- 水合后 DOM 抓取自本地 CDP 会话：`Network.setCookie` 注入 `wangpai_token`，页面加载后等待 7 秒，先关闭「渠道通知」等首访弹窗再取 `documentElement.outerHTML`。
