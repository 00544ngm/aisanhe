'use client';

import React from 'react';
import {
  analyzeImageSet,
  fileToDataUrl,
  loadHistory,
  loadPresets,
  loadModels,
  reversePrompt,
  submitImage,
  finalizeLocalEdit,
  urlToDataUrl,
  type GenImage,
  type HistoryItem,
  type PromptPreset,
  type ModelOption,
  type TabKey,
} from './api';
import { Canvas } from './Canvas';
import { ExtraFields, ModelPicker, ParamsCard, PromptCard, ReferenceCard, Section, SubmitBar } from './Panels';
import type { ExtraFieldDef } from './Panels';
import { Dropdown } from './Dropdown';
import { AnnotateModal } from './AnnotateModal';
import { LocalEditSelector } from './LocalEditSelector';
import { compositeRegion, cropRegion, type EditRect } from './localEdit';
import { buildImageOptimizationPrompt, IMAGE_OPTIMIZATION_TEMPLATE_LENGTH } from './imageOptimizationPrompt';
import {
  Boxes,
  Clock3,
  Copy,
  Eye,
  Image as ImageIcon,
  Square,
  LayoutGrid,
  Megaphone,
  PenLine,
  Sparkles,
} from 'lucide-react';

function HistoryThumb({ src }: { src: string }) {
  const [failed, setFailed] = React.useState(false);
  if (failed) {
    return (
      <div style={{ width: 48, height: 48, borderRadius: 8, background: '#f5f6f8', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a5a9b3', fontSize: 11 }}>
        失效
      </div>
    );
  }
  return <img src={src} alt="历史缩略图" onError={() => setFailed(true)} />;
}

type TabDef = { key: TabKey; label: string; module?: string; hint?: string; icon: React.ComponentType<{ size?: number }> };

const TABS: TabDef[] = [
  { key: 'image', label: '图生图', module: 'image_to_image', icon: ImageIcon },
  { key: 'whitebg', label: '白底图', module: 'image_to_image', hint: '主体不变，只把背景换成纯色', icon: Square },
  { key: 'batch', label: '批量定向', module: 'batch', hint: '每张参考图生成一张定向图', icon: LayoutGrid },
  { key: 'edit', label: '局部修改', module: 'edit', hint: '在画布标记要改的区域，再用提示词描述', icon: PenLine },
  { key: 'optimize', label: '主图优化', module: 'image_optimization', hint: '电商主图提质：更干净、更像商品图', icon: Sparkles },
  { key: 'imitate', label: '模仿套图', module: 'image_imitation', hint: '按参考图的构图与风格生成一组套图', icon: Copy },
  { key: 'marketing', label: '营销单图', module: 'marketing_single', hint: '带卖点文案的营销图', icon: Megaphone },
  { key: 'reverse', label: '视觉解析', icon: Eye },
  { key: 'combo', label: '组合场景', module: 'combo', hint: '把产品放进指定场景', icon: Boxes },
  { key: 'history', label: '历史记录', icon: Clock3 },
];

const EMPTY_PROMPT: Record<string, string> = {
  image: '一只白色陶瓷马克杯，浅灰背景，柔和棚拍光',
  whitebg: '一只白色陶瓷马克杯',
  batch: '同一款产品不同角度，保持材质与光线一致',
  edit: '把背景换成浅木色桌面，保留产品不变',
  optimize: '电商主图：纯白背景，产品居中，边缘干净，细节清晰',
  imitate: '按参考图的光影与构图，替换为我的产品',
  marketing: '夏季促销主视觉，产品居中，留出标题空间，浅色渐变背景',
  combo: '产品放在明亮的厨房台面上，背景虚化，暖色日光',
};

const SIZE_MAP: Record<string, string> = {
  '1:1': '1024x1024',
  '4:3': '1280x960',
  '3:4': '960x1280',
  '16:9': '1280x720',
  '9:16': '720x1280',
};

const MARKETING_TOOLS = [
  { key: 'buyerShow', label: '买家秀' },
  { key: 'productUsage', label: '使用特写' },
  { key: 'sellingPointMap', label: '卖点图' },
  { key: 'sceneProduct', label: '场景融合' },
];

const REVERSE_PRESETS = [
  { key: 'standard-9field', label: '标准 9 维' },
  { key: 'product-feature', label: '商品特征提取' },
  { key: 'detailed-10section', label: '精修 10 板块' },
];

const EXTRA_FIELDS: Record<string, ExtraFieldDef[]> = {
  marketing: [
    { key: 'productInfo', label: '商品基础信息', placeholder: '商品名称、功能用途、大致长宽高' },
    { key: 'sellingPoint', label: '商品卖点', placeholder: '如：安全无污染、持久稳固', multiline: true },
    { key: 'brand', label: '品牌名（可选）', placeholder: '可输入品牌名' },
  ],
  optimize: [
    { key: 'audience', label: '人群定位说明', placeholder: '例：25-35 岁注重性价比的女性消费者', multiline: true },
    { key: 'brand', label: '品牌名（可选）', placeholder: '留空则保持模板原样' },
  ],
  imitate: [
    { key: 'productInfo', label: '商品基础信息', placeholder: '商品名称、功能、卖点', multiline: true },
    { key: 'brand', label: '品牌名（可选）', placeholder: '可输入品牌名' },
    { key: 'requirement', label: '生成要求（可选）', placeholder: '例如：全部做成白底图、文案用英文', multiline: true },
  ],
};

function extraPromptLines(tabKey: string, values: Record<string, string>, marketing: string): string[] {
  const lines: string[] = [];
  if (tabKey === 'marketing') {
    const tool = MARKETING_TOOLS.find((t) => t.key === marketing);
    if (tool) lines.push(`生成一张${tool.label}风格的电商营销图。`);
  }
  const defs = EXTRA_FIELDS[tabKey] || [];
  for (const d of defs) {
    const v = (values[d.key] || '').trim();
    if (v) lines.push(`${d.label.replace('（可选）', '')}：${v}`);
  }
  return lines;
}
const PROMPT_PRESETS: Record<string, { label: string; text: string }[]> = {
  image: [
    { label: '白底主图', text: '电商主图：纯白背景，产品居中，占画面 80%，柔和棚拍光，细节清晰，不要文字' },
    { label: '场景图', text: '产品放在真实使用场景中，生活化布光，浅景深，突出产品质感' },
  ],
  optimize: [
    { label: '去杂乱', text: '清理背景杂物，保留商品本体结构，白色背景，边缘干净' },
    { label: '提质感', text: '增强材质与细节，商业棚拍光，避免过曝，构图居中' },
  ],
  imitate: [
    { label: '同款套图', text: '保持参考图构图与风格，替换为当前商品，输出同系列多角度' },
  ],
  marketing: [
    { label: '卖点海报', text: '营销主视觉：产品居中，突出核心卖点，浅色渐变背景，留标题空间' },
  ],
  combo: [
    { label: '桌面场景', text: '产品置于木质桌面，暖光，背景虚化，商业摄影' },
  ],
};
export default function EcommerceWorkspace() {
  const [tab, setTab] = React.useState<TabKey>('image');
  const [models, setModels] = React.useState<ModelOption[]>([]);
  const [model, setModel] = React.useState('');
  const [prompt, setPrompt] = React.useState(EMPTY_PROMPT.image);
  const [negative, setNegative] = React.useState('');
  const [whiteBg, setWhiteBg] = React.useState<'#FFFFFF' | '#F5F5F5'>('#FFFFFF');
  const [keepShadow, setKeepShadow] = React.useState(true);
  const [lockProduct, setLockProduct] = React.useState(true);
  const [editRect, setEditRect] = React.useState<EditRect | null>(null);
  const [ratio, setRatio] = React.useState('1:1');
  const [imageCount, setImageCount] = React.useState(1);
  // 主图优化（对齐压缩包原版）：独立原图 / 人群定位 / 品牌名 / 比例 / 清晰度 / 1–10 张
  const [optRef, setOptRef] = React.useState('');
  const [optTarget, setOptTarget] = React.useState('');
  const [optBrand, setOptBrand] = React.useState('');
  const [optRatio, setOptRatio] = React.useState('1:1');
  const [optSize, setOptSize] = React.useState('1024x1024');
  const [optCount, setOptCount] = React.useState(1);
  const optInputRef = React.useRef<HTMLInputElement | null>(null);
  const [runMode, setRunMode] = React.useState<'single' | 'infinite'>('single');
  const [infiniteRunning, setInfiniteRunning] = React.useState(false);
  const stopInfiniteRef = React.useRef(false);
  const [extraValues, setExtraValues] = React.useState<Record<string, string>>({});
  const [marketingTool, setMarketingTool] = React.useState('buyerShow');
  const [reversePreset, setReversePreset] = React.useState('standard-9field');
  const [size, setSize] = React.useState('1024x1024');
  const [quality, setQuality] = React.useState('high');
  const [refs, setRefs] = React.useState<string[]>([]);
  // 组合场景：A 组产品图 + B 组场景图，交给视觉模型分析后再生成套图
  const [comboA, setComboA] = React.useState<string[]>([]);
  const [comboB, setComboB] = React.useState<string[]>([]);
  const [comboNote, setComboNote] = React.useState('');
  const comboAInput = React.useRef<HTMLInputElement | null>(null);
  const comboBInput = React.useRef<HTMLInputElement | null>(null);
  const [slotBoost, setSlotBoost] = React.useState(0);
  const [tiles, setTiles] = React.useState<GenImage[]>([]);
  const [presets, setPresets] = React.useState<Record<string, PromptPreset[]>>({});
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [toast, setToast] = React.useState('');
  const toastTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = React.useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  }, []);
  const [annotateTile, setAnnotateTile] = React.useState<GenImage | null>(null);

  const [history, setHistory] = React.useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [slots, setSlots] = React.useState<{ id: string; prompt: string }[]>([
    { id: 's1', prompt: '' },
    { id: 's2', prompt: '' },
    { id: 's3', prompt: '' },
  ]);

  const [reverseSrc, setReverseSrc] = React.useState('');
  const [reverseOut, setReverseOut] = React.useState('');
  const [reverseBusy, setReverseBusy] = React.useState(false);

  const abortRef = React.useRef<AbortController | null>(null);
  const current = TABS.find((t) => t.key === tab) || TABS[0];

  React.useEffect(() => {
    let alive = true;
    loadModels()
      .then((list) => {
        if (!alive) return;
        setModels(list);
        const first = list.find((m) => m.outputType === 'imageUrl');
        if (first) setModel(first.displayName);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  React.useEffect(() => {
    let alive = true;
    loadPresets()
      .then((map) => { if (alive) setPresets(map); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  React.useEffect(() => {
    if (tab !== 'history') return;
    let alive = true;
    setHistoryLoading(true);
    loadHistory()
      .then((items) => { if (alive) setHistory(items); })
      .catch(() => undefined)
      .finally(() => { if (alive) setHistoryLoading(false); });
    return () => { alive = false; };
  }, [tab]);

  // 同标签页内切回来先用上次的作品占位；放在挂载后读取，避免 SSR/CSR 首屏文本不一致。
  React.useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem('wangpai.ec.tiles');
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list) && list.length) {
        setTiles((prev) => (prev.length ? prev : list.slice(0, 60)));
      }
    } catch {
      /* 隐私模式/配额不足时忽略 */
    }
  }, []);

  // 切页面/刷新后画布不会保留，这里用服务端生成记录把「我的作品」恢复出来；
  // 只在本地还没有作品时填充，避免打断正在生成/当前会话的结果。
  React.useEffect(() => {
    let alive = true;
    loadHistory()
      .then((items) => {
        if (!alive) return;
        const seeded: GenImage[] = [];
        items.forEach((item) => {
          (item.images || []).forEach((url, index) => {
            if (!url) return;
            seeded.push({
              id: `${item.id}-${index}`,
              url,
              prompt: item.prompt,
              model: item.model,
              status: 'done',
              kind: /\.mp4(\?|$)/i.test(url) ? 'video' : 'image',
            });
          });
        });
        if (!seeded.length) return;
        setTiles((prev) => (prev.length ? prev : seeded));
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  React.useEffect(() => {
    try {
      const done = tiles.filter((item) => item.status === 'done' && item.url).slice(0, 60);
      if (done.length) window.sessionStorage.setItem('wangpai.ec.tiles', JSON.stringify(done));
    } catch {
      /* 隐私模式/配额不足时忽略，服务端历史仍会恢复 */
    }
  }, [tiles]);

  // 从「我的作品 / 我的资产 → 二次编辑」跳进来：把原图载入局部修改，而不是空白生图页。
  React.useEffect(() => {
    let payload: { url?: string; prompt?: string } | null = null;
    try {
      const raw = window.sessionStorage.getItem('wangpai.ec.edit');
      if (raw) {
        payload = JSON.parse(raw);
        window.sessionStorage.removeItem('wangpai.ec.edit');
      }
    } catch {
      payload = null;
    }
    const params = new URLSearchParams(window.location.search);
    const source = payload?.url || params.get('edit');
    if (!source) return;
    let alive = true;
    (async () => {
      try {
        const dataUrl = await urlToDataUrl(source);
        if (!alive) return;
        setRefs([dataUrl]);
        setEditRect(null);
        const incomingPrompt = payload?.prompt || params.get('prompt') || '';
        if (incomingPrompt) setPrompt(incomingPrompt);
        setImageCount(1);
        setTab('edit');
        notify('已载入原图，框选要修改的区域');
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : '原图载入失败');
      }
    })();
    return () => { alive = false; };
    // 只在首次挂载处理一次 URL 参数
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const imageModels = React.useMemo(() => models.filter((m) => m.outputType === 'imageUrl'), [models]);
  const presetList: PromptPreset[] = React.useMemo(() => {
    if (presets[tab]?.length) return presets[tab];
    return (PROMPT_PRESETS[tab] || []).map((p, i) => ({ id: `local-${i}`, label: p.label, prompt: p.text }));
  }, [presets, tab]);

  React.useEffect(() => {
    if (tab === 'history' || tab === 'reverse') return;
    if (imageModels.length && !imageModels.some((m) => m.displayName === model)) {
      setModel(imageModels[0].displayName);
    }
  }, [tab, imageModels, model]);

  // 参考图换了，旧选区就不再对应，清掉避免框到错误位置（上传/删除时已显式清理）

  const patchTab = (key: TabKey) => {
    stopInfiniteRef.current = true;
    setInfiniteRunning(false);
    setTab(key);
    /* 这里原来有一句 setTiles([])：切 tab 就把画布清空。
       但画布是**跨 tab 共用**的（用户生成完切去别的 tab 再回来，图应该还在），
       清空之后只能靠 loadHistory() 从服务端补，那是一次异步往返 ——
       刚好没补回来的时候，画布就是空的，看起来像"刚生成的没了"。
       去掉清空，画布内容一直保留。 */
    setError('');
    setSlotBoost(0);
    setImageCount(1);
    if (key !== 'edit') setEditRect(null);
    if (key === 'history' || key === 'reverse') {
      // keep model
    } else {
      const first = imageModels[0];
      if (first) setModel(first.displayName);
      if (!prompt.trim() || Object.values(EMPTY_PROMPT).includes(prompt)) {
        setPrompt(EMPTY_PROMPT[key] || EMPTY_PROMPT.image);
      }
    }
  };

  const refMax = 4 + slotBoost;
  const addRefs = async (files: FileList | null) => {
    if (!files?.length) return;
    const picked = Array.from(files).slice(0, Math.max(0, refMax - refs.length));
    const encoded = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    const next = [...refs, ...encoded].slice(0, refMax);
    setRefs(next);
    setEditRect(null);
    // 多张参考图默认一图出一张，避免多图被上游拼成一张宫格
    if (next.length >= 2) setImageCount(Math.min(4, next.length));
  };

  const removeRef = (index: number) => {
    setEditRect(null);
    setRefs((prev) => prev.filter((_, i) => i !== index));
  };

  const addCombo = async (files: FileList | null, which: 'A' | 'B') => {
    if (!files?.length) return;
    const setter = which === 'A' ? setComboA : setComboB;
    const current = which === 'A' ? comboA : comboB;
    const picked = Array.from(files).slice(0, Math.max(0, 4 - current.length));
    if (!picked.length) return;
    const encoded = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    setter([...current, ...encoded].slice(0, 4));
    if (which === 'A' && current.length + encoded.length > 1) {
      setImageCount(Math.min(4, current.length + encoded.length));
    }
  };

  const removeCombo = (which: 'A' | 'B', index: number) => {
    const setter = which === 'A' ? setComboA : setComboB;
    setter((prev) => prev.filter((_, i) => i !== index));
  };

  const addOptRef = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setOptRef(await fileToDataUrl(file));
  };

  const optPromptPreview = React.useMemo(
    () => buildImageOptimizationPrompt({ targetGroup: optTarget, brandName: optBrand }),
    [optTarget, optBrand],
  );

  const download = (tile: GenImage) => {
    const a = document.createElement('a');
    a.href = tile.url;
    a.download = `${tile.model || 'sanhe'}-${Date.now()}.${tile.kind === 'video' ? 'mp4' : 'png'}`;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.click();
    notify('已开始下载');
  };

  /**
   * 复用：把画布上的生成结果带回左栏。
   * @param withImage 是否连图一起复用
   *   false（默认）→ 只回填提示词与模型，参考图保持原样，相当于「按同样的描述重来一次」
   *   true          → 额外把这张结果图放进参考位，走图生图（以它为底继续改）
   */
  const reuse = async (tile: GenImage, withImage = false) => {
    if (tile.prompt) setPrompt(tile.prompt);
    if (tile.model) setModel(tile.model);
    if (tab !== 'image' && tile.kind !== 'video') patchTab('image');
    if (withImage && tile.url) {
      try {
        // 走和「标注」同一条路：站内 URL 先转 dataURL，避免跨域/鉴权把参考图打空
        const dataUrl = await urlToDataUrl(tile.url);
        setRefs([dataUrl]);
        notify('已复用：提示词、模型与图片已填回左栏');
        return;
      } catch {
        notify('图片读取失败，已只复用提示词与模型');
        return;
      }
    }
    notify('已复用：提示词与模型已填回左栏');
  };

  const applyAnnotation = async (input: { rect: { x: number; y: number; w: number; h: number }; instruction: string }) => {
    if (!annotateTile?.url) return;
    setBusy(true);
    try {
      const dataUrl = await urlToDataUrl(annotateTile.url);
      const { rect, instruction } = input;
      setRefs([dataUrl]);
      setEditRect(rect);
      setPrompt(instruction);
      setTab('edit');
      setAnnotateTile(null);
      notify('已带选区切到「局部修改」');
    } catch (e) {
      setError(e instanceof Error ? e.message : '标注失败');
    } finally {
      setBusy(false);
    }
  };

  const runBatch = async () => {
    const picked = slots.filter((s) => s.prompt.trim());
    if (!picked.length) return setError('请至少填写一个图位的提示词');
    if (!model) return setError('请先选择模型');
    setError('');
    setBusy(true);
    const stamp = Date.now();
    const jobs = picked.map((slot, i) => ({
      slot,
      i,
      pending: {
        id: `pending-${slot.id}-${stamp}-${i}`,
        url: '',
        status: 'pending' as const,
        prompt: slot.prompt,
        model,
      } as GenImage,
    }));
    // 先把所有图位的占位卡一次画出来，避免用户以为只生成了一张
    setTiles((prev) => [...jobs.map((j) => j.pending), ...prev]);
    await Promise.all(
      jobs.map(async ({ slot, i, pending }) => {
        try {
          const results = await submitImage({
            module: 'batch',
            model,
            prompt: slot.prompt,
            negativePrompt: negative,
            ratio,
            size: size || SIZE_MAP[ratio],
            quality,
            references: refs.length ? [refs[i % refs.length]] : [],
          });
          setTiles((prev) => [
            ...results.map((r) => ({ ...r, kind: 'image' as const })),
            ...prev.filter((t) => t.id !== pending.id),
          ]);
        } catch (e) {
          const msg = e instanceof Error ? e.message : '生成失败';
          setError(msg);
          setTiles((prev) => prev.map((t) => (t.id === pending.id ? { ...t, status: 'failed', error: msg } : t)));
        }
      }),
    );
    setBusy(false);
  };

  const runImageOnce = async (): Promise<boolean> => {
    if (!model) { setError('请先选择模型'); return false; }
    if (!prompt.trim()) { setError('请输入提示词'); return false; }
    const isLocalEdit = tab === 'edit';
    if (isLocalEdit) {
      if (!refs[0]) { setError('请先上传要修改的图片'); return false; }
      if (!editRect || editRect.w < 1 || editRect.h < 1) { setError('请先在图片上框选要修改的区域'); return false; }
    }
    setError('');
    setBusy(true);
    let localCrop = '';
    if (isLocalEdit && editRect) {
      try {
        localCrop = await cropRegion(refs[0], editRect);
      } catch {
        setBusy(false);
        setError('框选区域裁剪失败，请换一张图片重试');
        return false;
      }
    }
    const extra = '';
    const moduleLines = extraPromptLines(tab, extraValues, marketingTool);
    const whiteBgLines =
      tab === 'whitebg'
        ? [
            `保持产品主体结构、颜色、logo、比例、材质完全不变；包装与标签上的文字、字体、字号、排版也全部保持不变，仅将背景替换为${whiteBg === '#FFFFFF' ? '纯白 #FFFFFF' : '浅灰 #F5F5F5'}纯色背景。`,
            `产品居中、正面微侧，${keepShadow ? '保留自然接触阴影，去除环境投影与倒影' : '去掉接触阴影、投影与倒影'}，边缘干净，无文字、无水印、无边框。`,
          ]
        : [];
    const lockLines =
      tab === 'image' && lockProduct
        ? [
            '保持参考图中的产品主体完全不变：外形、结构、比例、颜色、材质、logo、包装文字与排版都不得改动；只按提示词调整场景、背景、光线与构图。',
          ]
        : [];
    const finalPrompt = isLocalEdit
      ? [
          prompt.trim(),
          '这是从原图裁剪出的局部区域，只修改这块区域；保持与原图一致的风格、光线、材质、清晰度与透视，不要添加选区外的内容。',
        ]
          .filter(Boolean)
          .join('\n')
      : [prompt.trim(), ...moduleLines, ...lockLines, ...whiteBgLines, extra].filter(Boolean).join('\n');
    const controller = new AbortController();
    abortRef.current = controller;
    // 生成数量：逐张提交，一张一个任务（上游 n 固定为 1）。
    // 每次只带一张参考图：多张参考图一起传会被上游合成一张四宫格/拼图。
    const total = isLocalEdit ? 1 : Math.max(1, Math.min(4, imageCount || 1));
    const refFor = (i: number) => (isLocalEdit ? [localCrop] : refs.length ? [refs[i % refs.length]] : []);
    const pendings: GenImage[] = Array.from({ length: total }, (_, i) => ({
      id: `pending-${Date.now()}-${i}`,
      url: '',
      status: 'pending',
      prompt: finalPrompt,
      model,
    }));
    setTiles((prev) => [...pendings, ...prev]);
    let madeAny = false;
    const settle = (id: string, patch: Partial<GenImage>) =>
      setTiles((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    await Promise.all(
      pendings.map(async (pending, i) => {
        try {
          const results = await submitImage({
            module: current.module || 'image_to_image',
            model,
            prompt: finalPrompt,
            negativePrompt: negative,
            ratio,
            size: size || SIZE_MAP[ratio],
            quality,
            references: refFor(i),
            signal: controller.signal,
          });
          let made = results.map((r) => ({ ...r, kind: 'image' as const }));
          if (isLocalEdit && editRect) {
            made = await Promise.all(
              made.map(async (r) => {
                try {
                  const merged = await compositeRegion(refs[0], r.url, editRect);
                  if (!r.id) return r;
                  const url = await finalizeLocalEdit({ generationId: r.id, dataUrl: merged });
                  return { ...r, url };
                } catch {
                  return r; // 合成/落库失败时至少保留模型产出的局部图
                }
              }),
            );
          }
          setTiles((prev) => [...made, ...prev.filter((t) => t.id !== pending.id)]);
          if (made.length) madeAny = true;
        } catch (e) {
          const msg = e instanceof Error ? e.message : '生成失败';
          setError(msg);
          settle(pending.id!, { status: 'failed', error: msg });
        }
      }),
    );
    setBusy(false);
    abortRef.current = null;
    return madeAny;
  };

  const stopInfinite = () => {
    stopInfiniteRef.current = true;
    notify('已停止连续生成，当前这一批完成即止');
  };

  const runImage = async () => {
    const loopable = runMode === 'infinite' && tab !== 'batch' && tab !== 'combo' && tab !== 'optimize' && tab !== 'edit';
    if (!loopable) {
      await runImageOnce();
      return;
    }
    stopInfiniteRef.current = false;
    setInfiniteRunning(true);
    try {
      for (;;) {
        if (stopInfiniteRef.current) break;
        const ok = await runImageOnce();
        if (!ok || stopInfiniteRef.current) break;
        await new Promise((r) => setTimeout(r, 600));
      }
    } finally {
      setInfiniteRunning(false);
      setBusy(false);
    }
  };

  const runCombo = async () => {
    if (!comboA.length) return setError('请先在 A 图区上传产品图');
    if (!comboB.length) return setError('请先在 B 图区上传场景/参考图');
    setError('');
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let aDesc = '';
    let bDesc = '';
    try {
      [aDesc, bDesc] = await Promise.all([
        analyzeImageSet(comboA, 'product'),
        analyzeImageSet(comboB, 'scene'),
      ]);
    } catch (e) {
      setBusy(false);
      abortRef.current = null;
      return setError(e instanceof Error ? `图片分析失败：${e.message}` : '图片分析失败，请重试');
    }
    const total = Math.max(1, Math.min(4, imageCount || comboA.length || 1));
    const parts = [
      prompt.trim() || '把 A 组产品放进 B 组场景中，生成一套可直接用于电商详情页的商品图。',
      `【A 组产品】${aDesc}`,
      `【B 组场景与风格】${bDesc}`,
      comboNote.trim() ? `卖点与补充要求：${comboNote.trim()}` : '',
      '以 A 组图片中的产品为唯一主体，严格保持其外形、结构、比例、颜色、材质、logo 与包装文字不变；场景、背景、道具、光线、色调与构图参考 B 组。不要出现 B 组图片里原有的产品，不要拼图、不要多宫格，只输出一张完整商品图。',
    ].filter(Boolean);
    const promptText = parts.join('\n');
    const pendings: GenImage[] = Array.from({ length: total }, (_, i) => ({
      id: `pending-combo-${Date.now()}-${i}`,
      url: '',
      status: 'pending',
      prompt: promptText,
      model,
    }));
    setTiles((prev) => [...pendings, ...prev]);
    const settle = (id: string, patch: Partial<GenImage>) =>
      setTiles((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    await Promise.all(
      pendings.map(async (pending, i) => {
        try {
          const results = await submitImage({
            module: 'combo',
            model,
            prompt: promptText,
            negativePrompt: negative,
            ratio,
            size: size || SIZE_MAP[ratio],
            quality,
            references: [comboA[i % comboA.length]],
            signal: controller.signal,
          });
          setTiles((prev) => [...results.map((r) => ({ ...r, kind: 'image' as const })), ...prev.filter((t) => t.id !== pending.id)]);
        } catch (e) {
          const msg = e instanceof Error ? e.message : '生成失败';
          setError(msg);
          settle(pending.id!, { status: 'failed', error: msg });
        }
      }),
    );
    setBusy(false);
    abortRef.current = null;
  };

  const runOptimize = async () => {
    if (!optRef) return setError('请先上传商品原图');
    setError('');
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const promptText = buildImageOptimizationPrompt({ targetGroup: optTarget, brandName: optBrand });
    const total = Math.max(1, Math.min(10, optCount || 1));
    const pendings: GenImage[] = Array.from({ length: total }, (_, i) => ({
      id: `pending-opt-${Date.now()}-${i}`,
      url: '',
      status: 'pending',
      prompt: promptText,
      model,
    }));
    setTiles((prev) => [...pendings, ...prev]);
    const settle = (id: string, patch: Partial<GenImage>) =>
      setTiles((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    const queue = pendings.map((pending) => async () => {
      try {
        const results = await submitImage({
          module: 'image_optimization',
          model,
          prompt: promptText,
          negativePrompt: '',
          ratio: optRatio,
          size: optSize,
          quality: 'high',
          references: [optRef],
          signal: controller.signal,
        });
        const made = results.map((r) => ({ ...r, kind: 'image' as const }));
        setTiles((prev) => [...made, ...prev.filter((t) => t.id !== pending.id)]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : '生成失败';
        setError(msg);
        settle(pending.id!, { status: 'failed', error: msg });
      }
    });
    // 上游一次只出一张；这里限制 3 路并发，避免 10 张时打满用户并发额度
    await Promise.all(
      Array.from({ length: Math.min(3, total) }, async () => {
        for (;;) {
          const job = queue.shift();
          if (!job) return;
          await job();
        }
      }),
    );
    setBusy(false);
    abortRef.current = null;
  };

  const runReverse = async () => {
    if (!reverseSrc) return setError('请先上传一张图片');
    setError('');
    setReverseBusy(true);
    try {
      const preset = REVERSE_PRESETS.find((p) => p.key === reversePreset);
      const out = await reversePrompt(reverseSrc, preset ? `${preset.label}模板` : undefined);
      setReverseOut(out.prompt);
    } catch (e) {
      const message = e instanceof Error ? e.message : '解析失败';
      setError(message);
      notify(message);
    } finally {
      setReverseBusy(false);
    }
  };

  return (
    <div className="ec-page">
      <div className="ec-topbar">
        <button type="button" className="ec-account">
          <span className="ec-account-dot" aria-hidden="true" />
          <span>Personal</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div>

      <nav className="ec-tabs" aria-label="电商功能">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className="ec-tab"
            data-active={tab === t.key}
            onClick={() => patchTab(t.key)}
          >
            <t.icon size={14} />
            <span>{t.label}</span>
          </button>
        ))}
        <div className="generate-media-tabs ec-in-nav" role="tablist" aria-label="媒体类型">
          <button type="button" className="generate-media-tab" data-media="image" data-active={tab !== 'history' && tab !== 'reverse'} onClick={() => patchTab('image')}>
            <span className="generate-media-tab-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg></span>
            <span className="generate-media-tab-titleclip"><span className="generate-media-tab-title">图片</span></span>
          </button>
          {/* 「空间」「音频」还没开放。原来用 disabled，点了完全没反馈，看着像坏了。
              改成 aria-disabled + 点击弹提示，用户至少知道为什么点不动。 */}
          <button
            type="button"
            className="generate-media-tab"
            data-media="spaces"
            aria-disabled="true"
            title="空间功能尚未开放"
            style={{ opacity: 0.55, cursor: "not-allowed" }}
            onClick={() => notify("空间功能尚未开放，敬请期待")}
          >
            <span className="generate-media-tab-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="8" height="8" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg></span>
            <span className="generate-media-tab-titleclip"><span className="generate-media-tab-title">空间</span></span>
          </button>
          <button
            type="button"
            className="generate-media-tab"
            data-media="audio"
            aria-disabled="true"
            title="语音生成模型尚未开放，敬请期待"
            style={{ opacity: 0.55, cursor: "not-allowed" }}
            onClick={() => notify("语音生成模型尚未开放，敬请期待")}
          >
            <span className="generate-media-tab-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/></svg></span>
            <span className="generate-media-tab-titleclip"><span className="generate-media-tab-title">音频</span></span>
          </button>
        </div>
      </nav>

      <div className="ec-body" data-wide={tab === 'history'}>
        <aside className="ec-left">
          {tab === 'history' ? (
            <Section title={`历史记录${history.length ? `（${history.length}）` : ''}`} extra={<button type="button" className="ec-ghost" onClick={() => patchTab('history')}>刷新</button>}>
              {historyLoading ? <div className="ec-card-hint">加载中…</div> : null}
              {!historyLoading && history.length === 0 ? <div className="ec-card-hint">还没有生成记录。</div> : null}
              <div className="ec-history-list">
              {history.map((item) => (
                <div className="ec-history-item" key={item.id}>
                  {item.images?.[0] && !/\.(mp4|mov|webm)(\?|$)/i.test(item.images[0]) ? (
                    <HistoryThumb src={item.images[0]} />
                  ) : (
                    <div style={{ width: 48, height: 48, borderRadius: 8, background: '#f5f6f8', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a5a9b3', fontSize: 11 }}>
                      {item.images?.length ? '视频' : '—'}
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="ec-history-meta">{item.createdAtText || ''} · {item.module || '生成'} · {item.model || ''}</div>
                    <div className="ec-history-text">{item.prompt || '（无提示词）'}</div>
                    <button
                      type="button"
                      className="ec-ghost"
                      style={{ marginTop: 6, height: 26 }}
                      onClick={() => {
                        if (item.prompt) setPrompt(item.prompt);
                        if (item.model) setModel(item.model);
                        const imgs = item.images || [];
                        patchTab('image');
                        setTiles(imgs.map<GenImage>((url) => ({ url, prompt: item.prompt, model: item.model, kind: url.includes('.mp4') ? 'video' : 'image' })));
                      }}
                    >
                      放回画布
                    </button>
                  </div>
                </div>
              ))}
              </div>
            </Section>
          ) : null}

          {tab === 'reverse' ? (
            <>
              <Section title="内置提示词模板">
                <div className="ec-chips">
                  {REVERSE_PRESETS.map((p) => (
                    <button key={p.key} type="button" className="ec-chip" data-active={reversePreset === p.key} onClick={() => setReversePreset(p.key)}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </Section>
              <Section title="上传图片">
                <div className="ec-upload-row">
                  {reverseSrc ? (
                    <div className="ec-upload-preview">
                      <img src={reverseSrc} alt="待解析" />
                      <button type="button" onClick={() => setReverseSrc('')} title="移除" aria-label="移除">×</button>
                    </div>
                  ) : null}
                  <div className="ec-upload" onClick={() => document.getElementById('ec-reverse-input')?.click()} role="button" tabIndex={0}>
                    <span className="ec-upload-icon">＋</span>
                    <span>
                      <div style={{ fontSize: 13, color: '#1b1d22' }}>{reverseSrc ? '换一张' : '选择图片'}</div>
                      <div style={{ fontSize: 12, color: '#8a8f99', marginTop: 2 }}>上传竞品图，反推出可复制的生图提示词</div>
                    </span>
                  </div>
                </div>
                <input
                  id="ec-reverse-input"
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setReverseSrc(await fileToDataUrl(f));
                    e.currentTarget.value = '';
                  }}
                />
                <div style={{ marginTop: 10 }}>
                  <SubmitBar label="分析图片，生成提示词" busy={reverseBusy} disabled={!reverseSrc} onRun={runReverse} />
                </div>
              </Section>
              <Section title="反推结果">
                <textarea className="ec-textarea" style={{ minHeight: 140 }} value={reverseOut} onChange={(e) => setReverseOut(e.target.value)} placeholder="解析结果会出现在这里，可直接编辑" />
                <div style={{ marginTop: 8 }}>
                  <button type="button" className="ec-ghost" disabled={!reverseOut.trim()} onClick={() => { setPrompt(reverseOut); patchTab('image'); }}>用这段提示词去生图</button>
                </div>
              </Section>
              {error ? <div className="ec-error">{error}</div> : null}
            </>
          ) : null}

          {tab !== 'history' && tab !== 'reverse' ? (
            <>
              <ModelPicker models={imageModels} value={model} onChange={setModel} />
              {tab === 'optimize' ? (
                <>
                  <Section
                    title="商品原图"
                    extra={<span className="generate-reference-count">{optRef ? 1 : 0}/1</span>}
                  >
                    {optRef ? (
                      <div className="ec-opt-preview">
                        <img src={optRef} alt="商品原图" />
                        <button type="button" onClick={() => setOptRef('')} title="移除" aria-label="移除">×</button>
                      </div>
                    ) : (
                      <div className="ec-upload" role="button" tabIndex={0} onClick={() => optInputRef.current?.click()}>
                        <span className="ec-upload-icon">＋</span>
                        <span>
                          <div style={{ fontSize: 13 }}>上传商品原图</div>
                          <div className="ec-card-hint" style={{ marginTop: 2 }}>只优化配色、文案与质感，产品本身保持不变</div>
                        </span>
                      </div>
                    )}
                    <input
                      ref={optInputRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={async (e) => {
                        await addOptRef(e.target.files);
                        e.currentTarget.value = '';
                      }}
                    />
                  </Section>
                  <Section title="人群定位说明">
                    <textarea
                      className="ec-textarea"
                      rows={4}
                      value={optTarget}
                      onChange={(e) => setOptTarget(e.target.value)}
                      placeholder="例如：25–35 岁都市白领，租房小户型，注重收纳与颜值，客单价 100–200 元"
                    />
                  </Section>
                  <Section title="品牌名（可选）">
                    <input
                      className="ec-input"
                      value={optBrand}
                      onChange={(e) => setOptBrand(e.target.value)}
                      placeholder="填写后模板会改为「保留该品牌名」"
                    />
                  </Section>
                  <Section title="参数">
                    <div className="generate-quick-controls">
                      <div>
                        <label className="ec-label">比例</label>
                        <Dropdown
                          triggerClassName="mp-trigger"
                          value={optRatio}
                          ariaLabel="比例"
                          options={['1:1', '3:4', '4:3', '9:16', '16:9'].map((r) => ({ value: r, label: r }))}
                          onChange={setOptRatio}
                        />
                      </div>
                      <div>
                        <label className="ec-label">清晰度</label>
                        <Dropdown
                          triggerClassName="mp-trigger"
                          value={optSize}
                          ariaLabel="清晰度"
                          options={[1024, 1536, 2048].map((n) => ({ value: `${n}x${n}`, label: String(n) }))}
                          onChange={setOptSize}
                        />
                      </div>
                    </div>
                  </Section>
                  <Section title="提示词">
                    <details className="ec-prompt-details">
                      <summary>查看实际提示词（{optPromptPreview.length} 字，模板 {IMAGE_OPTIMIZATION_TEMPLATE_LENGTH} 字）</summary>
                      <pre>{optPromptPreview}</pre>
                    </details>
                  </Section>
                  <div className="ec-native-row">
                    <div className="generate-count-stepper" role="group" aria-label="生成数量">
                      <button type="button" onClick={() => setOptCount((n) => Math.max(1, n - 1))} disabled={optCount <= 1} aria-label="减少">−</button>
                      <span>{optCount}</span>
                      <button type="button" onClick={() => setOptCount((n) => Math.min(10, n + 1))} disabled={optCount >= 10} aria-label="增加">＋</button>
                    </div>
                    <div className="ec-card-hint" style={{ marginTop: 0 }}>最多 10 张，单张计费</div>
                  </div>
                  <SubmitBar label="主图优化 · 立即生成" busy={busy} onRun={runOptimize} />
                </>
              ) : null}
              {presetList.length && tab !== 'image' && tab !== 'optimize' ? (
                <Section title="内置提示词">
                  <div className="ec-chips">
                    {presetList.map((p) => (
                      <button key={p.id} type="button" className="ec-chip" onClick={() => setPrompt(p.prompt)}>
                        {p.label}
                      </button>
                    ))}
                  </div>
                </Section>
              ) : null}
              {tab === 'optimize' ? null : (
                <PromptCard
                  value={prompt}
                  onChange={setPrompt}
                  modelId={model}
                  showNegative={tab === 'image' || tab === 'marketing'}
                  negative={negative}
                  onNegative={setNegative}
                />
              )}
              {tab === 'marketing' ? (
                <Section title="选择工具">
                  <div className="ec-chips">
                    {MARKETING_TOOLS.map((m) => (
                      <button key={m.key} type="button" className="ec-chip" data-active={marketingTool === m.key} onClick={() => setMarketingTool(m.key)}>
                        {m.label}
                      </button>
                    ))}
                  </div>
                </Section>
              ) : null}
              {EXTRA_FIELDS[tab] ? (
                <ExtraFields
                  fields={EXTRA_FIELDS[tab]}
                  values={extraValues}
                  onChange={(k, v) => setExtraValues((prev) => ({ ...prev, [k]: v }))}
                />
              ) : null}
              {tab === 'optimize' || tab === 'combo' ? null : (
                <ReferenceCard
                  images={refs}
                  onAdd={addRefs}
                  onRemove={removeRef}
                  max={refMax}
                  canAddSlot={refMax < 8}
                  onAddSlot={() => setSlotBoost((v) => Math.min(4, v + 1))}
                />
              )}
              {tab === 'edit' ? (
                refs[0] ? (
                  <Section title="修改区域">
                    <LocalEditSelector src={refs[0]} rect={editRect} onChange={setEditRect} disabled={busy} />
                    <div className="ec-card-hint">提示词只描述框内要改成什么；框外画面会原样保留。</div>
                  </Section>
                ) : (
                  <div className="ec-card-hint">先上传一张要修改的图片，再在图上框选区域。</div>
                )
              ) : null}
              {tab === 'image' ? (
                <Section title="主体锁定">
                  <label className="ec-switch">
                    <input type="checkbox" checked={lockProduct} onChange={(e) => setLockProduct(e.target.checked)} />
                    <span>锁死产品主体（只改场景与背景）</span>
                  </label>
                </Section>
              ) : null}
              {tab === 'combo' ? (
                <>
                  <Section title="组合场景">
                    <div className="ec-card-hint" style={{ marginTop: 0 }}>
                      A 图区放产品图，B 图区放场景/参考图；AI 会先分析两组图片，再结合卖点把产品放进 B 组场景，生成一套可直接使用的商品图。
                    </div>
                  </Section>
                  <Section
                    title="A 图区 · 产品图"
                    extra={<span className="ec-combo-tag"><i>A</i>{comboA.length}/4</span>}
                  >
                    <div className="ec-combo-grid">
                      {comboA.map((src, i) => (
                        <div className="ec-upload-preview" key={`a-${i}`}>
                          <img src={src} alt={`A 组产品 ${i + 1}`} />
                          <button type="button" onClick={() => removeCombo('A', i)} title="移除" aria-label="移除">×</button>
                        </div>
                      ))}
                      {comboA.length < 4 ? (
                        <div className="ec-combo-add" role="button" tabIndex={0} onClick={() => comboAInput.current?.click()}>
                          <b>＋</b>
                          <span>A 组产品</span>
                        </div>
                      ) : null}
                    </div>
                    <input
                      ref={comboAInput}
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={(e) => { addCombo(e.target.files, 'A'); e.currentTarget.value = ''; }}
                    />
                  </Section>
                  <Section
                    title="B 图区 · 场景/参考图"
                    extra={<span className="ec-combo-tag"><i>B</i>{comboB.length}/4</span>}
                  >
                    <div className="ec-combo-grid">
                      {comboB.map((src, i) => (
                        <div className="ec-upload-preview" key={`b-${i}`}>
                          <img src={src} alt={`B 组场景 ${i + 1}`} />
                          <button type="button" onClick={() => removeCombo('B', i)} title="移除" aria-label="移除">×</button>
                        </div>
                      ))}
                      {comboB.length < 4 ? (
                        <div className="ec-combo-add" role="button" tabIndex={0} onClick={() => comboBInput.current?.click()}>
                          <b>＋</b>
                          <span>B 组场景</span>
                        </div>
                      ) : null}
                    </div>
                    <input
                      ref={comboBInput}
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={(e) => { addCombo(e.target.files, 'B'); e.currentTarget.value = ''; }}
                    />
                  </Section>
                  <Section title="卖点与补充要求">
                    <textarea
                      className="ec-textarea"
                      style={{ minHeight: 64 }}
                      value={comboNote}
                      onChange={(e) => setComboNote(e.target.value)}
                      placeholder="例如：突出 316 不锈钢内胆、保温 12 小时；画面留出右上角放标题"
                    />
                    <div className="ec-card-hint" style={{ marginTop: 6 }}>会和分析出的场景、产品细节一起写进提示词。</div>
                  </Section>
                </>
              ) : null}
              {tab === 'batch' ? (
                <Section title={`批量图位（${slots.filter((s) => s.prompt.trim()).length}/${slots.length}）`}>
                  {slots.map((slot, i) => (
                    <div key={slot.id} style={{ marginBottom: 10 }}>
                      <label className="ec-label">图 {i + 1}</label>
                      <textarea
                        className="ec-textarea"
                        style={{ minHeight: 58 }}
                        value={slot.prompt}
                        placeholder={`图 ${i + 1} 的单独要求，例如：正面 45°、白底、无水印`}
                        onChange={(e) =>
                          setSlots((prev) => prev.map((s) => (s.id === slot.id ? { ...s, prompt: e.target.value } : s)))
                        }
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    className="ec-ghost"
                    onClick={() => setSlots((prev) => [...prev, { id: `s${Date.now()}`, prompt: '' }])}
                  >
                    ＋ 增加图位
                  </button>
                </Section>
              ) : null}
              {tab === 'whitebg' ? (
                <Section title="背景">
                  <div className="ec-bgseg">
                    {(['#FFFFFF', '#F5F5F5'] as const).map((c) => (
                      <button key={c} type="button" data-on={whiteBg === c} onClick={() => setWhiteBg(c)}>
                        <span>{c === '#FFFFFF' ? '纯白' : '浅灰'}</span>
                        <em>{c}</em>
                      </button>
                    ))}
                  </div>
                  <label className="ec-switch">
                    <input type="checkbox" checked={keepShadow} onChange={(e) => setKeepShadow(e.target.checked)} />
                    <span>保留自然接触阴影</span>
                  </label>
                </Section>
              ) : null}
              {tab === 'optimize' ? null : (
                <>
              <ParamsCard
                ratio={ratio}
                onRatio={(v) => { setRatio(v); setSize(SIZE_MAP[v] || '1024x1024'); }}
                size={size}
                onSize={setSize}
                quality={quality}
                onQuality={setQuality}
              />
              <div className="ec-native-row">
                <div className="generate-count-stepper" role="group" aria-label="生成数量">
                  <button type="button" onClick={() => setImageCount((n) => Math.max(1, n - 1))} disabled={imageCount <= 1} aria-label="减少">−</button>
                  <span>{imageCount}</span>
                  <button type="button" onClick={() => setImageCount((n) => Math.min(4, n + 1))} disabled={imageCount >= 4} aria-label="增加">＋</button>
                </div>
                <div className="rapid-seg" role="group" aria-label="生成方式">
                  <button type="button" aria-pressed={runMode === 'single'} onClick={() => { stopInfiniteRef.current = true; setRunMode('single'); }}>单次</button>
                  <button type="button" className="rapid-seg-inf" aria-pressed={runMode === 'infinite'} onClick={() => setRunMode('infinite')}>
                    <span className="rapid-seg-label">∞ 无限</span>
                  </button>
                </div>
              </div>
                </>
              )}
              {tab === 'optimize' ? null : (
                <SubmitBar
                  label={
                    infiniteRunning
                      ? '连续生成中…'
                      : tab === 'batch'
                        ? `批量定向 · 生成 ${slots.filter((s) => s.prompt.trim()).length} 张`
                        : `${current.label} · 立即生成`
                  }
                  busy={busy || infiniteRunning}
                  onRun={tab === 'batch' ? runBatch : tab === 'combo' ? runCombo : runImage}
                />
              )}
              {infiniteRunning ? (
                <button type="button" className="ec-ghost" style={{ width: '100%', marginTop: 8 }} onClick={stopInfinite}>
                  停止连续生成
                </button>
              ) : null}
              {error ? <div className="ec-error">{error}</div> : null}
            </>
          ) : null}

        </aside>

        {tab === 'history' ? null : (
          <Canvas
            tiles={tiles}
            busy={busy || infiniteRunning}
            prompt={prompt}
            modelLabel={model}
            onUseTemplate={(tpl) => {
              setPrompt(tpl.prompt);
              if (tpl.model) setModel(tpl.model);
              notify('已套用模板');
            }}
            onAnnotate={(tile) => setAnnotateTile(tile)}
            onRemove={(key) => setTiles((prev) => prev.filter((t) => (t.id || t.url) !== key))}
            onReuse={reuse}
            onDownload={download}
          />
        )}
      </div>
      {toast ? <div className="ec-toast" role="status">{toast}</div> : null}
      {annotateTile?.url ? (
        <AnnotateModal
          src={annotateTile.url}
          onClose={() => setAnnotateTile(null)}
          onApply={(input) => { void applyAnnotation(input); }}
        />
      ) : null}
    </div>
  );
}
