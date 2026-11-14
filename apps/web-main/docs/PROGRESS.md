# 进度 / progress

> 目标：把 wangpaiai.com 的前端完整复刻成可运行的 React 应用。
> 每轮更新，便于断点续做。**当前状态：23 条页面路由（+ 2 条资源路由）全部为 React / 受控响应，无静态快照兜底。**

## 第二十四轮：把生成流程接到本地桩——页面真的能出片了

前二十二轮把页面和接口桩分别做完了，但两边没连起来：点「生成」什么都不会发生。
这轮接上（`components/pages/GenerateFlow.tsx` + `GenerateFlow` 挂到 `/generate`），
走的是**复刻版自己的** `/api/v1` 桩，不触外网。

```
输入提示词 → 点「生成」→ POST /api/v1/generations
          → 在 feed 顶部插入任务卡（进度 0% → 64% → 98%）
          → 轮询 GET /api/v1/generations/{id}
          → done 后在卡片里渲染结果（video / img / audio）
```

结果卡复用**捕获里的类名**（`generate-creation-tile` / `-card` / `-tile-meta` / `-prompt`），
所以原站自己的样式表会把它排得和原生卡片一样，不需要我写样式。

`recon/verify_generate_flow.mjs` 端到端验证：

```
tiles before: 3 → 点击后: 4
本地卡片: 生成中 0% → 64% → 98% → 结果
媒体: VIDEO ocal9cg7ws.mp4（来自 /media-cache/，本地占位文件）
元信息: 「一只猫在雨中奔跑,电影感镜头」
右下角状态条: 本地生成完成 · 走的是复刻版自带的 /api/v1 桩
历史: done:url
```

### 途中挖出一个真 bug：那颗「生成」按钮在捕获里是 `disabled` 的

排查"点了没反应"时量到 `button.generate-submit-button` 的 `disabled === true`。
**禁用按钮会吞掉 click 事件**——在 `main` 上挂 capture 监听，`.click()` 后计数是 **0**。

也就是说：捕获到的是**空提示词状态**（按钮禁用、文案「蓄力中」），
原站是在提示词非空时把它启用。复刻版没有这段逻辑，所以**提示词填了也点不动**。
现在补上：监听提示词框（`input` + `MutationObserver`），非空即启用。
原站启用态的按钮文案没有捕获到，因此不改文案——这点已在差异文档注明。

顺带量：像素 diff `/generate` **1.8%**（上一轮 1.9%，无回归）。生成卡片只在点击后出现，静止态不受影响。

### 另一条发现：`wp_gsk_*` 不是凭据

用户贴的两条 cookie（`wp_gsk_audio` / `wp_gsk_image`）在 chunk 里找到了写入点：

```js
document.cookie = `wp_gsk_${type}=${[imageRefCount, videoRefCount, audioRefCount, quickControlCount].join('.')}; path=/; max-age=31536000; samesite=lax`
```

所以 `wp_gsk_image=4.0.0.2` = 图像模型 **4 个参考图槽 / 0 视频 / 0 音频 / 2 个快捷控件**，
`wp_gsk_audio=0.0.0.2` = 音频模型 0/0/0 + 2 个快捷控件。
这是**站点自己写的客户端 UI 计数**，不含任何秘密；同时证实「参考槽位数量」是按类型分别下发的。

## 第二十三轮：按文档做出整套 `/api/v1` 本地桩（后端"接口层"落地）

依据：用户给的 `https://wangpaiai.com/api/v1/docs`。公开页面，**不需要任何凭据**就能读；
机器可读的单文件版 `/api/v1/docs.md`（36 KB）也抓下来了，存在 `recon/api_v1_docs/docs.md`，
逐条对着它实现。

### 实现清单

| 端点 | 内容 |
| --- | --- |
| `GET /models` | 合成模型目录：5 个模型，含 `inputs[]` 参数表（text / enum / number / boolean / imageUrl…）、`priceTiers` 档位报价、`priceCredits` / `priceByTier` / `proratesByDuration` 兼容字段、`perSecondBilling` |
| `POST /generations` | 提交：校验 `modelId`、按参数表归一 enum（大小写不敏感）、`images[]` 填槽、`callbackUrl` 校验、`Idempotency-Key` 幂等重放、同步扣费并回传扣后余额 → **202** |
| `GET /generations/{id}` | 轮询：`processing → done/failed`，带 `progress` / `resultUrl` / `thumbUrl` / `mediaExpiresAt` / `bucketKey` |
| `GET /generations` | 列表：`status` 过滤、`limit` 默认 20 上限 100、`cursor` 分页 + `nextCursor` |
| `POST /uploads` | 两种模式：JSON 直链、multipart `file`；**按真实字节嗅探格式**（PNG/JPEG/WebP/MP4/MOV/MPEG/OGG），不支持的 → 415，>50 MB → 413，参考视频后缀不符 → `VIDEO_REFERENCE_FORMAT_UNSUPPORTED` |
| `GET /account` | 余额、每日上限、今日已用/剩余、`webhookSecret` |
| `GET /usage` | 按月逐日对账：`done` / `byDuration` / `byTier` / `creditsSpent` |
| `GET|POST /credits` | 默认 **403 forbidden**（与文档一致，需后台授权）；`WANGPAI_API_V1_CREDITS=on` 可本地打开，含 `idempotencyKey` 幂等、`delta`/`targetCredits` 二选一、下限 0.1 上限 100 万、扣成负数 → 402 |
| `GET /media-cache/{name}` | 成品地址（原站是 `/media-cache/…`）：本地用 `public/media` 的占位文件应答 |

错误一律 `{ error, code }`，`code` 取值照抄文档表格（`unauthorized` / `forbidden` /
`invalid_request` / `model_unavailable` / `insufficient_credits` / `not_found` / `rate_limited` /
`daily_cap_exceeded` / `provider_unavailable` / …）。限频按文档：提交 100/min、查询 120/min、
上传 100/min、credits 30/min，`429 rate_limited` 带 `Retry-After`，`429 daily_cap_exceeded` **不带**。

生成过程不调任何上游：状态**按提交后经过的时间推导**（<3s 为 processing，progress 由时间算出；
≥3s 为 done 并给出 `resultUrl`）。提示词里写 `[fail:real_person_rejected]` 可强制走失败分支，
用来验证"HTTP 200 也可能是 failed、必须按 `generation.status` 分支"这条文档要求。

### 端到端验证

`recon/api_v1_smoke.mjs`（本地自造 key，不触外网）：

```
26 passed, 0 failed
  GET /models → 200 … 缺 key → 401
  提交 → 202 + cost=25 + 扣后余额 4975 → 同 Idempotency-Key 重放同一 id 且不重复扣费
  轮询 3.1s 后 done，resultUrl 可 GET（video/mp4，7.1 MB）
  未知模型 → 400 model_unavailable；枚举越界 / 提示词超长 → 400 invalid_request
  不存在的 id → 404；强制失败 → status=failed/error=real_person_rejected 且 HTTP 仍为 200
  列表 / account / usage 对账正常；credits → 403 forbidden（默认关闭）
  上传：JSON 与 multipart 各返回 url；非法字节 → 415
```

### 与真实服务的边界（必须标清）

- 模型目录是**合成**的。真实 id 是账号专属的"货架位"（文档里明确说是 `wp_…` 占位），
  **我没有观测过**，所以不猜。
- 生成本身是模拟的：没有上游模型调用、没有真实出片；`resultUrl` 指向仓库里的占位媒体。
- `callbackUrl` 只做校验，**不发通知**（此桩不做任何出站请求）。
- **验证范围**：以上全部在本地闭环完成。真实服务的连通性需要在真实凭据下调用，不在本地
  验证范围内；桩与真服务的字段差距由 `recon/api_v1_conformance.mjs` 对账后回填。

## 第二十二轮：把前端剩余项一次推完

### 1. 中英双语收尾（词典从"有"做到"够用"）

英文模式下的残留中文，逐页量了一遍并逐类消灭：

