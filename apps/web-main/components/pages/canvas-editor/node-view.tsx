/**
 * 画布节点视图（从 CanvasEditor.tsx 抽出）
 *
 * 这里只有「一个节点长什么样」：节点卡片、端口图标、类型映射、以及
 * 业务节点数组 <-> React Flow 节点/边数组的转换。它不碰画布状态、
 * 不发请求、不做布局 —— 那些留在 CanvasEditor.tsx 的主组件里。
 *
 * 拆出来的实际收益：主组件从 2084 行降到约 1600 行，节点的渲染逻辑
 * 与「画布怎么运转」分开，改节点样式时不必在 4000 行里滚动。
 */
import { MediaThumb } from '@/components/pages/MediaThumb';
import React from 'react';
import { Handle, Position, MarkerType } from '@xyflow/react';
import type { Node, Edge, NodeProps } from '@xyflow/react';
import {
  CanvasNode,
  CanvasEdge,
  metaOf,
  NodeUpdateContext,
  NodeScaleContext,
  NodeActionContext,
  NodeModelsContext,
  NodeData,
  DEFAULT_MODEL_BY_KIND,
  MODEL_OPTIONS_BY_KIND,
} from './types';
import { CanvasModelPicker } from './model-picker';

/* ---------- 附近悬浮：鼠标靠近节点就显现端口 ----------
   用户反馈「必须先把鼠标压到节点上端口才出来」，想要的是「鼠标到附近就行」。
   这里用一个模块级的 pointermove 监听（只装一次，不是每个节点一个），
   按指针到节点外框的距离判断，命中 58px 内就给该节点打 data-near，样式层据此显现端口。
   比给节点外面铺透明热区的做法安全：热区会把相邻节点的端口和画布点击一起吞掉。 */
const NEAR_PX = 58;
let nearHoverInstalled = false;
function installNearHover() {
  if (nearHoverInstalled || typeof window === 'undefined') return;
  nearHoverInstalled = true;
  let lastRun = 0;
  window.addEventListener('pointermove', (event: PointerEvent) => {
    const now = Date.now();
    if (now - lastRun < 50) return;
    lastRun = now;
    const x = event.clientX;
    const y = event.clientY;
    document.querySelectorAll<HTMLElement>('.react-flow__node').forEach((node) => {
      const r = node.getBoundingClientRect();
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      if (Math.hypot(dx, dy) <= NEAR_PX) node.setAttribute('data-near', '1');
      else node.removeAttribute('data-near');
    });
  }, { passive: true });
}

