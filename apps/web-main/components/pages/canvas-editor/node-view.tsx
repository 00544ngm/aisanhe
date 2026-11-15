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
import React from 'react';
import { Handle, Position, MarkerType } from '@xyflow/react';
import { wireCfg, wireDragging, wirePointer } from './wire-state';
import { useReactFlow } from '@xyflow/react';
import type { Node, Edge, NodeProps } from '@xyflow/react';
import {
  CanvasNode,
  CanvasEdge,
  metaOf,
  NodeUpdateContext,
  NodeScaleContext,
  NodeActionContext,
  NodeData,
  DEFAULT_MODEL_BY_KIND,
  MODEL_OPTIONS_BY_KIND,
} from './types';

export function CanvasNodeView({ data, selected, id }: NodeProps) {
  const d = (data || {}) as unknown as NodeData;
  // 官方是「点击节点 → 选中 → 下方出现 generator-composer」，不是双击
  const [expandedManual, setExpandedManual] = React.useState(false);
  const expanded = Boolean(selected) || expandedManual;
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const [cardExpanded, setCardExpanded] = React.useState(false);
  const defaultModel = DEFAULT_MODEL_BY_KIND[d.kind] || DEFAULT_MODEL_BY_KIND.image;
  const modelOptions = MODEL_OPTIONS_BY_KIND[d.kind] || MODEL_OPTIONS_BY_KIND.image;
  const [model, setModel] = React.useState(String(d.model || defaultModel));
  const [ratio, setRatio] = React.useState(String(d.ratio || '16:9'));
  const [duration, setDuration] = React.useState(String(d.duration || '15'));
  const [prompt, setPrompt] = React.useState(String(d.prompt || d.text || ''));
  const _scale = React.useContext(NodeScaleContext);
  const update = React.useContext(NodeUpdateContext);
  const onNodeAction = React.useContext(NodeActionContext);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const dotRef = React.useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow();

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
  const hasPorts = m.ports.length > 0;

  /**
   * 端口动态跟随（取自《节点连接口效果调节台》）：
   *   鼠标靠近节点左侧 → 输入口淡入并纵向吸向指针
   *   鼠标靠近右侧     → 输出口发光并缓动追着指针跑
   * 用 rAF 直接改 DOM，避免每帧 setState 触发整棵树重渲染。
   */
  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let raf = 0;
    let op = 0;
    const out = { x: 0, y: 0, act: 0 };
    let rows: HTMLElement[] = [];
    let handle: HTMLElement | null = null;
    const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

    // 元素在首帧后才稳定，下一帧再取一次
    let atRest = false;

    /** 静止态：端口钉在节点右侧中线，是个细边「+」圈；跟随圆点隐藏 */
    const applyRest = () => {
      if (!handle) return;
      handle.style.width = '18px';
      handle.style.height = '18px';
      handle.style.borderRadius = '999px';
      handle.style.background = 'rgba(12,15,18,.55)';
      handle.style.border = `1.5px solid ${wireCfg.acc}`;
      handle.style.opacity = '0.9';
      handle.style.boxShadow = `0 0 6px ${wireCfg.acc}`;
      handle.style.top = '50%';
      handle.style.transform = 'translate(0, -50%)';
      handle.dataset.active = '0';
      if (dotRef.current) {
        dotRef.current.style.opacity = '0';
        dotRef.current.style.boxShadow = 'none';
        dotRef.current.style.transform = 'translate(-50%, -50%)';
      }
    };

    const collect = () => {
      rows = Array.from(el.querySelectorAll<HTMLElement>('[data-port-row]'));
      handle = el.querySelector<HTMLElement>('.react-flow__handle-right');
      applyRest();
    };
    const rafCollect = requestAnimationFrame(collect);

    const tick = () => {
      const r = el.getBoundingClientRect();
      const W = r.width;
      const H = r.height;
      const mx = wirePointer.cx - r.left;
      const my = wirePointer.cy - r.top;
      const near = mx > -wireCfg.lz - 60 && mx < W + wireCfg.rz + 60 && my > -100 && my < H + 100;
      const inL = mx > -wireCfg.lz && mx < 6 && my > -50 && my < H + 50;
      const inR = mx > W - 6 && mx < W + wireCfg.rz && my > -50 && my < H + 50;

      if (near || op > 0.01 || out.act > 0.01) {
        atRest = false;
        op += ((inL ? 1 : 0) - op) * (inL ? wireCfg.fade : wireCfg.fade * 0.55);
        for (let i = 0; i < rows.length; i += 1) {
          const row = rows[i];
          const baseTop = 20 + i * 74.67;
          const off = inL ? clamp((my - baseTop) * wireCfg.mag, -26, 26) : 0;
          // 显隐完全由「鼠标靠近左侧」驱动：不碰节点也会出现，离开才淡出
          row.style.opacity = String(op);
          row.style.transform = `translate(0, ${off}px)`;
          row.style.pointerEvents = op > 0.2 ? 'auto' : 'none';
        }

        if (dotRef.current) {
          const dot = dotRef.current;
          out.act += ((inR ? 1 : 0) - out.act) * 0.2;
          out.x += ((inR ? mx - (W + 4) : 0) - out.x) * wireCfg.follow;
          out.y += ((inR ? my - H / 2 : 0) - out.y) * wireCfg.follow;
          const act = Math.max(0, Math.min(1, out.act));
          // 靠近就让圆点跟着鼠标走（还没按下去也跟）
          const showDot = act;
          dot.style.opacity = String(showDot);
          dot.style.transform = `translate(calc(-50% + ${out.x.toFixed(1)}px), calc(-50% + ${out.y.toFixed(1)}px))`;
          dot.style.boxShadow = showDot > 0.05
            ? `0 0 ${(wireCfg.glow * showDot).toFixed(1)}px ${wireCfg.acc}, 0 0 ${(wireCfg.glow * 0.4 * showDot).toFixed(1)}px ${wireCfg.acc}`
            : 'none';
        }
        if (handle) {
          // 端口始终可见、可拖：它是唯一能起连线的元素
          handle.style.cursor = 'crosshair';
          handle.style.background = inR ? wireCfg.acc : 'rgba(12,15,18,.55)';
          handle.style.opacity = '0.9';
          handle.style.boxShadow = inR
            ? `0 0 ${wireCfg.glow}px ${wireCfg.acc}, 0 0 ${wireCfg.glow * 0.4}px ${wireCfg.acc}`
            : `0 0 10px ${wireCfg.acc}`;
          handle.style.transform = `translate(0, -50%) scale(${inR ? 1.15 : 1})`;
          handle.dataset.active = inR ? '1' : '0';
        }
      } else if (!atRest) {
        atRest = true;
        op = 0;
        out.act = 0;
        out.x = 0;
        out.y = 0;
        for (const row of rows) {
          row.style.transform = 'translate(0, 0)';
          row.style.opacity = '0';
        }
        applyRest();
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(rafCollect);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      data-canvas-node-card="1"
      data-node-kind={d.kind}
      className="wp-node-root"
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
          padding: '0 6px', fontSize: 12.5, fontWeight: 500, color: m.color,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span aria-hidden="true" style={{ flexShrink: 0 }}>{m.glyph}</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${m.label}节点`}>
            {m.label}节点
          </span>
        </div>
        <span data-node-size={String(d.kind)} style={{ flexShrink: 0, fontSize: 12, opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>
          {w} × {d.h ?? 200}
        </span>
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
          height: Math.min((d.h ?? 200) - 35, 165),
          borderRadius: 8,
          overflow: 'hidden',
          display: 'block',
        }}
      >
        {/* 媒体区 / 空态 */}
        <div
          style={{
            minHeight: d.h ? Math.max(80, d.h - 90) : 110,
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
              <img src={src} alt="" data-node-media="image" style={{ width: '100%', maxHeight: 200, display: 'block', objectFit: 'contain' }} />
            )
          ) : (
            <div style={{ display: 'grid', placeItems: 'center', gap: 8, padding: 14, textAlign: 'center' }} data-node-empty="1">
              <svg xmlns="http://www.w3.org/2000/svg" width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width={18} height={18} x={3} y={3} rx={2} />
                <circle cx={9} cy={9} r={2} />
                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
              </svg>
              拖放素材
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
                        <img src={ref.url} alt={ref.name || `素材 ${i + 1}`} />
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
          <div className="fly-model-picker nodrag nopan nowheel">
            <button
              type="button" className="nodrag canvas-composer-chip canvas-composer-chip--model"
              aria-haspopup="listbox" aria-expanded={menuOpen} title={model} data-node-model-btn="1"
              onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
            >
              <svg className="lucide canvas-composer-chip__icon" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                <rect x={2} y={6} width={14} height={12} rx={2} />
              </svg>
              <span className="canvas-composer-chip__label" data-node-model="1">{model}</span>
            </button>
            {menuOpen ? (
              <div className="canvas-model-menu" role="listbox" data-node-model-menu="1">
                {modelOptions.map((o) => (
                  <button
                    key={o} type="button" role="option" aria-selected={o === model}
                    className="canvas-model-menu__item" data-node-model-option={o}
                    onClick={(e) => { e.stopPropagation(); setModel(o); push({ model: o }); setMenuOpen(false); }}
                  >
                    {o}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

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
              const topBase = 20 + i * 74.67;   // 官方 20px / 94.67px / ...（步长 74.67）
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

      {/* 右侧输出口：真实 Handle 钉死在节点中线（连线的出发点），
          跟随鼠标的是一个独立圆点图层，不参与 React Flow 的锚点计算。 */}
      <div
        ref={dotRef}
        className="wire-follow-dot"
        aria-hidden="true"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const r = dotRef.current?.getBoundingClientRect();
          window.dispatchEvent(new CustomEvent('wire-drag-start', {
            detail: {
              nodeId: String(id),
              handleId: 'out-0',
              x: r ? r.left + r.width / 2 : e.clientX,
              y: r ? r.top + r.height / 2 : e.clientY,
            },
          }));
        }}
      />
      <Handle
        id="out-0"
        type="source"
        position={Position.Right}
        className="nodrag nopan"
        style={{
          right: -6,
          top: '50%',
          width: 18,
          height: 18,
          transform: 'translate(0, -50%)',
          background: 'transparent',
          border: `1.5px solid ${m.color}`,
        }}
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
    targetHandle: e.targetHandle || 'in-0',
    type: 'smoothstep',
    animated: true,
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
    style: { stroke: 'rgba(120,160,255,0.7)', strokeWidth: 2 },
  }));
}