| 手法 | 结果 |
| --- | --- |
| 数组值（`key:["中文","…"]`）与数组套数组（`faq:e=>[["问","答"],…]`） | +30 条明文对，FAQ 问答全部覆盖 |
| 模板串（`` key:e=>`…${e}…` ``） | 45 → **922** 条模板对（含 `{rate}` 这类槽位） |
| 多参数箭头模板（`` devicesBadge:(e,t)=>`${e}/${t} 台设备` ``） | 覆盖 |
| 节点被拆分（`兑换` 拆成两个 `<span>`，站点按字符渲染动画） | 新增"合并子节点后匹配"的处理 |
| 拼接节点（`邀请人 · Passenger`、`♠ 王牌AI`） | 新增分段翻译（分隔符两侧分别查词典） |
| 属性（`title="上下文用量: 剩余 ≈1M / 总量 1M"`） | 属性内词典替换 |

**走进又退回的一个坑**：我先加了"短句内词典词替换"，结果把**真实数据**里的字也翻了
（作品标题 `…2k画质 1.9r` 变成 `…2kQUALITY 1.9r`）。数据不该翻——原站英文模式下也不翻。已回退，
改成显式登记对应的整串/模板对。

最终残留（英文模式）：`workspace 15 / api-access 12 / assets 6 / referral 1` ——
**全部是真实数据**（作品标题、人名、素材提示词），其余页面 **0**。

### 2. `/generate` 的"无信号"画布：从 bundle 移植成功

失败任务卡里那两块 canvas 我一直标"运行时绘制、不可比"。这轮把原站 bundle 里的算法读出来移植了：

```
CELL=96  FILL=1  TIME_SCALE=900  MAX_ALPHA=.42  TINTS=[[255,255,255],[154,154,154],[42,42,42]]
phase = frac(43758.5453*sin(12.9898k+78.233))*2π     ← 每格确定性正弦哈希（无 RNG）
rate  = .6+.8*frac(12345.6789*sin(7.137k+33.71))      ← 呼吸速率
alpha = (.5+.5*sin(t*.05*900*rate*2π+phase))*.42       ← 逐格绘制
第二块画布 = 第一块的拷贝 + 1~3 条随机横向错位切片 + 滚动扫描线 + 偶发白闪
生命周期 = IntersectionObserver + visibilitychange + ResizeObserver，30fps，reduced-motion 跳过
```

**像素 diff：4.1% → 1.9%**（`diff/sheets_f/generate.png`）。验证：`recon/verify_failed_tile.mjs`
量到两块画布确实在绘制（约 86% 像素点亮，第二块随帧变化）。

### 3. `/history` 的照片隧道：查清后判定"不可复刻"

顺着 bundle 读进去：那是个 three.js 场景，`R` 是一组平面，靠 `L()` 循环复用，纹理来自
**用户自己的作品媒体**（`images` 取前 24 个，图片/视频混排）。也就是说，即使把场景完整重写，
没有这些媒体也渲染不出东西——**它是数据驱动的，不是纯视觉特效**。
这条比之前"画布空的"说法精确得多，已写进 `docs/differences.md` A9。

### 4. 回归确认

改动集中在 `PageI18n`（只在英文模式生效）与新增组件，重跑整套浅色冻结对照：

```
0.2%  api-access · assets · blog · explore · explore/prompts
0.3%  about · api-docs · canvas · chat · console · help · referral
      settings · team · tools · home_zh · home_en
0.6%  generate_image   0.7%  generate_audio   1.0%  pricing
1.9%  generate（本轮从 4.1% 降下来）            1.9%  history
15.9% login            16.1% workspace
```

**与上一轮逐条一致，零回归。**

### 5. 移动端两处残差的原因

390×844 下 chat 4.9% / history 4.7%。裁到同一视口后做行带分析：
chat 的差异铺在会话区（两端会话内容不同）、history 集中在底部 720–844（隧道卡）——
**两处都是数据，不是版式**。


## 第二十一轮：新增三条公开路由（/api/v1/docs 系列）+ 修掉转换器的空白处理

用户给了 `https://wangpaiai.com/api/v1/docs` 这个链接——顺手指出了**三条我漏掉的前端路由**。
它们是公开页面，**不需要任何 key**：

| 路由 | 原站响应 | 复刻版 |
| --- | --- | --- |
| `/api/v1/docs` | `text/html`，独立页面（无应用外壳，手写 HTML + 单个 `<style>`） | React 路由 `app/(standalone)/api/v1/docs/page.tsx` |
| `/api/v1/docs.md` | `text/markdown`，36,286 字节 | `public/api/v1/docs.md`（同字节数） |
| `/api/v1/docs/playground` | `text/html` + `content-disposition: attachment; filename="wangpai-api-playground.html"` | `app/api/v1/docs/playground/route.ts` 复现同样两个响应头 |

### 页面自带的 scrollspy 在原站**根本不会执行**

捕获里能看到一段内联 scrollspy（`aside.nav a[href^="#"]` 高亮当前小节）。我一开始把它照搬成
React 组件，结果复刻版**多出一个绿色高亮的导航项**，原站没有。

查证：

1. 捕获 DOM 里 `.active` 出现 **0 次**；重放同一份 HTML（`Page.setDocumentContent`）却得到 **1 个** `.active`；
2. 直接量线上页面：17 条导航链接、`.active` = **0**（等 12 秒也没变）；
3. 抓响应头：`content-security-policy: … script-src 'self' 'nonce-…'` ——
   而那段内联 script **没有 nonce**，所以被 CSP 拦掉，从未执行。

结论：**复刻"页面实际做了什么"，而不是"它的死代码写了什么"** → 删掉那个组件，
并把证据写进页面注释（`app/(standalone)/api/v1/docs/page.tsx`）。

### 转换器两个空白缺陷（文案多的页面都会中）

转完一量：复刻版 `main.doc` 的 `scrollHeight` 是 11,296，原站 15,396 —— **少了 4,100px**。

- **`<pre>` 里的换行被折叠**：转换器把 `<pre>` 内容按缩进分行输出，JSX 吃掉行首行尾空白，
  整段代码变成**一行**。现在 `<pre>` 走 `dangerouslySetInnerHTML` 保留原始内层 HTML，换行原样。
- **行内元素两侧的空格丢失**：`（上传接口为 <code>x</code>）` 渲染成 `（上传接口为<code>x</code>）`。
  现在文本/尾节点按边界空白输出 `{' '}` 标记。

修复后：`scrollHeight` 15,351（原站 15,396）、可见文本 22,226 字符（原站 22,741）、
**像素 diff 5.7% → 3.7%**（移动端 1.2%）。剩余差异是少量空白/折行位置。

顺带修掉一个早期遗留：`html2jsx.py` 原来只转义 `{`/`}`，不转义 `<`/`>`——
文档里那句 `Authorization: Bearer <你的API key>` 因此会把 JSX 解析器搞崩（构建失败），现在统一转义。

## 复刻覆盖率（像素 diff，1440×900，浅色，原始站 vs 复刻版）

方法：同一 Chrome、同一 cookie、同一视口；两侧都在截图前跑同一段脚本：关掉「渠道通知」公告 +
冻结动画/过渡 + 隐藏 `<video>`（见 `recon/cap.mjs`、`recon/shot_url.mjs`、`recon/add_freeze*.mjs`）。
冻结很关键：原站的问候语是文字形变动画、提示词是打字机动画、模型行会轮换、生成按钮是渐变流动，
不冻结时这些"活跃像素"会掩盖真实的版式差异。差异比例由 `recon/diff_sheets.py` 计算（通道差 ≥24/255 记为变化）。

### 冻结态全量对照（第九轮复测，22 条路由，含首页两种语言）

| 路由 | 变化像素 | 强差异 |
| --- | --- | --- |
| api-access / assets / blog / explore / explore_prompts | 0.2% | 0.2% |
| about / api-docs / canvas / chat / help / referral / team / tools | 0.3% | 0.2% |
| **home_en / home_zh（首页）** | **0.3%** | 0.2% |
| generate_image | 0.6% | 0.4% |
| generate_audio | 0.7% | 0.5% |
| history | 1.8% | 1.3% |
| settings | 3.1% | 2.2% |
| pricing | 4.3% | 1.6% |
| generate (video) | 4.4% | 0.5% |
| workspace | 16.2% | 9.7% |