export function CanvasNodeView({ data, selected, id }: NodeProps) {  const d = (data || {}) as unknown as NodeData;
  // 官方是「点击节点 → 选中 → 下方出现 generator-composer」，不是双击
  const [expandedManual, setExpandedManual] = React.useState(false);
  const expanded = Boolean(selected) || expandedManual;
  const [hovered, setHovered] = React.useState(false);
  const [cardExpanded, setCardExpanded] = React.useState(false);
  const defaultModel = DEFAULT_MODEL_BY_KIND[d.kind] || DEFAULT_MODEL_BY_KIND.image;
  /* 模型选项：优先用 CanvasEditor 注入的真实目录（按节点类型过滤），
     目录还没回来时才退回写死的默认项。 */
  const catalog = React.useContext(NodeModelsContext);
  const nodeKind = /audio/.test(String(d.kind)) ? 'audio' : /video/.test(String(d.kind)) ? 'video' : 'image';
  const pickerOptions = React.useMemo(() => {
    const fromCatalog = catalog
      .filter((m) => m.kind === nodeKind)
      .map((m) => ({ id: m.id, name: String(m.name || m.id).replace(/\s*[（(]\s*[a-z0-9][a-z0-9._-]{1,40}\s*[)）]\s*$/i, ''), price: m.price }));
    if (fromCatalog.length) return fromCatalog;
    return (MODEL_OPTIONS_BY_KIND[d.kind] || MODEL_OPTIONS_BY_KIND.image).map((name) => ({ id: name, name }));
  }, [catalog, nodeKind, d.kind]);
  const [model, setModel] = React.useState(String(d.model || defaultModel));
  const [ratio, setRatio] = React.useState(String(d.ratio || '16:9'));
  const [duration, setDuration] = React.useState(String(d.duration || '15'));
  const [prompt, setPrompt] = React.useState(String(d.prompt || d.text || ''));
  const _scale = React.useContext(NodeScaleContext);
  const update = React.useContext(NodeUpdateContext);
  const onNodeAction = React.useContext(NodeActionContext);

  // 端点附近悬浮：鼠标靠近节点（不用先点选、也不用压在端口上）就让端口显现
  React.useEffect(() => { installNearHover(); }, []);

  const push = (patch: Record<string, unknown>) => {
    update?.(String(id), patch);
  };
  const commitPrompt = () => {
    push({ prompt, text: prompt });
  };
  /** 带着「当前输入框里的最新提示词」去运行：避开 onChange 尚未渲染到父级时的竞态。 */
  const runWithPrompt = (action: 'run' | 'runTo') => {
    const patch = { prompt, text: prompt };
    push(patch);
    onNodeAction?.(action, String(id), patch);
  };
  const m = metaOf(d.kind);
  const src = d.url || '';
  const isVideo = /\.(mp4|webm|mov|mkv)(\?|\s|$)/i.test(src) || d.kind === 'video' || d.kind === 'videoGen';
  const isAudio = /\.(mp3|wav|m4a|ogg|aac|flac)(\?|\s|$)/i.test(src) || d.kind === 'audio';
  const w = d.w ?? 294;
  /* 媒体卡片自身的实际高度：节点整体高度扣掉底部 35px 的留白，最多 165。
     端口的纵向位置、输出口的垂直居中都必须按「卡片」算，
     不能按节点根算 —— 节点根还包含下方展开的对话框，会把它们推到对话框里被盖住。 */
  /* 用 || 不是 ??：d.h 落地是 0 时 0 ?? 200 取到 0，减 35 变 -35，高度失效，图片会顶破卡片 */
  const cardH = Math.max(80, Math.min(((d.h || 200) - 35), 165));
  const hasPorts = m.ports.length > 0;

  return (
    <div
      data-canvas-node-card="1"
      data-node-kind={d.kind}
      className="wp-node-root"
      /* hover 的判定放在节点根上，而不是只放在卡片上：
         输入端口在卡片外侧 left:-24、输出口在 right 外侧，
         鼠标先去到端口位置时如果还没「进卡片」，端口就是 pointer-events:none，连不上。
         放根节点上 → 靠近整个节点（含端口外延）就显现，可以直接拖线，不用先点选。 */
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ position: 'relative', width: w }}
    >
      {/* ---------- 官方节点悬浮工具条（选中才出现） ----------
          交接书 §11-1 记为「探测时没找到」：实测它不在 portal 里，就在 .react-flow__renderer 里，
          而且绑定的是「选中」不是 hover。官方 6 个按钮：
          运行 / 运行到此(Ctrl+Enter) / 编辑设置 ‖ 聚焦 / 复制副本(⌘D) / 删除(Delete)。
          ⚠️ 没有用 React Flow 的 <NodeToolbar>：实测它在受控 nodes + 自定义节点下不渲染
          （.react-flow__node-toolbar 数量恒为 0、renderer 里只有 pane），
          这里改成节点内绝对定位层 —— 祖先链 overflow 全是 visible，向上溢出安全。 */}
      {selected ? (
        <div
          className="canvas-node-toolbar"
          data-canvas-node-toolbar="1"
          style={{
            position: 'absolute', left: '50%', bottom: '100%',
            transform: 'translate(-50%, -30px)',
          }}
        >
          <button type="button" aria-label="运行" title="运行" data-canvas-node-act="run"
            onClick={(e) => { e.stopPropagation(); runWithPrompt('run'); }}>▶</button>
          <button type="button" aria-label="运行到此" title="运行到此 (Ctrl+Enter)" data-canvas-node-act="runTo"
            onClick={(e) => { e.stopPropagation(); runWithPrompt('runTo'); }}>⏩</button>
          <button type="button" aria-label="编辑设置" title="编辑设置" data-canvas-node-act="settings"
            onClick={(e) => { e.stopPropagation(); onNodeAction?.('settings', String(id)); }}>✏</button>
          <span className="canvas-node-toolbar__divider" aria-hidden="true" />
          <button type="button" aria-label="聚焦" title="聚焦" data-canvas-node-act="focus"
            onClick={(e) => { e.stopPropagation(); onNodeAction?.('focus', String(id)); }}>⤢</button>
          <button type="button" aria-label="复制副本" title="复制副本 (⌘D)" data-canvas-node-act="duplicate"
            onClick={(e) => { e.stopPropagation(); onNodeAction?.('duplicate', String(id)); }}>⧉</button>
          <button type="button" aria-label="删除" title="删除 (Delete)" data-canvas-node-act="delete"
            onClick={(e) => { e.stopPropagation(); onNodeAction?.('delete', String(id)); }}>✕</button>
        </div>
      ) : null}

      {/* ---------- 标题栏：在卡片**外面**上方（对齐线上 top:-22px） ---------- */}
      <div
        style={{
          position: 'absolute', top: -22, left: 0, right: 0, height: 16,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
          padding: '0 6px', fontSize: 12.5, fontWeight: 500, color: 'rgba(236, 236, 239, .74)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span aria-hidden="true" style={{ flexShrink: 0, color: m.color }}>{m.glyph}</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${m.label}节点`}>
            {m.label}节点
          </span>
        </div>
        {hovered ? (
          <span data-node-size={String(d.kind)} style={{ flexShrink: 0, fontSize: 11, opacity: 0.45, fontVariantNumeric: 'tabular-nums' }}>
            {w} × {d.h ?? 200}
          </span>
        ) : null}
      </div>

      {/* ---------- 卡片本体（官方 .mag-card generator-media-card，只包媒体区） ---------- */}
      <div
        className={`mag-card generator-media-card${selected ? ' selected' : ''}`}
        data-node-kind={d.kind}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setExpandedManual((v) => !v);
        }}
        style={{
          position: 'relative',
          width: w,
          /* 官方 cardRect h:165（媒体区），节点整体 h:200 */
          height: cardH,
          borderRadius: 8,
          overflow: 'hidden',
          display: 'block',
        }}
      >
        {/* 媒体区 / 空态 */}
        <div
          style={{
            /* 和外框同高 + 裁剪：图片/视频都不能顶出卡片边界 */
              height: Math.min((d.h ?? 200) - 35, 165),
              overflow: 'hidden',
            display: 'grid', placeItems: 'center',
            color: 'var(--mag-muted, #7b8794)', fontSize: 12,
            background: src ? '#0b0e12' : 'transparent',
          }}
        >
          {src ? (
            isAudio ? (
              <audio src={src} data-node-media="audio" controls style={{ width: '100%', display: 'block' }} />
            ) : isVideo ? (
              <video src={src} data-node-media="video" controls style={{ width: '100%', maxHeight: 200, display: 'block', background: '#000' }} />
            ) : (
              <span data-node-media="image" style={{ display: 'block', width: '100%', height: '100%', maxHeight: '100%', overflow: 'hidden' }}>
                <MediaThumb src={src} alt="" objectFit="contain" maxHeight="100%" hoverPlay={false} style={{ width: '100%', height: '100%' }} />
              </span>
            )
          ) : d.status === 'pending' || d.status === 'failed' ? (
            /* 没有 src 时分三种画法。原来只有「拖放素材」一种，
               「正在生成」「生成失败」都长得一样，用户以为图生成出来是黑的。 */
            <div data-node-status={d.status} style={{ display: 'grid', placeItems: 'center', gap: 8, padding: 14, textAlign: 'center' }}>
              {d.status === 'pending' ? (
                <>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 22, height: 22, borderRadius: '50%',
                      border: '2px solid rgba(255,255,255,.16)',
                      borderTopColor: '#ff58ae',
                      animation: 'canvasNodeSpin .8s linear infinite',
                    }}
                  />
                  <style>{'@keyframes canvasNodeSpin{to{transform:rotate(360deg)}}'}</style>
                  <span style={{ fontSize: 12, color: 'rgba(236,236,239,.72)' }}>正在生成…</span>
                </>
              ) : (
                <>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff8787" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v5" />
                    <path d="M12 16h.01" />
                  </svg>
                  <span style={{ fontSize: 12, color: '#ff8787' }}>生成失败</span>
                  <span style={{ fontSize: 10.5, color: 'rgba(236,236,239,.3)' }}>可以删掉这个节点重试</span>
                </>
              )}
            </div>
          ) : (
            <div style={{ display: 'grid', placeItems: 'center', gap: 6, padding: 14, textAlign: 'center' }} data-node-empty="1">
              <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ opacity: .5 }}>
                <rect width={18} height={18} x={3} y={3} rx={2} />
                <circle cx={9} cy={9} r={2} />
                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
              </svg>
              <span style={{ fontSize: 12, color: 'var(--mag-muted, #7b8794)' }}>拖放素材</span>
              <span style={{ fontSize: 10.5, color: 'rgba(236, 236, 239, .3)' }}>或从左侧工具条插入</span>
            </div>
          )}
        </div>

        {/* 提示词统一由下方 composer 的 textarea 承载，卡片里不再重复渲染 */}
      </div>

      {/* ---------- 生成对话框（官方 .generator-composer，选中时出现在卡下方） ---------- */}
      {expanded ? (
        <div
          className={`mag-card generator-composer fly-composer-card${cardExpanded ? ' fly-composer-card--expanded' : ''} nodrag`}
          data-node-editor="1"
          data-generator-composer="true"
          style={{ marginTop: 14, borderRadius: 16, padding: '8px 9px', display: 'grid', gap: 6 }}
        >
          {/* header：字数 + 复制 + 展开/收起 */}
          <div className="canvas-composer-header">
            <div className="canvas-composer-header__start" />
            <div className="canvas-composer-header__end">
              <span
                data-node-charcount="1"
                aria-label={`${prompt.length}/5000 字`}
                title={`${prompt.length}/5000 字`}
                style={{ fontSize: 11, color: prompt.length >= 5000 ? '#f87171' : '#8a8d94', fontVariantNumeric: 'tabular-nums' }}
              >
                {prompt.length}/5000
              </span>
              <button
                type="button" className="nodrag canvas-composer-expand"
                title="复制提示词" aria-label="复制提示词" data-node-copy="1"
                disabled={prompt.length === 0}
                onClick={(e) => { e.stopPropagation(); void navigator.clipboard?.writeText(prompt).catch(() => {}); }}
              >
                <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width={14} height={14} x={8} y={8} rx={2} ry={2} />
                  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                </svg>
              </button>
              <button
                type="button" className="nodrag canvas-composer-expand"
                title={cardExpanded ? '收起提示词' : '展开提示词'}
                aria-label={cardExpanded ? '收起提示词' : '展开提示词'}
                aria-pressed={cardExpanded} data-node-expand="1"
                onClick={(e) => { e.stopPropagation(); setCardExpanded((v) => !v); }}
              >
                {cardExpanded ? (
                  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" />
                  </svg>
                ) : (
                  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* 参考素材横条（有挂载素材时显示） */}
          {(() => {
            const refs = d.refs || [];
            if (refs.length === 0) return null;
            return (
              <div className="canvas-reference-strip nodrag nowheel" data-canvas-ref-strip="1">
                {refs.map((ref, i) => {
                  const isVid = /video|mp4|webm|mov/i.test(`${ref.kind || ''} ${ref.url || ''}`);
                  return (
                    <div key={`${ref.url || i}`} className="canvas-reference-thumb" title={`素材 ${i + 1} · ${ref.name || ''}`}>
                      {isVid ? (
                        <video src={ref.url} muted preload="metadata" />
                      ) : (
                        <MediaThumb src={ref.url} alt={ref.name || `素材 ${i + 1}`} hoverPlay={false} />
                      )}
                      <span className="canvas-reference-number" aria-hidden="true">{i + 1}</span>
                      <button
                        type="button" className="canvas-reference-remove"
                        aria-label={`移除素材 ${i + 1}`} data-canvas-ref-remove={i}
                        onClick={(e) => { e.stopPropagation(); push({ refs: refs.filter((_, k) => k !== i) }); }}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* 输入上限徽章 */}
          {hasPorts ? (
            <div className="canvas-input-limits" data-canvas-input-limits="1">
              {m.ports.filter((port) => port.max != null).map((port) => {
                const used = Number(d.portCounts?.[port.name] ?? 0);
                const full = used >= Number(port.max);
                return (
                  <span key={port.name} className={`canvas-input-limit${full ? ' canvas-input-limit--full' : ''}`}>
                    <PortIcon name={port.name} />
                    <span>{port.name}</span>
                    <b>{used}/{port.max}</b>
                  </span>
                );
              })}
            </div>
          ) : null}

          {/* 模型选择器 */}
          <CanvasModelPicker
            value={model}
            options={pickerOptions}
            onChange={(id) => { setModel(id); push({ model: id }); }}
          />

          {/* 提示词编辑器（官方 .canvas-prompt-editor > .canvas-rich-prompt）
              官方是 contenteditable，本地保持受控 textarea（contenteditable 在 React 受控下
              光标会跳位），但几何与排版逐值对齐官方：
              min-height 96 / max-height 196 / padding 4px 2px 2px / fs14 / fw500 / lh1.75。
              原来 rows=2 + fs11 只有 33px 高，正是 composer 比官方矮 33px 的原因。 */}
          <div
            data-node-prompt-wrap="1" className="nodrag nopan nowheel canvas-prompt-editor"
            style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}
          >
            <textarea
              className="canvas-rich-prompt"
              value={prompt}
              onChange={(e) => {
                const v = e.target.value.slice(0, 5000);
                setPrompt(v);
                // 输入即写回节点数据：用户打完字直接点「运行」/顶部「运行全图」也不会丢提示词。
                push({ prompt: v, text: v });
              }}
              onBlur={commitPrompt}
              placeholder="描述你想要生成的内容，按 @ 引用素材"
              data-node-prompt="1"
              aria-label="提示词"
              style={cardExpanded
                ? { flex: 1, minHeight: 0, maxHeight: 'none', padding: '12px 14px', fontSize: 15, lineHeight: 1.65 }
                : undefined}
            />
          </div>

          {/* footer：画幅 · 时长 · 预估 + 字数 + 运行 */}
          <div className="generator-composer__footer">
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, opacity: 0.85 }}>
              <select
                value={ratio} onChange={(e) => { setRatio(e.target.value); push({ ratio: e.target.value }); }}
                data-node-ratio="1" aria-label="画幅" className="nodrag nopan"
                style={{ height: 24, borderRadius: 6, fontSize: 10, border: '1px solid rgba(255,255,255,.12)', background: 'transparent', color: 'inherit' }}
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
                <option value="4:3">4:3</option>
              </select>
              <span style={{ opacity: 0.4 }}>·</span>
              <select
                value={duration} onChange={(e) => { setDuration(e.target.value); push({ duration: e.target.value }); }}
                data-node-duration="1" aria-label="时长" className="nodrag nopan"
                style={{ height: 24, borderRadius: 6, fontSize: 10, border: '1px solid rgba(255,255,255,.12)', background: 'transparent', color: 'inherit' }}
              >
                <option value="5">5s</option>
                <option value="10">10s</option>
                <option value="15">15s</option>
              </select>
              <span style={{ opacity: 0.4 }}>·</span>
              <span data-node-cost="1" style={{ fontVariantNumeric: 'tabular-nums' }}>预估 {ratio === '16:9' && duration === '15' ? 19 : 12}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 9.5, opacity: 0.45, fontVariantNumeric: 'tabular-nums' }}>{prompt.length}/5000 字</span>
              <button
                type="button" data-node-run="1" aria-label="运行" className="nodrag nopan"
                /* 官方 .canvas-composer-run__button：32x32 / radius 10 / 白底 #18181b 图标。
                   本地原为 28x28 / radius 8 / 粉色渐变。 */
                style={{ width: 32, height: 32, borderRadius: 10, display: 'grid', placeItems: 'center', border: 0, background: '#ffffff', color: '#18181b', cursor: 'pointer', fontSize: 13 }}
                onClick={(e) => { e.stopPropagation(); push({ text: prompt, prompt }); runWithPrompt('run'); }}
              >
                ↑
              </button>
            </div>
          </div>
        </div>
      ) : null}

        {/* ---------- 输入端口区（对齐官方 .generator-input-ports） ----------
            官方结构：容器 0×0 绝对定位，每行一个 row，Handle 20×20 放在
            left:-24px，pill 作为 Handle 的**子元素**，里面是 12px 图标 + name + count。 */}
        {hasPorts && (
          <div
            className="generator-input-ports"
            data-node-ports="1"
            data-revealed={expanded || hovered ? '' : undefined}
            style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0 }}
          >
            {/* 官方做法：一个槽按上限拆成 N 个 Handle（第一个带 aria/pill，其余匿名），
                这样 React Flow 允许同一槽接多条连线。实测官方 videoGen = 1+9+3+3 = 16 输入 + 1 输出。 */}
            {m.ports.map((port, i) => {
              const portKey = port.name;
              const used = Number(d.portCounts?.[portKey] ?? 0);
              const slots = Math.max(1, Number(port.max ?? 1));
              /* 端口纵向均分卡片高度：原来写死 20 + i*74.67，4 个端口会排到 244px，
                 而卡片只有 165 高 —— 后两个端口直接落到下方对话框区域里被盖住。 */
              const gap = m.ports.length > 1 ? (cardH - 40) / (m.ports.length - 1) : 0;
              const topBase = Math.round(20 + i * gap);
              return (
                <div
                  key={port.name}
                  className="generator-input-row"
                  data-port-row={port.name}
                  style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0 }}
                >
                  {Array.from({ length: slots }).map((_, k) => (
                    <Handle
                      key={k}
                      id={`in-${i}-${k}`}
                      type="target"
                      position={Position.Left}
                      className={`nodrag nopan generator-input-port${k === 0 ? ' generator-input-port--primary' : ''}`}
                      data-port-index={i}
                      aria-label={k === 0 ? (port.max != null ? `${port.name} ${used}/${port.max}` : port.name) : undefined}
                      title={k === 0 && port.name === '图片' ? '添加参考素材' : undefined}
                      data-labels={k === 0 && (expanded || hovered) ? '' : undefined}
                      style={{ width: 20, height: 20, left: -24, top: topBase, marginTop: k * 0 }}
                    >
                      {k === 0 ? (
                        <>
                          <span className="generator-input-port__pill" aria-hidden="true">
                            <PortIcon name={port.name} />
                            <span className="generator-input-port__name" data-port-name={port.name}>{port.name}</span>
                            {port.max != null ? (
                              <span className="generator-input-port__count" data-port-count={port.name}>{used}/{port.max}</span>
                            ) : null}
                          </span>
                          <svg className="generator-input-port__ring" viewBox="0 0 20 20" aria-hidden="true">
                            <circle cx="10" cy="10" r="9" />
                          </svg>
                        </>
                      ) : null}
                    </Handle>
                  ))}
                </div>
              );
            })}
          </div>
        )}

      {/* 右侧输出口：命中区保留 28px，视觉上收成小圆点，垂直方向对齐「卡片中心」
          （不是节点根中心——根还包含下方对话框，按根算会被对话框盖住）。 */}
      <Handle
        id="out-0"
        type="source"
        position={Position.Right}
        className="nodrag nopan canvas-out-port"
        style={{ right: -6, top: Math.round(cardH / 2), width: 10, height: 10, background: 'transparent', border: '0' }}
      />
    </div>
  );
}

