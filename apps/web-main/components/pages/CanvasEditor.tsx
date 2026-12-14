'use client';

import { MediaThumb } from '@/components/pages/MediaThumb';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  ReactFlow,
  Background,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type Connection,
  type OnConnect,
  MarkerType,
  ConnectionMode,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AdminSelect } from './AdminSelect';
import { CanvasIntroParticles } from './CanvasIntroParticles';
import { wireCfg, wireDragging, wirePointer } from './canvas-editor/wire-state';
import { createPortal } from 'react-dom';
import type { ParticleConfig } from './particle-assets';
import { CANVAS_CSS } from './canvas-editor/style';
import {
  Props,
  metaOf,
  NodeUpdateContext,
  NodeScaleContext,
  NodeToolbarAction,
  NodeActionContext,
  NodeModelsContext,
  CHAT_QUICK_PROMPTS,
  IMAGE_QUICK_PROMPTS,
  NodeData,
  type CanvasModelOption,
} from './canvas-editor/types';
import { nodeTypes, toRFNodes, toRFEdges, iconBtn } from './canvas-editor/node-view';
import { EDGE_TYPES } from './canvas-editor/gradient-edge';

/**
 * 无限画布 —— 基于 **React Flow**（`@xyflow/react`）的节点编辑器
 *
 * 线上用的就是 React Flow，抓到的真实事实：
 *   `.react-flow__viewport` / `.react-flow__nodes`
 *   `.react-flow__node.react-flow__node-videoGen`（节点类型 videoGen 等）
 *   `.react-flow__handle.react-flow__handle-left.nodrag.nopan.gen` × 12（每个节点多个输入槽）
 *   `.canvas-fly-toolbar__export`
 *
 * 之前复刻版是手写绝对定位 + 按创建顺序自动连 SVG 贝塞尔线 —— 用户没法自己连线，
 * 也没法删一条边。换成 React Flow 后：
 *   - 节点可拖拽 / 多选 / 框选
 *   - 每个节点多输入槽 + 1 个输出口，从输出拖到输入就能建边
 *   - 边可选中删除、带动画
 *   - 小地图 / 缩放控件由 React Flow 自带
 *   - 画布状态（nodes + edges）整体写进 `spaces.snapshot`
 */