**22 条中 17 条 ≤ 0.3%、19 条 ≤ 1.8%**，最高是 `/workspace` 16.2%（残差全部来自虚拟化作品网格 = 实时数据）。
（`/login`、`/console` 是跳转路由，第一轮已验证：console 0.9%、login 残差同 workspace。）

未冻结时的第一轮基线（便于对比冻结带来的差别）：
`blog 0.2 · about/api-docs/assets/explore-prompts/help/team/tools 0.3 · referral 0.4 · chat 0.6 ·
generate_image/generate_audio 0.8 · console 0.9 · history 1.7 · settings 3.1 · canvas 3.9 · pricing 4.3 ·
generate 4.7 · api-access 6.3 · explore 6.9 · workspace 19.8 · login 19.3`

`workspace` 分区域测量（`recon/region_diff.py`）：顶栏 1.1%、创作区+侧栏 1.3%、**作品网格 44%**。
即除网格外全页几乎逐像素一致；网格是虚拟化列表，复刻版只有抓取时进入 DOM 的 10 个瓦片，而
原站此刻渲染约 20 个（真实用户作品 = 实时数据 → 已声明的限制）。

深色主题：`chat 0.3% / tools 0.3% / history 1.9% / settings 2.9% / pricing 4.8% / workspace 18.1%`。

移动端 390×844：`tools 2.0% / pricing 3.1% / workspace 4.5% / history 6.0%`。

## 第一轮修掉的问题

1. **缺失样式表**：chat / referral / team 三份页面级 CSS 未下载 → 布局与 SVG 尺寸错乱。现已全量链接（16 份）。
2. **绝对地址资源**：抓取 DOM 里的 `https://wangpaiai.com/...` 未本地化 → 图片 404。转换器现统一改写为本地路径，并补齐 16 个 uploads/媒体。
3. **用户作品缩略图**：`/media-cache/*.webp` 未下载 → 工作台/资产/历史页作品的缩略图空白。已补 38 个。
4. **「渠道通知」公告窗**：原站每个应用路由都会弹 Windows-98 风格公告窗，之前完全缺失 → 已实现（`components/app/SiteAnnouncement.tsx`，含「不再显示」持久化 + `/api/site/announcement`）。此项一度占原站截图 55% 面积，是最大的假差异来源。
5. **抓取基线**：原来抓原站截图时公告窗没关掉，导致 diff 虚高（workspace 85%→6.7%）。现两侧都跑同一段关闭脚本。
6. **/generate 变体**：`?type=image|audio` 之前复用了视频版内容（38%/27% 差异）→ 现按 type 渲染各自的抓取状态（0.8%/0.8%）。
7. **/blog、/blog/zh**：原站博客是自带头尾的独立布局，之前被套进应用外壳 → 新建 `(standalone)` 路由组，35% → 0.2%。
8. **/console、/login**：原站对非管理员/已登录用户做跳转 → 复刻版同样 `redirect`。
9. **移动端外壳**：≤767px 原站用「菜单按钮 + 品牌 + 飞币 + 头像」紧凑顶栏，之前仍渲染 208px 固定侧栏压住内容（88–98% 差异）→ 已实现紧凑顶栏 + 抽屉侧栏，移动端降到 2–6%。
10. **主题继承**：截图脚本未固定主题，暗色运行会污染后续浅色截图 → 现显式写 `wangpai.theme`。

## 第二轮修掉的问题

11. **作品网格列数**：原站「最近作品/我的素材/我的项目」是虚拟化绝对定位列表，列数由容器宽度算出；
    抓取冻结的是当时那一次测量（3 列），复刻版就一直 3 列。新增 `components/app/MasonryRelayout.tsx`
    在客户端按同一公式 `round((宽 + gap) / (瓦片 + gap))` 重算并支持 resize，恢复成 5 列（workspace 强差异 15.1% → 9.8%）。
12. **验收基线不可比**：核对时发现原站截图被冻结、复刻侧截图没冻结（视频仍显示、动画仍在跑），
    导致 api-access 7.9% 这种假差异。已把冻结步骤下沉到 `shot()` 内部——紧贴截图执行，
    否则 React 重渲染会把注入的样式冲掉（这也解释了为什么之前"注入了但没生效"）。
    修正后：api-access 7.9% → **0.2%**，explore 6.9% → 0.2%，assets 0.6% → 0.2%。
13. **接口桩补齐**：从 7 条补到 19 个 route 文件（会话/登录/注册/登出/发码/魔法链接×2/反馈×2/
    通知已读/投诉/客服×2/公告/图片代理/首页视频 等）。登录与注册会真的下发 `wangpai_token`
    Cookie，`resolveSession` 认识自己签发的 `stub.<id>`，所以复刻版现在**能完整走通登录→工作台**。
    全部接口经 `recon/verify_stubs.mjs` 实测（含 401/409/405/413/415/206/404 分支）。
14. **/pricing 购买流程**：新增 `components/pages/PricingInteractive.tsx` 交互状态机——
    档位切换（含滑块标记联动）、自定义金额（¥10–¥5,000 整数校验，非法则清空选择并禁用支付）、
    支付方式选择（微信/支付宝）、订单摘要（本次补给 / 充值后余额 / 支付方式）与「确认支付」可用态。
    由 `recon/verify_pricing_flow.mjs` 逐步实测：初始 ¥100 → 点 ¥30 摘要变 862.6 → 选支付宝启用按钮 →
    输入 250 变 3,062.6 → 输入 99999 归零并禁用。

## 第三轮：交互状态机的取数与实现

先把「原站的交互状态」抓下来（`recon/tasks_dialogs.json`，9 个点击任务：创建 API Key / 申请签发 /
换个样式 / 配置 / 团队项目 / 个人 / 团队 / 已分享 / 模板 / 新建创作），再用
`recon/diff_states.mjs` 对比「点击前 vs 点击后」的 DOM 文本，得到每个控件真正会改变什么：

| 控件 | 点击后原站的真实变化 |
| --- | --- |
| api-access「创建 API Key」 | 展开内联表单：Key 名称 +「使用站内模型和价格…」+ `确认创建` / `取消`（`aria-expanded` 翻转） |
| canvas「已分享」 | 整页换成空面板「还没有分享给你的空间。」 |
| canvas「模板」 | 整页换成空面板「还没有模板。在「我的空间」里把任意空间「存为模板」即可复用。」 |
| history「团队」 | 列表清空 + 空面板「没有匹配的项目 / 换个筛选或关键词试试。」 |
| referral「申请签发 / 换个样式」 | 只有视觉变化，无文本变化（登机牌样式轮换） |
| assets「新建创作」 | 跳转到生成页 |

据此实现的四个状态机（都带 URL 同步，可深链）：

1. `components/pages/CanvasTabs.tsx` —— 我的空间 / 已分享 / 模板；两个空面板按抓取状态逐字还原
   （`hidden` 切换、`spaces_tabActive__cFG3g` 活动类、`?tab=shared|templates`）。
2. `components/pages/HistoryFilters.tsx` —— 全部 / 个人 / 团队（`is-active` + `aria-selected`）+ 项目搜索
   （大小写不敏感）+ 空面板；`?kind=team|personal&q=`。
3. `components/pages/ApiKeysInteractive.tsx` —— 创建表单展开/收起、名称必填才启用「确认创建」、
   提交后把新 Key 作为表格首行插入（用抓取到的行做模板）并把计数 +1；`取消` 归位。
   对应端点未被观测到，故新增 `app/api/keys`（推断，见 README 标注）。
4. `components/pages/ExploreFilters.tsx` —— 作品/提示词两页共用的 pill 单选 + 搜索；活动类从抓取到的
   `explore_pillActive__DcNwq` 反推；`?pill=&q=`。热门/最新是服务端排序，组件明确不做本地排序，
   只标记 `data-local-filter`。

