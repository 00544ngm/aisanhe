/**
 * 画布编辑器的样式表（从 CanvasEditor.tsx 抽出）
 *
 * 为什么单独放一份字符串而不是 .css 文件：这份样式是运行时注入到 <head> 的
 * （CanvasEditor 里 useEffect 创建 <style id="wp-canvas-fly-css">），
 * 目的是让同一份 CSS 字符串在「首次挂载」与「版本变化」时都能整体替换；
 * 改成 .css import 会变成打包期固定产物，失去这个替换语义。
 * 抽出来只是为了不让 1900 行样式把组件逻辑淹掉。
 *
 * 注意：本段内不要出现反引号（会提前闭合模板字符串）。
 */
export const CANVAS_CSS = `
.canvas-fly-surface {
  color-scheme: dark;
  --mag-canvas-bg: #0f1012;
  --mag-dot: #34363a;
  --mag-dot-grid: rgba(255, 255, 255, 0.094);
  --mag-card-bg: #1b1c1f;
  --mag-card-border: #303238;
  --mag-pill-bg: rgba(255, 255, 255, 0.055);
  --mag-title: #ececef;
  --mag-title-icon: #c7c9ce;
  --mag-placeholder: rgba(176, 178, 185, 0.82);
  --mag-port-bg: #292b30;
  --mag-text: #d7d9de;
  --mag-muted: #8a8d94;
  --mag-border: #303238;
  /* 连线颜色：原来是 #4b4e57，在深色画布上几乎看不见（对比度太低）。
     提到灰蓝 #8b93a3，配合流动虚线，既看得清又不抢主体。 */
  --mag-edge: #8b93a3;
  --mag-float-solid: #1c1d21;
  --mag-menu-border: rgba(255, 255, 255, 0.1);
  /* 左侧面板展开时，空画布引导要让开它，避免卡片压到面板上 */
  --canvas-panel-offset: min(500px, calc(80px + clamp(340px, 30vw, 420px)));
  --canvas-shell-toolbar-height: 48px;
  --canvas-connection-dash-size: 7px;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--mag-canvas-bg);
  color: var(--mag-text);
  isolation: isolate;
}

/* 顶栏：absolute + 自上而下的渐变遮罩（不是实心条 + 下边框） */
.canvas-fly-toolbar {
  position: absolute;
  top: 0; left: 0;
  width: 100%;
  height: var(--canvas-shell-toolbar-height);
  z-index: 120;
  padding: 0 16px;
  box-sizing: border-box;
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center;
  gap: 10px;
  background: linear-gradient(180deg, rgba(15,16,18,.9), rgba(15,16,18,.55) 55%, rgba(15,16,18,0));
  pointer-events: none;
}
.canvas-fly-toolbar > * { pointer-events: auto; flex-shrink: 0; }
/* 官方靠 inline style 给 flex，这里必须显式补（否则 leading/crumbs 会竖排） */
.canvas-fly-toolbar__leading {
  display: flex !important;
  align-items: center !important;
  gap: 10px !important;
  min-width: 0;
  flex: 0 1 auto;
  overflow: hidden;
}
.canvas-fly-toolbar__crumbs {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  min-width: 0;
  overflow: hidden;
}

.canvas-fly-stage {
  position: absolute;
  inset: 0;
  z-index: 0;
  min-width: 0;
  min-height: 0;
}
/* ⚠️ .react-flow 不是 .canvas-fly-stage 的直接子元素（中间还隔着两层 div），
   用子选择器 + height:100% 算出来是 0，网格 / pane 全渲染在 0 高度里。
   这里给 react-flow 和它内部三层都改成 absolute 铺满，彻底不依赖父级高度计算。
   节点本身是 transform 定位，所以之前能显示；塌的只有 background / pane。 */
.canvas-fly-surface .react-flow,
.canvas-fly-stage .react-flow {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
}
/* ⚠️ 只给「画布容器」这一支设高度。之前写成子元素通配，
   把底栏 / 侧面板也一起设成 100% 高，导致底栏 t:-16 h:570、面板溢出视口。
   toast 也必须排除：它是 stage 的直接 div 子元素，一旦吃到 height:100%
   就会被撑成整页高（实测 h:552、t:-72），定位和背景全部错乱。 */
.canvas-fly-stage > div:not([data-canvas-bottom-bar]):not(.canvas-side-panel):not([data-canvas-ai-panel]):not([data-canvas-toast]) {
  height: 100%;
}
.canvas-fly-stage > div:not([data-canvas-bottom-bar]):not(.canvas-side-panel):not([data-canvas-ai-panel]):not([data-canvas-toast]) > div {
  height: 100%;
}

.canvas-fly-surface .react-flow__background,
.canvas-fly-surface .react-flow__pane,
.canvas-fly-surface .react-flow__renderer,
.canvas-fly-surface .react-flow__container {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
}
/* 点阵：⚠️ React Flow 的 background 容器实测 h=0（父级高度链在某些嵌套下算不出来），
   这里不依赖 inset，直接用视口高度兜底，保证点阵一定铺满。 */
.canvas-fly-surface .react-flow__background.canvas-dot-grid {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  background-size: 24px 24px !important;
  background-position: 0 0 !important;
  background-image: radial-gradient(circle, var(--mag-dot-grid) 1px, transparent 1px) !important;
  pointer-events: none;
}

/* 底栏：悬浮在左下角，44px 高，不是横贯整条 */
.canvas-fly-bottom-bar {
  position: absolute !important;
  left: 16px !important;
  bottom: 16px !important;
  top: auto !important;
  z-index: 70;
  height: 44px !important;
  min-height: 44px !important;
  max-height: 44px !important;
  display: flex;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: calc(100% - 32px);
  box-sizing: border-box;
  /* 官方 .canvas-fly-bottom-bar 本身是透明容器：无 padding / border / radius / background，
     可见的药丸在 .canvas-dock-pill 上。gap:8 是官方值（本地原为 4，导致整条底栏窄 4px）。 */
  pointer-events: none;
}
.canvas-fly-bottom-bar > * { pointer-events: auto; }

/* MiniMap：官方 218×138 + 12px 圆角。
   ⚠️ React Flow 的 .react-flow__panel 用 absolute 相对一个高度为 0 的定位容器
   算 bottom，实测不论怎么写 bottom / margin，元素都落在视口外（top:-283）。
   这里改用 position:fixed 直接贴视口左下，彻底绕开层级。 */
.canvas-fly-surface .react-flow__minimap.react-flow__panel {
  position: fixed !important;
  /* left 这里**不能**带 !important：官方 offset 7044 的 left:80px 是包在
     @media (max-height:760px) 里的分支，!important 会无视特异性把它静默压死，
     表现为「永远稳定在 16」——单值复测永远发现不了。 */
  left: 16px;
  bottom: 72px !important;
  top: auto !important;
  right: auto !important;
  margin: 0 !important;
  width: 218px !important;
  height: 138px !important;
  box-sizing: content-box;
  z-index: 60;
  border-radius: 12px !important;
  overflow: hidden;
  background: rgba(36, 37, 40, .92) !important;
  border: 1px solid rgba(203, 213, 225, .2) !important;
}
/* 官方 offset 7044：left:80px 属于 @media (max-height:760px)，不是全局。
   所以 900 高视口走 base 16、552/570 矮视口走 80。
   这正好解释了两个历史读数：官方 900 实测 l:16，交接书 §9.4 在 570 下记 l:80。 */
@media (max-height: 760px) {
  .canvas-fly-surface .react-flow__minimap.react-flow__panel { left: 80px; }
}
.canvas-fly-surface .react-flow__minimap-mask {
  stroke: #cbd5e1; stroke-width: 1.5px; vector-effect: non-scaling-stroke;
}
.canvas-fly-surface .react-flow__minimap-node {
  stroke: rgba(248, 250, 252, .35) !important;
  stroke-width: 1px !important;
  vector-effect: non-scaling-stroke;
}

/* 边：1.6px 实线（会被下面的流动样式覆盖成 2px 虚线） */
.canvas-fly-surface .react-flow__edge-path {
  stroke-width: 1.6px;
  stroke-linecap: round;
  shape-rendering: geometricPrecision;
}
.canvas-fly-surface .react-flow__edge-path:not(.canvas-rainbow-edge):not(.canvas-gradient-edge) {
  stroke: var(--mag-edge) !important;
}

/* 渐变流光连线（见 gradient-edge.tsx）
   —— 主线的 stroke 由每条边的 linearGradient 提供，这里只补流动高光与过渡。
   注意：下面所有针对 .react-flow__edge-path 的 stroke !important 规则都必须排除
   .canvas-gradient-edge，否则会把渐变覆盖成单色。 */
@keyframes canvas-edge-spark {
  to { stroke-dashoffset: -32; }
}
.canvas-fly-surface .canvas-edge-spark {
  animation: canvas-edge-spark .75s linear infinite;
}
.canvas-fly-surface .react-flow__edge:hover .canvas-gradient-edge {
  filter: drop-shadow(0 0 6px rgba(255, 88, 174, .5)) !important;
}
@media (prefers-reduced-motion: reduce) {
  .canvas-fly-surface .canvas-edge-spark { animation: none; }
}

/* 正在拉线时（拖拽中）：亮青色流线，和已有的渐变边区分开 */
@keyframes canvas-edge-flow {
  to { stroke-dashoffset: -14; }
}
.canvas-fly-surface .react-flow__connection-path {
  stroke: #39d5ff !important;
  stroke-width: 2 !important;
  stroke-dasharray: 6 5;
  stroke-linecap: round;
  filter: drop-shadow(0 0 4px rgba(57, 213, 255, .45));
  animation: canvas-edge-flow .6s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .canvas-fly-surface .react-flow__connection-path { animation: none; }
}

/* 旧规则：只作用于非渐变边（rainbow 除外） */
.canvas-fly-surface .react-flow__edge-path:not(.canvas-rainbow-edge):not(.canvas-gradient-edge) {
  stroke-width: 2 !important;
  stroke-dasharray: 9 7;
  stroke-linecap: round;
  filter: drop-shadow(0 0 1.6px rgba(139, 147, 163, .38));
}
.canvas-fly-surface .react-flow__edge:hover .react-flow__edge-path:not(.canvas-rainbow-edge):not(.canvas-gradient-edge),
.canvas-fly-surface .react-flow__edge.selected .react-flow__edge-path:not(.canvas-rainbow-edge):not(.canvas-gradient-edge) {
  stroke: #ff58ae !important;
  stroke-width: 2.6 !important;
  stroke-dasharray: none;
  filter: drop-shadow(0 0 5px rgba(255, 88, 174, .6));
}

/* 媒体卡（官方值） */
/* 官方 .mag-card：3px 边框 + 3px outline（hover/选中靠 outline 而不是 border 变色） */
.mag-card {
  background: var(--mag-card-bg);
  border: 3px solid var(--mag-card-border);
  outline: 3px solid transparent;
  outline-offset: -3px;
  transition: border-color .15s ease-in-out, outline-color .15s ease-in-out, box-shadow .15s ease-in-out;
}
.mag-card:hover {
  border-color: transparent;
  outline-color: rgba(236, 236, 239, .42);
}
.canvas-fly-surface .react-flow__node.selected .mag-card {
  /* 官方选中态实测：outline 2px solid rgb(255,87,174) + outline-offset:-2px。
     本地原为 2.66667px / offset -1px，描边偏粗且位置外移 1px。 */
  border-color: transparent;
  /* 观感调整：原来 2px 纯 #ff57ae 太扎眼（整块节点像调试态），
     降到 1.5px 半透明粉，选中依然一眼可辨，但不再抢画面。 */
  outline-color: rgba(255, 87, 174, .55);
  outline-width: 1.5px;
  outline-offset: -2px;
  outline-style: solid;
  box-shadow: none;
}

/* 观感调整：官方在选中时把输入端口环描成高亮粉 + 5px 发光，两个端口就是两团粉光。
   这里保留「选中可见」，去掉发光并压低饱和度，端口标签也保持中性底色。 */
.canvas-fly-surface .react-flow__node.selected .generator-input-ports .generator-input-port__ring {
  stroke: rgba(255, 87, 174, .5);
  filter: none;
}
.canvas-fly-surface .react-flow__node.selected .generator-input-ports .generator-input-port__pill {
  background: color-mix(in srgb, var(--mag-canvas-bg) 88%, white 12%);
  color: rgba(236, 236, 239, .86);
}

/* 媒体卡（在 .mag-card 之上叠自己的圆角/阴影）
   官方逐字：background color-mix(...) + border 1px rgba(255,255,255,.14)
   + radius 8px + outline 1px transparent/offset -1px。
   本地原先只覆盖了 bg/radius/shadow，border 就继承了 .mag-card 的 3px #303238 ——
   实测官方是 0.667px rgba(255,255,255,.14)，本地粗了 3 倍多、颜色也偏灰。 */
.generator-media-card {
  background: color-mix(in srgb, var(--mag-canvas-bg) 90%, white 10%);
  border: 1px solid rgba(255, 255, 255, .14);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, .14);
  outline: 1px solid transparent;
  outline-offset: -1px;
}

/* 节点内控件统一阻止 React Flow 拖拽/滚轮穿透 */
.canvas-node-nodrag { position: relative; }
.canvas-node-nodrag * { pointer-events: auto; }

/* 模型选择器（对齐官方 .fly-model-picker > .canvas-composer-chip--model） */
.fly-model-picker {
  position: relative;
  display: block;
  flex: 0 1 auto;
  min-width: 96px;
  max-width: 220px;
}
.canvas-composer-chip--model {
  width: 100%;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #f4f4f5;
  font: inherit;
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color .12s ease;
}
.canvas-composer-chip--model:hover,
.canvas-composer-chip--model[aria-expanded="true"] { background: rgba(82, 82, 91, .5); }
.canvas-composer-chip__icon { flex-shrink: 0; }
.canvas-composer-chip__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 下拉菜单 */
.canvas-model-menu {
  position: absolute;
  left: 0;
  bottom: calc(100% + 6px);
  min-width: 100%;
  max-width: 320px;
  z-index: 50;
  padding: 4px;
  border-radius: 10px;
  background: #1c1d21;
  border: 1px solid var(--mag-menu-border);
  box-shadow: 0 12px 32px rgba(0, 0, 0, .6);
  display: grid;
  gap: 2px;
}
.canvas-model-menu__item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #d7d9de;
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.canvas-model-menu__item:hover { background: rgba(82, 82, 91, .5); }
.canvas-model-menu__item[aria-selected="true"] { color: #fff; background: rgba(226, 64, 138, .18); }

/* 输入端口：Handle 透明，标签用 pill */
.react-flow__handle.generator-input-port {
  z-index: 3;
  min-width: 0 !important;
  min-height: 0 !important;
  width: 20px !important;
  height: 20px !important;
  border: 0 !important;
  border-radius: 50%;
  background: transparent !important;
  display: grid;
  place-items: center;
}
.generator-input-port__pill {
  position: absolute;
  top: 50%;
  right: -5px;
  height: 24px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px 0 10px;
  box-sizing: border-box;
  border-radius: 999px;
  white-space: nowrap;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
  color: rgba(236, 236, 239, .94);
  background: color-mix(in srgb, var(--mag-canvas-bg) 82%, transparent);
  transform: translate(-100%, -50%);
  pointer-events: none;
  opacity: 0;
  transition: opacity .15s cubic-bezier(.4, 0, .2, 1);
}
.generator-input-ports[data-revealed] .generator-input-port__pill { opacity: 1; }
/* hover 节点本体也露出端口（官方行为：hover 时左侧浮出 pill） */
.react-flow__node:hover .generator-input-ports .generator-input-port__pill,
.react-flow__node.selected .generator-input-ports .generator-input-port__pill,
.canvas-fly-surface .generator-input-ports[data-revealed] .generator-input-port__pill {
  opacity: 1 !important;
}
.react-flow__node:hover .generator-input-ports .generator-input-port__ring,
.react-flow__node.selected .generator-input-ports .generator-input-port__ring,
.canvas-fly-surface .generator-input-ports[data-revealed] .generator-input-port__ring {
  opacity: 1 !important;
}
.generator-input-port__count {
  color: rgba(236, 236, 239, .45);
  font-variant-numeric: tabular-nums;
}
.generator-input-port__ring {
  position: absolute;
  inset: 0;
  width: 100%; height: 100%;
  overflow: visible;
  pointer-events: none;
  fill: none;
  stroke: rgba(236, 236, 239, .92);
  stroke-width: 1.6;
  stroke-dasharray: 1.7 1.3;
  opacity: 0;
  transition: opacity .15s cubic-bezier(.4, 0, .2, 1);
}
.generator-input-ports[data-revealed] .generator-input-port__ring { opacity: 1; }
.generator-input-port__dot { fill: rgba(236, 236, 239, .95); stroke: none; opacity: 0; }
.generator-input-port[data-connected] .generator-input-port__dot { opacity: 1; }

/* 右侧出口端口：官方实测 28x28 / radius 100% / border 2px transparent / bg transparent，
   中心正好压在节点右边缘（handle l:838 r:866，node r:852 → 左右各溢出 14px）。
   本地原为 10x10，比官方小一大圈、连线命中区也偏小。
   定位交给 React Flow 自带的 handle-right 规则（right:0 + transform:translate(50%,-50%)）
   —— 尺寸一变它会自动居中，不要手动写 right，否则会多偏 14px。
   尺寸必须 !important：react-flow__handle 默认 width/height 6px 会压过普通规则。
   注：本段注释内不得出现反引号（交接书坑 19）。 */
.canvas-fly-surface .react-flow__handle-right {
  width: 28px !important;
  height: 28px !important;
  min-width: 0 !important;
  min-height: 0 !important;
  border: 2px solid transparent !important;
  border-radius: 100%;
  background: transparent;
}

/* 观感调整：输出端口原来是一整颗 28px 荧光粉球（inline background），
   是整张画布上最抢眼的东西。命中区保持 28px，视觉收成小圆点并放到右侧垂直居中：
   平时只有一点淡淡的影子，鼠标靠近节点或拖动连线时才亮起来。 */
.canvas-fly-surface .react-flow__handle-right.canvas-out-port {
  background: radial-gradient(circle, rgba(255, 87, 174, .22) 0 4px, transparent 4px) !important;
  border-color: transparent !important;
  transition: background .15s ease;
  /* 关键：不显式给 auto 的话命中区是 none，鼠标按下去根本起不了线 */
  pointer-events: auto !important;
  cursor: crosshair;
}
.canvas-fly-surface .react-flow__node:hover .react-flow__handle-right.canvas-out-port,
.canvas-fly-surface .react-flow__node.selected .react-flow__handle-right.canvas-out-port,
.canvas-fly-surface .react-flow__handle-right.canvas-out-port.connectingfrom,
.canvas-fly-surface .react-flow__handle-right.canvas-out-port:hover {
  background: radial-gradient(circle, rgba(255, 87, 174, .92) 0 5.5px, transparent 5.5px) !important;
}

/* ---------- 靠近就能连：端口命中区常驻，只是看不见 ----------
   ⚠️ 不能用「透明热区盖在节点外面」的办法：那层热区会把相邻节点的端口和画布点击一起吞掉
   （实测 elementFromPoint 命中的是热区而不是端口，反而连不上）。
   正确做法是让 Handle 自己的命中区一直在（pointer-events:auto），只是视觉上透明：
   鼠标靠近节点 → 端口显现；鼠标直接移到端口那 20px → 它自己 :hover 也显现。 */
.canvas-fly-surface .generator-input-ports .react-flow__handle.generator-input-port {
  pointer-events: auto !important;
}
.canvas-fly-surface .react-flow__node:hover .generator-input-ports .generator-input-port__pill,
.canvas-fly-surface .react-flow__node:hover .generator-input-ports .generator-input-port__ring,
.canvas-fly-surface .react-flow__node.selected .generator-input-ports .generator-input-port__pill,
.canvas-fly-surface .react-flow__node.selected .generator-input-ports .generator-input-port__ring,
.canvas-fly-surface .react-flow__handle.generator-input-port:hover .generator-input-port__pill,
.canvas-fly-surface .react-flow__handle.generator-input-port:hover .generator-input-port__ring {
  opacity: 1 !important;
  visibility: visible !important;
}
.canvas-fly-surface .react-flow__handle.generator-input-port.connectingfrom,
.canvas-fly-surface .react-flow__handle.generator-input-port.connectingto {
  pointer-events: auto !important;
}

/* 鼠标进到节点周围 58px（由 node-view 打 data-near）就显现，不用压到节点上 */
.canvas-fly-surface .react-flow__node[data-near] .generator-input-ports .generator-input-port__pill,
.canvas-fly-surface .react-flow__node[data-near] .generator-input-ports .generator-input-port__ring {
  opacity: 1 !important;
  visibility: visible !important;
}
.canvas-fly-surface .react-flow__node[data-near] .react-flow__handle.generator-input-port {
  pointer-events: auto !important;
}
.canvas-fly-surface .react-flow__node[data-near] .react-flow__handle-right.canvas-out-port {
  background: radial-gradient(circle, rgba(255, 87, 174, .92) 0 5.5px, transparent 5.5px) !important;
}

/* ---------- 端口标签的漂浮感 ----------
   只让「标签」动，ring（真正的连接点）保持不动 —— 否则观感上会觉得连接位置在跑。
   显现阶段：从轻微模糊浮上来；出现之后：极缓慢的上下漂浮，各端口依次错开，
   整组看起来像悬在节点旁边，而不是啪一下贴上去。 */
@keyframes canvas-port-float {
  0%, 100% { transform: translateY(-50%); }
  50% { transform: translateY(calc(-50% - 2.5px)); }
}
.canvas-fly-surface .generator-input-port__pill {
  filter: blur(1.6px);
  transition: opacity .22s cubic-bezier(.4, 0, .2, 1), visibility 0s linear .22s, filter .28s ease, background-color .2s ease, color .2s ease;
}
.canvas-fly-surface .react-flow__node:hover .generator-input-port__pill,
.canvas-fly-surface .react-flow__node.selected .generator-input-port__pill,
.canvas-fly-surface .react-flow__node[data-near] .generator-input-port__pill,
.canvas-fly-surface .react-flow__handle.generator-input-port:hover .generator-input-port__pill {
  filter: blur(0);
  animation: canvas-port-float 3.4s ease-in-out infinite;
}
.canvas-fly-surface .react-flow__node [data-port-index="1"] .generator-input-port__pill { animation-delay: .5s; }
.canvas-fly-surface .react-flow__node [data-port-index="2"] .generator-input-port__pill { animation-delay: 1s; }
.canvas-fly-surface .react-flow__node [data-port-index="3"] .generator-input-port__pill { animation-delay: 1.5s; }
@media (prefers-reduced-motion: reduce) {
  .canvas-fly-surface .generator-input-port__pill { animation: none !important; filter: none; }
}

/* 点阵网格：官方用一条 radial-gradient 实现（不是 React Flow 的 SVG pattern） */
/* 官方用 className 把 React Flow 的 SVG pattern 换成纯 CSS 点阵。
   ⚠️ 一旦不用 SVG pattern，React Flow 就不会再设 background-size，
   必须自己给，否则 radial-gradient 只铺一次、点阵挤成一条。 */
.canvas-fly-surface .canvas-dot-grid {
  background-image: radial-gradient(circle, var(--mag-dot-grid) 1px, transparent 1px);
  background-size: 24px 24px;
  background-position: 0 0;
}

/* 点击节点后出现在下方的生成对话框（官方 .generator-composer） */
.generator-composer {
  position: relative;
  z-index: 20;
  isolation: isolate;
  background: #262626;
  border: 1px solid rgba(255, 255, 255, .1);
  outline: 1px solid transparent;
  outline-offset: -1px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, .14);
}
/* 官方 offset 56704：.canvas-composer-header .canvas-input-limits{display:none}。
   本地把它渲染成 composer 的**直接子元素**、独立占一行 13.2px 再加 6px gap = 19.2px，
   这是 composer 比官方高出一截的主要来源之一。官方既然也是隐藏，直接隐藏即等效。 */
.canvas-fly-surface .generator-composer > .canvas-input-limits { display: none; }
/* 官方 .generator-composer padding 14px；本地实测 8px 9px（来源优先级更高，需强制）。
   横向 9→14 让提示词宽 640.7→630.7，命中官方 630.67。
   纵向本来是 8，正好把「隐藏 limits」省下的高度抵消到官方 209.33；
   但本轮把 composer 运行按钮从 28 改到官方的 32 后 footer 高了 4px，
   所以纵向再减到 6，总高回到 209.3。 */
.canvas-fly-surface .generator-composer { padding: 6px 14px !important; }
.canvas-fly-surface .react-flow__node.selected .generator-composer {
  border-color: rgba(255, 255, 255, .12);
  outline-color: transparent;
  outline-width: 1px;
  outline-offset: -1px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, .14);
}
/* 官方 composer：660px 宽（比节点宽），居中于节点，圆角 16。
   ⚠️ 必须脱离文档流（absolute + top:100%），否则 1120px 的展开态
   会把节点本身撑成一根竖条（实测节点 220×200 被拉成 220×huge）。 */
.fly-composer-card {
  /* 官方实测：composer 660px、水平居中于节点（node cx == comp cx）。
     left%/translateX 在 React Flow 的 transform 容器里不生效（实测偏移 0），
     改用「负 margin 一半宽度」，位置由 layout 算出，不受 transform 影响。 */
  position: relative !important;
  width: 660px !important;
  /* margin-left: calc(50% - 330px - 21px)
     实测 .react-flow__node 的 containing block 被 composer 撑到 336 宽（不是 card 的 294），
     50% = 168 而非 147，恒偏 21px，这里显式扣掉。 */
  margin: 14px 0 0 calc(50% - 340px) !important;
  left: auto !important;
  transform: none !important;
  border-radius: 16px !important;
  overflow: visible;
  z-index: 30;
  top: auto !important;
}
/* 节点缩放时整体缩放（官方 transform: scale(--e0)） */
.fly-composer-card--scaled { transform-origin: top center; }

/* 展开态 1120px / min-height 620（官方值）
   ⚠️ 官方有边界翻滚（composer 超出视口时自动挪进去）。这里直接
   居中于视口：position:fixed + inset 自动，避免落到屏幕外看不见。 */
/* 展开态：composer 内部纵向撑开，textarea 拿满剩余高度 */
.fly-composer-card--expanded [data-node-prompt-wrap] {
  display: flex !important;
  flex: 1 1 auto !important;
  min-height: 0 !important;
}
.fly-composer-card--expanded [data-node-prompt] {
  flex: 1 1 auto !important;
  min-height: 240px !important;
  font-size: 13px !important;
  line-height: 1.6 !important;
}
.fly-composer-card--expanded .generator-composer__footer { flex-shrink: 0 !important; }
.fly-composer-card.fly-composer-card--expanded {
  /* 官方 min-height: min(620px, 100vh - 172px)，但节点可能贴在屏幕底部 →
     加 max-height + overflow-y，并给外层一个滚动兜底，避免整块落到视口外。 */
  position: relative !important;
  top: auto !important;
  left: auto !important;
  transform: none !important;
  margin: 14px 0 0 0 !important;
  width: min(1120px, calc(100vw - 92px)) !important;
  max-width: calc(100vw - 92px) !important;
  min-height: min(620px, calc(100vh - 172px)) !important;
  max-height: calc(100vh - 140px) !important;
  z-index: 200 !important;
  padding: 20px !important;
  gap: 12px !important;
  background: rgba(22, 23, 27, .98) !important;
  border-color: rgba(255, 255, 255, .2) !important;
  border-radius: 16px !important;
  box-shadow: 0 28px 80px rgba(0, 0, 0, .38) !important;
  overflow-y: auto !important;
  box-sizing: border-box !important;
}

/* header（官方 .canvas-composer-header / __end） */
.canvas-composer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.canvas-composer-header__start { display: flex; align-items: center; flex-wrap: wrap; min-width: 0; gap: 6px 12px; }
.canvas-composer-header__end { display: flex; flex-shrink: 0; align-items: center; gap: 10px; }
.canvas-composer-expand {
  display: grid;
  place-items: center;
  width: 28px; height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #a3a3ab;
  cursor: pointer;
  transition: background-color .12s ease, color .12s ease;
}
.canvas-composer-expand:hover:not(:disabled) { background: rgba(255, 255, 255, .04); color: #fff; }
.canvas-composer-expand:disabled { opacity: .4; cursor: default; }

/* 提示词编辑器：官方 .canvas-prompt-editor > .canvas-rich-prompt（offset 45817 原文）
   min-height 96 / max-height 196 / padding 4px 2px 2px / border 0 / bg transparent
   color #eeeeef / fs 14 / fw 500 / lh 1.75。
   本地原来是 rows=2 + fs11 的 textarea（约 33px 高），这让整个 composer 比官方矮 33px。 */
.canvas-fly-surface .canvas-prompt-editor {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.canvas-fly-surface .canvas-rich-prompt {
  width: 100%;
  min-height: 96px;
  max-height: 196px;
  padding: 4px 2px 2px;
  border: 0;
  outline: none;
  box-shadow: none;
  background: transparent;
  color: #eeeeef;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.75;
  resize: none;
}
.canvas-fly-surface .canvas-rich-prompt::placeholder { color: var(--mag-placeholder, #6b6e76); }
/* 展开态（官方 offset 46055）：flex:1 / min-height:0 / max-height:none / padding 12px 14px / fs15 / lh1.65 */

.generator-composer__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 8px;
  margin: 0;
  padding: 4px 0 0;
}
.canvas-fly-surface:has(.generator-composer) .react-flow__minimap.react-flow__panel {
  visibility: hidden;
}

/* ---------------- 官方 canvas-dock-pill / canvas-dock-btn（底栏） ---------------- */
.canvas-dock-pill {
  /* 官方逐字：padding 4px 6px / radius 24px / bg rgba(30,30,32,.88) / border .06 */
  display: flex;
  align-items: center;
  gap: 2px;
  height: 44px;
  box-sizing: border-box;
  padding: 4px 6px;
  border-radius: 24px;
  background: rgba(30, 30, 32, .88);
  border: 1px solid rgba(255, 255, 255, .06);
  flex-shrink: 0;
}
.canvas-dock-btn {
  /* 官方逐字：34×34 圆形（radius 50%）/ color #777 */
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: #777;
  cursor: pointer;
  transition: color .15s ease, background-color .15s ease, opacity .15s ease;
}
.canvas-dock-btn:hover:not(:disabled) { color: #ddd; background: rgba(255, 255, 255, .08); }
.canvas-dock-btn[data-active="true"]:not(:disabled) { color: var(--site-accent, #ff57ae); }
.canvas-dock-btn:disabled { opacity: .35; cursor: default; }
.canvas-dock-btn--dim { color: #555; }
.canvas-dock-divider { flex-shrink: 0; width: 1px; height: 18px; margin: 0 4px; background: rgba(255, 255, 255, .1); }

.canvas-dock-zoom { flex-shrink: 0; display: flex; align-items: center; gap: 8px; padding: 0 4px; }
.canvas-dock-zoom__value {
  min-width: 48px;
  height: 30px;
  padding: 0 9px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, .08);
  background: rgba(255, 255, 255, .06);
  color: rgba(255, 255, 255, .9);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.canvas-dock-zoom__value:hover { background: rgba(255, 255, 255, .11); border-color: rgba(255, 255, 255, .15); }
.canvas-dock-zoom__slider {
  appearance: none;
  width: 100px;
  height: 18px;
  margin: 0;
  background: transparent;
  outline: none;
  cursor: pointer;
}
.canvas-dock-zoom__slider::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: 3px;
  background: #3a3a3c;
}
.canvas-dock-zoom__slider::-webkit-slider-thumb {
  appearance: none;
  width: 18px;
  height: 18px;
  margin-top: -6px;
  border: none;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, .4);
}
.canvas-dock-help {
  /* 官方逐字：38×38 圆形 + 自己的药丸底（它不在 pill 里，是底栏第 3 个直接子元素） */
  position: relative;
  flex-shrink: 0;
  width: 38px;
  height: 38px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, .08);
  background: rgba(30, 30, 32, .88);
  color: #9ca3af;
  cursor: pointer;
  transition: color .15s ease, background-color .15s ease, border-color .15s ease;
}
.canvas-dock-help:hover { color: #f4f4f5; background: rgba(50, 50, 54, .95); border-color: rgba(255, 255, 255, .12); }
.canvas-dock-help__dot {
  position: absolute;
  top: 6px; right: 6px;
  width: 7px; height: 7px;
  border-radius: 50%;
  background: var(--site-accent, #ff57ae);
}

/* 官方 .canvas-help 是底栏的**第 3 个直接子元素**（夹在两个 pill 中间），
   自身不承载视觉，只有那颗 38×38 的圆钮；菜单向**上**弹出。
   本地原先把它做成 position:fixed 的右下角浮钮，导致底栏 directKids 只有 2、
   总宽 639，而官方是 3 个直接子元素 / 545.3。 */
.canvas-help {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  margin: 0;
  padding: 0;
  list-style: none;
  background: transparent;
  border: 0;
  box-shadow: none;
}
.canvas-help > summary {
  position: relative;
  width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, .08);
  background: rgba(30, 30, 32, .88);
  color: #9ca3af;
  cursor: pointer;
  list-style: none;
  transition: color .15s ease, background-color .15s ease, border-color .15s ease;
}
.canvas-help > summary::-webkit-details-marker { display: none; }
.canvas-help > summary:hover { color: #f4f4f5; background: rgba(50, 50, 54, .95); border-color: rgba(255, 255, 255, .12); }
.canvas-help__menu {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 10px);
  transform: translateX(-50%);
  z-index: 3;
  min-width: 212px;
  padding: 6px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border: 1px solid rgba(255, 255, 255, .08);
  border-radius: 14px;
  background: rgba(28, 28, 31, .97);
  box-shadow: 0 14px 36px rgba(0, 0, 0, .5);
}
.canvas-help:not([open]) .canvas-help__menu { display: none; }
.canvas-help h3 { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: #ececef; }
.canvas-help dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 0; }
.canvas-help dt { color: #ececef; font-variant-numeric: tabular-nums; }
.canvas-help dd { margin: 0; color: #96999f; }

/* 操作反馈 toast —— flash() 的可视载体。
   参数取自官方 all.js（offset 720572 起 ToastProvider）：
     容器 { position:"fixed", top:28, left:"50%", transform:"translateX(-50%)", zIndex:9999 }
     配色 { background:"var(--bg-elevated)", 文本色随 error/info 走 }
   官方 toast **没有 class 名**（纯 inline style），所以 editor.css 里搜不到 toast 样式。
   本地早期为了"看起来像画布"写成了 bottom:72 + z:200 —— z:200 会被画布内
   z 2001（edgelabel-renderer）和 z 5000（lightbox）盖住，等于关键反馈可能看不见。 */
.canvas-toast {
  position: fixed;
  top: 28px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 9999;
  padding: 10px 14px;
  border: 1px solid rgba(0, 0, 0, .1);
  border-radius: 10px;
  background: var(--bg-elevated, #fff);
  box-shadow: 0 10px 30px rgba(0, 0, 0, .35);
  color: var(--text-primary, #1a1a1a);
  font-size: 13px;
  font-weight: 500;
  line-height: 18px;
  white-space: nowrap;
  pointer-events: none;
}

/* 底栏收起态 */
/* 底栏收起态（官方实测，vp1440×900 点击「收起工具栏」后）：
   bar 545 → 185；main pill 408 → **47（仍在，display:flex）**；
   history pill 83 不变；help 38 不变；
   可见按钮只剩「展开工具栏 / 快捷键与帮助 / 撤销 / 重做」。
   47 = padding(6+6) + 按钮 34 + border 1 —— 即只保留 main pill 的**第一个**按钮。
   官方 bar 上没有 data-collapsed 属性（CSS 里 13 处 data-collapsed 全属 rail），
   收起是 React 条件渲染；本地用属性 + CSS 等价实现。
   ⚠️ 绝不能整颗 pill 隐藏：collapse/expand 按钮就在这颗 pill 里，
   一隐藏就把还原入口自己藏掉了，用户点一次就永久失去底栏（replica-watch 实测确认）。 */
.canvas-fly-bottom-bar[data-collapsed="true"] .canvas-fly-bottom-bar__main > *:not(:first-child) {
  display: none !important;
}

/* ---------------- 官方 canvas-bar-chip / canvas-crumb ---------------- */
.canvas-bar-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  /* 官方 AI 对话 chip 宽 88px / 运行全图 95px */
  padding: 0 23px;
  font-size: 13px;
  box-sizing: border-box;
  border: 1px solid var(--mag-menu-border, rgba(255, 255, 255, .1));
  border-radius: 999px;
  background: var(--mag-float-solid, #1c1d21);
  color: var(--mag-title, #ececef);
  font: inherit;
  font-size: 12.5px;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  transition: border-color .12s ease, background-color .12s ease, color .12s ease;
}
.canvas-bar-chip:hover { border-color: rgba(255, 255, 255, .16); color: #fff; }
.canvas-bar-chip--icon { width: 32px; padding: 0; }

.canvas-crumb {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 6px;
  min-width: 0;
  text-decoration: none;
  cursor: pointer;
}
.canvas-crumb:hover { background: rgba(255, 255, 255, .06); }
.canvas-crumb__icon { color: var(--mag-crumb, #c7c9ce); flex-shrink: 0; }
.canvas-fly-toolbar__crumb-label {
  font-size: 13px;
  font-weight: 400;
  color: var(--mag-crumb, #c7c9ce);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.canvas-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--mag-title, #ececef);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 4px 6px;
  border-radius: 6px;
  cursor: text;
  outline: none;
}
.canvas-title:hover { background: rgba(255, 255, 255, .06); }

/* ---------------- 导出菜单（官方 role=menu，2 项） ---------------- */
/* <details> 版下拉：默认隐藏内容，[open] 时显示 */
.canvas-dropdown > summary { list-style: none; cursor: pointer; }
.canvas-dropdown > summary::-webkit-details-marker { display: none; }
.canvas-dropdown:not([open]) .canvas-export-menu,
.canvas-dropdown:not([open]) .canvas-share-popover { display: none; }
.canvas-export-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 220;
  min-width: 196px;
  padding: 4px;
  border-radius: 10px;
  background: rgba(24, 25, 29, .98);
  border: 1px solid rgba(255, 255, 255, .12);
  box-shadow: 0 14px 40px rgba(0, 0, 0, .58);
  display: grid;
  gap: 2px;
}
.canvas-export-menu__item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #d7d9de;
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.canvas-export-menu__item:hover { background: rgba(255, 255, 255, .09); color: #fff; }

/* ---------------- 分享弹层（官方 .canvas-share-popover） ---------------- */

.canvas-share-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 220;
  width: 260px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(24, 25, 29, .98);
  border: 1px solid rgba(255, 255, 255, .12);
  box-shadow: 0 14px 40px rgba(0, 0, 0, .58);
  color: #d7d9de;
  font-size: 12px;
}
.canvas-share-popover h4 { margin: 0 0 4px; font-size: 12.5px; font-weight: 600; color: #ececef; }
.canvas-share-popover p { margin: 0 0 8px; font-size: 11.5px; color: #8f8f96; line-height: 1.4; }
.canvas-share-popover__row { display: flex; align-items: center; gap: 6px; }
.canvas-share-popover__row input {
  flex: 1 1 auto; min-width: 0; height: 30px; padding: 0 8px;
  border-radius: 7px; border: 1px solid rgba(255, 255, 255, .12);
  background: rgba(255, 255, 255, .04); color: #d7d9de; font: inherit; font-size: 11.5px; outline: none;
}
.canvas-share-popover__row button {
  height: 30px; padding: 0 10px; border-radius: 7px; border: 0;
  background: linear-gradient(135deg, #ff6aa8, #e2408a); color: #fff;
  font: inherit; font-size: 11.5px; cursor: pointer; white-space: nowrap;
}

/* 节点根（官方无类名）：定位 + 宽度 + 垂直排列（card 在上、composer 在下） */
/* ---------------- 官方节点悬浮工具条 .react-flow__node-toolbar ----------------
   全部数值取自官方实测（vp1440x900）：z-index 1001 / padding 3px / gap 2px /
   radius 10px / bg rgba(25,26,29,.62) / border .667px rgba(255,255,255,.1) /
   shadow 0 14px 38px rgba(0,0,0,.5)；按钮 28x28 radius 7px，步长 30，跨分隔线 37。 */
.canvas-fly-surface .canvas-node-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  z-index: 1001;
  border-radius: 10px;
  background: rgba(25, 26, 29, .62);
  border: 1px solid rgba(255, 255, 255, .1);
  box-shadow: 0 14px 38px rgba(0, 0, 0, .5);
  backdrop-filter: blur(8px);
}
.canvas-fly-surface .canvas-node-toolbar > button {
  width: 28px;
  height: 28px;
  padding: 0;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #b8b9c0;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  transition: background-color .12s ease, color .12s ease;
}
.canvas-fly-surface .canvas-node-toolbar > button:hover {
  background: rgba(255, 255, 255, .1);
  color: #fff;
}
.canvas-fly-surface .canvas-node-toolbar > button[data-canvas-node-act="delete"]:hover {
  background: rgba(239, 68, 68, .18);
  color: #ff8080;
}
.canvas-fly-surface .canvas-node-toolbar__divider {
  width: 1px;
  height: 18px;
  /* 官方跨分隔线步长 37 = 28(钮) + 2(gap) + 2(margin) + 1(线) + 2 + 2；
     写成 margin 3px 会变成 39，整条工具条宽出 2px。 */
  margin: 0 2px;
  background: rgba(255, 255, 255, .12);
}

.canvas-fly-surface .wp-node-root {
  position: relative;
  display: flex !important;
  flex-direction: column !important;
  align-items: flex-start;
  width: max-content;
}
/* composer 必须参与流，撑高节点根（否则节点 h 只等于 card，composer 会压住它） */
.canvas-fly-surface .wp-node-root > .fly-composer-card {
  position: relative !important;
  flex: 0 0 auto !important;
  display: block !important;
}

/* 节点根允许 composer 溢出，但 .mag-card（媒体区）必须裁切内部内容 */
.canvas-fly-surface .react-flow__node,
.canvas-fly-surface .react-flow__node > .wp-node-root {
  overflow: visible !important;
}
/* ⚠️ composer 的类名也带 mag-card（generator-composer），必须排除，
   否则会被这里裁成几十像素高（实测 h:36，和节点重叠 -38px）。 */
.canvas-fly-surface .react-flow__node .mag-card:not(.generator-composer):not(.fly-composer-card) {
  overflow: hidden !important;
}

/* ---------------- MiniMap（逐条抄官方 editor.css） ---------------- */
.canvas-fly-surface .react-flow__minimap.react-flow__panel {
  left: 16px;
  bottom: 54px;
  right: auto;
  top: auto;
  margin: 0;
  box-sizing: content-box;
  width: 218px;
  height: 138px;
  z-index: 60;
  border-radius: 12px;
  overflow: hidden;
  background: rgba(36, 37, 40, .92) !important;
  border-color: rgba(203, 213, 225, .2) !important;
  transition: opacity .2s ease;
}
.canvas-fly-surface .react-flow__minimap-svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  background: transparent;
}
.canvas-fly-surface .react-flow__minimap-mask {
  fill: rgba(8, 9, 11, .68) !important;
  stroke: #cbd5e1;
  stroke-width: 1.5px;
  vector-effect: non-scaling-stroke;
}
.canvas-fly-surface .react-flow__minimap-node {
  fill: #4b4e57 !important;
  stroke: rgba(248, 250, 252, .35) !important;
  stroke-width: 1px !important;
  vector-effect: non-scaling-stroke;
}
.canvas-fly-surface .canvas-minimap-edge {
  fill: none;
  stroke: #6b7280;
  stroke-width: .75px;
  stroke-linecap: round;
  vector-effect: non-scaling-stroke;
  opacity: .55;
}
/* MiniMap 连线层（官方 .canvas-minimap-edges）：与 minimap 完全重合，
   位置/尺寸/圆角/显隐全部跟随 minimap 的那套规则。 */
.canvas-fly-surface .canvas-minimap-edges {
  position: fixed;
  left: 16px;
  bottom: 72px;
  width: 218px;
  height: 138px;
  z-index: 61;
  pointer-events: none;
  border-radius: 12px;
  overflow: hidden;
  transition: opacity .2s ease;
}
@media (max-height: 760px) {
  .canvas-fly-surface .canvas-minimap-edges { left: 80px; }
}
@media (max-height: 760px) and (min-width: 768px) {
  .canvas-fly-surface:has(.canvas-side-rail[data-collapsed=true]) .canvas-minimap-edges { left: 16px; }
}
.canvas-fly-surface:has(.canvas-side-panel:not([data-closing=true])) .canvas-minimap-edges { opacity: 0; }
@media (max-width: 767px) {
  .canvas-fly-surface .canvas-minimap-edges {
    left: 72px;
    width: min(178px, calc(100vw - 90px));
    height: auto;
    aspect-ratio: 218 / 138;
  }
}
/* 官方实测：MiniMap 常显（opacity:1 visibility:visible），只是左侧让位给侧栏。
   已确认官方 rect {t:359, l:80, w:219, h:139}。 */
/* 官方 editor.css offset 11119：
   .canvas-fly-surface:has(.canvas-side-panel:not([data-closing=true])) .react-flow__minimap.react-flow__panel
     { opacity:0; pointer-events:none }
   侧栏面板打开时 minimap 隐藏，收起时正常显示。
   本地曾用 opacity:1 !important 强制常显：那是交接书坑 27 的错误归因。
   当时"缩略图没了"的真因是 data-collapsed 打在 panel 上、CSS 却选 nav，
   导致 panel 永远被当成打开态 —— 现在 data-collapsed 已补到 nav、
   panel 有正确的 data-closing，规则可以如实生效了。
   注：本段注释内不得出现反引号（交接书坑 19：会提前闭合 CANVAS_CSS 模板字符串）。 */
.canvas-fly-surface .react-flow__minimap {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition: opacity .2s ease;
}
.canvas-fly-surface:has(.canvas-side-panel:not([data-closing=true])) .react-flow__minimap.react-flow__panel {
  opacity: 0;
  pointer-events: none;
}
/* 官方 offset 7044：left:80px 属于 @media (max-height:760px)，不是全局 ——
   写成无条件会把 base 的 left:16 顶掉，导致 ≥761 高视口错 64px。
   （上面 offset 6222 那一段已给出 base left:16px，此处不重复。） */
@media (max-height: 760px) {
  .canvas-fly-surface .react-flow__minimap.react-flow__panel { left: 80px; }
}
/* 官方 offset 71622：矮视口 + rail 收起时回贴 left:16。
   这里原先靠 JS 打 data-panel 标记（交接书坑 26 的 workaround），
   但那个判据是「rail 是否存在」→ 恒为 true → left 永远 80、收起态永不左移。
   改用官方原生 :has()（本项目 :has 实测可用，见上方 offset 11119 那条）。 */
@media (max-height: 760px) and (min-width: 768px) {
  .canvas-fly-surface:has(.canvas-side-rail[data-collapsed=true]) .react-flow__minimap.react-flow__panel {
    left: 16px;
  }
}
/* 官方 editor.css offset 56589 原文，断点是 767（不是 1400）：
   @media (max-width:767px){ .react-flow__minimap.react-flow__panel{
     left:72px;bottom:72px;width:min(178px,calc(100vw - 90px))!important;
     height:auto!important;aspect-ratio:218/138 } }
   本地曾把断点抄成 1400，于是 1266 宽的桌面视口被当成手机，
   minimap 缩成 178×112.68（178×138/218）。改回 767，桌面恢复 218×138。 */
@media (max-width: 767px) {
  .canvas-fly-surface .react-flow__minimap.react-flow__panel {
    left: 72px;
    bottom: 72px;
    width: min(178px, calc(100vw - 90px)) !important;
    height: auto !important;
    aspect-ratio: 218 / 138;
  }
}

/* ---------------- 参考素材横条（官方 .canvas-reference-strip） ---------------- */
.canvas-reference-strip {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  overflow-x: auto;
  gap: 8px;
  min-width: 0;
  padding: 3px 5px 0 0;
  flex-shrink: 0;
}
.canvas-reference-thumb {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 48px;
  height: 48px;
  color: #b9aef5;
}
.canvas-reference-thumb > img,
.canvas-reference-thumb > video {
  width: 48px;
  height: 48px;
  object-fit: cover;
  box-sizing: border-box;
  border: 1px solid #46464e;
  border-radius: 8px;
  pointer-events: none;
}
.canvas-reference-number {
  position: absolute;
  left: 3px;
  bottom: 2px;
  font-size: 9px;
  color: rgba(255, 255, 255, .8);
  transition: opacity .12s ease, transform .12s ease;
}
.canvas-reference-remove {
  position: absolute;
  top: -5px;
  right: -5px;
  width: 16px;
  height: 16px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: #2a2b30;
  color: #d7d9de;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transform: scale(.6) rotate(0deg);
  pointer-events: none;
  transition: opacity .12s ease, transform .12s ease;
}
.canvas-reference-thumb:hover .canvas-reference-remove {
  opacity: 1;
  transform: rotate(90deg) scale(1);
  pointer-events: auto;
}
.canvas-reference-thumb:hover:has(.canvas-reference-remove:not(:disabled)) .canvas-reference-number {
  opacity: 0;
  transform: rotate(90deg) scale(.85);
}

/* ---------------- 输入上限徽章（官方 .canvas-input-limits / .canvas-input-limit） ---------------- */
.canvas-input-limits {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  min-width: 0;
  font-size: 11px;
  line-height: 1.2;
  color: #8f8f96;
  cursor: default;
}
.canvas-input-limit {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.canvas-input-limit b {
  font-weight: 600;
  color: #c9c9cf;
  font-variant-numeric: tabular-nums;
}
.canvas-input-limit--full b { color: var(--site-accent-light, #ff8cc6); }

/* ---------------- 添加节点菜单（浮在侧栏按钮右侧） ---------------- */
/* 收起态 rail 只有 36×56 且 overflow:hidden，会把右侧添加菜单整块裁掉；
   菜单打开时允许溢出，菜单本身仍保持 fixed/absolute 定位。 */
.canvas-side-rail:has(.canvas-add-menu) { overflow: visible !important; }

.canvas-add-menu {
  position: absolute;
  left: 52px;
  top: -6px;
  z-index: 300;
  display: grid !important;
  gap: 2px;
  width: 132px !important;
  box-sizing: border-box;
  padding: 6px;
  border-radius: 12px;
  background: rgba(24, 25, 29, .98);
  border: 1px solid rgba(255, 255, 255, .12);
  box-shadow: 0 16px 44px rgba(0, 0, 0, .6);
}
.canvas-add-menu__item {
  display: flex !important;
  align-items: center;
  gap: 10px;
  width: 100% !important;
  height: 34px !important;
  min-height: 34px !important;
  flex-shrink: 0;
  padding: 0 10px;
  box-sizing: border-box;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #d7d9de;
  font: inherit;
  font-size: 13px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color .12s ease, color .12s ease;
}
.canvas-add-menu__item:hover { background: rgba(255, 255, 255, .1); color: #fff; }
.canvas-add-menu__glyph {
  width: 16px;
  text-align: center;
  color: #ff7ab3;
  font-size: 13px;
  flex-shrink: 0;
}

.canvas-fly-toolbar__actions {
  display: flex !important;
  align-items: center !important;
  gap: 8px;
  flex-shrink: 0;
  margin-left: auto;   /* 官方 justify-content:space-between，本地靠 margin-left:auto 兜住 */
}
.canvas-fly-toolbar__balance {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 12px 0 5px;
  box-sizing: border-box;
  border: 1px solid var(--mag-menu-border, rgba(255,255,255,.1));
  border-radius: 999px;
  background: var(--mag-float-solid, #1c1d21);
  flex-shrink: 0;
}
.canvas-fly-toolbar__balance:hover { border-color: rgba(255, 255, 255, .16); }
.canvas-ai-chat-toggle[aria-pressed="true"] {
  border-color: rgba(226, 64, 138, .55);
  background: rgba(226, 64, 138, .16);
  color: #ff7ab3;
}

/* ---------------- 官方 canvas-side-rail（nav） ---------------- */
.canvas-side-rail {
  position: absolute;
  left: 12px;
  /* 官方实测：left:12 top:54 w:56（含 6px padding，按钮 44×44 在 l:18） */
  top: 54px;
  width: 56px;
  height: auto;
  /* ⚠️ 不能被父级 flex/overflow 压缩，否则只显示下半截 */
  flex-shrink: 0;
  min-height: 0;
  max-height: none;
  overflow: visible;
  /* 官方 .canvas-side-rail 是 z-index:100（比 .canvas-side-panel 的 95 高一层） */
  z-index: 100;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 0;
  border-radius: 24px;
  background: rgba(28, 29, 33, .96);
  border: 1px solid var(--mag-menu-border, rgba(255,255,255,.1));
  backdrop-filter: blur(8px);
}
/* 官方 .canvas-side-rail__items{display:contents} —— 它不生成盒子，
   所以任何写在它身上的 gap 都是死代码。步长 50 的真正来源是 __entries gap:6。 */
.canvas-side-rail__items { display: contents; }
.canvas-side-rail__entries { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.canvas-side-rail__divider {
  /* 官方逐字：26px 宽 / margin 7px 0 / flex 0 0 1px。
     添加(105) +7 +1 +7 = 120，正是官方节点按钮的 t。 */
  width: 26px;
  height: 1px;
  margin: 7px 0;
  flex: 0 0 1px;
  background: rgba(255, 255, 255, .12);
}
/* 官方把这三个按钮**分开**定义，尺寸各不相同；本地曾把它们写成一条
   44×44 的组合规则，后果是：
     · __collapse 收起按钮宽度被顶成 44（官方 32×32 + flex:0 0 32px）
     · __expand 被硬赋 44×44，压掉 inset:0 的自适应，横向溢出 nav 约 9px
       （官方 __expand 是 36×56 胶囊的 padding box，约 35×55） */
.canvas-side-rail__button {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #8e8e93;
  font-size: 15px;
  cursor: pointer;
  transition: color .12s ease, background-color .12s ease;
}
.canvas-side-rail__collapse {
  /* 官方逐字：32×32 / flex:0 0 32px */
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  padding: 0;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: rgba(255, 255, 255, .45);
  cursor: pointer;
  transition: color .12s ease, background-color .12s ease;
}
.canvas-side-rail__expand {
  /* 官方逐字：position:absolute; inset:0; **不设 width/height**，
     靠 inset 撑满 nav 的 padding box（收起态 36×56 → 约 35×55）。 */
  position: absolute;
  inset: 0;
  margin: 0;
  padding: 0;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: inherit;
  background: transparent;
  color: var(--mag-icon, #8e8e93);
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
}
.canvas-side-rail[data-collapsed="true"] .canvas-side-rail__expand {
  opacity: 1;
  pointer-events: auto;
}
.canvas-side-rail__button:hover,
.canvas-side-rail__collapse:hover,
.canvas-side-rail__expand:hover { background: #1c1c1e; color: #fff; }
.canvas-side-rail__button[aria-pressed="true"] { background: rgba(255, 255, 255, .1); color: #fff; }
.canvas-side-rail__button--primary { color: #ff7ab3; background: rgba(226, 64, 138, .14); }

/* 侧栏 hover 文字提示（官方 .canvas-rail-tip） */
.canvas-rail-tip {
  /* 官方实测 175×54，两行：标题 + 说明 */
  position: absolute;
  z-index: 140;
  left: 80px;
  width: 175px;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(24, 25, 29, .98);
  border: 1px solid rgba(255, 255, 255, .12);
  box-shadow: 0 8px 24px rgba(0, 0, 0, .5);
  color: #ececef;
  font-size: 12px;
  line-height: 1.35;
  pointer-events: none;
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity .12s ease, transform .12s ease;
}
.canvas-rail-tip__title { display: block; font-weight: 600; }
.canvas-rail-tip__desc { display: block; margin-top: 2px; color: #8f8f96; font-size: 11px; }
.canvas-rail-tip[data-open="true"] { opacity: 1; transform: translateX(0); }

/* 展开面板（官方 canvas-library__expand → data-expanded=true） */
.canvas-side-panel[data-expanded="true"] {
  width: min(968px, calc(100vw - 36px)) !important;
}

/* help 菜单项（官方 3 项：打开快捷键面板 / 反馈问题 / 打开引导） */
.canvas-help__item {
  display: block;
  width: 100%;
  margin: 0;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #d7d9de;
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
}
.canvas-help__item:hover { background: rgba(255, 255, 255, .08); color: #fff; }
.canvas-help__panel { display: none; margin-top: 6px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, .1); }
.canvas-help__panel[data-open='true'] { display: block; }
.canvas-help__panel h3 { margin: 0 0 6px; font-size: 12px; font-weight: 600; color: #ececef; }
.canvas-help__panel dl { display: grid; grid-template-columns: auto 1fr; gap: 5px 12px; margin: 0; }
.canvas-help__panel dt { color: #ececef; font-size: 11.5px; }
.canvas-help__panel dd { margin: 0; color: #96999f; font-size: 11.5px; }

/* 画布引导弹层（帮助菜单「打开引导」） */
.canvas-guide {
  position: absolute; inset: 0; z-index: 130;
  display: grid; place-items: center;
  background: rgba(0, 0, 0, .48);
  backdrop-filter: blur(2px);
}
.canvas-guide__card {
  width: min(420px, calc(100% - 40px));
  padding: 22px;
  border-radius: 18px;
  border: 1px solid var(--mag-menu-border);
  background: var(--mag-float-solid, #1c1d21);
  box-shadow: 0 24px 64px rgba(0, 0, 0, .55);
  color: var(--mag-text);
}
.canvas-guide__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.canvas-guide__head h3 { margin: 0; font-size: 16px; color: var(--mag-title); }
.canvas-guide__close {
  width: 28px; height: 28px; border: 0; border-radius: 8px;
  background: transparent; color: var(--mag-muted); font-size: 18px; cursor: pointer;
}
.canvas-guide__close:hover { background: rgba(255, 255, 255, .08); color: var(--mag-title); }
.canvas-guide__steps { margin: 16px 0 18px; padding: 0; list-style: none; display: grid; gap: 10px; }
.canvas-guide__steps li {
  display: grid; grid-template-columns: 22px 1fr; gap: 10px;
  font-size: 13px; line-height: 1.6; color: var(--mag-text);
}
.canvas-guide__steps b {
  display: inline-grid; place-items: center; width: 22px; height: 22px;
  border-radius: 7px; background: rgba(255, 88, 174, .14); color: #ff8bc4; font-size: 11px;
}
.canvas-guide__start {
  width: 100%; height: 38px; border: 0; border-radius: 10px;
  background: linear-gradient(135deg, #ff6aa8, #e2408a);
  color: #fff; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
}

/* 左侧面板（官方 .canvas-side-panel）：68px 竖栏 + 内容区，圆角 24px 浮层 */
.canvas-side-panel {
  position: absolute !important;
  left: 12px !important;
  top: 60px !important;
  bottom: 72px !important;
  height: auto !important;
  z-index: 95;
  width: calc(68px + clamp(340px, 30vw, 420px));
  padding-left: 68px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, .08);
  border-radius: 24px;
  background: #121317;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .09);
}
.canvas-side-panel[data-expanded="true"] { width: min(968px, calc(100vw - 36px)); }
.canvas-side-panel[data-collapsed="true"] {
  width: 68px;
  padding-left: 0;
  background: transparent;
  border-color: transparent;
  box-shadow: none;
  /* 收起后高度自适应，不要留一条到底的空白 */
  bottom: auto;
}
.canvas-side-panel__content {
  min-height: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  animation: canvasPanelContentIn .22s ease .12s both;
}
@keyframes canvasPanelContentIn {
  from { opacity: 0; transform: translateX(-6px); }
  to { opacity: 1; transform: none; }
}
.canvas-side-panel__header {
  min-height: 64px;
  padding: 12px 10px 6px 18px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
}
.canvas-side-panel__header h2 {
  min-width: 0; margin: 0;
  overflow: hidden;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -.01em;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.canvas-side-panel__count {
  flex-shrink: 0;
  padding: 1px 8px;
  border-radius: 999px;
  background: #1c1c1e;
  color: #8e8e93;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.canvas-side-panel__actions { margin-left: auto; flex-shrink: 0; display: flex; gap: 2px; }
.canvas-side-panel__icon-button {
  width: 44px; height: 44px; flex: 0 0 44px;
  display: grid; place-items: center;
  border: 0; border-radius: 12px;
  background: transparent; color: #8e8e93; cursor: pointer;
  transition: color .12s ease, background-color .12s ease;
}
.canvas-side-panel__icon-button:hover { background: #1c1c1e; color: #fff; }
.canvas-side-panel__body {
  min-height: 0; flex: 1; overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #3a3a3c transparent;
  padding: 0 12px 14px 14px;
}

/* 搜索控件（官方 .canvas-search-controls） */
.canvas-search-controls {
  display: flex;
  gap: 8px;
  padding: 0 12px 8px 14px;
  flex-shrink: 0;
}
.canvas-search-controls input[type="search"] {
  flex: 1 1 auto;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, .1);
  background: rgba(255, 255, 255, .04);
  color: var(--mag-title, #ececef);
  font: inherit;
  font-size: 12.5px;
  outline: none;
}
.canvas-search-controls input[type="search"]:focus { border-color: rgba(255, 255, 255, .22); }
.canvas-search-controls select {
  flex: 0 0 auto;
  height: 32px;
  padding: 0 6px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, .1);
  background: #1c1c1e;
  color: var(--mag-title, #ececef);
  font: inherit;
  font-size: 12px;
  outline: none;
  cursor: pointer;
}

/* 节点列表（官方 .canvas-node-list） */
.canvas-node-list { display: grid; gap: 2px; align-content: start; padding: 0 8px 12px 8px; }
.canvas-node-list__count {
  margin: 0 0 6px 6px;
  font-size: 11px;
  color: var(--mag-muted, #8a8d94);
  font-variant-numeric: tabular-nums;
}
.canvas-node-list__row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--mag-text, #d7d9de);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color .12s ease;
}
.canvas-node-list__row:hover { background: rgba(255, 255, 255, .06); }
.canvas-node-list__row[aria-pressed="true"] { background: rgba(226, 64, 138, .14); }
.canvas-node-list__row > span {
  display: grid;
  gap: 1px;
  min-width: 0;
  flex: 1 1 auto;
}
.canvas-node-list__row strong {
  font-size: 12.5px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.canvas-node-list__row small {
  font-size: 10.5px;
  color: var(--mag-muted, #8a8d94);
}
.canvas-node-list__row .canvas-node-list__locate { flex-shrink: 0; opacity: .45; }
.canvas-node-list__row:hover .canvas-node-list__locate { opacity: 1; }

/* 竖栏（68px，在 padding-left 的区域内绝对定位） */
.canvas-side-rail {
  /* 官方实测：rail 相对视口 {t:54, l:12, w:56, h:313}；
     但本实现的 rail 挂在 .canvas-side-panel（t:60 l:12）里，
     所以用负偏移抵消父级：panel(12,60) + (0,-6) = (12,54) */
  /* 官方 .canvas-side-rail 是相对**视口**的绝对定位，且垂直居中：
       top: calc(50% + 24px); transform: translateY(-50%)
       @media (max-height:600px) { top:54px; transform:none }
     本实现把 rail 挂在 .canvas-side-panel 内（panel 在 l:12 t:60），
     原来用 absolute + left:-1px/top:-6px 负偏移硬凑，只在 552 这种矮视口碰巧对；
     一 emulate 到 1440x900 就垂直错位 419px（官方 t:446，本地 t:26.7）。
     改成 position:fixed 直接脱离 panel 的定位上下文，公式与官方完全一致。
     fixed 元素不会被祖先 overflow:hidden 裁剪（祖先链无 transform，不会退化成 absolute）。 */
  position: fixed;
  left: 12px;
  top: calc(50% + 24px);
  transform: translateY(-50%);
  width: 56px;
  /* 官方 .canvas-side-rail：padding:6px / radius:28px / background:#000 / z-index:100
     官方无 gap —— 间距由 __entries gap:6px 与 __divider margin:7px 0 提供，
     这里写 gap:4 会和官方差 2px 一级级累积。 */
  height: auto;
  max-height: calc(100vh - 112px);
  /* 添加菜单从按钮右侧弹出，必须允许溢出；rail 本身高度固定，不需要滚动容器 */
  overflow: visible;
  scrollbar-width: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  padding: 6px;
  box-sizing: border-box;
  border-radius: 28px;
  background: #000;
  border: 1px solid rgba(255, 255, 255, .08);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .09), 0 12px 32px rgba(0, 0, 0, .45);
}
/* 官方 offset 24123：矮视口放弃垂直居中，钉回 top:54（并缩短 max-height）。
   本地视口 552 < 600 会命中这条，所以 552 下仍是 top:54、按钮 61/120/170/220/270。 */
@media (max-height: 600px) {
  .canvas-side-rail {
    top: 54px;
    transform: none;
    max-height: calc(100vh - 66px);
  }
}
.canvas-side-rail__button {
  width: 44px; height: 44px;
  display: grid; place-items: center;
  border: 0; border-radius: 50%;
  background: transparent;
  color: #8e8e93;
  font-size: 15px;
  cursor: pointer;
  transition: color .12s ease, background-color .12s ease;
}
.canvas-side-rail__button:hover { background: #1c1c1e; color: #fff; }
.canvas-side-rail__button[aria-pressed="true"] { background: rgba(255, 255, 255, .1); color: #fff; }

/* 侧面板打开时隐藏 MiniMap（官方 :has 规则，这里用属性选择器等价实现） */
/* MiniMap 的显示/隐藏交给官方 :has(.canvas-side-panel:not([data-closing="true"])) 规则，
   这里只补 pointer-events，避免面板收起时地图还在吃点击 */
.canvas-fly-surface:has(.canvas-side-panel[data-collapsed="true"]) .react-flow__minimap.react-flow__panel {
  pointer-events: auto;
}

/* 多选时选中描边淡化（官方 .has-multi-selection） */
.canvas-fly-surface.has-multi-selection .react-flow__node.selected .mag-card:not(:hover) {
  border-color: var(--mag-card-border);
  outline-color: transparent;
  box-shadow: none;
}
/* 单选时边线保持 1.6px（官方 .has-node-selection） */
.canvas-fly-surface.has-node-selection .react-flow__edge.selected:not(:hover) .react-flow__edge-path {
  stroke-width: 1.6px;
}

/* composer chip */
.canvas-composer-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  height: 36px;
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #f4f4f5;
  font: inherit;
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color .12s ease;
}
.canvas-composer-chip:hover:not(:disabled),
.canvas-composer-chip[aria-expanded="true"] { background: rgba(82, 82, 91, .5); }
.canvas-composer-reference {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: #363636;
  color: #bcbcc3;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.canvas-composer-reference:hover:not(:disabled) { background: #424242; color: #f4f4f5; }

/* ---------------- 空画布引导卡（官方 .canvas-empty-*） ----------------
   全部数值实测自官方 live DOM + document.styleSheets（editor.css 里搜不到这些类，
   规则是运行时内联注入的）：
     content : grid 186px / 1fr / 186px，rows 2，gap 14px 32px，
               width calc(100% - 152px)，max-width 1120px
     cards   : display:contents（4 张卡直接落到网格上）
     card    : 186 x 132.2，padding 16px 16px 14px，radius 14，
               bg var(--mag-menu-bg)=#191a1d，border 1px var(--mag-card-border)=#303238
     icon    : 38x38 radius 10，底色 <tone>1f（20% 透明），图标色即 tone
     hover   : border-color + box-shadow + translateY(-2px) */
.canvas-empty-root {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 5;
  container-type: inline-size;
}
.canvas-empty-root[data-panel-open='true'] {
  left: var(--canvas-panel-offset);
  right: 0;
  width: auto;
}
.canvas-empty-root[data-ai-open='true'] { right: 312px; }
.canvas-empty-content {
  position: relative;
  display: grid;
  grid-template-columns: 186px minmax(0, 1fr) 186px;
  grid-template-rows: repeat(2, auto);
  align-items: center;
  gap: 14px 32px;
  width: calc(100% - 152px);
  max-width: 1120px;
  pointer-events: none;
}
.canvas-empty-headline { grid-area: 1 / 2 / 3; text-align: center; min-width: 0; }
.canvas-empty-headline__title {
  margin: 0; font-size: 15px; font-weight: 600; line-height: 1.5;
  color: var(--mag-text, #ececef);
}
.canvas-empty-headline__sub {
  margin: 6px 0 0; font-size: 13px; line-height: 1.5;
  color: var(--mag-muted, #8a8d94);
}
.canvas-empty-cards { display: contents; }
.canvas-empty-card {
  justify-self: center;
  width: 100%;
  max-width: 186px;
  padding: 16px 16px 14px;
  text-align: left;
  background: var(--mag-menu-bg, #191a1d);
  border: 1px solid var(--mag-card-border, #303238);
  border-radius: 14px;
  cursor: pointer;
  font-family: inherit;
  color: var(--mag-text, #ececef);
  pointer-events: auto;
  transition: border-color .15s, box-shadow .15s, transform .15s;
}
.canvas-empty-card:nth-child(1) { grid-area: 1 / 1; }
.canvas-empty-card:nth-child(2) { grid-area: 2 / 1; }
.canvas-empty-card:nth-child(3) { grid-area: 1 / 3; }
.canvas-empty-card:nth-child(4) { grid-area: 2 / 3; }
.canvas-empty-card:hover {
  border-color: var(--mag-strong-border, rgba(255, 255, 255, .25));
  box-shadow: var(--mag-float-shadow, 0 12px 32px rgba(0, 0, 0, .45));
  transform: translateY(-2px);
}
.canvas-empty-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
}
.canvas-empty-card__title {
  display: block;
  margin-top: 22px;
  font-size: 13px;
  font-weight: 600;
  color: var(--mag-text, #ececef);
}
.canvas-empty-card__desc {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: var(--mag-muted, #8a8d94);
}
/* 左右面板同时展开时，可用宽度变窄：改为 2 列，避免中间标题被挤成竖排 */
@container (max-width: 700px) {
  .canvas-empty-content {
    width: min(386px, calc(100% - 24px));
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto auto auto;
    gap: 14px;
  }
  .canvas-empty-headline { grid-area: 1 / 1 / 2 / 3; margin-bottom: 6px; }
  .canvas-empty-card:nth-child(1) { grid-area: 2 / 1; }
  .canvas-empty-card:nth-child(2) { grid-area: 3 / 1; }
  .canvas-empty-card:nth-child(3) { grid-area: 2 / 2; }
  .canvas-empty-card:nth-child(4) { grid-area: 3 / 2; }
}

/* 窄屏断点（官方同一套 grid-area 重排） */
@media (max-width: 767px) {
  .canvas-empty-root[data-panel-open='true'] { left: 0; }
  .canvas-empty-root[data-ai-open='true'] { right: 0; }
  .canvas-empty-content {
    width: min(480px, 100% - 48px);
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 14px;
  }
  .canvas-empty-headline { grid-area: 1 / 1 / auto / 3; margin-bottom: 14px; }
  .canvas-empty-card:nth-child(1) { grid-area: 2 / 1; }
  .canvas-empty-card:nth-child(2) { grid-area: 3 / 1; }
  .canvas-empty-card:nth-child(3) { grid-area: 2 / 2; }
  .canvas-empty-card:nth-child(4) { grid-area: 3 / 2; }
}

/* ---------------- 素材库（官方 .canvas-library__*） ----------------
   官方面板 968px 时实测：tabs {t:180.7 w:872.7 h:50}、thumb h:44 bg rgb(58,58,60)、
   meta h:44 fs12、refresh fs12.5 fw500、scroll flex:1、day-head sticky bg #000、
   grid 7 列各 118.094px、tile 118.1x118.1 radius 12 bg rgb(17,17,19)、
   add 胶囊 85x22.5 bg rgba(0,0,0,.62) fs11。
   这些规则在 editor.css 里搜不到（运行时内联注入）。 */
.canvas-library {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.canvas-library__tabs {
  position: relative;
  min-width: 0;
  margin: 0 12px 4px 14px;
  padding: 3px;
  display: flex;
  gap: 2px;
  border-radius: 14px;
  background: rgb(28, 28, 30);
}
.canvas-library__tab-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  border-radius: 11px;
  background: rgb(58, 58, 60);
  box-shadow: rgba(0, 0, 0, .45) 0 1px 3px;
  pointer-events: none;
  transition: transform .26s cubic-bezier(.2, .9, .25, 1);
}
.canvas-library__tab {
  position: relative;
  z-index: 1;
  min-width: 44px;
  min-height: 44px;
  padding: 0 8px;
  flex: 1 1 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 0;
  border-radius: 11px;
  background: transparent;
  color: rgb(142, 142, 147);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.canvas-library__tab:hover,
.canvas-library__tab[aria-selected="true"] { color: #fff; }
.canvas-library__meta {
  min-height: 44px;
  padding: 0 6px 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: rgb(142, 142, 147);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.canvas-library__refresh {
  min-height: 44px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: rgb(199, 199, 204);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}
.canvas-library__refresh:hover { background: rgb(28, 28, 30); color: #fff; }
.canvas-library__scroll {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  padding: 0 12px 16px 14px;
}
.canvas-library__day + .canvas-library__day { margin-top: 10px; }
.canvas-library__day-head {
  position: sticky;
  top: 0;
  z-index: 2;
  margin: 0 0 6px;
  padding: 8px 0 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #000;
  color: rgb(142, 142, 147);
  font-size: 12px;
  font-weight: 500;
}
.canvas-library__day-head::after {
  content: "";
  height: 1px;
  flex: 1 1 0%;
  background: rgba(255, 255, 255, .08);
}
.canvas-library__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 6px;
}
.canvas-library__tile {
  position: relative;
  min-width: 0;
  aspect-ratio: 1 / 1;
  padding: 0;
  display: block;
  overflow: hidden;
  border: 0;
  border-radius: 12px;
  background: rgb(17, 17, 19);
  cursor: pointer;
  transition: scale .26s cubic-bezier(.2, .9, .25, 1), box-shadow .2s ease;
}
.canvas-library__tile::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: rgba(255, 255, 255, .06) 0 0 0 1px inset;
  pointer-events: none;
}
.canvas-library__tile:hover {
  z-index: 1;
  scale: 1.035;
  box-shadow: rgba(0, 0, 0, .5) 0 10px 22px;
}
.canvas-library__tile:hover::after { box-shadow: rgba(255, 255, 255, .2) 0 0 0 1px inset; }
.canvas-library__tile .canvas-media-preview { display: block; height: 100%; }
.canvas-library__tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.canvas-library__add {
  position: absolute;
  left: 6px;
  bottom: 6px;
  padding: 3px 8px 3px 6px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border-radius: 999px;
  background: rgba(0, 0, 0, .62);
  backdrop-filter: blur(8px);
  color: #fff;
  font-size: 11px;
  font-weight: 500;
  opacity: 0;
  translate: 0 4px;
  pointer-events: none;
  transition: opacity .15s ease, translate .15s ease;
}
.canvas-library__tile:hover .canvas-library__add,
.canvas-library__tile:focus-visible .canvas-library__add { opacity: 1; translate: 0; }

/* ===== 画布右键菜单 =====
   视觉沿用左侧「+」那套 .canvas-add-menu（同一个 12px 圆角、同一套配色），
   区别只有三点：fixed 定位跟鼠标、宽度略有变化、多了分组标题 / 分隔线 / 快捷键提示。 */
.canvas-ctx-menu {
  position: fixed;
  z-index: 500;
  display: grid;
  gap: 2px;
  min-width: 186px;
  max-width: 220px;
  box-sizing: border-box;
  padding: 6px;
  border-radius: 12px;
  background: rgba(24, 25, 29, .98);
  border: 1px solid rgba(255, 255, 255, .12);
  box-shadow: 0 16px 44px rgba(0, 0, 0, .6);
  backdrop-filter: blur(8px);
}
.canvas-ctx-menu__group-label {
  padding: 4px 10px 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: .02em;
  color: rgba(215, 217, 222, .55);
}
.canvas-ctx-menu__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 34px;
  min-height: 34px;
  padding: 0 10px;
  box-sizing: border-box;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #d7d9de;
  font: inherit;
  font-size: 13px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color .12s ease, color .12s ease;
}
.canvas-ctx-menu__item:hover { background: rgba(255, 255, 255, .1); color: #fff; }
.canvas-ctx-menu__item--danger { color: #ff8f8f; }
.canvas-ctx-menu__item--danger:hover { background: rgba(224, 90, 90, .18); color: #ffb3b3; }
.canvas-ctx-menu__glyph {
  width: 16px;
  flex-shrink: 0;
  text-align: center;
  color: #ff7ab3;
  font-size: 13px;
}
.canvas-ctx-menu__item--danger .canvas-ctx-menu__glyph { color: #ff8f8f; }
/* 快捷键提示靠右、比正文淡一档，不抢主信息 */
.canvas-ctx-menu__hint {
  margin-left: auto;
  padding-left: 12px;
  color: rgba(215, 217, 222, .38);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.canvas-ctx-menu__sep {
  display: block;
  height: 1px;
  margin: 4px 8px;
  background: rgba(255, 255, 255, .1);
}
`;