function CanvasEditorInner({ spaceId, nodes: initialNodes, edges: initialEdges, spaceTitle, onSaved, credits, onRename }: Props) {
  const router = useRouter();
  const rf = useReactFlow();
  const [msg, setMsg] = React.useState<string | null>(null);
  // 空空间入场动画：进空间就播；用户第一次按下（点卡片或空白处）就收起来。
  const [introPlaying, setIntroPlaying] = React.useState(true);
  const [introCfg, setIntroCfg] = React.useState<Partial<ParticleConfig> | null>(null);
  const [introEnabled, setIntroEnabled] = React.useState(true);

  // 节点连线端口效果参数（管理台「空间动画 → 节点连线端口」）
  const [wireCfg, setWireCfg] = React.useState({
    lz: 170, rz: 220, follow: 0.14, mag: 0.25, glow: 18, fade: 0.18, ps: 20, acc: '#e0409a', drag: 1,
  });
  React.useEffect(() => {
    let alive = true;
    fetch('/api/site/node-wire', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.config) {
          setWireCfg((prev) => ({ ...prev, ...d.config }));
          Object.assign(wireCfg, d.config);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // 端口效果需要屏幕坐标：全局记一次指针位置，节点组件逐帧读取。
  React.useEffect(() => {
    const onMove = (e: PointerEvent) => {
      wirePointer.cx = e.clientX;
      wirePointer.cy = e.clientY;
    };
    const onLeave = () => {
      wirePointer.cx = -99999;
      wirePointer.cy = -99999;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  /* ---------------- 进空间前的点亮动画（全屏，结束交叉淡出） ---------------- */
  const [lighting, setLighting] = React.useState(true);
  const [lightingOut, setLightingOut] = React.useState(false);
  React.useEffect(() => {
    if (!lighting) return;
    const t1 = setTimeout(() => setLightingOut(true), 5100);
    const t2 = setTimeout(() => setLighting(false), 5750);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [lighting]);

  /* ---------------- 点击式连线 & 拖线到空白处快建节点 ---------------- */
  const connectedRef = React.useRef(false);
  const onConnectRef = React.useRef<OnConnect | null>(null);
  const startRef = React.useRef<{ x: number; y: number; nodeId: string; handleId: string; type: string } | null>(null);
  const [pending, setPending] = React.useState<{ nodeId: string; handleId: string; type: string; sx: number; sy: number; at: number } | null>(null);
  const [cursorXY, setCursorXY] = React.useState({ x: 0, y: 0 });
  const [wirePicker, setWirePicker] = React.useState<{
    nodeId: string;
    handleId: string;
    direction: 'from-source' | 'from-target';
    clientX: number;
    clientY: number;
    sx: number;
    sy: number;
  } | null>(null);
  const [wirePickerQuery, setWirePickerQuery] = React.useState('');
  const [wirePickerIdx, setWirePickerIdx] = React.useState(0);
  const wirePickerInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    // 自己检测「按下-抬起且几乎没动」= 单击端口，用来起线；
    // 真正的拖拽（移动超过 8px）仍然交给 React Flow。
    let down: { x: number; y: number; nodeId: string; handleId: string; pos: string } | null = null;
    const onDown = (e: PointerEvent) => {
      const h = (e.target as HTMLElement | null)?.closest?.('.react-flow__handle') as HTMLElement | null;
      if (!h) { down = null; return; }
      const nodeId = h.getAttribute('data-nodeid')
        || (h.closest('.react-flow__node') as HTMLElement | null)?.getAttribute('data-id')
        || '';
      down = {
        x: e.clientX,
        y: e.clientY,
        nodeId,
        handleId: h.getAttribute('data-handleid') || '',
        pos: h.getAttribute('data-handlepos') || '',
      };
    };
    const onUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || !d.nodeId) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 8) return;
      const h = (e.target as HTMLElement | null)?.closest?.('.react-flow__handle') as HTMLElement | null;
      const r = h?.getBoundingClientRect();
      setPending({
        nodeId: d.nodeId,
        handleId: d.handleId,
        type: d.pos === 'right' ? 'source' : 'target',
        sx: r ? r.left + r.width / 2 : e.clientX,
        sy: r ? r.top + r.height / 2 : e.clientY,
        at: Date.now(),
      });
      setCursorXY({ x: e.clientX, y: e.clientY });
    };
    // 端口定制已回退：不再拦点击起线，交回 React Flow 原生行为
    void onDown; void onUp;
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointerup', onUp, true);
    };
  }, []);

  React.useEffect(() => {
    // 从「跟随圆点」上按下 → 直接进入连线，线从圆点当前的位置开始
    const onStart = (e: Event) => {
      const d = (e as CustomEvent).detail as { nodeId: string; handleId: string; x: number; y: number };
      if (!d?.nodeId) return;
      setPending({ nodeId: d.nodeId, handleId: d.handleId, type: 'source', sx: d.x, sy: d.y, at: Date.now() });
      setCursorXY({ x: d.x, y: d.y });
      wireDragging.live = true;
    };
    window.addEventListener('wire-drag-start', onStart as EventListener);
    return () => window.removeEventListener('wire-drag-start', onStart as EventListener);
  }, []);

  React.useEffect(() => {
    if (!pending) return;
    const onMove = (e: PointerEvent) => setCursorXY({ x: e.clientX, y: e.clientY });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPending(null); };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }, [pending]);

  React.useEffect(() => {
    if (!pending) return;
    const complete = (clientX: number, clientY: number) => {
      const h = (document.elementFromPoint(clientX, clientY) as HTMLElement | null)
        ?.closest('.react-flow__handle') as HTMLElement | null;
      if (!h) return false;
      const nodeId = h.getAttribute('data-nodeid')
        || (h.closest('.react-flow__node') as HTMLElement | null)?.getAttribute('data-id')
        || '';
      const handleId = h.getAttribute('data-handleid') || '';
      const isSource = h.getAttribute('data-handlepos') === 'right';
      if (!nodeId) return false;
      if (pending.type === 'source') {
        if (isSource) { setPending(null); return true; }
        onConnectRef.current?.({ source: pending.nodeId, sourceHandle: pending.handleId, target: nodeId, targetHandle: handleId } as Connection);
      } else {
        if (!isSource) { setPending(null); return true; }
        onConnectRef.current?.({ source: nodeId, sourceHandle: handleId, target: pending.nodeId, targetHandle: pending.handleId } as Connection);
      }
      setPending(null);
      return true;
    };

    // 松手落在端口上 → 直接连上；落在画布空白处 → 弹出快捷节点菜单
    const onUp = (e: PointerEvent) => {
      if (Date.now() - pending.at < 180) return;
      if (complete(e.clientX, e.clientY)) {
        e.stopPropagation();
        e.preventDefault();
        wireDragging.live = false;
        return;
      }
      const target = e.target as HTMLElement | null;
      const onPane = !!target?.closest?.('.react-flow__pane, .react-flow__renderer, [data-canvas-surface="1"]');
      if (onPane && Math.hypot(e.clientX - pending.sx, e.clientY - pending.sy) >= 20) {
        e.stopPropagation();
        e.preventDefault();
        wireDragging.live = false;
        setWirePicker({
          nodeId: pending.nodeId,
          handleId: pending.handleId || (pending.type === 'source' ? 'out-0' : 'in-0-0'),
          direction: pending.type === 'source' ? 'from-source' : 'from-target',
          clientX: e.clientX,
          clientY: e.clientY,
          sx: pending.sx,
          sy: pending.sy,
        });
        setWirePickerQuery('');
        setWirePickerIdx(0);
        setPending(null);
      }
    };
    // 点一下（起线后再点目标）→ 同样落点；点空白处弹出快建菜单
    const onClick = (e: MouseEvent) => {
      if (Date.now() - pending.at < 180) return;
      if (complete(e.clientX, e.clientY)) {
        e.stopPropagation();
        e.preventDefault();
        wireDragging.live = false;
        return;
      }
      wireDragging.live = false;
      const target = e.target as HTMLElement | null;
      const onPane = !!target?.closest?.('.react-flow__pane, .react-flow__renderer, [data-canvas-surface="1"]');
      if (onPane && Math.hypot(e.clientX - pending.sx, e.clientY - pending.sy) >= 20) {
        setWirePicker({
          nodeId: pending.nodeId,
          handleId: pending.handleId || (pending.type === 'source' ? 'out-0' : 'in-0-0'),
          direction: pending.type === 'source' ? 'from-source' : 'from-target',
          clientX: e.clientX,
          clientY: e.clientY,
          sx: pending.sx,
          sy: pending.sy,
        });
        setWirePickerQuery('');
        setWirePickerIdx(0);
      }
      setPending(null);
    };
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('click', onClick, true);
    };
  }, [pending]);

  React.useEffect(() => {
    let alive = true;
    fetch('/api/site/space-intro', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        setIntroEnabled(d.enabled !== false);
        if (d.config) setIntroCfg(d.config as Partial<ParticleConfig>);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const [saving, setSaving] = React.useState(false);
  const [_dirty, setDirty] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [aiOpen, setAiOpen] = React.useState(true);
  const [aiText, setAiText] = React.useState('');
  const [aiBusy, setAiBusy] = React.useState(false);
  /* 这个面板原来只会「一句话出图」，但标题写的是「AI 对话」，
     用户很容易以为能聊两句。加一个模式切换：对话（真接 /api/chat 流式）
     和生图（走 /api/generate 出图并填进节点）。 */
  const [aiMode, setAiMode] = React.useState<'chat' | 'image'>('chat');
  const [chatLog, setChatLog] = React.useState<Array<{ role: 'user' | 'assistant'; text: string; billed?: number }>>([]);
  const [chatBusy, setChatBusy] = React.useState(false);
  const chatConvRef = React.useRef<string | null>(null);
  const chatLogRef = React.useRef<HTMLDivElement | null>(null);
  // 官方默认不展开面板，只显示 68px 竖栏
  const [leftOpen, setLeftOpen] = React.useState(false);
  // AI 面板实际走画布图像生成，模型必须用真实可用的图像模型 id，不能显示已下线的聊天模型
  const [model, setModel] = React.useState('wp_06f6c8c2171a');
  /* 画布节点里能选的模型：原来用的是写死的两个名字（MODEL_OPTIONS_BY_KIND 里的假选项），
     这里接真实目录 —— 节点里选中的必须是后端真能跑的 model id，不是显示名。 */
  const [catalog, setCatalog] = React.useState<CanvasModelOption[]>([]);
  React.useEffect(() => {
    let alive = true;
    fetch('/api/generate/models', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data?.models) return;
        const mapped: CanvasModelOption[] = (data.models as Array<Record<string, unknown>>)
          .map((item) => {
            const caps = String((item.capabilities as string[] | undefined)?.join(' ') ?? '').toLowerCase();
            const kind = /audio|music|voice|speech|tts/.test(caps) ? 'audio' : /video/.test(caps) ? 'video' : 'image';
            return {
              id: String(item.id ?? ''),
              name: String(item.name ?? item.id ?? ''),
              price: item.priceCredits != null ? Number(item.priceCredits) : undefined,
              kind,
            };
          })
          .filter((m) => m.id);
        setCatalog(mapped);
      })
      .catch(() => {
        /* 目录拉不到就不阻塞画布，节点里会提示「模型目录还没加载出来」 */
      });
    return () => {
      alive = false;
    };
  }, []);
  const [helpPanelOpen, setHelpPanelOpen] = React.useState(false);
  const [guideOpen, setGuideOpen] = React.useState(false);
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const [feedbackText, setFeedbackText] = React.useState('');
  const [feedbackBusy, setFeedbackBusy] = React.useState(false);
  const [feedbackMsg, setFeedbackMsg] = React.useState('');
  const [zoomPct, setZoomPct] = React.useState(100);
  const [dropping, setDropping] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  /* 画布右键菜单。target 决定菜单里出现哪些项：
       空白处 → 新建 / 粘贴 / 视图
       节点上 → 运行 / 复制 / 删除 …
       连线上 → 删除 / 反转
       多选   → 批量运行 / 删除 */
  const [ctxMenu, setCtxMenu] = React.useState<
    | null
    | { kind: 'pane'; x: number; y: number }
    | { kind: 'node'; x: number; y: number; id: string }
    | { kind: 'edge'; x: number; y: number; id: string }
    | { kind: 'multi'; x: number; y: number; ids: string[] }
  >(null);

  /**
   * 右键菜单的关闭时机。
   * 原来只有「点了某个菜单项」才会关 —— 左键点空白、按 Esc、滚动画布都不关，
   * 菜单会一直挂在那儿，用户被迫必须选一项。
   * 这里统一收口：点菜单外部 / 按 Esc / 画布开始移动，都关掉。
   */
  React.useEffect(() => {
    if (!ctxMenu) return;
    const onPointerDown = (e: Event) => {
      const el = e.target as HTMLElement | null;
      // 点在菜单自己身上就不管，交给按钮的 onClick 处理
      if (el?.closest?.('[data-canvas-ctx-menu]')) return;
      setCtxMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    // 捕获阶段监听：ReactFlow 自己也会监听 pointerdown，先一步关掉避免误触
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('mousedown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('mousedown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [ctxMenu]);
  const [sideTab, setSideTab] = React.useState<'outline' | 'assets' | 'history' | 'tasks'>('outline');

  /* ---- 素材库（官方 .canvas-library__*） ----
     官方侧面板「素材」是一个按日期分组的缩略图网格（tabs 图片/视频 + meta + refresh +
     scroll + day-head + grid + tile），规则是运行时内联注入的，editor.css 里搜不到。
     本地原来只显示一句「还没有上传素材」，而 /api/uploads 里其实已经有素材了 —— 功能缺失。 */
  type UploadItem = { id: string; url: string; name: string; mime: string; createdAt: string };
  const [uploads, setUploads] = React.useState<UploadItem[]>([]);
  const [uploadTab, setUploadTab] = React.useState<'image' | 'video'>('image');
  const [uploadSeq, setUploadSeq] = React.useState(0);
  React.useEffect(() => {
    if (!leftOpen || sideTab !== 'assets') return;
    let alive = true;
    void (async () => {
      try {
        const r = await fetch('/api/uploads', { credentials: 'include' });
        if (!r.ok) return;
        const j = (await r.json()) as { uploads?: UploadItem[] };
        if (alive && Array.isArray(j?.uploads)) setUploads(j.uploads);
      } catch { /* 忽略：网络失败时保持空列表 */ }
    })();
    return () => { alive = false; };
  }, [leftOpen, sideTab, uploadSeq]);

  const [rfNodes, setRfNodes, onNodesChange] = useNodesState(toRFNodes(initialNodes));
  const rfNodesRef = React.useRef(rfNodes);
  React.useEffect(() => { rfNodesRef.current = rfNodes; }, [rfNodes]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState(toRFEdges(initialEdges || []));
  /** 选中数量：驱动 surface 的 has-node-selection / has-multi-selection（官方同名状态类） */
  const selectedCount = rfNodes.filter((n) => n.selected).length;
  const [panelExpanded, setPanelExpanded] = React.useState(false);
  // ---- 底栏功能开关（对齐官方 canvas-dock-btn[data-active]）----
  const [gridVisible, setGridVisible] = React.useState(true);
  const [minimapVisible, setMinimapVisible] = React.useState(true);
  /* MiniMap 里的连线（官方 §11-4：.canvas-minimap-edges > .canvas-minimap-edge）。
     React Flow 自带的 MiniMap 只画节点矩形、不画边，官方是自己在 minimap 的 svg 里
     追加一组 <g> 并自算边的几何。这里的做法：叠一层独立的 <svg>，viewBox 与
     minimap 的 svg 保持同步（minimap 的 viewBox 就是画布坐标系，所以节点 position
     可以直接当坐标用），位置/尺寸/显隐完全跟随 minimap。 */
  const [mmViewBox, setMmViewBox] = React.useState('');
  React.useEffect(() => {
    if (!minimapVisible) { setMmViewBox(''); return; }
    const read = () => {
      const svg = document.querySelector('.react-flow__minimap-svg');
      const vb = svg ? svg.getAttribute('viewBox') || '' : '';
      if (vb) setMmViewBox((prev) => (prev === vb ? prev : vb));
    };
    read();
    // minimap 的 viewBox 随节点/缩放变化，且 React Flow 内部重绘不触发我们的 render
    const timer = window.setInterval(read, 400);
    return () => window.clearInterval(timer);
  }, [minimapVisible, rfNodes, rfEdges]);
  const [panMode, setPanMode] = React.useState(false);
  const [_helpOpen, setHelpOpen] = React.useState(false);
  /* 导出/分享已改用 <details> 折叠（官方行为），这两个 state 只用于「点空白关闭」——
     用 ref 集合查询 details[open] 后 removeAttribute('open')。 */
  const [_exportOpen, _setExportOpen] = React.useState(false);
  const [_shareOpen, _setShareOpen] = React.useState(false);

  /** 导出 JSON 工作流（官方菜单第二项） */
  const exportJson = async () => {
    try {
      const payload = {
        version: 1,
        spaceId,
        title: spaceTitle || 'Untitled space',
        nodes: rfNodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
        edges: rfEdges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle })),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${spaceId}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      flash('已导出 JSON 工作流');
    } catch {
      flash('导出失败');
    }
  };
  const helpRef = React.useRef<HTMLDetailsElement | null>(null);
  const [railTip, setRailTip] = React.useState<{ label: string; desc: string; top: number } | null>(null);
  /** 官方 rail-tip 是两行：标题 + 说明 */
  const RAIL_TIPS: Record<string, string> = {
    添加: '添加图片 / 视频 / 文字 / 音频 / 超分节点',
    节点: '搜索并定位画布上的所有内容',
    素材: '浏览并插入你的素材库',
    历史: '查看所有生成记录',
    任务: '查看正在运行与已完成的任务',
    收起侧边栏: '收起左侧面板',
    展开侧边栏: '展开左侧面板',
  };
  const _helpBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const [dockCollapsed, setDockCollapsed] = React.useState(false);

  // ---- 撤销 / 重做历史栈（用 state，按钮 disabled 才会跟着更新）----
  type Snap = { nodes: Node[]; edges: Edge[] };
  const [past, setPast] = React.useState<Snap[]>([]);
  const [future, setFuture] = React.useState<Snap[]>([]);
  const undoDepth = past.length;
  const redoDepth = future.length;

  /** 每次结构性改动前拍快照（加节点 / 删节点 / 连线 / 整理） */
  const pushHistory = React.useCallback(() => {
    setPast((p) => [...p.slice(-59), { nodes: rfNodes, edges: rfEdges }]);
    setFuture([]);
  }, [rfNodes, rfEdges]);

  const undo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, { nodes: rfNodes, edges: rfEdges }]);
    setRfNodes(prev.nodes);
    setRfEdges(prev.edges);
    markDirty();
    flash('已撤销');
  };
  const redo = () => {
    if (future.length === 0) return;
    const next = future[future.length - 1];
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p, { nodes: rfNodes, edges: rfEdges }]);
    setRfNodes(next.nodes);
    setRfEdges(next.edges);
    markDirty();
    flash('已重做');
  };

  /** 官方「整理画布 (T)」：按网格自动排布 */
  const tidyCanvas = () => {
    if (rfNodes.length === 0) { flash('画布还没有节点'); return; }
    pushHistory();
    const PER_ROW = 4;
    const GAP_X = 480;
    const GAP_Y = 380;
    const next = rfNodes.map((n, i) => ({
      ...n,
      position: { x: (i % PER_ROW) * GAP_X, y: Math.floor(i / PER_ROW) * GAP_Y },
    }));
    setRfNodes(next);
    markDirty();
    window.setTimeout(() => { try { rf.fitView({ padding: 0.18, maxZoom: 1, duration: 260 }); } catch { /* ignore */ } }, 80);
    flash('已整理画布');
  };

  const fitCanvas = () => {
    try { rf.fitView({ padding: 0.2, maxZoom: 1, duration: 260 }); flash('已适应画布'); } catch { /* ignore */ }
  };

  /* 删除选中节点。原先**完全没实现**：全文件 grep
     Delete|deleteKeyCode|onNodesDelete|removeNode|Backspace 零命中，
     节点悬浮工具条也不存在，导致用户建了节点就再也删不掉（实测按 Delete 无反应）。 */
  const deleteSelected = React.useCallback(() => {
    /* 原来只删节点（rfNodes.filter(n => n.selected)），选中的**连线**完全没处理 ——
       于是点中一条线按 Delete 毫无反应。这里两种一起删。 */
    const selectedNodes = rfNodes.filter((n) => n.selected);
    const selectedEdges = rfEdges.filter((e) => e.selected);
    if (selectedNodes.length === 0 && selectedEdges.length === 0) {
      flash('请先选中要删除的节点或连线');
      return;
    }
    pushHistory();
    const ids = new Set(selectedNodes.map((n) => n.id));
    const edgeIds = new Set(selectedEdges.map((e) => e.id));
    setRfNodes((ns) => ns.filter((n) => !ids.has(n.id)));
    setRfEdges((es) => es.filter((e) => !ids.has(e.source) && !ids.has(e.target) && !edgeIds.has(e.id)));
    markDirty();
    const bits = [];
    if (ids.size) bits.push(`${ids.size} 个节点`);
    if (edgeIds.size) bits.push(`${edgeIds.size} 条连线`);
    flash(`已删除 ${bits.join('、')}`);
  }, [rfNodes, rfEdges, pushHistory]);

  /** 把素材库里的文件加到画布（官方 .canvas-library__tile 的点击行为） */
  const addAssetToCanvas = (u: { url: string; mime: string }) => {
    pushHistory();
    const kind = (u.mime || '').startsWith('video') ? 'video'
      : (u.mime || '').startsWith('audio') ? 'audio' : 'image';
    const id = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    setRfNodes((ns) => [...ns, {
      id,
      type: kind,
      position: { x: 80 + (ns.length % 2) * 300, y: 80 + Math.floor(ns.length / 2) * 240 },
      data: { kind, url: u.url, text: '', prompt: '', w: 294 } as unknown as Record<string, unknown>,
    }]);
    markDirty();
    flash('已添加素材到画布');
  };

  /** 素材库过滤 + 按日期分组（官方 .canvas-library__day / __day-head） */
  const libraryView = React.useMemo(() => {
    const want = uploadTab === 'image' ? 'image/' : 'video/';
    const list = uploads.filter((u) => (u.mime || '').startsWith(want));
    const map = new Map<string, typeof list>();
    for (const u of list) {
      const d = new Date(u.createdAt);
      const key = Number.isNaN(d.getTime()) ? '未知日期' : `${d.getMonth() + 1}月${d.getDate()}日`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(u);
    }
    return { total: list.length, groups: [...map.entries()].map(([day, items]) => ({ day, items })) };
  }, [uploads, uploadTab]);

  /* 节点悬浮工具条的 6 个动作：运行 / 运行到此 / 编辑设置 / 聚焦 / 复制副本 / 删除。 */
  const onNodeAction = React.useCallback((action: NodeToolbarAction, id: string, patch?: Record<string, unknown>) => {
    const node = rfNodes.find((n) => n.id === id);
    if (!node) return;
    if (action === 'run' || action === 'runTo') {
      const ids = new Set([id]);
      if (action === 'runTo') {
        const visit = (nodeId: string) => {
          for (const edge of rfEdges.filter((e) => e.target === nodeId)) {
            if (!ids.has(edge.source)) {
              ids.add(edge.source);
              visit(edge.source);
            }
          }
        };
        visit(id);
      }
      void runAll([...ids], patch ? { [id]: patch } : undefined);
      return;
    }
    if (action === 'settings') {
      setRfNodes((ns) => ns.map((n) => (n.id === id
        ? { ...n, data: { ...(n.data as Record<string, unknown>), settingsOpen: !(n.data as Record<string, unknown>)?.settingsOpen } as unknown as Record<string, unknown> }
        : n)));
      flash('已切换编辑设置');
      return;
    }
    if (action === 'focus') {
      try {
        rf.fitView({ nodes: [{ id }], padding: 1.6, maxZoom: 1, duration: 240 });
        flash('已聚焦节点');
      } catch { /* fitView 在节点未测量时会抛，忽略 */ }
      return;
    }
    if (action === 'duplicate') {
      pushHistory();
      const nid = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      setRfNodes((ns) => [...ns, {
        ...node,
        id: nid,
        selected: false,
        position: { x: node.position.x + 40, y: node.position.y + 40 },
        data: { ...(node.data as Record<string, unknown>) } as unknown as Record<string, unknown>,
      }]);
      markDirty();
      flash('已复制副本');
      return;
    }
    if (action === 'delete') {
      pushHistory();
      setRfNodes((ns) => ns.filter((n) => n.id !== id));
      setRfEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
      markDirty();
      flash('已删除节点');
    }
  }, [rfNodes, rfEdges, pushHistory]);

  // ---- 键盘快捷键（对齐官方 H / T / D / ? / Ctrl+Z / Ctrl+Shift+Z / Ctrl+0）----
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); redo(); return; }
      if (mod && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undo(); return; }
      if (mod && e.key === '0') { e.preventDefault(); resetZoom(); return; }
      /* 删除：官方在节点工具条上有 🗑 按钮并支持 Delete 键。
         本地既无工具条也无该绑定，等于建了节点删不掉。 */
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
      if (e.key === 'h' || e.key === 'H') { setPanMode((v) => !v); return; }
      if (e.key === 't' || e.key === 'T') { tidyCanvas(); return; }
      if (e.key === 'd' || e.key === 'D') { fitCanvas(); return; }
      if (e.key === '?') { setHelpOpen((v) => !v); return; }
      if (e.key === 'Escape') { setHelpOpen(false); setAddOpen(false); return; }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [past, future, rfNodes, rfEdges, deleteSelected]);

  /* 节点展开 composer 后，如果整块超出视口，把画布往上推一点（对齐官方 o2 边界翻滚） */
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer = 0;
    const obs = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const el = document.querySelector('.fly-composer-card--expanded') as HTMLElement | null;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        // y：让展开块整块落进视口
        const dy = r.bottom > vh - 16 ? Math.min(r.bottom - (vh - 24), Math.max(0, r.top - 24)) : 0;
        // x：同时水平居中（否则只调 y 会把节点推到画布左边缘外）
        const dx = Math.round((vw - r.width) / 2 - r.left);
        if (dy > 0 || Math.abs(dx) > 8) {
          try {
            const vp = rf.getViewport();
            void rf.setViewport({ x: vp.x + dx, y: vp.y - dy, zoom: vp.zoom }, { duration: 260 });
          } catch { /* ignore */ }
        }
      }, 120);
    });
    obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    return () => { obs.disconnect(); window.clearTimeout(timer); };
  }, []);

  const resetZoom = () => {
    try { rf.zoomTo(1, { duration: 200 }); flash('缩放恢复 100%'); } catch { /* ignore */ }
  };
  const [nodeQuery, setNodeQuery] = React.useState('');
  const [nodeKindFilter, setNodeKindFilter] = React.useState('all');

  /** 节点面板的筛选结果（官方节点列表支持搜索 + 类型过滤） */
  const filteredNodes = React.useMemo(() => {
    const q = nodeQuery.trim().toLowerCase();
    return rfNodes
      .map((node, index) => ({ node, index }))
      .filter(({ node }) => {
        const nd = (node.data || {}) as unknown as NodeData;
        if (nodeKindFilter !== 'all') {
          // 官方 filter value 用 imageGen / videoGen / videoUpscale / videoDepth 等
          const map: Record<string, string> = {
            text: 'text', imageGen: 'image', videoGen: 'videoGen',
            videoUpscale: 'videoUpscale', videoDepth: 'videoDepth', upload: 'upload',
            output: 'output', frame: 'output', sticky: 'text',
          };
          if (String(nd.kind) !== map[nodeKindFilter]) return false;
        }
        if (!q) return true;
        const text = `${nd.text || ''} ${nd.prompt || ''} ${metaOf(nd.kind).label}`.toLowerCase();
        return text.includes(q);
      });
  }, [rfNodes, nodeQuery, nodeKindFilter]);

  /* ⚠️ React 19 会把 <style>{string}</style> 的内容搬走（实测渲染成空标签），
     改成手动往 <head> 注入，确保 577 行画布样式真正生效。 */
  /* 官方 <body class="min-h-full flex flex-col font-sans canvas-fly-open"> —— 画布打开时给 body 加标记类 */
  React.useEffect(() => {
    document.body.classList.add('canvas-fly-open');
    return () => { document.body.classList.remove('canvas-fly-open'); };
  }, []);

  /* 官方用 :has() 控制缩略图显隐；这里用 JS 打标记更稳（:has 在部分构建下不生效） */
  const _minimapEnvRef = React.useRef<HTMLDivElement | null>(null);
  // 旧实现在这里用 MutationObserver 给 minimap 打 data-panel 标记（交接书坑 26 的 workaround）。
  // 那个判据是「.canvas-side-rail 是否存在」→ 恒为 true → left 永远 80、收起态永不左移；
  // 现在水平位置完全由官方原生 :has() + @media (max-height:760px) 承担，
  // data-panel 已无任何 CSS 消费者，整段删除（同时消除坑 28 的 MutationObserver 风险）。

  React.useEffect(() => {
    const ID = 'wp-canvas-fly-css';
    let el = document.getElementById(ID) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = ID;
      el.textContent = CANVAS_CSS;
      document.head.appendChild(el);
    } else if (el.textContent !== CANVAS_CSS) {
      el.textContent = CANVAS_CSS;
    }
  }, []);

  const flash = (m: string, ms = 3000) => {
    setMsg(m);
    window.setTimeout(() => setMsg(null), ms);
  };
  const markDirty = () => setDirty(true);

  /** 节点内部控件改值 → 写回 node.data 并标脏 */
  const updateNodeData = React.useCallback((id: string, patch: Record<string, unknown>) => {
    setRfNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...(n.data as object), ...patch } as unknown as Record<string, unknown> } : n)));
    setDirty(true);
  }, [setRfNodes]);

  const onConnect: OnConnect = React.useCallback(
    (c: Connection) => {
      connectedRef.current = true;
      setRfEdges((eds) =>
        addEdge(
          {
            ...c,
            sourceHandle: c.sourceHandle || 'out-0',
            targetHandle: c.targetHandle || 'in-0-0',
            type: 'gradient',
            animated: false,
            markerEnd: { type: MarkerType.ArrowClosed, width: 15, height: 15, color: '#39d5ff' },
            style: { strokeWidth: 2 },
          },
          eds,
        ),
      );
      setDirty(true);
    },
    [setRfEdges],
  );
  onConnectRef.current = onConnect;

  /* ---------------- React Flow 原生拖线到空白处 → 弹出快建菜单 ---------------- */
  const onConnectStart = React.useCallback((event: MouseEvent | TouchEvent, params: { nodeId?: string | null; handleId?: string | null; handleType?: string | null }) => {
    connectedRef.current = false;
    wireDragging.live = true;
    const el = (event?.target as HTMLElement | null)?.closest?.('.react-flow__handle') as HTMLElement | null;
    const rect = el?.getBoundingClientRect();
    const pt = 'touches' in event && event.touches?.[0] ? event.touches[0] : (event as MouseEvent);
    startRef.current = {
      nodeId: String(params.nodeId || ''),
      handleId: String(params.handleId || (params.handleType === 'target' ? 'in-0-0' : 'out-0')),
      type: params.handleType === 'target' ? 'target' : 'source',
      x: rect ? rect.left + rect.width / 2 : (pt?.clientX ?? 0),
      y: rect ? rect.top + rect.height / 2 : (pt?.clientY ?? 0),
    };
  }, []);

  const onConnectEnd = React.useCallback((event: MouseEvent | TouchEvent) => {
    wireDragging.live = false;
    const st = startRef.current;
    startRef.current = null;
    if (connectedRef.current || !st?.nodeId) return;
    const pt = 'changedTouches' in event && event.changedTouches?.[0] ? event.changedTouches[0] : (event as MouseEvent);
    const clientX = pt?.clientX ?? 0;
    const clientY = pt?.clientY ?? 0;
    if (Math.hypot(clientX - st.x, clientY - st.y) < 16) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('.react-flow__handle')) return;
    setWirePicker({
      nodeId: st.nodeId,
      handleId: st.handleId,
      direction: st.type === 'target' ? 'from-target' : 'from-source',
      clientX,
      clientY,
      sx: st.x,
      sy: st.y,
    });
    setWirePickerQuery('');
    setWirePickerIdx(0);
  }, []);

  /* ---------------- 保存 ---------------- */
  const save = async () => {
    if (saving) return false;
    setSaving(true);
    try {
      const payload = {
        nodes: rfNodesRef.current.map((n) => {
          const d = (n.data || {}) as unknown as NodeData;
          return {
            id: n.id,
            type: d.kind === 'videoGen' ? 'video' : d.kind,
            x: Math.round(n.position.x),
            y: Math.round(n.position.y),
            w: d.w ?? 220,
            h: d.h,
            text: d.text,
            prompt: d.prompt,
            url: d.url,
            resultUrl: d.resultUrl,
            model: d.model,
            ratio: d.ratio,
            duration: d.duration,
            quality: d.quality,
            refs: d.refs,
          };
        }),
        edges: rfEdges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle,
          targetHandle: e.targetHandle,
        })),
      };
      const res = await fetch(`/api/spaces/${spaceId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ snapshot: JSON.stringify(payload) }),
      });
      const d = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(d?.error || `HTTP ${res.status}`);
      setDirty(false);
      flash('已保存');
      onSaved?.();
      return true;
    } catch (e: any) {
      flash(`保存失败：${e?.message || e}`, 4000);
      return false;
    } finally {
      setSaving(false);
    }
  };

  /* ---------------- 加节点 ---------------- */
  const addNode = (kind: string) => {
    setAddOpen(false);
    pushHistory();
    const id = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    setRfNodes((ns) => [
      ...ns,
      {
        id,
        // 官方 DOM 类名是 react-flow__node-<kind>，所以 type 必须用 kind 本身
        type: kind,
        position: { x: 80 + (ns.length % 2) * 300, y: 80 + Math.floor(ns.length / 2) * 240 },
        data: { kind, text: kind === 'text' ? '双击编辑文字' : '', prompt: '', w: 294 } as unknown as Record<string, unknown>,
      },
    ]);
    markDirty();
    // 新节点可能在当前视口外（MiniMap 里有、画布上看不见）→ 等 DOM 提交后自适应一次
    window.setTimeout(() => {
      try {
        rf.fitView({ padding: 0.25, maxZoom: 1, duration: 220 });
      } catch {
        /* ignore */
      }
    }, 60);
  };

  /* ---------------- 拖线松手快建节点并自动连线 ---------------- */
  const wirePickerOptions = React.useMemo(() => {
    if (!wirePicker) return [];
    const base = wirePicker.direction === 'from-target'
      ? [
          { kind: 'text', label: '文字 / 提示词', keywords: 'text prompt wenzi tishici' },
          { kind: 'image', label: '图片生成器', keywords: 'image tupian shengtu' },
          { kind: 'videoGen', label: '视频生成器', keywords: 'video shipin' },
          { kind: 'audio', label: '音频生成器', keywords: 'audio yinpin' },
        ]
      : [
          { kind: 'image', label: '图片生成器', keywords: 'image tupian shengtu' },
          { kind: 'videoGen', label: '视频生成器', keywords: 'video shipin' },
          { kind: 'audio', label: '音频生成器', keywords: 'audio yinpin' },
          { kind: 'videoUpscale', label: '视频超分', keywords: 'upscale chaofen' },
          { kind: 'output', label: '输出', keywords: 'output shuchu' },
        ];
    const q = wirePickerQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((it) => it.label.toLowerCase().includes(q) || it.keywords.includes(q));
  }, [wirePicker, wirePickerQuery]);

  React.useEffect(() => {
    if (!wirePicker) return;
    const t = window.setTimeout(() => wirePickerInputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [wirePicker]);

  React.useEffect(() => {
    setWirePickerIdx(0);
  }, [wirePickerQuery]);

  const createNodeFromWire = React.useCallback((kind: string) => {
    if (!wirePicker) return;
    pushHistory();
    let flow = { x: 200, y: 200 };
    try {
      flow = rf.screenToFlowPosition({ x: wirePicker.clientX, y: wirePicker.clientY });
    } catch { /* ignore */ }
    const newId = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const pos = wirePicker.direction === 'from-target'
      ? { x: Math.round(flow.x - 310), y: Math.round(flow.y - 70) }
      : { x: Math.round(flow.x + 12), y: Math.round(flow.y - 70) };

    const srcNode = rfNodesRef.current.find((n) => n.id === wirePicker.nodeId);
    const srcKind = String((srcNode?.data as any)?.kind || 'image');
    const pickTargetHandle = (targetKind: string, fromKind: string) => {
      if (targetKind === 'output' || targetKind === 'videoUpscale' || targetKind === 'model') return 'in-0-0';
      if (fromKind === 'text' || fromKind === 'prompt') return 'in-0-0';
      if (targetKind === 'audio') return fromKind === 'audio' ? 'in-1-0' : 'in-0-0';
      if (targetKind === 'videoGen' || targetKind === 'video') {
        if (fromKind === 'video' || fromKind === 'videoGen' || fromKind === 'videoUpscale') return 'in-2-0';
        if (fromKind === 'audio') return 'in-3-0';
        return 'in-1-0';
      }
      // image 节点：in-0-0 提示词，in-1-0 图片参考
      return 'in-1-0';
    };

    setRfNodes((ns) => [
      ...ns.map((n) => (n.selected ? { ...n, selected: false } : n)),
      {
        id: newId,
        type: kind,
        position: pos,
        selected: true,
        data: { kind, text: kind === 'text' ? '双击编辑文字' : '', prompt: '', w: 294 } as unknown as Record<string, unknown>,
      },
    ]);

    const conn: Connection = wirePicker.direction === 'from-target'
      ? {
          source: newId,
          sourceHandle: 'out-0',
          target: wirePicker.nodeId,
          targetHandle: wirePicker.handleId || 'in-0-0',
        }
      : {
          source: wirePicker.nodeId,
          sourceHandle: wirePicker.handleId || 'out-0',
          target: newId,
          targetHandle: pickTargetHandle(kind, srcKind),
        };

    onConnectRef.current?.(conn);
    markDirty();
    setWirePicker(null);
  }, [wirePicker, pushHistory, rf, setRfNodes, markDirty]);

  /* ---------------- 拖放素材 ---------------- */
  /**
   * 落点命中哪个节点。拖到节点上就应该**填进那个节点**，
   * 而不是在 200,200 旁边又长出一个新节点 —— 用户明确指的是那个位置。
   * 优先用 ReactFlow 的 getIntersectingNodes（它按节点实际测量尺寸算），
   * 拿不到测量值时退回按 data.w/h 估的矩形判断。
   */
  const nodeAtPoint = React.useCallback(
    (clientX: number, clientY: number): Node | null => {
      let flow: { x: number; y: number };
      try {
        flow = rf.screenToFlowPosition({ x: clientX, y: clientY });
      } catch {
        return null;
      }
      try {
        const hit = rf.getIntersectingNodes({ x: flow.x, y: flow.y, width: 1, height: 1 });
        if (hit.length) return hit[0] as Node;
      } catch {
        /* 老版本没有这个方法，走下面的矩形判断 */
      }
      for (const n of rfNodes) {
        const w = Number((n.data as any)?.w) || Number(n.width) || 294;
        const h = Number((n.data as any)?.h) || Number(n.height) || 200;
        if (flow.x >= n.position.x && flow.x <= n.position.x + w && flow.y >= n.position.y && flow.y <= n.position.y + h) {
          return n;
        }
      }
      return null;
    },
    [rf, rfNodes],
  );

  /** 把一份素材写进指定节点（替换它现有的 url/kind/标题），而不是新建 */
  const fillNodeWith = React.useCallback(
    (targetId: string, url: string, kind: string, label: string) => {
      pushHistory();
      setRfNodes((ns) =>
        ns.map((n) =>
          n.id === targetId
            ? { ...n, data: { ...(n.data as any), kind, url, text: label } }
            : n,
        ),
      );
      markDirty();
      flash(`已放入节点：${label}`);
    },
    [pushHistory, markDirty],
  );

  /**
   * 上传一份文件并落到画布上：有目标节点就填进去，没有就新建。
   * 拖拽、Ctrl+V 粘贴、素材库点击都走这里，保证三条路行为一致。
   * @returns 新节点的 id（填进已有节点时返回那个节点的 id），失败返回 null
   */
  const uploadAndPlace = React.useCallback(
    async (file: File, targetId?: string | null): Promise<string | null> => {
      flash(`正在上传 ${file.name || '剪贴板图片'}…`, 8000);
      try {
        const upUrl = `/api/upload?purpose=reference&name=${encodeURIComponent(file.name || 'pasted.png')}`;
        const res = await fetch(upUrl, {
          method: 'POST',
          headers: { 'content-type': file.type || 'application/octet-stream' },
          body: file,
        });
        const d = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(d?.error || `HTTP ${res.status}`);
        const url = String(d.url || d.path || '');
        const probe = `${url} ${file.name || ''}`;
        const kind = /\.(mp4|webm|mov|mkv)(\?|\s|$)/i.test(probe)
          ? 'videoGen'
          : /\.(mp3|wav|m4a|ogg|aac|flac)(\?|\s|$)/i.test(probe)
            ? 'audio'
            : /\.(png|jpe?g|gif|webp|avif|bmp|svg|ico|tiff?)(\?|\s|$)/i.test(probe)
              ? 'image'
              : 'text';
        const label = file.name || '剪贴板图片';
        if (targetId) {
          fillNodeWith(targetId, url, kind, label);
          return targetId;
        }
        const id = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        setRfNodes((ns) => [
          ...ns,
          {
            id,
            type: 'canvasNode',
            position: { x: 200 + ns.length * 24, y: 200 + ns.length * 24 },
            data: { kind, text: label, url, w: 294 } as unknown as Record<string, unknown>,
          },
        ]);
        markDirty();
        flash(`已加入素材节点：${label}`);
        return id;
      } catch (err: any) {
        flash(`上传 ${file.name || '剪贴板图片'} 失败：${err?.message || err}`, 4000);
        return null;
      }
    },
    [fillNodeWith, markDirty],
  );

  /**
   * Ctrl/⌘+V 粘贴图片。
   * 优先塞进「当前选中的那个节点」—— 用户先点节点再粘贴，意图就是替换它。
   * 没有选中节点时才新建一个。多选时用第一个。
   * 只处理剪贴板里的图片/视频文件；纯文本粘贴交给浏览器默认行为（输入框里要能用）。
   */
  React.useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items || !items.length) return;
      const files: File[] = [];
      for (const it of Array.from(items)) {
        if (it.kind !== 'file') continue;
        if (!/^(image|video)\//.test(it.type)) continue;
        const f = it.getAsFile();
        if (f) files.push(f);
      }
      if (!files.length) return;
      // 只拦有文件的粘贴，纯文本照常走默认行为
      e.preventDefault();
      const selected = rfNodesRef.current.filter((n) => n.selected);
      const targetId = selected[0]?.id ?? null;
      for (const f of files) {
        // 剪贴板里的图片没有文件名，给个能看懂的默认名
        const named =
          f.name && f.name !== 'image.png'
            ? f
            : new File([f], `粘贴图片-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type });
        await uploadAndPlace(named, targetId);
      }
    };
    window.addEventListener('paste', onPaste as unknown as EventListener);
    return () => window.removeEventListener('paste', onPaste as unknown as EventListener);
  }, [uploadAndPlace]);

  /**
   * 从剪贴板主动读图（右键菜单里的「粘贴图片」用）。
   * Ctrl+V 走的是 paste 事件，不依赖这个权限；菜单是主动调用，
   * 需要 navigator.clipboard.read，Chrome 会弹一次授权，被拒就退回提示按 Ctrl+V。
   */
  const pasteFromClipboard = React.useCallback(async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/') || t.startsWith('video/'));
        if (!type) continue;
        const blob = await item.getType(type);
        const ext = (type.split('/')[1] || 'png').replace('jpeg', 'jpg');
        const file = new File([blob], `粘贴图片-${Date.now()}.${ext}`, { type });
        const sel = rfNodesRef.current.filter((n) => n.selected);
        await uploadAndPlace(file, sel[0]?.id ?? null);
        return;
      }
      flash('剪贴板里没有图片');
    } catch {
      flash('浏览器没给剪贴板权限，直接按 Ctrl+V 即可');
    }
  }, [uploadAndPlace]);

  /** 把节点上的图片写进系统剪贴板 */
  const copyNodeImage = React.useCallback(async (id: string) => {
    const n = rfNodesRef.current.find((x) => x.id === id);
    const url = String((n?.data as any)?.url || '');
    if (!url) { flash('这个节点还没有图片'); return; }
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
      flash('图片已复制到剪贴板');
    } catch {
      flash('复制失败，可以用「下载素材」');
    }
  }, []);

  /** 下载节点上的素材 */
  const downloadNodeMedia = React.useCallback(async (id: string) => {
    const n = rfNodesRef.current.find((x) => x.id === id);
    const url = String((n?.data as any)?.url || '');
    if (!url) { flash('这个节点还没有素材'); return; }
    const a = document.createElement('a');
    a.href = url;
    a.download = String((n?.data as any)?.text || url.split('/').pop() || '素材');
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, []);

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDropping(false);
    const dt = e.dataTransfer;
    if (!dt) return;
    const files = Array.from(dt.files || []);
    // 落点上的节点：有就填进去，没有才新建
    const dropTarget = files.length ? nodeAtPoint(e.clientX, e.clientY) : null;
    if (files.length === 0) {
      const uri = dt.getData('text/uri-list') || dt.getData('text/plain');
      if (uri && /^https?:\/\//.test(uri.trim())) {
        const url = uri.trim().split('\n')[0];
        const kind = /\.(mp4|webm|mov|mkv)(\?|\s|$)/i.test(url)
          ? 'videoGen'
          : /\.(mp3|wav|m4a|ogg|aac|flac)(\?|\s|$)/i.test(url)
            ? 'audio'
            : 'image';
        // 拖 URL 到节点上同理：填进去
        const hit = nodeAtPoint(e.clientX, e.clientY);
        if (hit) {
          fillNodeWith(hit.id, url, kind, url.split('/').pop() || '素材');
          return;
        }
        const id = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        setRfNodes((ns) => [
          ...ns,
          { id, type: 'canvasNode', position: { x: 200 + ns.length * 24, y: 200 + ns.length * 24 }, data: { kind, text: url.split('/').pop() || '素材', url, w: 294 } as unknown as Record<string, unknown> },
        ]);
        markDirty();
      }
      return;
    }
    /* 上传细节收敛到 uploadAndPlace：拖拽、Ctrl+V、素材库三条路共用同一套
       （裸二进制 + content-type + 带文件名；用 multipart 会被服务端嗅探判 415）。 */
    for (const f of files) {
      const placed = await uploadAndPlace(f, dropTarget?.id ?? null);
      if (!placed) return;
    }
  };

  /* ---------------- 运行节点 / 运行全图 ---------------- */
  async function runAll(nodeIds?: string[], patch?: Record<string, Record<string, unknown>>) {
    if (running) return;
    // 先把「刚输入但还没 commit 的提示词」同步进 ref，再保存；否则点击运行会拿到上一版快照。
    if (patch && Object.keys(patch).length) {
      const next = rfNodesRef.current.map((n) => (patch[n.id]
        ? { ...n, data: { ...(n.data as object), ...patch[n.id] } as unknown as Record<string, unknown> }
        : n));
      rfNodesRef.current = next;
      setRfNodes(next);
    }
    setRunning(true);
    flash('正在保存画布…', 10000);
    try {
      if (!await save()) throw new Error('画布未保存，已取消提交');
      const res = await fetch(`/api/spaces/${spaceId}/run-all`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(nodeIds ? { nodeIds } : {}),
      });
      const d = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(d?.error || d?.failures?.[0]?.error || `HTTP ${res.status}`);
      const n = Number(d?.submitted ?? 0);
      const failed = Array.isArray(d?.failures) ? d.failures.length : 0;
      flash(n > 0
        ? `已提交 ${n} 个生成任务${failed ? `，${failed} 个节点提交失败` : ''}，等待生成…`
        : failed ? `${failed} 个节点提交失败` : '没有可运行的节点：需要先填提示词', 5000);
      onSaved?.();
      if (Array.isArray(d?.tasks) && d.tasks.length) void pollCanvasTasks(d.tasks);
    } catch (e: any) {
      flash(`运行失败：${e?.message || e}`, 4000);
    } finally {
      setRunning(false);
    }
  }

  async function pollCanvasTasks(tasks: Array<{ nodeId: string; generationId: string; type?: string }>) {
    const pending = new Map(tasks.map((task) => [task.generationId, { nodeId: task.nodeId, type: task.type || 'image' }]));
    const deadline = Date.now() + 10 * 60 * 1000;
    let completed = 0;
    let failed = 0;
    while (pending.size && Date.now() < deadline) {
      await new Promise((resolve) => window.setTimeout(resolve, 2000));
      for (const [generationId, info] of pending) {
        try {
          const res = await fetch(`/api/generate/${generationId}`, { credentials: 'include' });
          if (!res.ok) continue;
          const body = await res.json();
          const generation = body?.generation;
          if (generation?.status === 'done' && (generation.resultUrl || generation.thumbUrl)) {
            const url = generation.resultUrl || generation.thumbUrl;
            setRfNodes((nodes) => nodes.map((node) => node.id === info.nodeId
              ? {
                ...node,
                data: {
                  ...(node.data as object),
                  url,
                  resultUrl: url,
                  // 文字节点第一次跑出结果后转成对应媒体节点（图片/视频/音频），标题同步更正。
                  ...(String((node.data as NodeData)?.kind) === 'text' ? { kind: info.type } : {}),
                } as unknown as Record<string, unknown>,
              }
              : node));
            pending.delete(generationId);
            completed += 1;
          } else if (generation?.status === 'failed' || generation?.status === 'cancelled') {
            pending.delete(generationId);
            failed += 1;
          }
        } catch { /* 网络抖动时下一轮继续 */ }
      }
    }
    if (completed) {
      markDirty();
      await new Promise((resolve) => window.setTimeout(resolve, 100));
      await save();
    }
    if (completed || failed) flash(`生成完成：${completed} 个成功${failed ? `，${failed} 个失败` : ''}`, 5000);
    else if (pending.size) flash('生成超时，可稍后在历史中查看任务结果', 5000);
  }

  /* ---------------- AI 生成节点 ---------------- */
  /**
   * 对话模式：真接 /api/chat 的流式接口（和主页面 AI 助手同一套）。
   * 第一次发消息时懒创建会话，之后复用同一个 cid，这样上下文能连续。
   * 上游挂掉时后端会推 fallback 事件，这里照实提示，不假装是模型说的。
   */
  const chatSend = async (preset?: string) => {
    const content = String(preset ?? aiText).trim();
    if (!content || chatBusy) return;
    setAiText('');
    setChatBusy(true);
    setChatLog((m) => [...m, { role: 'user', text: content }, { role: 'assistant', text: '' }]);
    const setLast = (text: string, billed?: number) =>
      setChatLog((m) => {
        const next = m.slice();
        for (let i = next.length - 1; i >= 0; i -= 1) {
          if (next[i].role === 'assistant') { next[i] = { role: 'assistant', text, billed: billed ?? next[i].billed }; break; }
        }
        return next;
      });
    try {
      let cid = chatConvRef.current;
      if (!cid) {
        const res = await fetch('/api/chat/conversations', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: content.slice(0, 40) }),
        });
        const d = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(d?.error || `HTTP ${res.status}`);
        cid = String(d?.conversation?.id || '');
        if (!cid) throw new Error('没有返回会话 id');
        chatConvRef.current = cid;
      }
      const res = await fetch(`/api/chat/conversations/${cid}/messages/stream`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      if (!res.ok || !res.body) {
        const d = (await res.json().catch(() => ({}))) as any;
        throw new Error(d?.error || `HTTP ${res.status}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let acc = '';
      setLast('正在思考…');
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf('\n\n')) >= 0) {
          const chunk = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const line = chunk.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          let ev2: any;
          try { ev2 = JSON.parse(line.slice(5).trim()); } catch { continue; }
          if (ev2.type === 'delta') {
            acc += ev2.text;
            setLast(acc);
          } else if (ev2.type === 'fallback') {
            if (!acc) setLast('上游暂时不可用，正在用本地规则回复…');
          } else if (ev2.type === 'done') {
            /* meta.billing 是后端按 token 算的账：{ credits, tokens, model } */
            let billed: number | undefined;
            try {
              const meta = ev2.message?.meta ? JSON.parse(String(ev2.message.meta)) : null;
              const cr = Number(meta?.billing?.credits);
              if (Number.isFinite(cr) && cr > 0) billed = cr;
            } catch { /* meta 不是 JSON 就算了 */ }
            if (ev2.message?.content) setLast(String(ev2.message.content), billed);
          }
        }
      }
      if (!acc) setLast('（没有收到内容）');
    } catch (e: any) {
      setLast('对话失败：' + friendlyError(e));
    } finally {
      setChatBusy(false);
      // 滚到底部
      window.setTimeout(() => {
        const el = chatLogRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, 30);
    }
  };

  /* 统一发送入口放在 aiGenerate 之后（const 不提升，放前面会 ReferenceError） */
  const aiSend = (preset?: string) => (aiMode === 'chat' ? chatSend(preset) : aiGenerate(preset));

  const aiGenerate = async (preset?: string) => {
    const v = String(preset ?? aiText).trim();
    if (!v || aiBusy) return;
    setAiBusy(true);
    setAiText('');
    const id = `p${Date.now().toString(36)}`;
    setRfNodes((ns) => [
      ...ns,
      {
        id,
        type: 'canvasNode',
        position: { x: 140 + (ns.length % 3) * 280, y: 140 + Math.floor(ns.length / 3) * 220 },
        /* status=pending：告诉节点「这张图还在生成」，渲染成加载态而不是深色空节点 */
        data: { kind: 'image', text: v, prompt: v, w: 294, status: 'pending' } as unknown as Record<string, unknown>,
      },
    ]);
    markDirty();
    flash('AI 对话：正在生成…', 10000);
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': `canvas-ai-${id}` },
        body: JSON.stringify({
          modelId: model,
          outputType: 'imageUrl',
          inputs: { prompt: v, aspect_ratio: '1:1' },
        }),
      });
      const d = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(d?.error || `HTTP ${res.status}`);
      const genId = String(d?.generation?.id || '');
      if (!genId) throw new Error('接口没有返回任务 id');
      flash('AI 对话：已提交，等待出图…', 10000);
      const deadline = Date.now() + 10 * 60 * 1000;
      while (Date.now() < deadline) {
        await new Promise((r) => window.setTimeout(r, 3000));
        const r2 = await fetch(`/api/generate/${genId}`);
        if (!r2.ok) continue;
        const body = (await r2.json().catch(() => ({}))) as any;
        const g = body.generation || body;
        if (g.status === 'done' && (g.resultUrl || g.thumbUrl)) {
          const url = g.resultUrl || g.thumbUrl;
          setRfNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...(n.data as object), url, status: 'done' } as unknown as Record<string, unknown> } : n)));
          markDirty();
          flash('AI 对话：已出图');
          break;
        }
        if (g.status === 'failed') {
          /* 标成 failed，节点上会写「生成失败」，不会一直转圈 */
          setRfNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...(n.data as object), status: 'failed' } as unknown as Record<string, unknown> } : n)));
          flash('AI 对话：生成失败', 4000);
          break;
        }
      }
    } catch (e: any) {
      flash(`AI 对话生成失败：${friendlyError(e)}`, 4500);
    } finally {
      setAiBusy(false);
    }
  };

  const submitCanvasFeedback = async () => {
    const content = feedbackText.trim();
    if (!content || feedbackBusy) return;
    setFeedbackBusy(true);
    setFeedbackMsg('');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content, contact: '画布内反馈' }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFeedbackText('');
      setFeedbackMsg('已提交，我们会尽快处理。');
    } catch (e: any) {
      setFeedbackMsg(`提交失败：${e?.message || e}`);
    } finally {
      setFeedbackBusy(false);
    }
  };

  return (
    <div
      data-canvas-editor="1"
      className={`canvas-fly-surface${selectedCount === 1 ? ' has-node-selection' : ''}${selectedCount > 1 ? ' has-multi-selection' : ''}`}
      data-side-panel={leftOpen ? 'open' : 'closed'}
      data-ai-chat-open={aiOpen ? 'true' : 'false'}
      style={{ height: '100%', maxHeight: '100%', minHeight: 0, overflow: 'hidden' }}
    >
      {/* ================= 顶栏（对齐官方 .canvas-fly-toolbar + canvas-bar-chip） ================= */}
      <div
        className="canvas-fly-toolbar"
        role="toolbar"
        aria-label="画布工具栏"
        onClick={(e) => {
          // 只做「点空白处关闭下拉」，不重复 toggle（否则会和按钮 onClick 抵消成 0）
          const el = e.target as HTMLElement | null;
          const chip = el?.closest('[aria-label]') as HTMLElement | null;
          const label = chip?.getAttribute('aria-label') || '';
          if (label === '导出' || label === '分享') return;   // 交给 summary 自己处理
          // 点空白处：关掉所有已展开的下拉
          document.querySelectorAll('details.canvas-dropdown[open]').forEach((d) => d.removeAttribute('open'));
        }}
      >
        <div className="canvas-fly-toolbar__leading">
          <a
            className="canvas-bar-chip canvas-bar-chip--icon canvas-fly-toolbar__back"
            title="返回空间列表"
            aria-label="返回空间列表"
            href="/canvas"
            onClick={(e) => { e.preventDefault(); router.push('/canvas'); }}
          >
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </a>
          <div className="canvas-fly-toolbar__crumbs">
            <a className="canvas-crumb" href="/canvas" title="返回空间列表" onClick={(e) => { e.preventDefault(); router.push('/canvas'); }}>
              <svg className="canvas-crumb__icon" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width={7} height={7} x={3} y={3} rx={1} />
                <rect width={7} height={7} x={14} y={3} rx={1} />
                <rect width={7} height={7} x={14} y={14} rx={1} />
                <rect width={7} height={7} x={3} y={14} rx={1} />
              </svg>
              <span className="canvas-fly-toolbar__crumb-label">我的空间</span>
            </a>
            <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: 'var(--mag-faint, #6b6e76)', flexShrink: 0 }}>
              <path d="m9 18 6-6-6-6" />
            </svg>
            <span
              className="canvas-title"
              role="button"
              aria-label="点击重命名"
              data-canvas-title="1"
              tabIndex={0}
              onClick={() => onRename?.()}
              onKeyDown={(e) => { if (e.key === 'Enter') onRename?.(); }}
            >
              {spaceTitle || 'Untitled space'}
            </span>
          </div>
        </div>

        <div className="canvas-fly-toolbar__actions">
          <button
            type="button"
            className="canvas-bar-chip canvas-ai-chat-toggle"
            aria-label={aiOpen ? '关闭 AI 对话' : '打开 AI 对话'}
            aria-pressed={aiOpen}
            data-canvas-act="ai"
            onClick={() => setAiOpen((v) => !v)}
          >
            AI 对话
          </button>
          <button
            type="button"
            className="canvas-bar-chip canvas-fly-toolbar__run"
            aria-label="运行全图"
            data-canvas-act="run-all"
            disabled={running}
            onClick={() => void runAll()}
            style={{ opacity: running ? 0.65 : 1 }}
          >
            {running ? '运行中…' : '运行全图'}
          </button>
          <span className="canvas-fly-toolbar__balance">
            <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: '50%', background: 'linear-gradient(135deg,#ffd24a,#ff9d1f)', display: 'inline-block', marginRight: 6 }} />
            <span data-canvas-credits="1" style={{ fontSize: 13, fontWeight: 600 }}>
              {credits != null ? `${credits} 币` : '— 币'}
            </span>
          </span>
          <details className="canvas-fly-toolbar__export canvas-dropdown" style={{ position: 'relative' }}>
            <summary
              className="canvas-bar-chip canvas-bar-chip--icon"
              title="导出"
              aria-label="导出"
              aria-haspopup="menu"
              data-canvas-act="export"
            >
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <path d="M7 10l5 5 5-5" /><path d="M12 15V3" />
              </svg>
            </summary>
            <div className="canvas-export-menu" role="menu" data-canvas-export-menu="1">
              <button
                type="button" role="menuitem" className="canvas-export-menu__item"
                data-canvas-export="png"
                onClick={() => flash('导出 PNG 截图（占位）')}
              >
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width={18} height={18} x={3} y={3} rx={2} /><circle cx={9} cy={9} r={2} /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                </svg>
                导出 PNG 截图
              </button>
              <button
                type="button" role="menuitem" className="canvas-export-menu__item"
                data-canvas-export="json"
                onClick={() => { void exportJson(); }}
              >
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z" /><path d="M15 2v5h5" /><path d="M9 13h6M9 17h4" />
                </svg>
                导出 JSON 工作流
              </button>
            </div>
          </details>
          <details className="canvas-fly-toolbar__share canvas-dropdown" style={{ position: 'relative' }}>
            <summary
              className="canvas-bar-chip canvas-bar-chip--icon"
              title="分享"
              aria-label="分享"
              aria-haspopup="dialog"
              data-canvas-act="share"
            >
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx={18} cy={5} r={3} /><circle cx={6} cy={12} r={3} /><circle cx={18} cy={19} r={3} />
                <path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" />
              </svg>
            </summary>
            <div className="canvas-share-popover" role="dialog" data-canvas-share="1">
              <h4>公开只读分享</h4>
              <p>任何人凭链接可只读查看</p>
              <div className="canvas-share-popover__row">
                <input
                  readOnly
                  aria-label="分享链接"
                  data-canvas-share-url="1"
                  value={typeof window !== 'undefined' ? window.location.href : ''}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button
                  type="button"
                  data-canvas-share-copy="1"
                  onClick={() => {
                    const url = typeof window !== 'undefined' ? window.location.href : '';
                    void navigator.clipboard?.writeText(url).catch(() => {});
                    flash('分享链接已复制');
                  }}
                >
                  复制
                </button>
              </div>
            </div>
          </details>
          <span className="canvas-fly-toolbar__account" aria-hidden="true" style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,#ff6aa8,#7b8cff)', display: 'inline-block' }} />
        </div>
      </div>

      {/* ================= 主体：画布铺满，左右浮层 absolute ================= */}
      <div className="canvas-fly-stage">
        {/* 左栏（官方 .canvas-side-panel + 内含 nav.canvas-side-rail） */}
        <div
          className="canvas-side-panel"
          data-canvas-left-rail="1"
          data-collapsed={leftOpen ? 'false' : 'true'}
          data-side-panel={leftOpen ? 'open' : 'closed'}
          data-closing={leftOpen ? 'false' : 'true'}
          data-panel={sideTab === 'outline' ? 'nodes' : sideTab === 'assets' ? 'assets' : sideTab === 'history' ? 'history' : 'tasks'}
          data-expanded={panelExpanded ? 'true' : 'false'}
          role="region"
          aria-labelledby="canvas-side-panel-title"
          style={{ position: 'absolute' }}
        >
          {/* 官方 nav.canvas-side-rail：添加 / 节点 / 素材 / 历史 / 任务 / 收起 */}
          <nav
            data-collapsed={leftOpen ? 'false' : 'true'}
            className="canvas-side-rail"
            aria-label="画布功能"
            onMouseOver={(e) => {
              const btn = (e.target as HTMLElement).closest('[aria-label]') as HTMLElement | null;
              if (!btn || !btn.closest('.canvas-side-rail')) return;
              const label = btn.getAttribute('aria-label') || '';
              if (!label) return;
              const r = btn.getBoundingClientRect();
              setRailTip({ label, desc: RAIL_TIPS[label] || '', top: Math.round(r.top) });
            }}
            onMouseLeave={() => setRailTip(null)}
          >
            <span className="canvas-side-rail__indicator" aria-hidden="true" />
            <div className="canvas-side-rail__items">
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="canvas-side-rail__button canvas-side-rail__item canvas-side-rail__button--primary"
                  aria-label="添加"
                  aria-pressed={addOpen}
                  data-canvas-tool="添加"
                  onClick={() => setAddOpen((v) => !v)}
                >
                  +
                </button>
                {addOpen ? (
                <div className="canvas-add-menu" data-canvas-add-menu="1">
                  {([
                    ['image', '▣', '图片'],
                    ['videoGen', '▶', '视频'],
                    ['text', '✎', '文字'],
                    ['audio', '♪', '音频'],
                    ['videoUpscale', '⤢', '超分'],
                  ] as const).map(([k, g, label]) => (
                    <button
                      key={k}
                      type="button"
                      className="canvas-add-menu__item"
                      data-canvas-add={k}
                      onClick={() => addNode(k)}
                      title={`加${label}节点`}
                    >
                      <span aria-hidden="true" className="canvas-add-menu__glyph">{g}</span>
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              </div>

              <span className="canvas-side-rail__divider canvas-side-rail__item" aria-hidden="true" />

              <div className="canvas-side-rail__entries">
                <button
                  type="button"
                  className="canvas-side-rail__button canvas-side-rail__item"
                  aria-label="节点"
                  aria-pressed={leftOpen && sideTab === 'outline'}
                  data-canvas-tool="节点"
                  onClick={() => { setSideTab('outline'); setLeftOpen(true); }}
                >
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect width={7} height={7} x={3} y={3} rx={1} />
                    <rect width={7} height={7} x={14} y={14} rx={1} />
                    <path d="M10 6h4a2 2 0 0 1 2 2v6" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="canvas-side-rail__button canvas-side-rail__item"
                  aria-label="素材"
                  aria-pressed={leftOpen && sideTab === 'assets'}
                  data-canvas-tool="素材"
                  onClick={() => { setSideTab('assets'); setLeftOpen(true); }}
                >
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect width={18} height={18} x={3} y={3} rx={2} />
                    <circle cx={9} cy={9} r={2} />
                    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="canvas-side-rail__button canvas-side-rail__item"
                  aria-label="历史"
                  aria-pressed={leftOpen && sideTab === 'history'}
                  data-canvas-tool="历史"
                  onClick={() => { setSideTab('history'); setLeftOpen(true); }}
                >
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx={12} cy={12} r={9} />
                    <path d="M12 7v5l3 2" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="canvas-side-rail__button canvas-side-rail__item"
                  aria-label="任务"
                  aria-pressed={leftOpen && sideTab === 'tasks'}
                  data-canvas-tool="任务"
                  onClick={() => { setSideTab('tasks'); setLeftOpen(true); }}
                >
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 11l3 3L22 4" />
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  </svg>
                </button>
              </div>

              <span className="canvas-side-rail__divider canvas-side-rail__item" aria-hidden="true" />

              <button
                type="button"
                className="canvas-side-rail__collapse canvas-side-rail__item"
                aria-label="收起侧边栏"
                data-canvas-tool="收起"
                onClick={() => setLeftOpen(false)}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
            </div>
            {!leftOpen ? (
              <button
                type="button"
                className="canvas-side-rail__expand"
                aria-label="展开侧边栏"
                onClick={() => setLeftOpen(true)}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            ) : null}
          </nav>

          {/* 侧栏 hover 提示（官方 .canvas-rail-tip） */}
          <div
            className="canvas-rail-tip"
            data-open={railTip ? 'true' : 'false'}
            style={railTip ? { top: railTip.top } : undefined}
            role="tooltip"
          >
            {railTip ? (
              <>
                <strong className="canvas-rail-tip__title">{railTip.label}</strong>
                {railTip.desc ? <span className="canvas-rail-tip__desc">{railTip.desc}</span> : null}
              </>
            ) : null}
          </div>

          {/* 内容区（展开时，对齐官方 aside#canvas-side-panel） */}
          {leftOpen ? (
            <div className="canvas-side-panel__content" data-panel-content={sideTab}>
              <div className="canvas-side-panel__header">
                <h2 id="canvas-side-panel-title" data-side-panel-title="1">
                  {sideTab === 'outline' ? '画布节点'
                    : sideTab === 'assets' ? '我的素材'
                    : sideTab === 'history' ? '生成历史'
                    : '画布任务'}
                </h2>
                {sideTab === 'assets' || sideTab === 'history' ? (
                  <span className="canvas-side-panel__count">
                    {sideTab === 'assets' ? '0' : '0'}
                  </span>
                ) : null}
                <div className="canvas-side-panel__actions">
                  {sideTab === 'assets' || sideTab === 'history' ? (
                    <button
                      type="button"
                      className="canvas-side-panel__icon-button canvas-library__expand"
                      title="展开面板"
                      aria-label="展开面板"
                      aria-pressed={panelExpanded}
                      onClick={() => setPanelExpanded((v) => !v)}
                    >
                      <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M15 3h6v6" /><path d="m21 3-7 7" /><path d="m3 21 7-7" /><path d="M9 21H3v-6" />
                      </svg>
                    </button>
                  ) : null}
                  <button type="button" className="canvas-side-panel__icon-button" title="关闭侧面板" aria-label="关闭侧面板" onClick={() => setLeftOpen(false)}>
                    <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M18 6 6 18" /><path d="m6 6 12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* 节点面板：搜索 + 类型筛选 + 列表 */}
              {sideTab === 'outline' ? (
                <>
                  <div className="canvas-search-controls nokey">
                    <input
                      type="search"
                      aria-label="搜索节点名称或内容"
                      placeholder="搜索节点名称或内容"
                      autoComplete="off"
                      value={nodeQuery}
                      onChange={(e) => setNodeQuery(e.target.value)}
                      data-node-search="1"
                    />
                    <span data-node-kind-filter="1" style={{ display: 'inline-flex' }}>
                      <AdminSelect
                        ariaLabel="全部节点类型"
                        value={nodeKindFilter}
                        onChange={setNodeKindFilter}
                        options={[
                          { value: 'all', label: '全部节点类型' },
                          { value: 'text', label: '文字' },
                          { value: 'imageGen', label: '图片生成器' },
                          { value: 'videoGen', label: '视频生成器' },
                          { value: 'videoUpscale', label: '视频超分' },
                          { value: 'videoDepth', label: '视频转白膜' },
                          { value: 'upload', label: '上传 / 参考' },
                          { value: 'output', label: '输出' },
                          { value: 'frame', label: '画框' },
                          { value: 'sticky', label: '便签' },
                        ]}
                        minWidth={148}
                        style={{ height: 30, borderRadius: 8, fontSize: 12.5 }}
                      />
                    </span>
                  </div>
                  <div className="canvas-node-list canvas-side-panel__scroll">
                    <p className="canvas-node-list__count" aria-live="polite" data-node-list-count="1">
                      {filteredNodes.length} / {rfNodes.length}
                    </p>
                    {filteredNodes.length === 0 ? (
                      <div style={{ padding: '14px 6px', fontSize: 12.5, color: 'var(--mag-muted)', lineHeight: 1.8 }}>
                        {rfNodes.length === 0 ? '画布还没有节点。用左侧「+」添加，或把素材拖进来。' : '没有匹配的节点。'}
                      </div>
                    ) : (
                      filteredNodes.map(({ node, index }) => {
                        const nd = (node.data || {}) as unknown as NodeData;
                        const mm = metaOf(nd.kind);
                        const isSel = Boolean(node.selected);
                        return (
                          <button
                            key={node.id}
                            type="button"
                            className="canvas-node-list__row"
                            aria-pressed={isSel}
                            aria-label={`定位到节点: ${mm.label}节点 ${index + 1}`}
                            data-node-row={node.id}
                            onClick={() => {
                              try { rf.setCenter(node.position.x + 110, node.position.y + 100, { zoom: 1, duration: 280 }); } catch { /* ignore */ }
                              setRfNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === node.id })));
                            }}
                          >
                            <span aria-hidden="true" style={{ color: mm.color, flexShrink: 0, fontSize: 18, lineHeight: 1 }}>
                              {mm.glyph}
                            </span>
                            <span>
                              <strong>{mm.label}节点 {index + 1}</strong>
                              <small>{nd.kind === 'videoGen' ? '视频生成器' : nd.kind === 'videoUpscale' ? '视频超分' : nd.kind === 'videoDepth' ? '视频转白膜' : nd.kind === 'audio' ? '音频生成器' : nd.kind === 'image' ? '图片生成器' : mm.label}</small>
                            </span>
                            <svg className="canvas-node-list__locate" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <line x1={2} x2={5} y1={12} y2={12} /><line x1={19} x2={22} y1={12} y2={12} />
                              <line x1={12} x2={12} y1={2} y2={5} /><line x1={12} x2={12} y1={19} y2={22} />
                              <circle cx={12} cy={12} r={7} /><circle cx={12} cy={12} r={3} />
                            </svg>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              ) : (
                <div className="canvas-side-panel__body">
                  {sideTab === 'assets' ? (
                    /* 官方 canvas-library：tabs（图片/视频 + 滑动 thumb）→ meta（计数 + 刷新）
                       → scroll（按日期分组的 day-head + 缩略图 grid + tile + add 胶囊）。
                       规则全是运行时内联注入的，editor.css 搜不到，数值取自官方 live computed。 */
                    <div className="canvas-library" data-canvas-library="1">
                      <div className="canvas-library__tabs">
                        <span
                          className="canvas-library__tab-thumb" aria-hidden="true"
                          style={{
                            width: 'calc(50% - 1px)',
                            transform: uploadTab === 'image' ? 'none' : 'translateX(calc(100% + 2px))',
                          }}
                        />
                        <button
                          type="button" className="canvas-library__tab"
                          aria-selected={uploadTab === 'image'} onClick={() => setUploadTab('image')}
                        >
                          图片
                        </button>
                        <button
                          type="button" className="canvas-library__tab"
                          aria-selected={uploadTab === 'video'} onClick={() => setUploadTab('video')}
                        >
                          视频
                        </button>
                      </div>
                      <div className="canvas-library__meta">
                        <span>
                          已加载 {libraryView.total} / {libraryView.total} 个
                          {uploadTab === 'image' ? '图片' : '视频'}素材
                        </span>
                        <button
                          type="button" className="canvas-library__refresh"
                          onClick={() => setUploadSeq((v) => v + 1)}
                        >
                          刷新
                        </button>
                      </div>
                      <div className="canvas-library__scroll">
                        {libraryView.groups.length === 0 ? (
                          <div style={{ padding: '18px 6px', fontSize: 12.5, color: 'var(--mag-muted)', lineHeight: 1.8 }}>
                            还没有上传素材。<br />把图片 / 视频 / 音频拖到画布，或点「+」上传。
                          </div>
                        ) : libraryView.groups.map((g) => (
                          <section key={g.day} className="canvas-library__day">
                            <h4 className="canvas-library__day-head">{g.day}</h4>
                            <div className="canvas-library__grid">
                              {g.items.map((u) => (
                                <button
                                  key={u.id} type="button" className="canvas-library__tile"
                                  title={u.name} aria-label={`添加素材到画布: ${u.name}`}
                                  onClick={() => addAssetToCanvas(u)}
                                >
                                  <span className="canvas-media-preview">
                                    {/* 素材库里也有视频，<img src=".mp4"> 只会白块，按 mime 分流 */}
                                    <MediaThumb alt={`素材预览：${u.name}`} src={u.url} kind={u.mime} hoverPlay={false} />
                                  </span>
                                  <span className="canvas-library__add" aria-hidden="true">
                                    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M5 12h14" /><path d="M12 5v14" />
                                    </svg>
                                    <span>添加</span>
                                  </span>
                                </button>
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div style={{ padding: '18px 6px', fontSize: 12.5, color: 'var(--mag-muted)', lineHeight: 1.8 }}>
                      {sideTab === 'history'
                        ? <>还没有生成历史。<br />运行节点后，结果会出现在这里。</>
                        : <>还没有运行中的任务。<br />点顶栏「运行全图」开始生成。</>}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* 画布 */}
        <div style={{ position: 'absolute', inset: 0, minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
          <div
            data-canvas-surface="1"
            onDragOver={(e) => {
              const kinds = Array.from(e.dataTransfer?.types || []);
              if (!kinds.includes('Files') && !kinds.includes('text/uri-list')) return;
              e.preventDefault();
              if (!dropping) setDropping(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setDropping(false);
            }}
            onDrop={(e) => void onDrop(e)}
            style={{
              position: 'relative', minHeight: 0, overflow: 'hidden',
              outline: dropping ? '2px dashed rgba(226,64,138,.8)' : 'none',
              outlineOffset: dropping ? -4 : 0,
            }}
          >
            <NodeScaleContext.Provider value={zoomPct / 100}>
            <NodeUpdateContext.Provider value={updateNodeData}>
            <NodeActionContext.Provider value={onNodeAction}>
            <NodeModelsContext.Provider value={catalog}>
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              style={{
                background: 'var(--bg-primary, #0b0e12)',
              } as React.CSSProperties}
              onNodesChange={(c) => {
                onNodesChange(c);
                if (c.some((x) => x.type === 'position' || x.type === 'remove')) markDirty();
              }}
              onEdgesChange={(c) => {
                onEdgesChange(c);
                if (c.some((x) => x.type === 'remove' || x.type === 'add')) markDirty();
              }}
              onConnect={onConnect}
              onConnectStart={onConnectStart}
              onConnectEnd={onConnectEnd}
      /* 右键：三种上下文分别开菜单，blank / node / edge 的菜单项不一样 */
      onPaneContextMenu={(e: any) => {
        e.preventDefault();
        const sel = rfNodesRef.current.filter((n) => n.selected);
        setCtxMenu({ kind: sel.length > 1 ? 'multi' : 'pane', x: e.clientX, y: e.clientY, ids: sel.map((n) => n.id) } as any);
      }}
      onNodeContextMenu={(e: any, node: any) => {
        e.preventDefault();
        const sel = rfNodesRef.current.filter((n) => n.selected);
        setCtxMenu(sel.length > 1 && sel.some((n) => n.id === node.id)
          ? { kind: 'multi', x: e.clientX, y: e.clientY, ids: sel.map((n) => n.id) }
          : { kind: 'node', x: e.clientX, y: e.clientY, id: node.id });
      }}
      onEdgeContextMenu={(e: any, edge: any) => {
        e.preventDefault();
        setCtxMenu({ kind: 'edge', x: e.clientX, y: e.clientY, id: edge.id });
      }}
              panOnDrag={panMode}
              selectionOnDrag={!panMode}
              nodeTypes={nodeTypes}
              edgeTypes={EDGE_TYPES}
              fitView
              fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
              minZoom={0.25}
              maxZoom={2}
              onMoveStart={() => { setCtxMenu(null); setWirePicker(null); }}
      onMoveEnd={(_, vp) => setZoomPct(Math.round(vp.zoom * 100))}
              proOptions={{ hideAttribution: true }}
            >
              {/* 官方用 className 换成 radial-gradient 点阵，不用 variant="dots" */}
              {gridVisible ? (
                <Background className="canvas-dot-grid" gap={24} size={1} color="transparent" />
              ) : null}
              {lighting && typeof document !== 'undefined' ? createPortal(
                <div className={`space-lighting${lightingOut ? ' is-out' : ''}`} aria-hidden="true">
                  <iframe src="/intro/sanhe-lighting.html" title="SANHE AI" />
                </div>,
                document.body,
              ) : null}
              {pending && typeof document !== 'undefined' ? createPortal(
                <svg className="wire-pending" aria-hidden="true">
                  <path
                    d={`M ${pending.sx},${pending.sy} C ${pending.sx + Math.max(40, Math.abs(cursorXY.x - pending.sx) / 2)},${pending.sy} ${cursorXY.x - Math.max(40, Math.abs(cursorXY.x - pending.sx) / 2)},${cursorXY.y} ${cursorXY.x},${cursorXY.y}`}
                    fill="none"
                    strokeDasharray="6 6"
                    stroke={wireCfg.acc || '#e0409a'}
                    strokeWidth={2}
                    strokeLinecap="round"
                    style={{ filter: `drop-shadow(0 0 ${wireCfg.glow}px ${wireCfg.acc})` }}
                  />
                  <circle cx={cursorXY.x} cy={cursorXY.y} r={5} fill="none" stroke={wireCfg.acc || '#e0409a'} strokeWidth={1.5} strokeDasharray="3 3" />
                </svg>,
                document.body,
              ) : null}
              {wirePicker && typeof document !== 'undefined' ? createPortal(
                <>
                  {/* 拖线松手后保持虚线连到菜单位置，与目标效果一致 */}
                  <svg className="wire-pending" aria-hidden="true">
                    <path
                      d={`M ${wirePicker.sx},${wirePicker.sy} C ${wirePicker.sx + (wirePicker.direction === 'from-target' ? -1 : 1) * Math.max(40, Math.abs(wirePicker.clientX - wirePicker.sx) / 2)},${wirePicker.sy} ${wirePicker.clientX + (wirePicker.direction === 'from-target' ? 1 : -1) * Math.max(40, Math.abs(wirePicker.clientX - wirePicker.sx) / 2)},${wirePicker.clientY} ${wirePicker.clientX},${wirePicker.clientY}`}
                      fill="none"
                      strokeDasharray="6 6"
                      stroke={wireCfg.acc || '#e0409a'}
                      strokeWidth={2}
                      strokeLinecap="round"
                      style={{ filter: `drop-shadow(0 0 ${wireCfg.glow}px ${wireCfg.acc})` }}
                    />
                  </svg>
                  {/* 点击空白遮罩关闭 */}
                  <div
                    onMouseDown={() => setWirePicker(null)}
                    style={{ position: 'fixed', inset: 0, zIndex: 9998 }}
                  />
                  {/* 快捷节点选择菜单 */}
                  <div
                    role="dialog"
                    aria-label="选择要连接的节点"
                    onMouseDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setWirePicker(null);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setWirePickerIdx((i) => (wirePickerOptions.length ? (i + 1) % wirePickerOptions.length : 0));
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setWirePickerIdx((i) => (wirePickerOptions.length ? (i - 1 + wirePickerOptions.length) % wirePickerOptions.length : 0));
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        const pick = wirePickerOptions[wirePickerIdx];
                        if (pick) createNodeFromWire(pick.kind);
                      }
                    }}
                    style={{
                      position: 'fixed',
                      left: Math.max(12, Math.min(wirePicker.clientX, window.innerWidth - 236)),
                      top: Math.max(12, Math.min(wirePicker.clientY, window.innerHeight - 280)),
                      width: 224,
                      zIndex: 9999,
                      borderRadius: 14,
                      background: 'var(--bg-elevated, #181c24)',
                      border: '1px solid var(--border, rgba(255,255,255,.12))',
                      boxShadow: '0 14px 36px rgba(0,0,0,.32), 0 2px 8px rgba(0,0,0,.18)',
                      overflow: 'hidden',
                      color: 'var(--text-primary, #f3f4f6)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,.08))' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5, flexShrink: 0 }}>
                        <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
                      </svg>
                      <input
                        ref={wirePickerInputRef}
                        type="text"
                        value={wirePickerQuery}
                        onChange={(e) => setWirePickerQuery(e.target.value)}
                        placeholder="搜索"
                        style={{
                          width: '100%',
                          border: 0,
                          outline: 'none',
                          background: 'transparent',
                          color: 'inherit',
                          fontSize: 13,
                        }}
                      />
                    </div>
                    <div style={{ padding: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {wirePickerOptions.length === 0 ? (
                        <div style={{ padding: '10px 8px', fontSize: 12, opacity: 0.5, textAlign: 'center' }}>无匹配节点</div>
                      ) : (
                        wirePickerOptions.map((opt, idx) => {
                          const active = idx === wirePickerIdx;
                          const m = metaOf(opt.kind);
                          return (
                            <button
                              key={opt.kind}
                              type="button"
                              onMouseEnter={() => setWirePickerIdx(idx)}
                              onClick={() => createNodeFromWire(opt.kind)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                width: '100%',
                                padding: '8px 10px',
                                border: 0,
                                borderRadius: 9,
                                cursor: 'pointer',
                                textAlign: 'left',
                                fontSize: 13,
                                fontWeight: active ? 600 : 400,
                                color: 'inherit',
                                background: active ? 'color-mix(in srgb, var(--accent-pink, #ff58ae) 14%, transparent)' : 'transparent',
                                transition: 'background .12s ease',
                              }}
                            >
                              <span style={{ width: 18, textAlign: 'center', fontSize: 14, color: active ? 'var(--accent-pink, #ff58ae)' : 'var(--text-secondary, #9ca3af)' }}>
                                {m.glyph}
                              </span>
                              <span>{opt.label}</span>
                            </button>
                          );
                        })
                      )}
                    </div>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: 12,
                      padding: '7px 12px',
                      fontSize: 11,
                      opacity: 0.55,
                      borderTop: '1px solid var(--border-subtle, rgba(255,255,255,.08))',
                    }}>
                      <span>↑↓ Navigate</span>
                      <span>↵ Insert</span>
                    </div>
                  </div>
                </>,
                document.body,
              ) : null}
              {minimapVisible ? (
                <MiniMap
                pannable
                zoomable
                position="bottom-left"
                style={{
                  background: 'var(--bg-card, rgba(18,22,28,.88))',
                  border: '1px solid var(--border, #2a3340)',
                }}
                maskColor="rgba(128,128,128,.16)"
                nodeColor={(n) => {
                  const k = String(((n.data || {}) as unknown as NodeData).kind || 'image');
                  return metaOf(k).color;
                }}

                />
              ) : null}
              {/* MiniMap 连线层（官方 .canvas-minimap-edges / .canvas-minimap-edge）。
                  叠在 minimap 之上、位置/尺寸/显隐跟随它；viewBox 与 minimap 的 svg 同步，
                  而 minimap 的 viewBox 就是画布坐标系，所以节点 position 可直接当坐标。 */}
              {minimapVisible && mmViewBox ? (
                <svg
                  className="canvas-minimap-edges"
                  viewBox={mmViewBox}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {rfEdges.map((e) => {
                    const a = rfNodes.find((n) => n.id === e.source);
                    const b = rfNodes.find((n) => n.id === e.target);
                    if (!a || !b) return null;
                    const ad = (a.data || {}) as unknown as NodeData;
                    const bd = (b.data || {}) as unknown as NodeData;
                    const x1 = a.position.x + Number(ad.w ?? 294);
                    const y1 = a.position.y + Number(ad.h ?? 200) / 2;
                    const x2 = b.position.x;
                    const y2 = b.position.y + Number(bd.h ?? 200) / 2;
                    const dx = Math.max(24, Math.abs(x2 - x1) * 0.5);
                    const d = `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
                    return <path key={e.id} className="canvas-minimap-edge" d={d} />;
                  })}
                </svg>
              ) : null}
            </ReactFlow>
            {/* 画布右键菜单 —— 视觉沿用左侧「+」那套 .canvas-add-menu，
                只是改成 fixed 定位跟着鼠标走，并按上下文给不同菜单项。 */}
            {ctxMenu ? (
              <div
                className="canvas-ctx-menu"
                data-canvas-ctx-menu="1"
                style={{ left: Math.min(ctxMenu.x, window.innerWidth - 210), top: Math.min(ctxMenu.y, window.innerHeight - 260) }}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {ctxMenu.kind === 'pane' ? (
                  <>
                    <div className="canvas-ctx-menu__group-label">新建节点</div>
                    {([
                      ['image', '▣', '图片节点'],
                      ['videoGen', '▶', '视频节点'],
                      ['audio', '♪', '音频节点'],
                      ['text', '✎', '文本节点'],
                    ] as const).map(([k, g, label]) => (
                      <button
                        key={k}
                        type="button"
                        className="canvas-ctx-menu__item"
                        onClick={() => { addNode(k); setCtxMenu(null); }}
                      >
                        <span className="canvas-ctx-menu__glyph" aria-hidden="true">{g}</span>
                        <span>{label}</span>
                      </button>
                    ))}
                    <span className="canvas-ctx-menu__sep" />
                    <button
                      type="button"
                      className="canvas-ctx-menu__item"
                      onClick={() => { setCtxMenu(null); void pasteFromClipboard(); }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">⎘</span>
                      <span>粘贴图片</span>
                      <span className="canvas-ctx-menu__hint">Ctrl+V</span>
                    </button>
                    <span className="canvas-ctx-menu__sep" />
                    <button type="button" className="canvas-ctx-menu__item" onClick={() => { fitCanvas(); setCtxMenu(null); }}>
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">⤢</span>
                      <span>适应视图</span>
                      <span className="canvas-ctx-menu__hint">D</span>
                    </button>
                    <button type="button" className="canvas-ctx-menu__item" onClick={() => { tidyCanvas(); setCtxMenu(null); }}>
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">⌗</span>
                      <span>整理画布</span>
                      <span className="canvas-ctx-menu__hint">T</span>
                    </button>
                  </>
                ) : null}

                {ctxMenu.kind === 'node' ? (
                  <>
                    <button
                      type="button"
                      className="canvas-ctx-menu__item"
                      onClick={() => { void runAll([ctxMenu.id]); setCtxMenu(null); }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">▶</span>
                      <span>运行此节点</span>
                    </button>
                    <button
                      type="button"
                      className="canvas-ctx-menu__item"
                      onClick={() => { onNodeAction('duplicate', ctxMenu.id); setCtxMenu(null); }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">⧉</span>
                      <span>复制节点</span>
                    </button>
                    <span className="canvas-ctx-menu__sep" />
                    <button
                      type="button"
                      className="canvas-ctx-menu__item"
                      onClick={() => { void copyNodeImage(ctxMenu.id); setCtxMenu(null); }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">⎘</span>
                      <span>复制图片</span>
                    </button>
                    <button
                      type="button"
                      className="canvas-ctx-menu__item"
                      onClick={() => { void downloadNodeMedia(ctxMenu.id); setCtxMenu(null); }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">↓</span>
                      <span>下载素材</span>
                    </button>
                    <span className="canvas-ctx-menu__sep" />
                    <button
                      type="button"
                      className="canvas-ctx-menu__item canvas-ctx-menu__item--danger"
                      onClick={() => { onNodeAction('delete', ctxMenu.id); setCtxMenu(null); }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">✕</span>
                      <span>删除节点</span>
                      <span className="canvas-ctx-menu__hint">Del</span>
                    </button>
                  </>
                ) : null}

                {ctxMenu.kind === 'edge' ? (
                  <>
                    <button
                      type="button"
                      className="canvas-ctx-menu__item canvas-ctx-menu__item--danger"
                      onClick={() => {
                        pushHistory();
                        setRfEdges((es) => es.filter((e) => e.id !== ctxMenu.id));
                        markDirty();
                        setCtxMenu(null);
                        flash('已删除连线');
                      }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">✕</span>
                      <span>删除连线</span>
                    </button>
                    <button
                      type="button"
                      className="canvas-ctx-menu__item"
                      onClick={() => {
                        pushHistory();
                        setRfEdges((es) =>
                          es.map((e) =>
                            e.id === ctxMenu.id
                              ? { ...e, source: e.target, target: e.source, sourceHandle: e.targetHandle, targetHandle: e.sourceHandle }
                              : e,
                          ),
                        );
                        markDirty();
                        setCtxMenu(null);
                        flash('已反转连线方向');
                      }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">⇄</span>
                      <span>反转方向</span>
                    </button>
                  </>
                ) : null}

                {ctxMenu.kind === 'multi' ? (
                  <>
                    <div className="canvas-ctx-menu__group-label">已选中 {ctxMenu.ids.length} 个</div>
                    <button
                      type="button"
                      className="canvas-ctx-menu__item"
                      onClick={() => { void runAll(ctxMenu.ids); setCtxMenu(null); }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">▶</span>
                      <span>运行选中</span>
                    </button>
                    <span className="canvas-ctx-menu__sep" />
                    <button
                      type="button"
                      className="canvas-ctx-menu__item canvas-ctx-menu__item--danger"
                      onClick={() => { deleteSelected(); setCtxMenu(null); }}
                    >
                      <span className="canvas-ctx-menu__glyph" aria-hidden="true">✕</span>
                      <span>删除选中</span>
                      <span className="canvas-ctx-menu__hint">Del</span>
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
            </NodeModelsContext.Provider>
            </NodeActionContext.Provider>
            </NodeUpdateContext.Provider>
            </NodeScaleContext.Provider>
            {rfNodes.length === 0 && (
              /* 空画布引导（官方 .canvas-empty-*，实测自官方 live DOM + document.styleSheets）
                 外层 root 是 flex 居中、占满画布区；content 是三列 grid
                 （186px / minmax(0,1fr) / 186px）+ rows=2、gap 14px 32px、
                 width calc(100% - 152px)、max-width 1120px；
                 .canvas-empty-cards 用 display:contents 让 4 张卡直接落到网格上，
                 每张卡用 grid-area 定位（1/1、2/1、1/3、2/3）。
                 官方 headline 里其实是一块 468x236 的 <canvas> 动画，这里降级为文字。 */
              <div className="canvas-empty-root" data-canvas-empty="1" data-panel-open={leftOpen ? 'true' : 'false'} data-ai-open={aiOpen ? 'true' : 'false'} onPointerDownCapture={() => setIntroPlaying(false)} onClickCapture={() => setIntroPlaying(false)}>
                <div className="canvas-empty-content">
                  <div className="canvas-empty-headline">
                    {dropping ? (
                      <p className="canvas-empty-headline__sub">松开即可放入素材</p>
                    ) : !lighting && introPlaying && introEnabled ? (
                      <CanvasIntroParticles config={{ color: 4, ...(introCfg || {}) }} />
                    ) : (
                      <>
                        <h2 className="canvas-empty-headline__title">SanHe AI — 空间已就绪</h2>
                        <p className="canvas-empty-headline__sub">选择第一个节点，开始创作</p>
                      </>
                    )}
                  </div>
                  <div className="canvas-empty-cards">
                    {[
                      {
                        kind: 'text', name: '文字', desc: '输入提示词，驱动生成节点', tone: '#9c82e5',
                        icon: (<><path d="M12 4v16" /><path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2" /><path d="M9 20h6" /></>),
                      },
                      {
                        kind: 'upload', name: '素材', desc: '上传本地文件到画布', tone: '#8f8f8f',
                        icon: (<><path d="M12 3v12" /><path d="m17 8-5-5-5 5" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /></>),
                      },
                      {
                        kind: 'image', name: '图片生成器', desc: '用文字提示生成图片', tone: '#6f8bf7',
                        icon: (<><rect width="18" height="18" x="3" y="3" rx="2" ry="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></>),
                      },
                      {
                        kind: 'videoGen', name: '视频生成器', desc: '用文字提示生成视频', tone: '#2fb9a0',
                        icon: (<><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" /><rect x="2" y="6" width="14" height="12" rx="2" /></>),
                      },
                    ].map((c) => (
                      <button
                        key={c.kind} type="button" className="canvas-empty-card"
                        data-canvas-empty-card={c.kind} onClick={() => addNode(c.kind)}
                      >
                        <span className="canvas-empty-card__icon" style={{ background: `${c.tone}1f`, color: c.tone }}>
                          <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            {c.icon}
                          </svg>
                        </span>
                        <span className="canvas-empty-card__title">{c.name}</span>
                        <span className="canvas-empty-card__desc">{c.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 底栏（对齐官方 .canvas-fly-bottom-bar + canvas-dock-*） */}
          <div
            data-canvas-bottom-bar="1"
            className="canvas-fly-bottom-bar"
            data-collapsed={dockCollapsed ? 'true' : 'false'}
          >
            <div className="canvas-dock-pill canvas-fly-bottom-bar__main">
              <button
                type="button" className="canvas-dock-btn canvas-dock-btn--dim"
                data-tip="收起工具栏" aria-label={dockCollapsed ? '展开工具栏' : '收起工具栏'}
                title={dockCollapsed ? '展开工具栏' : '收起工具栏'}
                data-canvas-dock="collapse" onClick={() => setDockCollapsed((v) => !v)}
              >
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: dockCollapsed ? 'rotate(180deg)' : undefined }}>
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <button
                type="button" className="canvas-dock-btn"
                data-active={panMode ? 'true' : 'false'}
                data-tip="切换为平移 (H)" aria-label={panMode ? '切换为选择 (V)' : '切换为平移 (H)'}
                aria-pressed={panMode} title={panMode ? '切换为选择 (V)' : '切换为平移 (H)'}
                data-canvas-dock="pan" onClick={() => setPanMode((v) => !v)}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z" />
                </svg>
              </button>
              <button
                type="button" className="canvas-dock-btn"
                data-active={gridVisible ? 'true' : 'false'}
                data-tip={gridVisible ? '隐藏网格' : '显示网格'}
                aria-label={gridVisible ? '隐藏网格' : '显示网格'}
                aria-pressed={gridVisible} title={gridVisible ? '隐藏网格' : '显示网格'}
                data-canvas-dock="grid" onClick={() => setGridVisible((v) => !v)}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width={18} height={7} x={3} y={3} rx={1} />
                  <rect width={9} height={7} x={3} y={14} rx={1} />
                  <rect width={5} height={7} x={16} y={14} rx={1} />
                </svg>
              </button>
              <button
                type="button" className="canvas-dock-btn"
                data-tip="整理画布 (T)" aria-label="整理画布 (T)" title="整理画布 (T)"
                data-canvas-dock="tidy" onClick={tidyCanvas}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width={7} height={7} x={3} y={3} rx={1} /><rect width={7} height={7} x={14} y={3} rx={1} />
                  <rect width={7} height={7} x={14} y={14} rx={1} /><rect width={7} height={7} x={3} y={14} rx={1} />
                </svg>
              </button>
              <button
                type="button" className="canvas-dock-btn"
                data-tip="适应画布 (D)" aria-label="适应画布 (D)" title="适应画布 (D)"
                data-canvas-dock="fit" onClick={fitCanvas}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />
                </svg>
              </button>
              <button
                type="button" className="canvas-dock-btn"
                data-active={minimapVisible ? 'true' : 'false'}
                data-tip={minimapVisible ? '隐藏缩略图' : '显示缩略图'}
                aria-label={minimapVisible ? '隐藏缩略图' : '显示缩略图'}
                aria-pressed={minimapVisible} title={minimapVisible ? '隐藏缩略图' : '显示缩略图'}
                data-canvas-dock="minimap" onClick={() => setMinimapVisible((v) => !v)}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width={18} height={18} x={3} y={3} rx={2} /><path d="M8 15h3M8 11h8M8 7h8" />
                </svg>
              </button>
              <span className="canvas-dock-divider" aria-hidden="true" />
              <div className="canvas-dock-zoom">
                <button
                  type="button" className="canvas-dock-zoom__value"
                  data-tip="点击恢复 100% (Ctrl+0)" aria-label="点击恢复 100% (Ctrl+0)"
                  title="点击恢复 100% (Ctrl+0)" data-canvas-zoom="1" onClick={resetZoom}
                >
                  {zoomPct}%
                </button>
                <input
                  type="range" className="canvas-dock-zoom__slider"
                  min={0.2} max={2} step={0.05} title="缩放" aria-label="缩放"
                  value={Math.min(2, Math.max(0.2, zoomPct / 100))}
                  data-canvas-zoom-slider="1"
                  onChange={(e) => { const v = Number(e.target.value); try { rf.zoomTo(v, { duration: 0 }); } catch { /* ignore */ } }}
                />
              </div>
            </div>

          {/* 帮助面板（官方 .canvas-help[data-open]）—— 用 <details> 纯 HTML 折叠，绕开 state 不刷新的问题 */}
          <details className="canvas-help" ref={helpRef} role="menu">
            <summary className="canvas-help__summary" aria-label="快捷键与帮助 (?)">
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx={12} cy={12} r={10} /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><path d="M12 17h.01" />
              </svg>
              <span className="canvas-dock-help__dot" aria-hidden="true" />
            </summary>
            <div className="canvas-help__menu" role="menu">
              {/* 官方是 3 项菜单：打开快捷键面板 / 反馈问题 / 打开引导 */}
              <button
                type="button" className="canvas-help__item" data-canvas-help="shortcuts"
                aria-expanded={helpPanelOpen}
                onClick={() => setHelpPanelOpen((v) => !v)}
              >
                打开快捷键面板
              </button>
              <button
                type="button" className="canvas-help__item" data-canvas-help="feedback"
                onClick={() => {
                  if (helpRef.current) helpRef.current.open = false;
                  setFeedbackMsg('');
                  setFeedbackOpen(true);
                }}
              >
                反馈问题
              </button>
              <button
                type="button" className="canvas-help__item" data-canvas-help="guide"
                onClick={() => {
                  if (helpRef.current) helpRef.current.open = false;
                  setGuideOpen(true);
                }}
              >
                打开引导
              </button>
              <div className="canvas-help__panel" data-canvas-help-panel="1" data-open={helpPanelOpen ? 'true' : 'false'}>
                <h3>快捷键</h3>
                <dl>
                  <dt>H</dt><dd>切换平移 / 选择</dd>
                  <dt>T</dt><dd>整理画布</dd>
                  <dt>D</dt><dd>适应画布</dd>
                  <dt>Ctrl+Z</dt><dd>撤销</dd>
                  <dt>Ctrl+Shift+Z</dt><dd>重做</dd>
                  <dt>Ctrl+0</dt><dd>缩放恢复 100%</dd>
                </dl>
              </div>
          
            </div>
</details>

            <div className="canvas-dock-pill canvas-dock-history">
              <button
                type="button" className="canvas-dock-btn"
                data-tip="撤销 (Ctrl+Z)" aria-label="撤销 (Ctrl+Z)" title="撤销 (Ctrl+Z)"
                data-canvas-dock="undo" disabled={undoDepth === 0} onClick={undo}
                style={{ opacity: undoDepth === 0 ? 0.4 : 1 }}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
                </svg>
              </button>
              <button
                type="button" className="canvas-dock-btn"
                data-tip="重做 (Ctrl+Shift+Z)" aria-label="重做 (Ctrl+Shift+Z)" title="重做 (Ctrl+Shift+Z)"
                data-canvas-dock="redo" disabled={redoDepth === 0} onClick={redo}
                style={{ opacity: redoDepth === 0 ? 0.4 : 1 }}
              >
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
                </svg>
              </button>
              {/* 官方底栏的 history 药丸只有撤销/重做两颗按钮（实测 w:83）。
                  「已保存」按钮和「N 节点 · M 连线」统计是本地自造的，
                  官方 bodyText 里根本没有这两段文案，已移除（history 232 -> 83）。 */}
            </div>
          </div>

        </div>

        {/* 操作反馈 toast。
            原先 flash() 只把消息写进 msg 状态，全文件没有任何地方渲染它 ——
            导出成功/失败、撤销重做、整理画布、空画布提示等 7+ 处反馈用户全都看不见。
            replica-watch 实测确认（点「导出 JSON 工作流」下载真的发生，但提示不出现）。 */}
        {msg ? (
          <div className="canvas-toast" role="status" aria-live="polite" data-canvas-toast="1">
            {msg}
          </div>
        ) : null}

        {/* AI 面板 */}
        {/* AI 面板。两种模式共用同一套外框和输入区，只有中间的列表内容不同：
            生图 = 快捷提示列表；对话 = 消息流。
            切换按钮就一个，放在顶部图标排里，不额外占地方。 */}
        {aiOpen && (
          <div
            data-canvas-ai-panel="1"
            style={{
              position: 'absolute', top: 56, right: 12, bottom: 12, zIndex: 80,
              width: 300, display: 'grid', gridTemplateRows: 'auto auto minmax(0,1fr) auto',
              gap: 10, padding: 12, borderRadius: 12, overflow: 'hidden',
              background: 'rgba(28,29,33,.94)', border: '1px solid var(--mag-menu-border)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="button" style={iconBtn} aria-label="刷新" onClick={() => flash('已刷新')}>↻</button>
              <button
                type="button"
                style={iconBtn}
                aria-label="新对话"
                data-canvas-ai-new="1"
                onClick={() => {
                  setAiText('');
                  if (aiMode === 'chat') { setChatLog([]); chatConvRef.current = null; flash('已开始新对话'); }
                }}
              >+</button>
              {/* 唯一的模式切换：点一下在「生图 / 对话」之间切，按钮上直接写当前是哪一档 */}
              <button
                type="button"
                data-canvas-ai-mode-toggle="1"
                aria-label={aiMode === 'chat' ? '切换到生图' : '切换到对话'}
                title={aiMode === 'chat' ? '当前是对话，点击切到生图' : '当前是生图，点击切到对话'}
                onClick={() => setAiMode(aiMode === 'chat' ? 'image' : 'chat')}
                style={{
                  ...iconBtn,
                  width: 'auto', padding: '0 8px', fontSize: 11.5, fontWeight: 600,
                  color: aiMode === 'chat' ? '#ff7ab3' : 'rgba(255,255,255,.72)',
                }}
              >{aiMode === 'chat' ? '对话' : '生图'}</button>
              <span style={{ flex: 1 }} />
              <button type="button" onClick={() => setAiOpen(false)} style={iconBtn} aria-label="关闭">×</button>
            </div>
            {aiMode === 'image' ? (
              <span data-canvas-ai-model="1" style={{ display: 'inline-flex' }}>
                <AdminSelect
                  ariaLabel="选择模型"
                  value={model}
                  onChange={setModel}
                  options={[
                    { value: 'wp_06f6c8c2171a', label: 'GPT Image 2' },
                  ]}
                  minWidth={160}
                  style={{ height: 30, borderRadius: 8, fontSize: 12.5 }}
                />
              </span>
            ) : <span style={{ height: 0 }} />}
            <div ref={chatLogRef} style={{ overflow: 'auto', display: 'grid', gap: 8, alignContent: 'start' }}>
              {aiMode === 'chat' ? (
                chatLog.length === 0 ? (
                  <>
                    <div style={{ textAlign: 'center', padding: '18px 0 6px', fontSize: 13, fontWeight: 600 }} data-canvas-ai-empty="1">
                      <span aria-hidden="true" style={{ fontSize: 22, display: 'block', marginBottom: 8 }}>💬</span>
                      一起完善你的创意
                    </div>
                    <div style={{ textAlign: 'center', fontSize: 12, opacity: 0.6, lineHeight: 1.7 }}>讨论创意、优化提示词，随时继续对话。</div>
                  </>
                ) : (
                  /* 消息不套气泡、不加边框 —— 跟面板原本的素净风格一致，只靠角色前缀区分 */
                  chatLog.map((m, i) => (
                    <div
                      key={`${m.role}-${i}`}
                      data-canvas-ai-msg={m.role}
                      style={{
                        fontSize: 12.5,
                        lineHeight: 1.7,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        color: m.role === 'user' ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.76)',
                      }}
                    >
                      <span style={{ opacity: 0.45, marginRight: 6, fontSize: 11 }}>{m.role === 'user' ? '我' : 'AI'}</span>
                      {m.text || (chatBusy && i === chatLog.length - 1 ? '思考中…' : '')}
                      {/* 这次回复花了多少币，跟在正文后面，很淡 */}
                      {m.billed ? (
                        <span style={{ marginLeft: 6, fontSize: 10.5, opacity: 0.4, whiteSpace: 'nowrap' }}>· {(m.billed / 10).toFixed(2)} 币</span>
                      ) : null}
                    </div>
                  ))
                )
              ) : (
                <>
                  {rfNodes.length === 0 ? (
                    <>
                      <div style={{ textAlign: 'center', padding: '18px 0 6px', fontSize: 13, fontWeight: 600 }} data-canvas-ai-empty="1">
                        <span aria-hidden="true" style={{ fontSize: 22, display: 'block', marginBottom: 8 }}>💬</span>
                        一起完善你的创意
                      </div>
                      <div style={{ textAlign: 'center', fontSize: 12, opacity: 0.6, lineHeight: 1.7 }}>描述画面，直接生成并放进画布。</div>
                    </>
                  ) : null}
                  {IMAGE_QUICK_PROMPTS.map((p) => (
                    <button
                      key={p} type="button" data-canvas-ai-quick={p} disabled={aiBusy} onClick={() => void aiGenerate(p)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', padding: '10px 12px', borderRadius: 10,
                        fontSize: 12.5, cursor: aiBusy ? 'default' : 'pointer',
                        border: '1px solid rgba(255,255,255,.12)', background: 'transparent', color: 'inherit',
                        opacity: aiBusy ? 0.6 : 1,
                      }}
                    >
                      <span style={{ flex: 1 }}>{p}</span>
                      <span aria-hidden="true" style={{ opacity: 0.5 }}>↑</span>
                    </button>
                  ))}
                </>
              )}
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <textarea
                value={aiText} onChange={(e) => setAiText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void aiSend();
                  }
                }}
                data-canvas-ai-input="1"
                placeholder={aiMode === 'chat' ? '聊聊你的想法…' : '描述你想要的画面…'}
                rows={2}
                style={{ width: '100%', resize: 'none', borderRadius: 10, padding: '8px 10px', fontSize: 12.5, border: '1px solid rgba(255,255,255,.12)', background: 'transparent', color: 'inherit' }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, opacity: 0.5 }}>
                  {aiMode === 'chat' ? 'Enter 换行 · 对话按 token 扣币' : 'Enter 换行'}
                </span>
                <span style={{ flex: 1 }} />
                <button
                  type="button" disabled={(aiMode === 'chat' ? chatBusy : aiBusy) || !aiText.trim()} onClick={() => void aiSend()} data-canvas-ai-send="1" aria-label="发送"
                  style={{
                    width: 32, height: 32, borderRadius: 9, display: 'inline-grid', placeItems: 'center', border: 0,
                    background: aiText.trim() ? 'linear-gradient(135deg,#ff6aa8,#e2408a)' : 'rgba(255,255,255,.08)',
                    color: '#fff', cursor: (aiMode === 'chat' ? chatBusy : aiBusy) || !aiText.trim() ? 'default' : 'pointer',
                  }}
                >
                  ↑
                </button>
              </div>
            </div>
          </div>
        )}

        {guideOpen ? (
          <div className="canvas-guide" role="dialog" aria-modal="true" aria-label="画布使用引导">
            <div className="canvas-guide__card">
              <div className="canvas-guide__head">
                <h3>画布使用引导</h3>
                <button type="button" className="canvas-guide__close" aria-label="关闭引导" onClick={() => setGuideOpen(false)}>×</button>
              </div>
              <ol className="canvas-guide__steps">
                <li><b>1</b><span>点左侧「+」添加文字、素材、图片或视频节点。</span></li>
                <li><b>2</b><span>在节点里输入提示词，或把本地素材拖进画布。</span></li>
                <li><b>3</b><span>点节点上的运行，或顶部「运行全图」，开始生成。</span></li>
                <li><b>4</b><span>拖拽节点端口连线，把多个步骤串成工作流。</span></li>
              </ol>
              <button type="button" className="canvas-guide__start" onClick={() => setGuideOpen(false)}>开始创作</button>
            </div>
          </div>
        ) : null}

        {feedbackOpen ? (
          <div className="canvas-guide" role="dialog" aria-modal="true" aria-label="反馈问题">
            <div className="canvas-guide__card">
              <div className="canvas-guide__head">
                <h3>反馈问题</h3>
                <button type="button" className="canvas-guide__close" aria-label="关闭反馈" onClick={() => setFeedbackOpen(false)}>×</button>
              </div>
              <textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="说说遇到的问题或想要的功能…"
                rows={5}
                style={{
                  width: '100%', boxSizing: 'border-box', marginTop: 14, padding: '10px 12px',
                  borderRadius: 10, border: '1px solid var(--mag-menu-border)', background: 'rgba(255,255,255,.04)',
                  color: 'var(--mag-text)', font: 'inherit', fontSize: 13, lineHeight: 1.6, resize: 'vertical',
                }}
              />
              {feedbackMsg ? (
                <p style={{ margin: '8px 0 0', fontSize: 12, color: feedbackMsg.startsWith('提交失败') ? '#ff8f8f' : '#75d6a4' }}>{feedbackMsg}</p>
              ) : null}
              <button
                type="button"
                className="canvas-guide__start"
                style={{ marginTop: 12, opacity: feedbackBusy || !feedbackText.trim() ? .55 : 1 }}
                disabled={feedbackBusy || !feedbackText.trim()}
                onClick={() => void submitCanvasFeedback()}
              >
                {feedbackBusy ? '提交中…' : '提交反馈'}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** 外层包 ReactFlowProvider —— useReactFlow 必须在 provider 内使用 */
/**
 * 把 fetch / 流式请求的英文技术错误翻成人话。
 * 这类错误 90% 是服务重启、断网、页面停太久连接被断开，用户看不懂 "Failed to fetch"。
 */
function friendlyError(e: unknown): string {
  const raw = String((e as { message?: string })?.message || e || '');
  if (/failed to fetch|load failed|networkerror|network request failed|aborted/i.test(raw)) {
    return '网络连接中断了，再试一次就好';
  }
  if (/\b401\b|unauthorized/i.test(raw)) return '登录状态过期了，刷新页面试试';
  if (/\b403\b|forbidden/i.test(raw)) return '没有权限执行这个操作';
  if (/\b429\b|rate ?limit/i.test(raw)) return '操作太频繁了，稍等片刻再试';
  if (/\b5\d\d\b|server error/i.test(raw)) return '服务暂时不可用，稍后再试';
  return raw || '未知错误';
}

export function CanvasEditor(props: Props) {
  return (
    <ReactFlowProvider>
      <CanvasEditorInner {...props} />
    </ReactFlowProvider>
  );
}

/**
 * 拖拽连线时的临时曲线。
 * 颜色/光晕来自管理台参数（--wire-acc / --wire-glow），与端口同色。
 */
function WireConnectionLine(props: {
  fromX: number; fromY: number; toX: number; toY: number;
}) {
  const { fromX, fromY, toX, toY } = props;
  const bend = Math.max(40, Math.abs(toX - fromX) * 0.5);
  const d = `M ${fromX},${fromY} C ${fromX + bend},${fromY} ${toX - bend},${toY} ${toX},${toY}`;
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke="var(--wire-acc, #e0409a)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray="6 6"
        opacity={0.95}
        style={{ filter: 'drop-shadow(0 0 var(--wire-glow, 18px) var(--wire-acc, #e0409a))' }}
      />
      <circle cx={toX} cy={toY} r={5} fill="none" stroke="var(--wire-acc, #e0409a)" strokeWidth={1.5} strokeDasharray="3 3" />
    </g>
  );
}