实测：`recon/verify_tabs.mjs`（canvas 三标签 + 深链、history 三筛选 + 搜索 + 深链）、
`recon/verify_apikey.mjs`（展开→输入→提交→新行 + `GET /api/keys` 落库）、
`recon/verify_explore.mjs`（两页 pill 单选 + 搜索 + 深链）。全部通过，且全量冻结态像素 diff 无回归。

（排查中修掉一个真实 bug：自造的「确认创建」按钮写了 `type="button"`，点击不触发 form submit；
抓取到的原站按钮没有 type 属性，去掉后才对。）

## 第四轮：把一个 333 KB 的静态大页换成数据驱动的真实列表

`/assets` 原本是转换出来的静态标记（333 KB，24 张卡片 + 分页文案），翻页只能看第一页。这轮把它换成数据驱动：

1. **取全量数据**：线上逐页点「下一页」抓 5 页（`recon/tasks_assets_pages.json`），
   每页 24/24/24/24/3 张，合计 **99 项**（正好等于页面上的「共 99 项」）。
2. **抽成数据**：`recon/extract_assets.py` 把每张卡片的 id、类型徽章、缩略图、标题、模型、时间、
   到期提示、收藏态抽成 `data/assets-items.json`（153 KB；标题按显示需要截到 400 字符）。
3. **重写成组件**：`components/pages/AssetsGrid.tsx` 用抓取到的卡片标记渲染，接上
   全部/视频/图片/音频/文本 筛选、搜索、每页 24 条的分页（「显示第 X–Y 项，共 N 项」+ 上一页 / N / M / 下一页），
   空结果用页面上抓到的空面板（「没有符合条件的素材」「试试其他筛选条件，或清除搜索内容。」），
   状态同步到 `?kind=&page=&q=`。`AssetsContent.tsx` 从 1478 行降到 122 行。

实测（`recon/verify_assets.mjs`）：默认 24 张 / 1-5；视频 → 0 张 + 空面板 + `?kind=Video`；
图片 → 24 张；下一页 → 2/5；连点到第 5 页 → 3 张、5/5，再点被钳制；`?kind=Video`、`?page=3` 深链可还原。

**关键：换成数据驱动后像素 diff 仍是 0.2%**——卡片标记是逐字还原的，而交互是真的。

## 第五轮：应用级 Toast + 设置页交互

`recon/tasks_settings.json` 抓点击后发现设置页的「未配置」反馈是**顶部 Toast**（`role="status"` +
`slideInDownFade` 动画，该 keyframes 本来就在站点样式表里）：

| 点击 | 原站反馈 |
| --- | --- |
| 两步验证开关 | Toast「双重验证 需要先配置服务才能启用。」，开关保持关闭 |
| Google 行的「配置」 | Toast「Google 登录 需要先配置服务才能启用。」（该行本就写着「Google OAuth 暂未配置」） |
| 邮件订阅开关 | 真实偏好，可切换；无 Toast |

据此新增：
- `components/app/Toast.tsx` —— 顶部状态 Toast（标记、几何、动画逐字取自抓取），挂在 `AppFrame` 上全局可用；
- `components/pages/SettingsInteractive.tsx` —— 开关类控件（40×20 且带 `aria-label`）响应点击：
  未配置项弹对应 Toast 且不改状态，「新闻通讯」是真的本地开关。

实测（`recon/verify_settings.mjs`）：`双重验证:false, 新闻通讯:false` →点两步验证→ Toast 文本与抓取一致、
状态仍为 false；点 Google「配置」→ 第二条 Toast 文本一致；点邮件订阅 → `新闻通讯:true`、无 Toast。

## 第六轮：作品详情弹层 + 收尾的绝对地址资源

`/explore` 点卡片会打开作品详情弹层。抓点击后的 DOM（`recon/captures/d_explore_tile.html`）拿到结构，
再逐个点四个动作把**真实跳转目标**抓下来（`recon/tasks_explore_detail*.json`）：

| 动作 | 原站跳转 |
| --- | --- |
| 重新生成 | `/generate?type=video&sourcePost=<postId>` |
| 生成视频 | `/generate?type=video&referenceUrl=<media>&referenceType=video&sourcePost=<id>` |
| 用作风格 | `/generate?type=video&styleUrl=<media>&referenceType=video&sourcePost=<id>` |
| 用作参考 | 与「生成视频」相同 |

`components/pages/ExploreDetailDialog.tsx` 按抓取到的 `.explore-detail-*` 结构与四个目标实现：
点卡片开层、✕/背景/ESC 关闭、←→ 在信息流内前后切换、50–160% 缩放预览（媒体 `transform: scale()`）、
「相似图片」折叠面板（站内是向量检索，复刻版明确标注未接入）、关注按钮本地状态。
这些样式本来就在站点样式表里（`public/css/a12984b44b854614.css`），组件只补标记与行为。

实测（`recon/verify_explore_dialog.mjs`）：开层 → 媒体 `/uploads/7e066c51ab13.mp4`、`scale(1)`、100%；
缩放 160 → `scale(1.6)`、标签 160%；相似图片 `aria-expanded` true；ESC 关闭；四个动作 URL 与抓取形状一致。

**同轮修掉**：`ExploreContent` / `WorkspaceContent` / `LoginContent` / `GenerateContent` / `ConsoleContent`
里还残留 10 个 `https://wangpaiai.com/...` 绝对地址（这些页面在补写「绝对地址本地化」之前就转换了，
所以漏了；其中还有 `_next/image?url=` 形式）。`recon/fix_absolute.mjs` 统一改写成本地路径并逐个校验文件存在，
现在页面组件里的绝对站点地址只剩 API 文档里作为示例的 `https://wangpaiai.com/api/v1/generations`。

## 第七轮：工作台创作卡的链接行为

`/workspace` 的创作卡不是表单：线上标记是 `div.workspace-hero-deck.is-demo[role="link"]`，
`aria-label` 已经是「前往生成视频页面 →」，其 `.wp-seg` 单选是装饰性的
（站点样式表里有 `.workspace-hero-deck .wp-seg{pointer-events:none}`），textarea 是 `readonly aria-hidden`。
抓点击得到真实目标 `/generate?type=video&model=wp_eff197dab335`。
`components/pages/WorkspaceInteractive.tsx` 复刻点击/回车/空格跳转；
`model=` 是演示动画当时轮到的模型 id（不在抓取 DOM 里），故省略并记入限制。
另外实测「团队项目」点击对当前账号**不产生任何变化**（无弹窗、无跳转、DOM 无差异），因此保持惰性。

## 第八轮：AI 助手工具菜单 + 修掉一处「缺图导致服务崩」的真问题

`/chat` 抓点击（`recon/tasks_chat.json`）得到三件事：
- 「更多工具」弹出一个 `role="dialog"` 浮层，锚在输入框工具条上方，含表头 `chat_toolsHeader__ye7SF`
  与四个 `chat_toolOption__GJkw3`：图片/搜索/代码/创作内容（副文案逐字还原）；
  触发器同时带上 `chat_toolsActive__TvzSJ`；
- 「新建对话」对当前账号**无任何变化**；
- 输入框是真正的 `contenteditable`（`role="textbox"`、`data-placeholder="向 claude-fable-5-1 提问…"`）。

`components/pages/ChatInteractive.tsx` 实现了菜单开关（✕ / Esc / 触发器）、四个选项（图片走隐藏 file input，
其余三项因为没有模型后端改为给出明确提示）、输入框的 `rich-empty` 占位行为与 Enter 清空。
实测：菜单 `role=dialog`、位置 left 523px / bottom 411px（抓取时是 531 / 410.5）、
四个选项文案完全一致、触发器 active 类正确、打字后 `rich-empty` 移除、Enter 清空并提示、Esc 关闭。

**顺带修掉一个会让服务崩掉的问题**：`/spaces-showcase/starter-{blank,text-image,text-video,image-video}.png`
四个快速开始插画从未下载（它们只出现在 `/_next/image?url=...` 的 srcset 里，第一轮的下载器按 `src` 抓，
漏掉了）。Next 的图片优化器对不存在/非图片的文件直接抛错，导致服务在批量截图过程中退出
（表现为一批路由截成 Chrome 错误页、diff 虚高到 30–40%）。补下这四张图后：
**canvas 1.2% → 0.3%**，且服务稳定。