/** 端口图标（12px，对齐官方 pill 里的 lucide 图标） */
function PortIcon({ name }: { name: string }) {
  const common = { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (name === '提示词') {
    return <svg {...common}><path d="M4 6h16M4 12h16M4 18h10" /></svg>;
  }
  if (name === '图片') {
    return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></svg>;
  }
  if (name === '视频') {
    return <svg {...common}><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" /><rect x="2" y="6" width="14" height="12" rx="2" /></svg>;
  }
  if (name === '音频') {
    return <svg {...common}><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>;
  }
  return <svg {...common}><circle cx="12" cy="12" r="9" /></svg>;
}

/* 按 kind 注册多种 node type —— 官方 DOM 是 react-flow__node-videoGen /
   react-flow__node-videoUpscale / react-flow__node-text …，而不是统一的 canvasNode。 */
export const nodeTypes = {
  videoGen: CanvasNodeView,
  videoUpscale: CanvasNodeView,
  videoDepth: CanvasNodeView,
  imageGen: CanvasNodeView,
  image: CanvasNodeView,        // addNode('image') 用的是 image 这个 kind
  text: CanvasNodeView,
  prompt: CanvasNodeView,
  audio: CanvasNodeView,
  video: CanvasNodeView,
  model: CanvasNodeView,
  upload: CanvasNodeView,
  output: CanvasNodeView,
  frame: CanvasNodeView,
  sticky: CanvasNodeView,
  canvasNode: CanvasNodeView,   // 兜底
};

const _miniAdd: React.CSSProperties = {
  width: 26, height: 26, borderRadius: 7, display: 'grid', placeItems: 'center',
  border: '1px solid rgba(255,255,255,.12)', background: 'rgba(27,34,44,.92)',
  color: 'inherit', cursor: 'pointer', fontSize: 12,
};

export const iconBtn: React.CSSProperties = {
  width: 32, height: 32, display: 'inline-grid', placeItems: 'center',
  borderRadius: 8, border: '1px solid transparent', background: 'transparent',
  color: 'inherit', cursor: 'pointer', fontSize: 13, lineHeight: 1,
};

function _IconBtn({
  label, active, accent, onClick, children,
}: {
  label: string; active?: boolean; accent?: boolean; onClick?: () => void; children: React.ReactNode;
}) {
  return (
    <button
      type="button" aria-label={label} title={label} aria-pressed={active} onClick={onClick} data-canvas-tool={label}
      style={{
        ...iconBtn,
        border: accent && active ? '1px solid rgba(226,64,138,.55)' : '1px solid transparent',
        background: active ? (accent ? 'rgba(226,64,138,.16)' : 'rgba(255,255,255,.08)') : 'transparent',
        color: accent && active ? '#ff7ab3' : 'inherit',
      }}
    >
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- 转换器（模块级，避免 TDZ） */
export function toRFNodes(list: CanvasNode[]): Node[] {
  return (list || []).map((n, i) => {
    const kind = String(n.type || 'image');
    return {
      id: String(n.id || `n${i}`),
      type: 'canvasNode',
      position: { x: n.x ?? 120 + (i % 3) * 280, y: n.y ?? 120 + Math.floor(i / 3) * 220 },
      data: {
        kind: kind === 'video' ? 'videoGen' : kind,
        text: n.text,
        prompt: n.prompt,
        url: n.resultUrl || n.url,
        resultUrl: n.resultUrl,
        refs: n.refs,
        w: n.w ?? 220,
        h: n.h,
        model: n.model,
        ratio: n.ratio,
        duration: n.duration,
        quality: n.quality,
      } as unknown as Record<string, unknown>,
    };
  });
}

export function toRFEdges(list: CanvasEdge[]): Edge[] {
  return (list || []).map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle || 'out-0',
    // 入端 handle 的实际 id 是 in-${index}-${slot}（见上面的 Handle 定义），
    // 写成 'in-0' 会让 React Flow 找不到目标 handle，整条边被静默丢弃。
    targetHandle: e.targetHandle || 'in-0-0',
    /* 渐变流光边：由 gradient-edge.tsx 渲染（每条边按自己的起止坐标生成渐变，
       从上游粉渐变到下游青蓝，并叠一条流动高光）。curvature 在那个组件里给 0.3。 */
    type: 'gradient',
    /* 不再用 React Flow 自带的 animated（它会把 dasharray 写死成 5 并加自己的 keyframes），
       流动效果统一由 gradient-edge / style.ts 控制。颜色也交给渐变，这里只留线宽。 */
    animated: false,
    markerEnd: { type: MarkerType.ArrowClosed, width: 15, height: 15, color: '#39d5ff' },
    style: { strokeWidth: 2 },
  }));
}

