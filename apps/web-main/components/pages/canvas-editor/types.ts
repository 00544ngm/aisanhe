/**
 * 画布编辑器的共享类型、上下文与常量（从 CanvasEditor.tsx 抽出）
 *
 * 抽出的理由：这些声明被「主组件」与「节点视图组件」两边同时用到。
 * 留在主文件里会让节点视图无法独立成模块 —— 拆文件的边界其实就是
 * 「谁跟我共享同一批类型」。真正的渲染逻辑仍在 CanvasEditor.tsx。
 */
import React from 'react';

export type CanvasNode = {
  id?: string;
  type?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  text?: string;
  prompt?: string;
  model?: string;
  ratio?: string;
  duration?: string;
  quality?: string;
  refs?: Array<{ url?: string; kind?: string; name?: string }>;
  url?: string;
  resultUrl?: string;
};

export type CanvasEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
};

export type Props = {
  spaceId: string;
  nodes: CanvasNode[];
  edges?: CanvasEdge[];
  spaceTitle?: string;
  onSaved?: () => void;
  credits?: number | null;
  onRename?: () => void;
};

export type Port = { name: string; max?: number };
export const TYPE_META: Record<string, { color: string; glyph: string; label: string; ports: Port[] }> = {
  /* 官方节点标题 / 选中描边统一是粉紫 #ff57ae，不再按类型分色 */
  text: { color: '#ff57ae', glyph: '✎', label: '文字', ports: [] },
  prompt: { color: '#ff57ae', glyph: '✎', label: '提示词', ports: [] },
  image: { color: '#ff57ae', glyph: '▣', label: '图片', ports: [{ name: '提示词' }, { name: '图片', max: 9 }] },
  videoGen: {
    color: '#ff57ae', glyph: '▶', label: '视频',
    ports: [{ name: '提示词' }, { name: '图片', max: 9 }, { name: '视频', max: 3 }, { name: '音频', max: 3 }],
  },
  video: {
    color: '#ff57ae', glyph: '▶', label: '视频',
    ports: [{ name: '提示词' }, { name: '图片', max: 9 }, { name: '视频', max: 3 }, { name: '音频', max: 3 }],
  },
  audio: { color: '#ff57ae', glyph: '♪', label: '音频', ports: [{ name: '提示词' }, { name: '音频', max: 3 }] },
  /** 官方画布里还有超分节点（`react-flow__node-videoUpscale`），输入只有视频、无提示词 */
  videoUpscale: { color: '#ff57ae', glyph: '⤢', label: '超分', ports: [{ name: '视频', max: 1 }] },
  model: { color: '#ff57ae', glyph: '◆', label: '模型', ports: [{ name: '输入', max: 1 }] },
  output: { color: '#ff57ae', glyph: '★', label: '输出', ports: [{ name: '输入', max: 1 }] },
};
export const metaOf = (t?: string) => TYPE_META[String(t || 'text')] ?? TYPE_META.text;

/** 节点内部的更新回调（把改动的字段写回 React Flow 的 node.data） */
export const NodeUpdateContext = React.createContext<((id: string, patch: Record<string, unknown>) => void) | null>(null);
/** 当前画布缩放（节点内 UI 可以按比例调整） */
export const NodeScaleContext = React.createContext<number>(1);

/** 节点悬浮工具条的 6 个动作。官方是 selection-driven（选中才出现）。 */
export type NodeToolbarAction = 'run' | 'runTo' | 'settings' | 'focus' | 'duplicate' | 'delete';
/** 第三个参数是「本次点击时节点里的最新值」：输入框的 onChange 还停在局部 state，
 *  如果只 push 再立刻 run，父组件可能还没重渲染，保存下来的快照就是旧提示词。 */
export const NodeActionContext = React.createContext<((a: NodeToolbarAction, id: string, patch?: Record<string, unknown>) => void) | null>(null);

/** 画布节点能用的真实模型（由 CanvasEditor 拉 /api/generate/models 后注入） */
export type CanvasModelOption = { id: string; name: string; price?: number; kind: string };
export const NodeModelsContext = React.createContext<CanvasModelOption[]>([]);

export const DEFAULT_MODEL_BY_KIND: Record<string, string> = {
  image: 'GPT Image 2',
  audio: 'ElevenLabs 音效',
  video: '官方特价minimax h3 2k画质 1.9r',
  videoGen: '官方特价minimax h3 2k画质 1.9r',
};
export const MODEL_OPTIONS_BY_KIND: Record<string, string[]> = {
  image: ['GPT Image 2', 'Nano Banana 2 Lite'],
  audio: ['ElevenLabs 音效'],
  video: ['官方特价minimax h3 2k画质 1.9r', '新Seedance 2.5 满血', 'vCube 视频增强(标准)'],
  videoGen: ['官方特价minimax h3 2k画质 1.9r', '新Seedance 2.5 满血', 'vCube 视频增强(标准)'],
};
/**
 * 面板的快捷项。**两套分开**，别混用 ——
 * 原来只有一套「帮我完善提示词 / 整理分镜脚本」这种求助式文案，
 * 但它被挂在「生图」模式下，点一下 = 拿这句话直接去生成图片，
 * 用户看到的是「我让它帮我改提示词，它怎么直接出图了」。
 *
 *   对话模式 → 用 CHAT_QUICK_PROMPTS（真的发去对话）
 *   生图模式 → 用 IMAGE_QUICK_PROMPTS（真的拿去生图，文案本身就是能出图的 prompt）
 */
export const CHAT_QUICK_PROMPTS = [
  '帮我完善一段视频提示词',
  '把创意整理成分镜脚本',
  '帮我想几个画面风格',
];

export const IMAGE_QUICK_PROMPTS = [
  '海边日落，金色余晖铺在海面，浪花轻拍，电影感',
  '产品特写，浅灰背景，柔和棚拍光，高清细节',
  '赛博朋克街头夜景，霓虹倒影，雨后湿地面',
];

/** @deprecated 用 CHAT_QUICK_PROMPTS / IMAGE_QUICK_PROMPTS */
export const AI_QUICK_PROMPTS = CHAT_QUICK_PROMPTS;

/** 官方 `.canvas-fly-surface` 的完整变量池（来自 `_next/static/css/7fe8675ff924fd15.css`） */


export type NodeData = { kind: string; refs?: Array<{ url?: string; kind?: string; name?: string }>; text?: string; prompt?: string; url?: string; resultUrl?: string; w?: number; h?: number; model?: string; ratio?: string; duration?: string; quality?: string; portCounts?: Record<string, number>; /** 画布 AI 生成状态：pending 转圈 / failed 报错 / done 有图 */ status?: 'pending' | 'done' | 'failed' };

/** 单个节点：左侧多输入槽 + 右侧输出口 */