## 第九轮：中英双语真正对齐（发现并修掉两个 i18n 缺陷）

任务书把「中英双语切换」列为硬性要求，所以这轮改为**对着原站逐项验证**，而不是只看页脚能不能点。

**方法**：`recon/compare_type.mjs` 在线上分别用 `wangpai.lang=中文 / English` 打开首页，
采样 120 个 `h1/h2/h3/p` 的 `font-size / line-height / letter-spacing` 并逐项对比，找出原站**按语言改版式**的地方。
结果只有 3 处不同：

| 元素 | 中文 | English |
| --- | --- | --- |
| Hero 主标题 | 48px / 55.2px / −1.2px | **55px / 63.25px / −1.375px** |
| 页脚标语 | 14px / 22.4px | **12px / 20px** |
| 页脚栏目标题 | 14px / 20px | 14px / 22.4px（继承行高变化） |

据此修掉两个真实缺陷：

1. **英文标题字号**：复刻版把 `lg:text-[48px]` 写死了，而原站在英文下用 55px
   （拉丁字母视觉更小，站点特意放大）。改为按语言取 `lg:text-[55px] / lg:text-[48px]`；
   页脚标语同样按语言取 12px/20px。
2. **Hero 示例提示词不跟语言切换**：`<textarea defaultValue={proof.prompt}>` 只在挂载时取值，
   而语言 Provider 是在 effect 里读 `localStorage`（首帧必然是中文），所以切到英文后
   输入框仍是中文提示词。加 `key={lang}` 强制随语言重挂载。
3. **命令面板整块未翻译**：调色板的分组名（账号/Account、王牌AI快捷入口/WangPai AI shortcuts）、
   九条条目与底部快捷键说明（导航/选择/关闭/打开对应页面）在复刻版里是硬编码中文。
   现在按 `recon/dump_palette.mjs` 从线上抓到的两种语言文案逐条对齐
   （`Log in to WangPai AI` / `Create account` / `Search assets` / `Edit images` / `Upscale images` /
   `Generate images` / `Generate video` / `Open workspace` / `View help` / `Navigate` / `Select` / `Close` / `Open page`）。

**验证**（`recon/verify_i18n_final.mjs`，同一浏览器、清空 Cookie、两侧同语言）：

| | 中文 | English |
| --- | --- | --- |
| Hero 标题 | `用一句话，创作你的 AI 视频` | `Turn an idea into your next AI video` |
| 命令面板 24 段文案 | 与原站**逐字一致** | 与原站**逐字一致** |

首页像素 diff：**中文 0.3%、英文 5.0% → 0.3%**（英文那 5% 全部来自上面两处字号/提示词问题）。

顺带确认：应用外壳（侧边栏/顶栏/各应用页）**没有语言开关**，原站也没有——
只有营销面（首页页头/页脚/命令面板）受语言影响，这与抓取一致。

## 第十轮：把「暗色 / 移动端」两组验收从几条扩到全部路由

之前暗色只验了 6 条、移动端只验了 4 条。这轮补齐到全部路由，过程中发现并修掉了**抓取基线的一个隐患**：

**隐患**：三个抓取驱动（`cap.mjs` / `shot_all.mjs` / `shot_url.mjs`）原先只固定了主题，没有固定语言。
浏览器 profile 里残留的 `wangpai.lang=English`（我在第九轮做双语对齐时写入的）会让**一侧渲染英文、另一侧中文**，
于是 dark 那一轮跑出 workspace 18.3% / generate_image 13.3% / referral 8.9% 这种数字——
看起来像深色主题有大量差异，实际是两侧语言不同（放大侧栏一看，原站 WangPai AI / Home / My Assets，复刻版 王牌AI / 首页 / 我的资产）。
修法：三个驱动在导航前统一写入 `wangpai.lang=中文` 作为基线，并支持按任务覆盖。

修正后（同一次对比里两侧语言一致）：

**深色主题（20 条路由，冻结态）**

| 差异 | 路由 |
| --- | --- |
| 0.2% | api-access · assets · blog · explore · explore_prompts |
| 0.3% | about · api-docs · canvas · chat · help · referral · team · tools |
| 0.7% | generate_audio · generate_image |
| 1.6% | history |
| 2.9% | settings |
| 4.5% | generate (video) |
| 4.8% | pricing |
| 15.9% | workspace（残差=虚拟化作品网格，实时数据） |

**移动端 390×844（16 条路由，冻结态）**

| 差异 | 路由 |
| --- | --- |
| 1.5% | explore |
| 1.5–2.1% | generate · about · canvas · tools · assets · settings · generate_image · help |
| 2.1–2.8% | api-access · referral · workspace |
| 3.1–3.4% | pricing · team |
| 5.1% | chat · history |

移动端整体在 1.5–5.1%，主要来自紧凑顶栏/抽屉侧栏的像素级抖动与实时数据；
`/chat`、`/history` 偏高（5.1%），下一轮可以专门看这两页在小屏下的差异来源。

**浅色冻结态全量复测（22 条，含首页两种语言）**：20 条 ≤ 0.3%，其余为
pricing 4.3% · generate 4.1% · settings 3.1% · history 1.9% · workspace 16.1% · login 16.0%。

## 第十一轮：找回被丢掉的内联 SVG —— /pricing 4.3% → 1.0%

追 `/pricing` 那 4.3% 的时候，先从行带差异定位到 **y 780–900、x 1120–1440 有 53–61%** 的差异，
放大一看：原站「确认支付」是一个 ~40px 高的胶囊按钮，复刻版同一个按钮**被撑到 ~790px**。

量下来根因很清楚：按钮里那 5 个 SVG「星光」层在我的 `PricingContent.tsx` 里是空的占位
`<svg data-icon="1"></svg>`（**没有 class、没有内容**），于是既拿不到
`.pricing_crystalSparkle__ub_Pv{position:absolute;width:.6em;height:.6em}` 的尺寸，
也拿不到 `.pricing_recharge__4ILk1 … .pricing_crystalSparkle__ub_Pv{display:none}` 的隐藏规则，
5 个 SVG 就以浏览器默认的 300×150 堆在 `display:inline-grid` 的容器里，把按钮顶到 790px。

这些占位是早期为了压缩 HTML 把内联 SVG 折叠掉留下的（`recon/slim.py` 会把每个 `<svg>` 换成编号标记）。
页面上其他组件后来做过图标回填，`PricingContent` 漏了。

**修法**：不猜标记编号（试过按下标映射，结果把 `lucide-plus` 塞进了星光层），
直接用同一条转换链重新生成这个组件——
`extract_main.py`（这次保留真实 SVG）→ `html2jsx.py`，然后与备份逐行对比，
确认除了 SVG 内容之外没有别的改动，再落盘。

**结果**：

| 路由 | 修复前 | 修复后 |
| --- | --- | --- |
| pricing（浅色） | 4.3% | **1.0%** |
| pricing（深色） | 4.8% | **1.3%** |

顺带把支付方式图标补齐了：`/pricing/wechat.svg`、`/pricing/alipay.svg`
用 Node 直接抓会拿到站点的 404 HTML（Cloudflare 层拦截裸请求），
**在页面上下文里 fetch 才是 200 + `image/svg+xml`**（1331/1422 字节）——
所以之前"原站同样解析失败"的结论是错的，这两个资源其实存在。

### 仍在的残差：canvas 画的占位图

`/generate` 的 4.1% 追到了失败任务卡：原站卡片里是**两个由 JS 绘制的 `<canvas>`**
（扫描线 + 暗角 + 故障图案），DOM 快照里只有空的 `<canvas>` 元素，
画布内容是运行时绘制的、不落在 HTML 里。复刻版因此渲染成空画布。
这属于「DOM 快照复刻」的固有边界，要还原得把那段绘制代码从 bundle 里逆出来；
另外原站卡片宽 342px、复刻版 272px，网格列宽也略有差异。已记入 differences.md。

## 第十二轮：找出「用错捕获重建」的页面 —— /settings 3.1% → 0.3%

`/settings` 的残差是**弥散**的（整页 2–5%，不是集中在某一块），这通常意味着整体位移而不是局部错误。
放大一看：原站是**左右两栏**（导航 224px + 右侧内容），复刻版是**上下堆叠**（导航占满宽度）。

查证过程：

1. 先看复刻版组件里的内联样式 → 外层 `flex-direction: column`、`<aside>` 宽 `100%`；
2. 再看 `dom_raw/settings.html` → **捕获本身就是堆叠态**；
3. 但同一轮的 1440×900 原站截图明明是两栏；
4. 于是把**所有** settings 捕获拉出来对比：

| 捕获 | 外层方向 | aside 宽度 |
| --- | --- | --- |
| `dom_raw/settings.html` | column | 100% |
| `captures/d_settings_pwd.html` | **row** | **224px** |
| `captures/d_settings_2fa.html` | row | 224px |
| `captures/d_settings_configure.html` | row | 224px |
| `captures/f_settings.html` | row | 224px |
| `captures/dk_settings.html` | row | 224px |
| `captures/en_settings.html` | row | 224px |
| `captures/o_settings.html` | row | 224px |

八个捕获里只有 `dom_raw/settings.html` 是堆叠态——说明**这个组件是从一份视口不对（窄屏）的早期捕获生成的**，
其余七份 1440 捕获都给出两栏。于是改用 `captures/o_settings.html` 重新生成组件。

**顺带修掉转换链里的一个真 bug**：`extract_main.py` 把
`/_next/image?url=%2Favatars%2Fdefaults%2F2.png&w=64&q=75` 改写成 `/ %2Favatars%2F...`
（去掉了优化器外壳却没做 URL 解码），头像因此 404。现在改写后统一 `unquote`。

| 路由 | 修复前 | 修复后 |
| --- | --- | --- |
| settings（浅色） | 3.1% | **0.3%** |
| settings（深色） | 2.9% | **0.3%** |

### 又确认一处 canvas 残差

`/history` 那 1.9% 追到了「新建项目」卡片：

```html
<button class="projects-work-new-card projects-work-new-card--tunnel">
  <canvas class="pj-tunnel-canvas" data-engine="three.js r185" width="200" height="200"></canvas>
```

原站那张照片隧道是 **three.js 运行时绘制**的，DOM 快照里只有空 canvas——和 `/generate` 的失败卡同一类。
至此三处非实时数据残差（generate 4.1%、history 1.9%…… 以及 canvas 页已修）全部归因清楚。

## 第十三轮：移动端把 `/chat`、`/history` 从 5.6%/5.1% 压到 4.9%/4.6%

这两页在小屏下偏高，逐块拆开后有四个各自独立的原因，都是**原站在窄屏下换了结构**：

1. **对话列表在窄屏是抽屉且默认收起**。抓取里写得明明白白：
   `dom_raw/chat.html` → `class="chat-shell chat_shell__Gks9K"`；
   `captures/mb_chat.html` → `class="chat-shell chat_shell__Gks9K is-list-collapsed"`。
   样式表里 `.chat-shell.is-list-collapsed .chat-sidebar{display:none}`。
   复刻版原来一直渲染展开态，于是移动端多出一整栏。现在按 `(max-width: 900px)` 切换这个 class。

2. **「新建对话」按钮只在窄屏存在**。桌面捕获里没有 `chat_headerNewChat__e8Xzi`，
   移动捕获里有——对话列表收起后，头部才补出这个按钮。现在收起时把它插到 `.chat-thread-head` 里。

3. **`/icons/chat-models/anthropic.svg` 缺失**，导致欢迎语和模型选中项里的品牌图标渲染成**空心圆圈**
   （那两处用的是 `mask-image: url(/icons/chat-models/anthropic.svg)`）。这个文件当时没抓下来，
   现在从页面上下文里取回（368 字节真 SVG）。

4. **联系浮窗在移动端根本不渲染**。翻遍所有 `mb_*.html`，`admin-contact*` / `联系管理员` 一个都没有，
   而每个 1440 捕获都有。原来复刻版在小屏也画那个粉色气泡。现在 `(min-width: 768px)` 以下不渲染。

5. **移动顶栏的品牌**：原站是「32px 徽标（带 `--brand-logo-filter`）+ 品牌名」，
   复刻版是「26px 图片 + 普通文字」且**漏了那个滤镜**——白色标识在白底上等于隐形。
   现在按原站结构重写（32px 徽标 + gap 10 + 152px 宽的容器）。

| 路由（390×844） | 前 | 后 |
| --- | --- | --- |
| generate | 1.5% | 1.1% |
| canvas | 1.9% | 1.4% |
| assets | 2.1% | 1.6% |
| workspace | 2.8% | 2.3% |
| history | 5.1% | 4.6% |
| chat | 5.6% | 4.9% |

桌面端无回归（`/chat` 仍 0.3%）。

### 移动端剩余的 4.9% 是什么

对完图后剩下的主要是：**余额数字**（原站抓取时 555.6、现在是 562.6——账号余额自己变了，属实时数据），
以及欢迎区/输入框整体约 30px 的垂直偏移（内容区高度取自桌面捕获）。
另外 `/history` 那 4.6% 里仍有相当一部分是 three.js 隧道画布。

## 第十四轮：先把「应用页英文」这件事查清楚，并把原站自己的词典挖出来

前几轮我一直把「应用页文案不跟随语言」写成"原站也没有"——**这是错的**。这轮用已有的证据把它纠正了，
并顺手把原站的应用词典整份提了出来。

### 证据：应用页确实会跟着 `wangpai.lang` 翻译

第八轮为了做外壳对齐，抓过 14 份 `wangpai.lang=English` 的页面（`recon/captures/en_*.html`）。
拿中英对照探针一扫就清楚了：

| 捕获 | 中文探针命中 | 英文探针命中 |
| --- | --- | --- |
| `en_settings.html` | 0 | 6（Profile / Flight Coins / My Assets …） |
| `en_pricing.html` | 0 | 7（Order summary / Payment method …） |
| `en_history.html` | 0 | 7（All projects / New project …） |
| …13 份同理 | 0–1 | 5–7 |

`<main>` 里剩下的 17 个中文片段基本是 **`<meta>` 描述**（王牌/让想象/动起来…）和 `加载中`；
`en_assets.html` 那 203 段中文则是**真实素材的提示词内容**（用户数据），本来就不该翻译。
所以：**界面文案翻译、真实数据不翻译**。

### 把原站自己的词典挖出来

原站的分页 chunk 里就带着成对的字典对象，形如：

```js
{English:{title:"Top up Flight Coins", …}, 中文:{title:"充值元宝", …}}
```

于是：

1. `recon/fetch_all_chunks.mjs` 把 24 份捕获里引用到的 **74 个 chunk 全部拉下来**
   （静态资源不需要登录，会话失效也能取）；
2. `recon/extract_app_dict.py` 扫描每个 `English:{…}` / `中文:{…}` 配对，
   按 key 拉平字符串并配对 → **1046 条 zh→en 对照**（`recon/app_dict.json`），
   全部是**原站自己写的翻译**，不是我编的；
3. `recon/validate_app_dict.mjs` 拿这 1046 条去 14 份英文捕获里回验：
   **233 条在真实英文渲染里逐字出现**（其余属于没抓到英文态的页面/弹层）。

抽取出来的样本：

| 中文 | 英文 |
| --- | --- |
| 个人资料 | Profile |
| 全部项目 | All projects |
| 新建对话 | New chat |
| 还没有会话 | No conversations yet |
| 新建项目 | New project |
| 邀请奖励 | Referral rewards |
| 保存 / 保存中… | Save / Saving… |

一个要注意的点：**同一个英文词可能对应多个中文源**（`Back ← 上一步/返回上页`、
`Settings ← 个人设置/设置`、`Profile ← 个人资料/完善资料`），
所以落库时要按**功能命名空间**分开，不能做成一张全局反查表。

### 下一步

用这份词典把各页文案接上 `wangpai.lang`（`lib/shell-labels.ts` 那套机制扩展到页面级），
验收方式改为**文本级对照**：把复刻版英文态的 `<main>` 文本与原站英文捕获逐句比，
而不是像素（原站英文截图现在已经取不到了）。

## 第十五轮：页面级中英切换落地（外壳 → 正文）

第十四轮把原站的应用词典挖出来了，这轮把它接上。

### 做法

`components/app/PageI18n.tsx`：在 `main.app-shell-main` 里走一遍文本节点与
`placeholder / title / aria-label / data-placeholder / alt`，
命中词典就换成英文；**原文全部留档**，切回中文时逐条还原。
作用域限定在 `<main>` 内，外壳（侧栏/顶栏）仍走它自己的 `shell-labels` 那套，互不干扰。

之所以用"词典 + DOM 替换"而不是逐页改 JSX：这 20 个页面组件本身就是"抓取 DOM → JSX"的产物，
正文是写死的中文常量；而**原站自己也是查词典**，所以这条路径既贴合原站机制，又不用手改二十个文件。

### 词典从 1046 扩到 1303（三个真 bug 逐个修）

1. **配对顺序**：原站两种写法都有——`{English:{…},中文:{…}}`（pricing）
   和 `{中文:{…},English:{…}}`（referral）。只认第一种会漏掉一半页面。
2. **相邻判定**：我原来按"两个 `{` 的距离 ≤ 4"判断相邻，而 `},English:{` 里两个花括号隔了 9 个字符，
   于是一律判为不相关。改成"两个块之间只有逗号/空白"。
3. **模板字符串**：`e=>\`返利 ${e}\`` 里的 `${…}` 会让花括号计数错位，
   块边界落在错误位置 → 一个 chunk 300 条只抽出 4 条。扫描器补上反引号后恢复正常。

另外 `recon/extract_inline_pairs.py` 收第二种机制：有些页面（api-access、team、generate）
不写词典，而是**内联三元** `e?"创建 API Key":"Create API key"`，
按"一侧含中文、另一侧不含"的规则也能抽成对照。

### 验收（文本级，因为原站英文截图已取不到）

把原站 `lang=English` 捕获的 `<main>` 文本拆成短语，检查复刻版英文态能复现多少：

| 路由 | 接英文前 | 接英文后 | 剩余中文片段 |
| --- | --- | --- | --- |
| api-access | 3% | **49%** | 43 → 8 |
| settings | 58% | 58% | 17 → 1 |
| pricing | 6% | **39%** | 16 → 1 |
| referral | 0% | **30%** | 84 → 34 |
| help / canvas / chat | — | 29% / 33% / 20% | 9 / 3 / 3 |

**中文态零回归**：浅色冻结对照表原样（settings 0.3%、chat 0.3%、pricing 1.0%、team 0.3%、tools 0.3%…），
因为 `lang !== 'English'` 时 `PageI18n` 会把所有改动还原。

### 还没接完的部分

- `team` / `tools` / `history` 复现率仍低（0–6%），它们的中文多半在**嵌套对象**里
  （例如 `status:{pending:"待审批",…}`），我的抽取器目前只取一层，需要支持嵌套 key 路径。
- `assets` / `workspace` 剩下的 78 / 28 段中文**大部分是真实素材提示词**——原站在英文模式下也不翻译它们，
  这部分不该翻。

## 第十六轮：把词典抽到 1953 条，并修掉两种「静默丢条目」的配对方式

第十五轮结尾列的待办是"支持嵌套 key 路径"。真去做了才发现问题不是嵌套，而是**配对方式本身**：

### 三个 bug，一个比一个隐蔽

1. **同一块里重复的 key 会被吃掉**。tools 页的词典是列表结构：
   `中文:{categories:[{title,desc,items:[{name,desc}…]}]}` —— `desc` 出现十几次，
   而我用 `dict(entries(block))` 折成字典，**只留最后一条**，整页文案几乎全丢。
   改成"位置配对"后 tools 的中文残留从 25 条变成 **0 条**。

2. **位置配对又过了头**。两侧跳过的非字符串条目数量不一样（一侧有 `name:[…]`，另一侧有 `e=>…`），
   一旦错位，后面**全部配错**——表现是 pricing 从 39% 掉到 17%、referral 中文残留从 34 涨到 50。
   最终方案：**按 `(key, 第几次出现)` 配对**，重复 key 与结构差异两个问题一起解决。

3. **还有一种机制没抽**：team / tools / history 用的是**辅助函数调用**
   `r("团队一起创作，积分统一管理","Create together with a shared team balance")`。
   识别办法：某个短标识符反复以两个字符串参数被调用（≥3 次）且中英顺序一致——真实辅助函数必然重复，
   孤立的双字符串调用则不会。这一条让 team 的复现率从 0% 升到 **64%**。

### 结果（词典 1303 → 1953 条；461 条已在英文捕获里逐字回验）

| 路由 | 上一轮 | 这一轮 | 剩余中文 |
| --- | --- | --- | --- |
| tools | 6% | 6%（英文短语样本仅 16 条，指标噪声大） | 25 → **0** |
| help | 29% | **64%** | 9 → **0** |
| team | 0% | **64%** | 22 → 3 |
| pricing | 39% | 39% | 1 |
| settings | 58% | 58% | 1 |
| api-access | 49% | 49% | 8 |
| canvas | 33% | 33% | 1 |

**中文态零回归**：浅色冻结对照表逐条不变（pricing 1.0%、settings 0.3%、tools/team/help/canvas/api-access
均为 0.3% 或 0.2%）。

### 仍未覆盖

`referral` 还剩 34 段中文（申请记录、异常分支多在动态拼接里），
`assets` / `workspace` 剩下的 78 / 28 段是**真实素材提示词与渠道通知**——原站英文模式下同样不翻译。

## 第十七轮：目标达成度自检 + 补上缺失的「意见反馈」弹窗

### 自检

写了三个审计脚本（`recon/audit_routes.mjs`、`audit_objective.mjs`、`audit_widgets.mjs`），
把任务书每条要求对着**工作区现状**核一遍，结果写进 `docs/audit.md`：

- 路由 **22 个**，全部指向 React 组件；`next.config.mjs` 的 rewrites 列表为空；代码里对 `public/pages` 的引用为 0
- 接口桩 **20 个**；交互层 10 个页面级 + 7 个应用级
- 三套冻结对照表齐备：浅色 22 条（**19 条 ≤ 0.3%**）、深色 20 条（17 条 ≤ 0.3%）、移动端 16 条（15 条 ≤ 3.4%）
- 未达成/受限项 8 条，逐条给了性质和原因（实时数据、运行时绘制、冻结副作用、动态拼接、不可观测、未复刻）

`audit_widgets.mjs` 的做法：把每份捕获里 `<main>` 内的 button/input/select/textarea 取出，
用 aria-label 或模块化类名当 token，去全部组件源码里找——找不到即"没接线"。
结果：generate 70/71、canvas 12/12、api-access 6/6、team 3/3 都已覆盖；
漏掉的主要是**既无 aria-label 也无类名**的内联样式按钮（help 的 FAQ、tools 的工具卡、api-docs 的语言标签）——
这些在原站靠 JS，静态快照里看不出行为，且会话已失效无法再抓，因此**不凭空推测**，只登记为不可观测项。

### 补上的真缺口：意见反馈

审计里唯一一条能确证的漏接线：联系浮窗最后一项 **意见反馈**
（`AdminContactDock_link__CuQXH AdminContactDock_feedback__Cvk0l`，
`aria-controls="admin-contact-feedback-window"`）。原站那是一个懒加载弹窗，窗体本身没进任何捕获。

现在补上：入口按捕获的类名/图标/`aria-*` 还原；窗体按推断实现（联系方式 + 反馈内容 + 提交），
提交走本地 `/api/feedback` 桩。端到端验证（`recon/verify_feedback_dialog.mjs`）：
点击后 `role="dialog"` 出现、`aria-label="意见反馈"`、字段 `email,message` 齐全，提交后
`GET /api/feedback` 返回该条 `{category, content, status:"new"}`。

顺带修了首次提交失败：表单发的是 `{message,email}`，而桩的契约是 `{category,content,shots}`，
现在对齐（并把联系字段一并带上）。

**中文态零回归**：workspace 16.1%、pricing 1.0%、history 1.9%、tools/help 0.3%，与上一轮逐条一致。

## 第十八轮：撤掉一条写错的差异（`/generate` 卡片宽度）

第八轮我在文档里写过"原站卡片宽 342px、复刻版 272px"，把它当成 `/generate` 残差的一部分。
这轮去查这个"布局差异"，结论是**我量错了**：

- 复刻版实测：卡片 `274 × 365` CSS px，比例 3/4（`check_canvas_dpr.mjs`）
- 捕获里的 `342 × 457` 是 **canvas 后备缓冲区**尺寸，比例 0.748 ≈ 3/4
- 274 × 1.25 = 342.5，365 × 1.25 = 456 —— 即同一张卡片在 **DPR 1.25** 下绘制的缓冲区

所以两侧卡片尺寸**本来就一致**，`/generate` 那 4.1% 与布局无关，只剩"canvas 里没有运行时绘制的像素"这一条。
顺手确认了另一件事：复刻版的 canvas 缓冲区写死在转换后的标记里（272×363），
真实用户在 DPR 1.25 下打开会觉得略糊——但那张画布本来就是空的，视觉上无影响。

已把 A8 那条改掉，并在差异表里写明这是误读及其来源。

## 第十九轮：把「不可观测的交互」从原站 chunk 里读出来

上一轮我在审计里把三处交互登记为"不可观测、不凭空推测"。这轮换了个思路：
**证据不只在捕获里，也在原站自己发布的 JS 里**——那三个页面的 chunk 我早就抓下来放在 `recon/js_all/`。

### 从代码里读出来的行为（不是猜的）

**`/tools` 工具卡**（`app__tools__page-bc7d9967aeed272b.js`）

```js
const hrefs = [
  ['/generate?type=video&intent=text-to-video', '…image-to-video', '…mixed-to-video'],
  ['/generate?type=image', '#', '#'],
  ['#', '#', '#'],
  ['#', '#', '#'],
];
<button disabled={href === '#'} onClick={() => href !== '#' && router.push(href)}>
```
→ 12 张卡里只有 4 张可点（3 个视频 intent + 图像生成），其余 8 张 `disabled`。

**`/help` FAQ**（`app__help__page-4da03f36e7e5f06a.js`）

```js
const [open, setOpen] = useState(null);
<div style={{ background: open === i ? 'var(--overlay-2)' : 'rgba(255,255,255,0.01)' }}>
  <button onClick={() => setOpen(open === i ? null : i)}>
    {faq.q}
    <ChevronRight style={{ transform: open === i ? 'rotate(90deg)' : 'rotate(0deg)' }} />
  </button>
  {open === i && <div style={{ padding: '0 20px 16px', … }}>{faq.a}</div>}
</div>
```
→ 手风琴、单选展开、展开项换底色、箭头转 90°。
**答案只在展开时渲染**，所以捕获里没有——我写了 `recon/extract_help_faq.py` 从共享词典 chunk 里
把 6 条问答两种语言抽出来，存成 `data/help-faq.json`。

**`/api-docs` 那个按钮**（`app__api-docs__page-7f6397014cd3090d.js`）不是语言标签（我先前猜错了），
是复制按钮：
```js
onClick: () => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }
color: copied ? 'rgb(80,200,120)' : 'var(--text-muted)'
{copied ? <><Check/>{a.copied}</> : <><Copy/>{a.copy}</>}
```

### 验证（`recon/verify_recovered_behaviors.mjs`）

```
== /tools ==   4 张卡带 href：text-to-video | image-to-video | mixed-to-video | image；disabled 卡 8 张
== /help ==    点击前答案节点 0 → 点击后 1；答案文本与原站词典一致；
               容器底色 var(--overlay-2)；箭头 rotate(90deg)；再点一次回到 0
== /api-docs == 「复制」→ 点击后「已复制」且颜色 rgb(80,200,120) → 2 秒后复原为「复制」
```

**中文态零回归**：tools / help / api-docs / about / chat 的浅色冻结对照不变（0.3% / 0.2%）。

`docs/audit.md` 里第 2 条要求（弹窗/标签/向导/菜单状态）已从"基本完成、有缺口"改为**完成、无已知缺口**。

## 第二十轮：给两处 canvas 残差做定量归因，并确认「不该继续补」

前面几轮我一直把 `/generate` 4.1%、`/history` 1.9% 说成"canvas 运行时绘制"，但**没量过占比**。
这轮把它量清楚：先从 DOM 取画布矩形，再统计差异像素落在矩形内外的比例。

| 路由 | 整帧差异 | 落在画布矩形内 | 画布外 |
| --- | --- | --- | --- |
| `/generate` | 4.1% | **3.4%（占差异的 84%）** | 0.7% |
| `/history` | 1.88% | **1.63%（占差异的 87%）** | 0.25% |

脚本：`recon/canvas_share.py`、`recon/history_canvas_share.py`。

顺带确认了两件与原站代码有关的事实：

1. 失败卡片里的扫描线 / 暗角 / 压暗层其实都是 **CSS 渐变**（已经在复刻版里正常渲染），
   只有那两块画布是 JS 绘制；
2. 原站那两块画布是 rAF 驱动的**动画**（chunk 里能看到 `requestAnimationFrame` + `visibilitychange` +
   `prefers-reduced-motion` 分支）。所以**即使我把绘制逻辑完整移植过来，冻结截图也验收不了**——
   canvas 不受 CSS `animation:none` 影响，两侧必然停在动画的不同帧。

因此结论是：这两处的残差**在当前验收方法下不可消除**，继续移植绘制逻辑属于新的工作量，
且证据强度反而更弱（只能做代码级对等，不能做像素级验收）。已把定量结果写进 `docs/audit.md` 与
`docs/differences.md` 的 A8 / A9。

## 已完成的骨架

- **侦察**：23 条路由的水合 DOM、13+3 份样式表、61 字体、92 个 lucide 图标（自动提取）、站点 i18n 词典、接口清单。
- **应用外壳**（React）：侧栏（全部导航项 + 创作贴纸 + 已钉选 + 工具行）、顶栏（上下文标题/飞币/头像）、折叠与主题、公告窗、Toast 容器；`AppFrame` 同时负责桌面/移动两种形态。
- **转换流水线**：`cap.mjs`（抓取矩阵）→ `extract_main.py` / `extract_standalone.py` → `html2jsx.py` → `batch_convert.py`；20 个页面组件 + 3 个 generate 变体 + 2 个 blog 页面。
- **验收流水线**：`cap.mjs`（原站侧批量截图）+ `shot_all.mjs` / `shot_url.mjs`（复刻侧）+ `diff_sheets.py`（并排图 + 差异比例）+ `region_diff.py`（分区域定位残差）+ `crop_pair.py`（局部放大核对）。
- **接口层**：20 个 route（读侧来自抓取 fixture，写侧来自 `lib/store.ts` 的进程内存储）。
- **交互层**：`PricingInteractive`、`AssetsGrid`、`CanvasTabs`、`HistoryFilters`、`ApiKeysInteractive`、
  `ExploreFilters`、`SettingsInteractive`、`ToastHost`、`MasonryRelayout`、`SiteAnnouncement`、
  `AppFrame`（侧栏折叠 / 主题三态 / 移动端抽屉）。

## 下一轮计划

1. 继续逐页做交互状态机：chat 会话切换、referral 登机牌样式轮换、generate 创作器的
   参考图上传与模型选择面板、api-docs 的语言标签。
2. `workspace`/`login` 的网格残差：需要更多真实作品瓦片，考虑滚动虚拟列表抓全量。
3. 应用页中英切换：**核对结论**——应用外壳没有语言开关（只有营销页页脚有 中文/English），
   所以"中英双语"只覆盖营销面（已完成）；应用页要做需自行定义英文文案并标注为推测。
4. 更新 README / differences.md 到最终形态（含限制章节）：把「实时数据 / 私有后端 / 支付通道」
   三类限制逐条写清楚，并给出未复刻清单。
