'use client';

import React from 'react';
import {
  analyzeCombo,
  analyzeImageSet,
  fileToDataUrl,
  loadHistory,
  loadPresets,
  loadModels,
  loadModelArgSpecs,
  reversePrompt,
  submitImage,
  finalizeLocalEdit,
  urlToDataUrl,
  type GenImage,
  type HistoryItem,
  type PromptPreset,
  type ModelOption,
  type TabKey,
  type ModelArgSpec,
} from './api';
import { Canvas } from './Canvas';
import { buildComboPrompt, type ComboAnalysis, type ComboScale, type ComboStyle } from './comboPrompt';
import { consumeMediaHandoff } from '@/lib/media-handoff';
import { ExtraFields, ModelPicker, PARAM_ICON_COUNT, PARAM_ICON_RATIO, PARAM_ICON_RES, ParamsCard, PromptCard, ReferenceCard, Section, SubmitBar } from './Panels';
import type { ExtraFieldDef } from './Panels';
import { Dropdown } from './Dropdown';
import { TiltRefDock } from '@/components/ui/TiltRefDock';
import { AnnotateModal } from './AnnotateModal';
import { CutoutModal } from './CutoutModal';
import { FeedbackModal } from './FeedbackModal';
import { compositeCutoutOnBackground, extractForegroundCutout } from './psdExport';
import { ImitatePanel } from './ImitatePanel';
import { SuitePlanPanel } from './SuitePlanPanel';
import { SingleToolsPanel } from './SingleToolsPanel';
import { KeepRefsPill, useKeepRefs } from './useKeepRefs';
import { saveSourceRefs } from './sourceRefStore';
import { LocalEditSelector } from './LocalEditSelector';
import {
  compositeRegion,
  cropRegion,
  renderAnnotatedImage,
  type BrushStroke,
  type EditMode,
  type EditRect,
} from './localEdit';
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
      <div style={{ width: 48, height: 48, borderRadius: 8, background: 'var(--bg-secondary)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 11 }}>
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
  { key: 'detail_set', label: '详情套图', module: 'detailed_set_pictures', hint: '免费规划 5 屏完整详情页并批量出图', icon: LayoutGrid },
  { key: 'material_set', label: '素材套图', module: 'commerce_pictures', hint: '免费规划 7 张全套电商素材并批量出图', icon: Boxes },
  { key: 'fission', label: '场景裂变', module: 'fission_set_pictures', hint: '保主体一键裂变多场景与多人群画面', icon: Sparkles },
  { key: 'single_tools', label: '单图工具', module: 'single_tools', hint: '图片翻译、实景拍摄、棚拍、模特、细节、使用特写、卖点、买家秀、变高清', icon: LayoutGrid },
  { key: 'marketing', label: '营销单图', module: 'marketing_single', hint: '带卖点文案的营销图', icon: Megaphone },
  { key: 'reverse', label: '视觉解析', icon: Eye },
  { key: 'combo', label: '组合场景', module: 'combo', hint: 'A+B 主辅搭配', icon: Boxes },
  { key: 'history', label: '历史记录', icon: Clock3 },
];

const EMPTY_PROMPT: Record<string, string> = {
  image: '',
  whitebg: '',
  batch: '',
  edit: '',
  optimize: '',
  imitate: '',
  marketing: '',
  combo: '',
};

/** 主图优化一次最多传几张原图（每张独立跑一次优化） */
const OPT_REF_MAX = 5;

/** 必须传参考图的模块：不支持参考图的纯文生模型（如灵境）在这些模块里自动置灰且不作为默认选中 */
const REF_REQUIRED_TABS = new Set<TabKey>(['whitebg', 'batch', 'edit', 'optimize', 'imitate', 'detail_set', 'material_set', 'fission', 'single_tools', 'combo']);
const ALL_RATIOS = ['1:1', '3:4', '2:3', '4:3', '3:2', '9:16', '16:9', '21:9'];
const OPT_SIZES = [
  { value: '1024x1024', label: '1K（1024×1024）' },
  { value: '1440x1440', label: '1.5K（1440×1440）' },
  { value: '2048x2048', label: '2K（2048×2048）' },
];

const SIZE_MAP: Record<string, string> = {
  '1:1': '1024x1024',
  '4:3': '1280x960',
  '3:4': '960x1280',
  '2:3': '853x1280',
  '3:2': '1280x853',
  '16:9': '1280x720',
  '9:16': '720x1280',
  '21:9': '1680x720',
};

/** 单次最多出几张（同时也决定参考图位数的默认上限）。
 *  原来到处写死 4：参考位能「加位」到 5、6，出图张数却卡在 4 —— 两者对不上，
 *  用户看着 5 张参考图却只能出 4 张。统一到这里，加位与出图张数就联动了。
 *  10 是上游单次请求的常见上限，再高容易被拒。 */
const MAX_IMAGE_COUNT = 10;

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

/**
 * 站内素材 URL 的签名是否已过期。
 *
 * `/uploads` 与 `/media-cache` 挂了 media guard：地址带 `?expires=&signature=`，
 * 默认有效期 3600 秒（见 apps/api/src/lib/media-access.js）。过期后一律 401，
 * 浏览器里就是一张破图 —— 而 sessionStorage 缓存下来的正是这些带签名的旧地址。
 *
 * 没有 expires 参数的（外链或未签名）一律当作「没过期」，交给浏览器自己判断。
 */
function isMediaSignatureExpired(url: string): boolean {
  const m = /[?&]expires=(\d+)/.exec(String(url || ''));
  if (!m) return false;
  const expires = Number(m[1]);
  if (!Number.isFinite(expires)) return false;
  // 留 60 秒余量，避免刚好卡在边界上
  return expires * 1000 <= Date.now() + 60_000;
}

/**
 * 限并发跑一批任务。
 *
 * 后端对每个用户同时进行中的生成任务有上限（USER_GENERATION_CONCURRENCY，默认 5）。
 * 以前 runBatch / runCombo 用 Promise.all 一次全发，出 10 张时从第 6 张起直接失败；
 * 这里统一改成最多 3 路并发（与 runOptimize 原有做法一致）。
 */
async function runWithLimit(jobs: Array<() => Promise<void>>, limit = 3): Promise<void> {
  const queue = jobs.slice();
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    for (;;) {
      const job = queue.shift();
      if (!job) return;
      await job();
    }
  });
  await Promise.all(workers);
}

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
const LAST_TAB_STORAGE_KEY = 'sanhe.ecomm.lastTab';

export default function EcommerceWorkspace() {
  const [tab, setTab] = React.useState<TabKey>('image');

  // 刷新页面时恢复到上次打开的模块（在挂载后读取，避免 SSR/CSR hydration 不一致）
  React.useEffect(() => {
    try {
      const validKeys = new Set(TABS.map((t) => t.key));
      const urlTab = new URLSearchParams(window.location.search).get('tab') as TabKey | null;
      const saved = window.localStorage.getItem(LAST_TAB_STORAGE_KEY) as TabKey | null;
      const target = (urlTab && validKeys.has(urlTab) ? urlTab : saved && validKeys.has(saved) ? saved : null);
      if (target && target !== 'image') {
        setTab(target);
        if (EMPTY_PROMPT[target] !== undefined) setPrompt(EMPTY_PROMPT[target]);
      }
    } catch { /* ignore */ }
  }, []);
  const [models, setModels] = React.useState<ModelOption[]>([]);
  /** 模型 → 支持的参数名（来自 /api/generate/models 的 inputs） */
  const [modelSpecs, setModelSpecs] = React.useState<Record<string, ModelArgSpec>>({});
  /** 从 specs 派生：{ 模型: ['aspect_ratio', ...] }，兼容原有「只看参数名」的用法 */
  const modelArgs = React.useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(modelSpecs)) out[k] = v.ids;
    return out;
  }, [modelSpecs]);
  const [model, setModel] = React.useState('');
  const [prompt, setPrompt] = React.useState(EMPTY_PROMPT.image);
  const [negative, setNegative] = React.useState('');
  const [whiteBg, setWhiteBg] = React.useState<'#FFFFFF' | '#F5F5F5'>('#FFFFFF');
  const [keepShadow, setKeepShadow] = React.useState(true);
  const [lockProduct, setLockProduct] = React.useState(true);
  const [pixelLockProduct, setPixelLockProduct] = React.useState(false);
  const [editMode, setEditMode] = React.useState<EditMode>('brush');
  const [editRect, setEditRect] = React.useState<EditRect | null>(null);
  const [editStrokes, setEditStrokes] = React.useState<BrushStroke[]>([]);
  const [editSwapRefs, setEditSwapRefs] = React.useState<string[]>([]);
  const [ratio, setRatio] = React.useState('1:1');
  const [imageCount, setImageCount] = React.useState(1);
  // 主图优化（对齐压缩包原版）：独立原图 / 人群定位 / 品牌名 / 比例 / 清晰度 / 1–10 张
  /* 主图优化支持多张原图：optRefs 是主数据，optRef 派生成「第一张」，
     这样原有所有只认单张的逻辑（快捷操作、复用、提示词）保持原样。 */
  const [optRefs, setOptRefs] = React.useState<string[]>([]);
  const optRef = optRefs[0] || '';
  const setOptRef = React.useCallback((url: string) => {
    setOptRefs(url ? [url] : []);
  }, []);
  const [optTarget, setOptTarget] = React.useState('');
  const [optBrand, setOptBrand] = React.useState('');
  const [optRatio, setOptRatio] = React.useState('1:1');
  const [optSize, setOptSize] = React.useState('1024x1024');
  const [optCount, setOptCount] = React.useState(1);
  const [optUnifiedStyle, setOptUnifiedStyle] = React.useState(true);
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
  React.useEffect(() => {
    const handoff = consumeMediaHandoff('ecommerce');
    if (!handoff?.url) return;
    let alive = true;
    (async () => {
      try {
        const dataUrl = await urlToDataUrl(handoff.url).catch(() => handoff.url);
        if (!alive) return;
        setRefs([dataUrl]);
        if (handoff.prompt) setPrompt(handoff.prompt);
        setToast('已从作品带入参考图，可直接修图/生图');
      } catch {
        /* ignore */
      }
    })();
    return () => { alive = false; };
  }, []);
  // 组合场景：A 主品图 + B 辅品图，支持前置视觉主体识别（防变形、自动去商标Logo）+ 沃尔玛模式预设
  const [comboA, setComboA] = React.useState<string[]>([]);
  const [comboB, setComboB] = React.useState<string[]>([]);
  const [comboNote, setComboNote] = React.useState('');
  const [comboStyle, setComboStyle] = React.useState<ComboStyle>('auto');
  const [comboScale, setComboScale] = React.useState<ComboScale>('auto');
  const [comboPreAnalyze, setComboPreAnalyze] = React.useState(true);
  const comboAnalysisCacheRef = React.useRef<{ key: string; data: ComboAnalysis } | null>(null);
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
  const [cutoutTile, setCutoutTile] = React.useState<GenImage | null>(null);
  const [feedbackTarget, setFeedbackTarget] = React.useState<{ tile: GenImage; rating: 'up' | 'down' } | null>(null);
  const [feedbackMap, setFeedbackMap] = React.useState<Record<string, 'up' | 'down'>>({});

  const [history, setHistory] = React.useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [batchPrompts, setBatchPrompts] = React.useState<string[]>([]);
  const [keepRefs, setKeepRefs] = React.useState<boolean>(false);

  React.useEffect(() => {
    try {
      const on = window.localStorage.getItem('wangpai.keepRefs.ecommerce') === '1';
      setKeepRefs(on);
      if (on) {
        const raw = window.sessionStorage.getItem('wangpai.savedRefs.ecommerce');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) {
            setRefs(parsed.filter((u): u is string => typeof u === 'string').slice(0, 8));
          }
        }
      }
    } catch { /* ignore */ }
  }, []);

  React.useEffect(() => {
    try {
      if (keepRefs) {
        window.sessionStorage.setItem('wangpai.savedRefs.ecommerce', JSON.stringify(refs));
      } else {
        window.sessionStorage.removeItem('wangpai.savedRefs.ecommerce');
      }
    } catch { /* ignore */ }
  }, [keepRefs, refs]);

  const toggleKeepRefs = () => {
    setKeepRefs((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('wangpai.keepRefs.ecommerce', next ? '1' : '0');
        if (!next) window.sessionStorage.removeItem('wangpai.savedRefs.ecommerce');
      } catch { /* ignore */ }
      return next;
    });
  };
  const [reverseSrc, setReverseSrc] = React.useState('');
  const [reverseOut, setReverseOut] = React.useState('');
  const [reverseBusy, setReverseBusy] = React.useState(false);

  const [optKeepAngle, setOptKeepAngle] = React.useState(true);
  const [optBrandOpen, setOptBrandOpen] = React.useState(false);
  const optKeep = useKeepRefs<string>('ecommerce.opt', optRefs, setOptRefs, OPT_REF_MAX);
  const comboAKeep = useKeepRefs<string>('ecommerce.comboA', comboA, setComboA, 4, { flagScope: 'ecommerce.combo' });
  useKeepRefs<string>('ecommerce.comboB', comboB, setComboB, 4, { flagScope: 'ecommerce.combo', keep: comboAKeep.keep });
  const reverseArr = React.useMemo(() => (reverseSrc ? [reverseSrc] : []), [reverseSrc]);
  const reverseKeep = useKeepRefs<string>('ecommerce.reverse', reverseArr, (arr) => setReverseSrc(arr[0] || ''), 1);

  const abortRef = React.useRef<AbortController | null>(null);
  const current = TABS.find((t) => t.key === tab) || TABS[0];

  React.useEffect(() => {
    let alive = true;
    loadModels()
      .then((list) => {
        if (!alive) return;
        setModels(list);
        let picked = '';
        try {
          picked = window.sessionStorage.getItem('wangpai.ec.pickModel') || '';
          if (picked) window.sessionStorage.removeItem('wangpai.ec.pickModel');
        } catch { /* ignore */ }
        const fromCenter = picked ? list.find((m) => m.outputType === 'imageUrl' && (m.displayName === picked || m.id === picked)) : null;
        const first = fromCenter || list.find((m) => m.outputType === 'imageUrl');
        if (first) setModel(first.displayName);
      })
      .catch(() => undefined);
    /* 同时拉「每个模型支持哪些参数、每个参数能取哪些值」：
       前者决定显示哪些下拉，后者决定下拉里出现哪几个选项
       （例如 MT · GPT Image 2 只支持 1:1/16:9/9:16/4:3/3:4，就不该出现 21:9）。 */
    loadModelArgSpecs().then((map) => { if (alive) setModelSpecs(map); }).catch(() => undefined);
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
  // 注意：里面存的是带签名的 URL，签名只有 1 小时有效期（media-access.js）。
  // 过期的条目直接丢掉，否则刷新后画布上是一堆 401 的破图，看起来像「作品没了」。
  React.useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem('wangpai.ec.tiles');
      const list = raw ? JSON.parse(raw) : [];
      const aliveList = Array.isArray(list)
        ? list.filter((t) => t && t.url && !isMediaSignatureExpired(t.url)).slice(0, 60)
        : [];
      if (aliveList.length) {
        setTiles((prev) => (prev.length ? prev : aliveList));
      }
    } catch {
      /* 隐私模式/配额不足时忽略 */
    }
  }, []);

  // 切页面/刷新后画布不会保留，这里用服务端生成记录把「我的作品」恢复出来。
  // 服务端每次都会重新签名，所以这里的 URL 一定是新的 —— 以它为准合并，
  // 不再「本地非空就跳过」（那会导致过期签名一直挡着新 URL，画布空白）。
  React.useEffect(() => {
    let alive = true;
    loadHistory()
      .then((items) => {
        if (!alive) return;
        const seeded: GenImage[] = [];
        items.forEach((item) => {
          // 失败记录：没有图，但要让用户看到「这次生成过、失败了、原因是 X」，
          // 否则刷新后卡片消失，用户会以为是系统丢了他的作品。
          if (item.status === 'failed') {
            seeded.push({
              id: `${item.id}-failed`,
              url: '',
              prompt: item.prompt || '',
              model: item.model || '',
              status: 'failed',
              error: item.error || '生成失败',
              kind: 'image',
              createdAt: item.createdAt,
            });
            return;
          }
          (item.images || []).forEach((url, index) => {
            if (!url) return;
            seeded.push({
              id: `${item.id}-${index}`,
              url,
              prompt: item.prompt,
              model: item.model,
              status: 'done',
              kind: /\.mp4(\?|$)/i.test(url) ? 'video' : 'image',
              createdAt: item.createdAt,
              sourceRefs: item.sourceRefs,
              modeLabel: item.modeLabel,
            });
          });
        });
        if (!seeded.length) return;
        /* 以服务端为准合并：
           - 本地正在生成/失败的卡片保留在最前
           - 服务端的 items 用新签名 URL，放在中间
           - 本地已完成的、签名还没过期的、且服务端没有的（比如刚生成还没进历史）补在后面
           按「去掉查询串的路径」去重，避免同一张图出现两次。 */
        setTiles((prev) => {
          const key = (u: string) => String(u || '').split('?')[0];
          const seen = new Set(seeded.map((s) => key(s.url)).filter(Boolean));
          const keepPending = prev.filter((t) => t.status !== 'done');
          const localDone = prev.filter(
            (t) => t.status === 'done' && t.url && !isMediaSignatureExpired(t.url) && !seen.has(key(t.url)),
          );
          for (const t of localDone) seen.add(key(t.url));
          return [...keepPending, ...seeded, ...localDone].slice(0, 120);
        });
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
  const refCapableModels = React.useMemo(
    () => imageModels.filter((m) => (modelSpecs[m.displayName] || modelSpecs[m.id])?.supportsRef !== false),
    [imageModels, modelSpecs],
  );
  const presetList: PromptPreset[] = React.useMemo(() => {
    if (presets[tab]?.length) return presets[tab];
    return (PROMPT_PRESETS[tab] || []).map((p, i) => ({ id: `local-${i}`, label: p.label, prompt: p.text }));
  }, [presets, tab]);

  React.useEffect(() => {
    if (tab === 'history' || tab === 'reverse') return;
    if (!imageModels.length) return;
    const mustRef = REF_REQUIRED_TABS.has(tab);
    const pool = mustRef && refCapableModels.length ? refCapableModels : imageModels;
    const currentValid = pool.some((m) => m.displayName === model);
    // 首次加载拿到 modelSpecs 后，如果当前默认落在仅文生模型上，优先切到第一个支持参考图的模型
    const isCurrentNoRef = (modelSpecs[model])?.supportsRef === false;
    if (!currentValid || (!mustRef && !model && refCapableModels.length) || (isCurrentNoRef && model === imageModels[0]?.displayName && refCapableModels.length)) {
      const preferred = refCapableModels[0] || pool[0];
      if (preferred && preferred.displayName !== model) setModel(preferred.displayName);
    }
  }, [tab, imageModels, refCapableModels, model, modelSpecs]);

  // 参考图换了，旧选区就不再对应，清掉避免框到错误位置（上传/删除时已显式清理）

  const patchTab = (key: TabKey) => {
    stopInfiniteRef.current = true;
    setInfiniteRunning(false);
    setTab(key);
    try {
      window.localStorage.setItem(LAST_TAB_STORAGE_KEY, key);
    } catch { /* ignore */ }
    /* 这里原来有一句 setTiles([])：切 tab 就把画布清空。
       但画布是**跨 tab 共用**的（用户生成完切去别的 tab 再回来，图应该还在），
       清空之后只能靠 loadHistory() 从服务端补，那是一次异步往返 ——
       刚好没补回来的时候，画布就是空的，看起来像"刚生成的没了"。
       去掉清空，画布内容一直保留。 */
    setError('');
    setSlotBoost(0);
    setImageCount(1);
    if (key !== 'edit') {
      setEditRect(null);
      setEditStrokes([]);
    }
    if (key === 'history' || key === 'reverse') {
      // keep model
    } else {
      // 保留用户已选的可用模型；仅当目标模块要求参考图且当前模型不支持时，自动切到第一个支持参考图的模型
      const mustRef = REF_REQUIRED_TABS.has(key);
      const currentSpec = modelSpecs[model];
      if (!model || (mustRef && currentSpec?.supportsRef === false)) {
        const preferred = refCapableModels[0] || imageModels[0];
        if (preferred) setModel(preferred.displayName);
      }
      if (!prompt.trim() || Object.values(EMPTY_PROMPT).includes(prompt)) {
        /* 用 ?? 而不是 ||：某个 tab 的默认提示词允许是空字符串，
           || 会把它换成「白色陶瓷马克杯」那种与本 tab 无关的默认值。 */
        setPrompt(EMPTY_PROMPT[key] ?? '');
      }
    }
  };

  const refMax = tab === 'edit' ? 1 : 8;
  const addRefs = async (files: FileList | null) => {
    if (!files?.length) return;
    const limit = tab === 'edit' ? 1 : 8;
    const base = tab === 'edit' ? [] : refs;
    const picked = Array.from(files).slice(0, Math.max(0, limit - base.length));
    if (!picked.length) return;
    const encoded = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    const next = [...base, ...encoded].slice(0, limit);
    setRefs(next);
    setBatchPrompts((prev) => (tab === 'edit' ? [] : [...prev, ...encoded.map(() => '')].slice(0, limit)));
    setEditRect(null);
    setEditStrokes([]);
  };

  const removeRef = (index: number) => {
    setEditRect(null);
    setEditStrokes([]);
    setRefs((prev) => prev.filter((_, i) => i !== index));
    setBatchPrompts((prev) => prev.filter((_, i) => i !== index));
  };

  const addCombo = async (files: FileList | null, which: 'A' | 'B') => {
    if (!files?.length) return;
    const setter = which === 'A' ? setComboA : setComboB;
    const current = which === 'A' ? comboA : comboB;
    const picked = Array.from(files).slice(0, Math.max(0, 4 - current.length));
    if (!picked.length) return;
    const encoded = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    setter([...current, ...encoded].slice(0, 4));
    /* 同上：组合场景也不再自动改出图张数，交给用户自己选 */
  };

  const removeCombo = (which: 'A' | 'B', index: number) => {
    const setter = which === 'A' ? setComboA : setComboB;
    setter((prev) => prev.filter((_, i) => i !== index));
  };

  const addOptRef = async (files: FileList | null) => {
    if (!files || !files.length) return;
    /* 支持多选：按用户选择的顺序追加，顺序即分支顺序。
       传 1 张时行为和以前完全一样（setOptRefs([那一张])）。 */
    const picked = Array.from(files).slice(0, OPT_REF_MAX);
    const urls: string[] = [];
    for (const f of picked) {
      try {
        urls.push(await fileToDataUrl(f));
      } catch {
        /* 单张读取失败不影响其它张 */
      }
    }
    if (!urls.length) return;
    setOptRefs((prev) => {
      const merged = [...prev];
      for (const u of urls) if (!merged.includes(u)) merged.push(u);
      return merged.slice(0, OPT_REF_MAX);
    });
  };

  const removeOptRef = (index: number) => {
    setOptRefs((prev) => prev.filter((_, i) => i !== index));
  };

  const optPromptPreview = React.useMemo(() => {
    const base = buildImageOptimizationPrompt({ targetGroup: optTarget, brandName: optBrand });
    return optKeepAngle
      ? base
      : `${base}\n\n# 角度调整\n允许在严格保持商品外观、结构、配色与细节 100% 一致的前提下，适度优化产品的摆放视角与展示角度，使主体更具立体感与点击吸引力。`;
  }, [optTarget, optBrand, optKeepAngle]);

  const download = (tile: GenImage) => {
    /* 后缀必须跟真实内容一致。
       原来写死 `.png`，但上游返回的都是 JPEG —— 用户下下来一个叫 xxx.png 的文件，
       多数看图软件还能打开（靠嗅探），可一旦要「再上传当参考图」，
       服务端是按字节判断格式的，后缀对不上会让人以为是格式问题。
       这里优先取 URL 上的真实扩展名（media-cache 的文件名本身就带 .jpg/.webp/.png），
       拿不到再按类型兜底。 */
    const fromUrl = (tile.url || '').split('?')[0].match(/\.([a-z0-9]{2,5})$/i)?.[1];
    const ext = (fromUrl || (tile.kind === 'video' ? 'mp4' : 'jpg')).toLowerCase();
    const a = document.createElement('a');
    a.href = tile.url;
    a.download = `${tile.model || 'sanhe'}-${Date.now()}.${ext}`;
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

  const applyAnnotation = async (input: { mode: EditMode; rect: EditRect | null; strokes: BrushStroke[]; instruction: string }) => {
    if (!annotateTile?.url) return;
    setBusy(true);
    try {
      const dataUrl = await urlToDataUrl(annotateTile.url);
      const { mode, rect, strokes, instruction } = input;
      setRefs([dataUrl]);
      setEditMode(mode);
      setEditRect(rect);
      setEditStrokes(strokes);
      setPrompt(instruction);
      setTab('edit');
      setAnnotateTile(null);
      notify(mode === 'brush' ? '已带画笔标注切到「局部修改」' : '已带选区切到「局部修改」');
    } catch (e) {
      setError(e instanceof Error ? e.message : '标注失败');
    } finally {
      setBusy(false);
    }
  };

  const runBatch = async () => {
    if (!refs.length) return setError('请先上传至少一张参考图片');
    const items = refs.map((refUrl, i) => ({
      refUrl,
      prompt: (batchPrompts[i] || '').trim() || prompt.trim(),
    }));
    const picked = items.filter((item) => item.prompt);
    if (!picked.length) return setError('请填写提示词或各图的单独要求');
    if (!model) return setError('请先选择模型');
    setError('');
    setBusy(true);
    const stamp = Date.now();
    const jobs = picked.map((item, i) => ({
      item,
      i,
      pending: {
        id: `pending-batch-${stamp}-${i}`,
        url: '',
        status: 'pending' as const,
        prompt: item.prompt,
        model,
      } as GenImage,
    }));
    // 先把所有图位的占位卡一次画出来，避免用户以为只生成了一张
    setTiles((prev) => [...jobs.map((j) => j.pending), ...prev]);
    await runWithLimit(
      jobs.map(({ item, pending }) => async () => {
        try {
          const results = await submitImage({
            module: 'batch',
            model,
            prompt: item.prompt,
            negativePrompt: negative,
            ratio,
            size: size || SIZE_MAP[ratio],
            quality,
            references: [item.refUrl],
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
    const isBrushEdit = isLocalEdit && editMode === 'brush';
    const isRectEdit = isLocalEdit && editMode === 'rect';
    const usePixelLock = (tab === 'image' || tab === 'whitebg') && pixelLockProduct && Boolean(refs[0]);
    if (isLocalEdit) {
      if (!refs[0]) { setError('请先上传要修改的图片'); return false; }
      if (isBrushEdit && !editStrokes.length) { setError('请先用画笔在图片上圈出要修改的区域'); return false; }
      if (isRectEdit && (!editRect || editRect.w < 1 || editRect.h < 1)) { setError('请先在图片上框选要修改的区域'); return false; }
    }
    setError('');
    setBusy(true);
    let pixelCutout: HTMLCanvasElement | null = null;
    if (usePixelLock) {
      try {
        const res = await extractForegroundCutout(refs[0], { tolerance: 30, feather: 1, bgMode: 'auto' });
        pixelCutout = res.cutoutCanvas;
      } catch {
        setBusy(false);
        setError('原图主体提取失败，请换一张背景较干净的商品图或关闭「像素级锁原品文字」');
        return false;
      }
    }
    let localEditInput = '';
    if (isBrushEdit) {
      try {
        localEditInput = await renderAnnotatedImage(refs[0], editStrokes);
      } catch {
        setBusy(false);
        setError('画笔标注合成失败，请换一张图片重试');
        return false;
      }
    } else if (isRectEdit && editRect) {
      try {
        localEditInput = await cropRegion(refs[0], editRect);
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
    const swapRef = tab === 'edit' ? editSwapRefs[0] || '' : '';
    const finalPrompt = isBrushEdit
      ? [
          prompt.trim(),
          swapRef
            ? '共提供 2 张参考图：图 1 是带彩色画笔标记的原始场景图，图 2 是要换入的新商品图。请将图 1 中彩色画笔标记的区域自然替换为图 2 中的商品，100% 保持图 2 商品外观、颜色、材质与细节不变；根据图 1 的环境光方向、色温与台面材质自然生成接触阴影与反光，绝不出现生硬贴图感；严格保持未标记的背景、人物、其他物品与全部文字与图 1 完全一致，并彻底清除所有彩色画笔标记线条。'
            : '参考图中用彩色画笔圈出/标记的区域是需要修改的位置。请只按上述要求修改被标记的区域，未标记的背景、产品其他部分、光影与透视保持与原图完全一致；最终成图中必须彻底清除所有彩色画笔标记线条。',
        ]
          .filter(Boolean)
          .join('\n')
      : isRectEdit
        ? [
            prompt.trim(),
            swapRef
              ? '共提供 2 张参考图：图 1 是从原图裁剪出的局部区域，图 2 是要换入的新商品图。请将图 1 中的原物品替换为图 2 中的商品，100% 保持图 2 商品外观、颜色与细节不变，并完全匹配图 1 的光线方向、接触阴影、材质、清晰度与透视，边缘自然过渡。'
              : '这是从原图裁剪出的局部区域，只修改这块区域；保持与原图一致的风格、光线、材质、清晰度与透视，不要添加选区外的内容。',
          ]
            .filter(Boolean)
            .join('\n')
        : tab === 'edit' && swapRef
          ? [
              prompt.trim(),
              '共提供 2 张参考图：图 1 是原始场景图，图 2 是要换入的新商品图。请完全保留图 1 的背景、场景、构图、人物、光影与全部文字不变，仅将图 1 中的原商品自然替换为图 2 中的商品，100% 保持图 2 商品的外观、颜色与细节不变，并自然融合环境光影与投影。',
            ]
              .filter(Boolean)
              .join('\n')
          : [prompt.trim(), ...moduleLines, ...lockLines, ...whiteBgLines, extra].filter(Boolean).join('\n');
    const controller = new AbortController();
    abortRef.current = controller;
    // 生成数量：逐张提交，一张一个任务（上游 n 固定为 1）。
    // 每次只带一张参考图：多张参考图一起传会被上游合成一张四宫格/拼图（局部修改传了替换商品图时除外）。
    const total = isLocalEdit ? 1 : Math.max(1, Math.min(MAX_IMAGE_COUNT, imageCount || 1));
    const refFor = (i: number) =>
      isLocalEdit
        ? swapRef
          ? [localEditInput, swapRef]
          : [localEditInput]
        : refs.length
          ? [refs[i % refs.length]]
          : [];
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
    await runWithLimit(
      pendings.map((pending, i) => async () => {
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
          if (pixelCutout) {
            made = await Promise.all(
              made.map(async (r) => {
                try {
                  const bgData = await urlToDataUrl(r.url);
                  const merged = await compositeCutoutOnBackground({
                    backgroundSrc: bgData,
                    cutoutCanvas: pixelCutout!,
                    addShadow: tab === 'whitebg' ? keepShadow : true,
                  });
                  if (!r.id) return { ...r, url: merged };
                  const url = await finalizeLocalEdit({ generationId: r.id, dataUrl: merged });
                  return { ...r, url };
                } catch (e) {
                  const msg = e instanceof Error ? e.message : String(e);
                  setError(`已生成背景，但贴回原商品失败：${msg}`);
                  return r;
                }
              }),
            );
          }
          if (isRectEdit && editRect) {
            made = await Promise.all(
              made.map(async (r) => {
                try {
                  const merged = await compositeRegion(refs[0], r.url, editRect);
                  if (!r.id) return r;
                  const url = await finalizeLocalEdit({ generationId: r.id, dataUrl: merged });
                  return { ...r, url };
                } catch (e) {
                  /* 合成/落库失败**必须让用户知道**。
                     之前这里是空的 catch，只是悄悄返回裁剪块 ——
                     用户看到卡片里是一块放大的局部图，完全不知道
                     「贴回原图」那一步失败了（常见原因：请求体超过 body 限制被 413）。
                     现在至少把原因写进错误提示，同时保留局部图不丢。 */
                  const msg = e instanceof Error ? e.message : String(e);
                  setError(`已生成局部结果，但合成回原图失败：${msg}`);
                  return r;
                }
              }),
            );
          }
          const tileRefs =
            tab === 'batch'
              ? (refs[i] ? [refs[i]] : [])
              : tab === 'edit' && swapRef
                ? [refs[0], swapRef].filter(Boolean)
                : refs;
          const editModeTag = tab === 'edit' ? (swapRef ? '局部换品' : '局部修改') : undefined;
          const withRefs = made.map((m) => (tileRefs.length || editModeTag ? { ...m, sourceRefs: tileRefs, modeLabel: editModeTag } : m));
          if (tileRefs.length || editModeTag) {
            withRefs.forEach((m) => { if (m.url) void saveSourceRefs(m.url, tileRefs, editModeTag); });
          }
          setTiles((prev) => [...withRefs, ...prev.filter((t) => t.id !== pending.id)]);
          if (made.length) madeAny = true;
        } catch (e) {
          const msg = e instanceof Error ? e.message : '生成失败';
          setError(msg);
          settle(pending.id!, { status: 'failed', error: msg });
        }
      }),
      3,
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
    if (!comboA.length) return setError('请先在 A 图区上传主品图');
    if (!comboB.length) return setError('请先在 B 图区上传辅品图');
    setError('');
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const total = Math.max(1, Math.min(MAX_IMAGE_COUNT, imageCount || comboA.length || 1));

    // 生成前先用多模态模型单次同时识别 A/B 主体外形与商标 Logo（防主体变形/串色 + 强制去标），
    // 同一组 A/B 图会命中内存缓存，二次出图零等待；若识别接口异常则平滑回退到内置模板，不阻塞出图。
    let analysis: ComboAnalysis | null = null;
    if (comboPreAnalyze && comboA[0] && comboB[0]) {
      const cacheKey = `${comboA[0].slice(0, 64)}:${comboA[0].length}|${comboB[0].slice(0, 64)}:${comboB[0].length}`;
      if (comboAnalysisCacheRef.current?.key === cacheKey) {
        analysis = comboAnalysisCacheRef.current.data;
      } else {
        try {
          notify('正在识别 A/B 商品主体与商标，防止变形…');
          const res = await analyzeCombo<ComboAnalysis>(comboA[0], comboB[0], controller.signal);
          if (res) {
            analysis = res;
            comboAnalysisCacheRef.current = { key: cacheKey, data: res };
            const logosCount =
              (res.productA?.logosFound?.length || 0) + (res.productB?.logosFound?.length || 0);
            notify(
              logosCount > 0
                ? `已锁定主体（${res.productA?.name || 'A'} + ${res.productB?.name || 'B'}），将自动清除 ${logosCount} 处商标/文字`
                : `已锁定主体（${res.productA?.name || 'A'} + ${res.productB?.name || 'B'}），开始生成…`,
            );
          }
        } catch {
          // 识别超时或异常时平滑回退，仍使用内置沃尔玛模板 + 去商标铁律
        }
      }
    }

    /* 用客户给的模板原样作为提示词；主体识别、去商标铁律、模式与比例、卖点补充只作为附加段落，
       模板正文一个字都不改（见 comboPrompt.ts 的 COMBO_TEMPLATE）。 */
    let promptText = '';
    try {
      promptText = buildComboPrompt({
        note: comboNote,
        userPrompt: prompt,
        style: comboStyle,
        scale: comboScale,
        analysis,
      });
    } catch (e) {
      setBusy(false);
      abortRef.current = null;
      return setError(e instanceof Error ? `组装提示词失败：${e.message}` : '组装提示词失败');
    }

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

    await runWithLimit(
      pendings.map((pending, i) => async () => {
        try {
          const pairRefs = [comboA[i % comboA.length], comboB[i % comboB.length]].filter(Boolean);
          const results = await submitImage({
            module: 'combo',
            model,
            prompt: promptText,
            negativePrompt: negative,
            ratio,
            size: size || SIZE_MAP[ratio],
            quality,
            /* A 在前、B 在后，和提示词里的「主品 A / 辅品 B」顺序对应；
               以前这里只传了 comboA，B 根本没进上游。 */
            references: pairRefs,
            signal: controller.signal,
          });
          if (pairRefs.length) results.forEach((r) => { if (r.url) void saveSourceRefs(r.url, pairRefs); });
          setTiles((prev) => [...results.map((r) => ({ ...r, kind: 'image' as const, sourceRefs: pairRefs })), ...prev.filter((t) => t.id !== pending.id)]);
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
    if (!optRefs.length) return setError('请先上传商品原图');
    setError('');
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const promptText = optPromptPreview;
    const perImage = Math.max(1, Math.min(10, optCount || 1));

    /* 多张原图 = 多个彼此独立的分支：
       每张原图各自跑一次「主图优化」，参数与提示词共用，互不参考。
       传 1 张时与以前完全等价（只有一个分支、perImage 张）。 */
    const jobsList = optRefs.map((srcUrl, idx) => ({
      srcUrl,
      idx,
      pendings: Array.from({ length: perImage }, (_, i) => ({
        id: `pending-opt-${Date.now()}-${idx}-${i}`,
        url: '',
        status: 'pending' as const,
        prompt: promptText,
        model,
        sourceIndex: idx,
      } as GenImage)),
    }));
    setTiles((prev) => [...jobsList.flatMap((j) => j.pendings), ...prev]);
    const settle = (id: string, patch: Partial<GenImage>) =>
      setTiles((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));

    /* 统一画风模式（多张原图时生效）：
       先跑第 1 张原图的第 1 张成品作为「画风基准图」，其余分支同时传 [当前原图, 风格基准图]，
       确保整套 5 张主图的背景色系、布光、商业质感与排版画风高度一致。 */
    const useUnified = optUnifiedStyle && optRefs.length > 1;
    let styleAnchorRef = '';

    const runSingleOpt = async (srcUrl: string, pending: GenImage, anchorRef: string): Promise<string> => {
      const finalOptPrompt = anchorRef
        ? `${promptText}\n\n【多图统一画风要求】\n参考图 1 为本次需要优化的商品原图，必须严格保留图 1 商品本体的外形、结构、颜色、材质、Logo 与包装文字完全不变；\n参考图 2 为本套主图的风格基准图，请让本次成图的背景色系、布光方向、商业摄影质感、整体构图氛围与文案排版风格与参考图 2 保持高度统一（只复刻图 2 的画风与版式，不要把图 2 的商品带入画面）。`
        : promptText;
      const results = await submitImage({
        module: 'image_optimization',
        model,
        prompt: finalOptPrompt,
        negativePrompt: '',
        ratio: optRatio,
        size: optSize,
        quality: 'high',
        references: anchorRef ? [srcUrl, anchorRef] : [srcUrl],
        signal: controller.signal,
      });
      const made = results.map((r) => ({ ...r, kind: 'image' as const, sourceRefs: [srcUrl] }));
      made.forEach((m) => { if (m.url) void saveSourceRefs(m.url, [srcUrl]); });
      setTiles((prev) => [...made, ...prev.filter((t) => t.id !== pending.id)]);
      return made[0]?.url || '';
    };

    const queue: Array<() => Promise<void>> = [];
    if (useUnified && jobsList[0]?.pendings[0]) {
      const firstGroup = jobsList[0];
      const firstPending = firstGroup.pendings[0];
      try {
        notify('统一画风模式：正在生成第 1 张确立风格基准…');
        const firstUrl = await runSingleOpt(firstGroup.srcUrl, firstPending, '');
        if (firstUrl) {
          try {
            styleAnchorRef = await urlToDataUrl(firstUrl);
          } catch {
            styleAnchorRef = firstUrl;
          }
          notify('第 1 张风格基准已就绪，正在按同一画风并行生成其余主图…');
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : '生成失败';
        setError(msg);
        settle(firstPending.id!, { status: 'failed', error: msg });
      }
      for (let gIdx = 0; gIdx < jobsList.length; gIdx += 1) {
        const group = jobsList[gIdx];
        for (let pIdx = 0; pIdx < group.pendings.length; pIdx += 1) {
          if (gIdx === 0 && pIdx === 0) continue;
          const pending = group.pendings[pIdx];
          queue.push(async () => {
            try {
              await runSingleOpt(group.srcUrl, pending, styleAnchorRef);
            } catch (e) {
              const msg = e instanceof Error ? e.message : '生成失败';
              setError(msg);
              settle(pending.id!, { status: 'failed', error: msg });
            }
          });
        }
      }
    } else {
      for (const group of jobsList) {
        for (const pending of group.pendings) {
          queue.push(async () => {
            try {
              await runSingleOpt(group.srcUrl, pending, '');
            } catch (e) {
              const msg = e instanceof Error ? e.message : '生成失败';
              setError(msg);
              settle(pending.id!, { status: 'failed', error: msg });
            }
          });
        }
      }
    }
    /* 并发 5 路（等于后端 USER_GENERATION_CONCURRENCY 默认上限） */
    if (queue.length) await runWithLimit(queue, 5);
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

  const leftAsideRef = React.useRef<HTMLElement | null>(null);

  // 拖着图片在左侧栏靠近上下边缘时自动平滑滚动，方便一路拖到底部上传框
  React.useEffect(() => {
    const el = leftAsideRef.current;
    if (!el) return;
    let rafId = 0;
    let velocity = 0;
    const step = () => {
      if (!velocity) {
        rafId = 0;
        return;
      }
      el.scrollTop += velocity;
      rafId = window.requestAnimationFrame(step);
    };
    const stop = () => {
      velocity = 0;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      const rect = el.getBoundingClientRect();
      const zone = 76;
      const y = e.clientY;
      if (y < rect.top + zone) {
        const ratio = Math.max(0.2, Math.min(1, (rect.top + zone - y) / zone));
        velocity = -Math.round(4 + ratio * 10);
      } else if (y > rect.bottom - zone) {
        const ratio = Math.max(0.2, Math.min(1, (y - (rect.bottom - zone)) / zone));
        velocity = Math.round(4 + ratio * 10);
      } else {
        velocity = 0;
      }
      if (velocity && !rafId) rafId = window.requestAnimationFrame(step);
    };
    el.addEventListener('dragover', onDragOver);
    el.addEventListener('dragleave', stop);
    el.addEventListener('drop', stop);
    window.addEventListener('dragend', stop);
    return () => {
      stop();
      el.removeEventListener('dragover', onDragOver);
      el.removeEventListener('dragleave', stop);
      el.removeEventListener('drop', stop);
      window.removeEventListener('dragend', stop);
    };
  }, []);

  const reloadHistoryIntoCanvas = React.useCallback(() => {
    void loadHistory()
      .then((items) => {
        const seeded: GenImage[] = [];
        items.forEach((item) => {
          if (item.status === 'failed') {
            seeded.push({
              id: `${item.id}-failed`,
              url: '',
              prompt: item.prompt || '',
              model: item.model || '',
              status: 'failed',
              error: item.error || '生成失败',
              kind: 'image',
              createdAt: item.createdAt,
            });
            return;
          }
          (item.images || []).forEach((url, index) => {
            if (!url) return;
            seeded.push({
              id: `${item.id}-${index}`,
              url,
              prompt: item.prompt,
              model: item.model,
              status: 'done',
              kind: /\.mp4(\?|$)/i.test(url) ? 'video' : 'image',
              createdAt: item.createdAt,
              sourceRefs: item.sourceRefs,
              modeLabel: item.modeLabel,
            });
          });
        });
        if (!seeded.length) {
          notify('暂无可恢复的历史作品');
          return;
        }
        setTiles((prev) => {
          const keepPending = prev.filter((t) => t.status === 'pending');
          return [...keepPending, ...seeded].slice(0, 120);
        });
        notify(`已恢复 ${seeded.length} 条历史作品`);
      })
      .catch(() => notify('恢复历史作品失败，请稍后重试'));
  }, [notify]);

  return (
    <div className="ec-page">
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
        <aside ref={leftAsideRef} className="ec-left">
          {/* 模仿套图是**两步式**工作流（先反推方案 → 审核 → 再出图），
              和其余 tab「填提示词直接出图」的结构完全不同，所以整块交给独立面板，
              这里直接短路掉后面的通用 PromptCard / ReferenceCard / ParamsCard。
              面板内部只用现有的 ec-* / generate-reference-* 样式，不引入任何新视觉。 */}
          {tab === 'imitate' ? (
            <ImitatePanel
              model={model}
              models={refCapableModels.length ? refCapableModels : imageModels}
              modelArgs={modelArgs[model] || []}
              ratioOptions={modelSpecs[model]?.options?.aspect_ratio}
              onModel={setModel}
              notify={notify}
              onPending={({ id, name }) => {
                /* 点「出图」立刻在画布上摆一张生成中卡片，别让人干等几十秒没反应 */
                setTiles((prev) => [
                  { id, url: '', status: 'pending', prompt: name, model, kind: 'image', createdAt: Date.now() } as GenImage,
                  ...prev,
                ]);
              }}
              onPendingDone={(id) => setTiles((prev) => prev.filter((t) => t.id !== id))}
              onPendingFail={({ id, error, prompt: fp, onRetry }) => {
                setTiles((prev) =>
                  prev.map((t) =>
                    t.id === id
                      ? {
                          ...t,
                          status: 'failed',
                          error,
                          prompt: fp || t.prompt,
                          retryFn: onRetry
                            ? () => {
                                setTiles((cur) =>
                                  cur.map((x) => (x.id === id ? { ...x, status: 'pending', error: undefined, createdAt: Date.now() } : x)),
                                );
                                onRetry();
                              }
                            : undefined,
                        }
                      : t,
                  ),
                );
              }}
              onGenerated={(urls, p, sourceRefs, modeLabel) => {
                if (sourceRefs?.length || modeLabel) {
                  urls.forEach((u) => { if (u) void saveSourceRefs(u, sourceRefs || [], modeLabel); });
                }
                const now = Date.now();
                setTiles((prev) => [
                  ...urls.map<GenImage>((url) => ({ url, status: 'done', prompt: p || '', model, kind: 'image', sourceRefs, modeLabel, createdAt: now })),
                  ...prev,
                ]);
              }}
            />
          ) : null}
          {tab === 'detail_set' || tab === 'material_set' || tab === 'fission' ? (
            <SuitePlanPanel
              mode={tab}
              model={model}
              models={refCapableModels.length ? refCapableModels : imageModels}
              modelArgs={modelArgs[model] || []}
              ratioOptions={modelSpecs[model]?.options?.aspect_ratio}
              onModel={setModel}
              notify={notify}
              onPending={({ id, name }) => {
                setTiles((prev) => [
                  { id, url: '', status: 'pending', prompt: name, model, kind: 'image', createdAt: Date.now() } as GenImage,
                  ...prev,
                ]);
              }}
              onPendingDone={(id) => setTiles((prev) => prev.filter((t) => t.id !== id))}
              onPendingFail={({ id, error, prompt: fp, onRetry }) => {
                setTiles((prev) =>
                  prev.map((t) =>
                    t.id === id
                      ? {
                          ...t,
                          status: 'failed',
                          error,
                          prompt: fp || t.prompt,
                          retryFn: onRetry
                            ? () => {
                                setTiles((cur) =>
                                  cur.map((x) => (x.id === id ? { ...x, status: 'pending', error: undefined, createdAt: Date.now() } : x)),
                                );
                                onRetry();
                              }
                            : undefined,
                        }
                      : t,
                  ),
                );
              }}
              onGenerated={(urls, p, sourceRefs, modeLabel) => {
                if (sourceRefs?.length || modeLabel) {
                  urls.forEach((u) => { if (u) void saveSourceRefs(u, sourceRefs || [], modeLabel); });
                }
                const now = Date.now();
                setTiles((prev) => [
                  ...urls.map<GenImage>((url) => ({ url, status: 'done', prompt: p || '', model, kind: 'image', sourceRefs, modeLabel, createdAt: now })),
                  ...prev,
                ]);
              }}
            />
          ) : null}
          {tab === 'single_tools' ? (
            <SingleToolsPanel
              model={model}
              models={refCapableModels.length ? refCapableModels : imageModels}
              modelSpecs={modelSpecs}
              modelArgs={modelArgs[model] || []}
              ratioOptions={modelSpecs[model]?.options?.aspect_ratio}
              onModel={setModel}
              notify={notify}
              onPending={({ id, name }) => {
                setTiles((prev) => [
                  { id, url: '', status: 'pending', prompt: name, model, kind: 'image', createdAt: Date.now() } as GenImage,
                  ...prev,
                ]);
              }}
              onPendingDone={(id) => setTiles((prev) => prev.filter((t) => t.id !== id))}
              onPendingFail={({ id, error, prompt: fp, onRetry }) => {
                setTiles((prev) =>
                  prev.map((t) =>
                    t.id === id
                      ? {
                          ...t,
                          status: 'failed',
                          error,
                          prompt: fp || t.prompt,
                          retryFn: onRetry
                            ? () => {
                                setTiles((cur) =>
                                  cur.map((x) => (x.id === id ? { ...x, status: 'pending', error: undefined, createdAt: Date.now() } : x)),
                                );
                                onRetry();
                              }
                            : undefined,
                        }
                      : t,
                  ),
                );
              }}
              onGenerated={(urls, p, sourceRefs, modeLabel) => {
                if (sourceRefs?.length || modeLabel) {
                  urls.forEach((u) => { if (u) void saveSourceRefs(u, sourceRefs || [], modeLabel); });
                }
                const now = Date.now();
                setTiles((prev) => [
                  ...urls.map<GenImage>((url) => ({ url, status: 'done', prompt: p || '', model, kind: 'image', sourceRefs, modeLabel, createdAt: now })),
                  ...prev,
                ]);
              }}
            />
          ) : null}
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
                    <div style={{ width: 48, height: 48, borderRadius: 8, background: 'var(--bg-secondary)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 11 }}>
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
              <Section
                title="上传图片"
                extra={
                  <span className="generate-reference-meta" style={{ gap: 6 }}>
                    <KeepRefsPill keep={reverseKeep.keep} onToggle={reverseKeep.toggle} />
                    <span className="generate-reference-count">{reverseSrc ? '1/1' : '0/1'}</span>
                  </span>
                }
              >
                <div className="ec-card-hint" style={{ marginTop: 0, marginBottom: 8 }}>上传竞品图，反推出可复制的生图提示词</div>
                <TiltRefDock
                  images={reverseSrc ? [reverseSrc] : []}
                  max={1}
                  enablePaste
                  altPrefix="待解析图"
                  onAdd={async (files) => {
                    const f = files?.[0];
                    if (f) setReverseSrc(await fileToDataUrl(f));
                  }}
                  onRemove={() => setReverseSrc('')}
                  onClear={() => setReverseSrc('')}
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

          {/* imitate / detail_set / material_set / fission / single_tools 走独立面板，不再复用通用卡片 */}
          {tab !== 'history' && tab !== 'reverse' && tab !== 'imitate' && tab !== 'detail_set' && tab !== 'material_set' && tab !== 'fission' && tab !== 'single_tools' ? (
            <>
              <ModelPicker
                models={imageModels}
                value={model}
                onChange={setModel}
                requireRef={REF_REQUIRED_TABS.has(tab)}
                modelSpecs={modelSpecs}
              />
              {tab === 'optimize' ? (
                <>
                  <section className="generate-control-section">
                    <div className="generate-section-row">
                      <span className="generate-control-label">
                        <span className="ec-req-star" aria-hidden="true">*</span>
                        商品原图
                      </span>
                      <span className="generate-reference-meta" style={{ gap: 6 }}>
                        <KeepRefsPill keep={optKeep.keep} onToggle={optKeep.toggle} />
                        <span className="generate-reference-count">{optRefs.length}/{OPT_REF_MAX}</span>
                      </span>
                    </div>
                    <TiltRefDock
                      images={optRefs}
                      max={OPT_REF_MAX}
                      enablePaste
                      altPrefix="商品原图"
                      onAdd={(files) => void addOptRef(files)}
                      onRemove={removeOptRef}
                      onClear={() => setOptRefs([])}
                    />
                    <div className="ec-upload-subhint">
                      每张独立优化一遍；只改配色、文案与质感，产品本身保持不变
                    </div>
                    {optRefs.length > 1 ? (
                      <>
                        <div className="ec-card-hint" style={{ marginTop: 6 }}>
                          共 {optRefs.length} 个分支，每张各出 {Math.max(1, Math.min(10, optCount || 1))} 张，合计 {optRefs.length * Math.max(1, Math.min(10, optCount || 1))} 张
                        </div>
                        <label className="ec-switch" style={{ marginTop: 8 }}>
                          <input type="checkbox" checked={optUnifiedStyle} onChange={(e) => setOptUnifiedStyle(e.target.checked)} />
                          <span>统一多图画风（先出第 1 张定风格，其余对齐配色与版式）</span>
                        </label>
                      </>
                    ) : null}
                  </section>
                  <Section title="人群定位说明">
                    <textarea
                      className="ec-textarea"
                      rows={4}
                      value={optTarget}
                      onChange={(e) => setOptTarget(e.target.value)}
                      placeholder="例如：25–35 岁都市白领，租房小户型，注重收纳与颜值，客单价 100–200 元"
                    />
                    <label className="ec-switch" style={{ marginTop: 8 }}>
                      <input type="checkbox" checked={optKeepAngle} onChange={(e) => setOptKeepAngle(e.target.checked)} />
                      <span>保持原产品角度（取消勾选则允许适度优化视角）</span>
                    </label>
                  </Section>
                  <section className="generate-control-section" style={{ gap: 0 }}>
                    <div className="ec-fold">
                      <button
                        type="button"
                        className="ec-fold-head"
                        data-open={optBrandOpen ? '1' : '0'}
                        onClick={() => setOptBrandOpen((v) => !v)}
                      >
                        <span className="ec-fold-head__left">
                          <span>品牌名</span>
                          {optBrand.trim() ? <i className="ec-fold-dot" aria-hidden="true" /> : null}
                        </span>
                        <svg className="ec-fold-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                      {optBrandOpen ? (
                        <div className="ec-fold-body">
                          <input
                            className="ec-input"
                            value={optBrand}
                            onChange={(e) => setOptBrand(e.target.value)}
                            placeholder="填写后模板会改为「保留该品牌名」"
                          />
                        </div>
                      ) : null}
                    </div>
                  </section>
                  <Section title="提示词">
                    <details className="ec-prompt-details">
                      <summary>查看实际提示词（{optPromptPreview.length} 字，模板 {IMAGE_OPTIMIZATION_TEMPLATE_LENGTH} 字）</summary>
                      <pre>{optPromptPreview}</pre>
                    </details>
                  </Section>
                  <div className="ec-footer-dock">
                    <div className="ec-seg-params">
                      <Dropdown
                        triggerClassName="ec-seg-cell"
                        icon={PARAM_ICON_COUNT}
                        triggerLabel={String(optCount)}
                        hideChevron
                        value={String(optCount)}
                        ariaLabel="生成数量"
                        options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} 张` }))}
                        onChange={(v) => setOptCount(Number(v))}
                      />
                      <Dropdown
                        triggerClassName="ec-seg-cell"
                        icon={PARAM_ICON_RATIO}
                        triggerLabel={optRatio}
                        hideChevron
                        value={optRatio}
                        ariaLabel="比例"
                        options={(() => {
                          const opts = modelSpecs[model]?.options?.aspect_ratio;
                          const filtered = Array.isArray(opts) ? opts.filter((r) => ALL_RATIOS.includes(r)) : [];
                          return (filtered.length ? filtered : ALL_RATIOS).map((r) => ({ value: r, label: r }));
                        })()}
                        onChange={setOptRatio}
                      />
                      <Dropdown
                        triggerClassName="ec-seg-cell"
                        icon={PARAM_ICON_RES}
                        triggerLabel={optSize === '2048x2048' ? '2K' : optSize === '1440x1440' ? '1.5K' : '1K'}
                        hideChevron
                        value={optSize}
                        ariaLabel="清晰度"
                        options={OPT_SIZES}
                        onChange={setOptSize}
                      />
                    </div>
                    <SubmitBar label="主图优化 · 立即生成" busy={busy} disabled={!optRefs.length} onRun={runOptimize} />
                  </div>
                </>
              ) : null}
              {tab === 'optimize' || tab === 'combo' ? null : (
                <ReferenceCard
                  title={tab === 'edit' ? '待修改原图' : '参考图片'}
                  images={tab === 'edit' ? refs.slice(0, 1) : refs}
                  keepRefs={keepRefs}
                  onToggleKeepRefs={toggleKeepRefs}
                  onAdd={addRefs}
                  onRemove={removeRef}
                  onClear={() => {
                    setRefs([]);
                    setBatchPrompts([]);
                    setEditRect(null);
                    setEditStrokes([]);
                  }}
                  max={refMax}
                />
              )}
              {tab === 'edit' ? (
                refs[0] ? (
                  <Section title="修改区域">
                    <LocalEditSelector
                      src={refs[0]}
                      mode={editMode}
                      onModeChange={setEditMode}
                      rect={editRect}
                      onChange={setEditRect}
                      strokes={editStrokes}
                      onStrokesChange={setEditStrokes}
                    />
                    <div className="ec-card-hint">
                      {editMode === 'brush'
                        ? '用彩色笔圈出要修改的位置，在下方提示词描述「把圈出的地方改成什么」即可。'
                        : '在下方提示词只描述框内要改成什么；框外画面会原样保留。'}
                    </div>
                  </Section>
                ) : (
                  <div className="ec-card-hint">先上传 1 张要修改的原图，再在图上圈画或框选修改区域。</div>
                )
              ) : null}
              {tab === 'edit' ? (
                <section className="generate-control-section">
                  <div className="generate-section-row">
                    <span className="generate-control-label">替换参考图（选填）</span>
                    <span className="generate-reference-meta" style={{ gap: 6 }}>
                      <span className="generate-reference-count">{editSwapRefs.length}/1</span>
                    </span>
                  </div>
                  <TiltRefDock
                    images={editSwapRefs}
                    max={1}
                    altPrefix="替换商品图"
                    onAdd={async (files) => {
                      if (!files?.length) return;
                      const encoded = await fileToDataUrl(files[0]);
                      setEditSwapRefs([encoded]);
                    }}
                    onRemove={() => setEditSwapRefs([])}
                    onClear={() => setEditSwapRefs([])}
                  />
                  <div className="ec-upload-subhint">
                    上传你的新商品图，AI 会把涂抹/框选区域自然替换为该商品并融入原图光影（留空则按文字修改）
                  </div>
                </section>
              ) : null}
              {presetList.length && tab !== 'image' && tab !== 'optimize' && tab !== 'batch' && tab !== 'combo' ? (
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
              {tab === 'optimize' || tab === 'batch' || tab === 'combo' ? null : (
                <PromptCard
                  value={prompt}
                  onChange={setPrompt}
                  modelId={model}
                  showNegative={tab === 'image' || tab === 'marketing'}
                  negative={negative}
                  onNegative={setNegative}
                  placeholder={tab === 'edit' ? '描述要把圈画/框选区域改成什么效果' : tab === 'whitebg' ? '选填：补充光影、阴影或细节要求' : undefined}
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
              {tab !== 'optimize' && EXTRA_FIELDS[tab] ? (
                <ExtraFields
                  fields={EXTRA_FIELDS[tab]}
                  values={extraValues}
                  onChange={(k, v) => setExtraValues((prev) => ({ ...prev, [k]: v }))}
                />
              ) : null}
              {tab === 'image' ? (
                <Section title="主体锁定">
                  <label className="ec-switch">
                    <input type="checkbox" checked={lockProduct} onChange={(e) => setLockProduct(e.target.checked)} />
                    <span>锁死产品主体（只改场景与背景）</span>
                  </label>
                  <label className="ec-switch" style={{ marginTop: 6 }}>
                    <input type="checkbox" checked={pixelLockProduct} onChange={(e) => setPixelLockProduct(e.target.checked)} />
                    <span>像素级锁原品文字/刻度（只换背景，原商品零重绘）</span>
                  </label>
                </Section>
              ) : null}
              {tab === 'combo' ? (
                <>
                  <Section title="组合场景">
                    <div className="ec-card-hint" style={{ marginTop: 0 }}>
                      A 图区放主品图，B 图区放辅品图（配件、耗材，或用 A 时离不开的另一件）。生成的每张图里 A 和 B 同时出现：A 是主角，B 是搭配使用的配角。
                    </div>
                  </Section>
                  <Section
                    title="A 图区 · 产品图"
                    extra={
                      <span className="generate-reference-meta" style={{ gap: 6 }}>
                        <KeepRefsPill keep={comboAKeep.keep} onToggle={comboAKeep.toggle} />
                        <span className="ec-combo-tag"><i>A</i>{comboA.length}/4</span>
                      </span>
                    }
                  >
                    <TiltRefDock
                      images={comboA}
                      max={4}
                      altPrefix="A 组产品"
                      onAdd={(files) => void addCombo(files, 'A')}
                      onRemove={(i) => removeCombo('A', i)}
                      onClear={() => setComboA([])}
                    />
                  </Section>
                  <Section
                    title="B 图区 · 辅品图"
                    extra={
                      <span className="generate-reference-meta" style={{ gap: 6 }}>
                        <span className="ec-combo-tag"><i>B</i>{comboB.length}/4</span>
                      </span>
                    }
                  >
                    <TiltRefDock
                      images={comboB}
                      max={4}
                      altPrefix="B 组辅品"
                      onAdd={(files) => void addCombo(files, 'B')}
                      onRemove={(i) => removeCombo('B', i)}
                      onClear={() => setComboB([])}
                    />
                  </Section>
                  <Section title="沃尔玛组合预设（内置提示词 · 自动去商标）">
                    <div className="ec-label" style={{ marginBottom: 4 }}>出图模式</div>
                    <div className="ec-bgseg" style={{ marginBottom: 8 }}>
                      {([
                        ['auto', '跟随图1', '智能'],
                        ['whitebg', '纯白主图', '#FFF'],
                        ['lifestyle', '美式场景', 'US'],
                      ] as const).map(([val, label, tag]) => (
                        <button key={val} type="button" data-on={comboStyle === val} onClick={() => setComboStyle(val)}>
                          <span>{label}</span>
                          <em>{tag}</em>
                        </button>
                      ))}
                    </div>
                    <div className="ec-label" style={{ marginBottom: 4 }}>A / B 相对比例</div>
                    <div className="ec-bgseg" style={{ marginBottom: 8 }}>
                      {([
                        ['auto', '自动比例', '默认'],
                        ['a_larger', 'A大B小', '7:3'],
                        ['equal', 'A与B等大', '5:5'],
                      ] as const).map(([val, label, tag]) => (
                        <button key={val} type="button" data-on={comboScale === val} onClick={() => setComboScale(val)}>
                          <span>{label}</span>
                          <em>{tag}</em>
                        </button>
                      ))}
                    </div>
                    <label className="ec-switch">
                      <input
                        type="checkbox"
                        checked={comboPreAnalyze}
                        onChange={(e) => setComboPreAnalyze(e.target.checked)}
                      />
                      <span>先识别 A/B 主体与商标（防变形、强制去 Logo）</span>
                    </label>
                    <div className="ec-card-hint" style={{ marginTop: 6 }}>
                      已内置沃尔玛美国站组合规范并自动去除所有商标/Logo/水印，传完 A+B 图直接生成即可，无需手写提示词。
                    </div>
                  </Section>
                  <Section title="卖点与补充要求（选填）">
                    <textarea
                      className="ec-textarea"
                      style={{ minHeight: 56 }}
                      value={comboNote}
                      onChange={(e) => setComboNote(e.target.value)}
                      placeholder="选填：如需要补充材质/尺寸卖点或特殊摆放要求"
                    />
                  </Section>
                </>
              ) : null}
              {tab === 'batch' ? (
                refs.length ? (
                  <Section title={`各图单独要求（${refs.length} 张）`}>
                    {refs.map((src, i) => (
                      <div key={`batch-row-${i}-${src.slice(-12)}`} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 10 }}>
                        <div style={{ position: 'relative', width: 44, height: 56, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)', flex: '0 0 auto', background: 'var(--bg-secondary)' }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt={`图 ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          <span style={{ position: 'absolute', left: 2, bottom: 2, padding: '0 4px', borderRadius: 4, background: 'rgba(0,0,0,.72)', color: '#fff', fontSize: 9, lineHeight: '14px' }}>图{i + 1}</span>
                        </div>
                        <textarea
                          className="ec-textarea"
                          style={{ minHeight: 56, flex: 1 }}
                          value={batchPrompts[i] || ''}
                          placeholder={`输入图 ${i + 1} 的单独要求，例如：正面 45°、白底、无水印`}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBatchPrompts((prev) => {
                              const next = [...prev];
                              while (next.length < refs.length) next.push('');
                              next[i] = val;
                              return next;
                            });
                          }}
                        />
                      </div>
                    ))}
                  </Section>
                ) : (
                  <div className="ec-card-hint">上传参考图片后，每张图会自动生成对应的单独要求输入框。</div>
                )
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
                  <label className="ec-switch" style={{ marginTop: 6 }}>
                    <input type="checkbox" checked={pixelLockProduct} onChange={(e) => setPixelLockProduct(e.target.checked)} />
                    <span>像素级锁原品文字/刻度（防卷尺/包装文字变形）</span>
                  </label>
                </Section>
              ) : null}
              {tab === 'optimize' ? null : (
                <div className="ec-footer-dock">
                  <ParamsCard
                    ratio={ratio}
                    onRatio={(v) => { setRatio(v); setSize(SIZE_MAP[v] || '1024x1024'); }}
                    size={size}
                    onSize={setSize}
                    quality={quality}
                    onQuality={setQuality}
                    modelArgs={modelArgs[model] || []}
                    ratioOptions={modelSpecs[model]?.options?.aspect_ratio}
                    count={tab === 'batch' ? undefined : imageCount}
                    onCount={tab === 'batch' ? undefined : setImageCount}
                    maxCount={MAX_IMAGE_COUNT}
                  />
                  {tab === 'batch' || tab === 'combo' ? null : (
                    <div className="rapid-seg" role="group" aria-label="生成方式">
                      <button type="button" aria-pressed={runMode === 'single'} onClick={() => { stopInfiniteRef.current = true; setRunMode('single'); }}>单次</button>
                      <button type="button" className="rapid-seg-inf" aria-pressed={runMode === 'infinite'} onClick={() => setRunMode('infinite')}>
                        <span className="rapid-seg-label">∞ 无限</span>
                      </button>
                    </div>
                  )}
                  <SubmitBar
                    label={
                      infiniteRunning
                        ? '连续生成中…'
                        : tab === 'batch'
                          ? `批量定向 · 生成 ${refs.length} 张`
                          : `${current.label} · 立即生成`
                    }
                    busy={busy || infiniteRunning}
                    disabled={
                      tab === 'combo'
                        ? !comboA.length || !comboB.length
                        : tab === 'batch'
                          ? !refs.length || !refs.some((_, i) => (batchPrompts[i] || '').trim())
                          : tab === 'whitebg'
                            ? !refs.length
                            : tab === 'edit'
                              ? !refs.length || (!prompt.trim() && !editSwapRefs.length)
                              : !prompt.trim() && !refs.length
                    }
                    onRun={tab === 'batch' ? runBatch : tab === 'combo' ? runCombo : runImage}
                  />
                </div>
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
            onFeedback={(tile, rating) => setFeedbackTarget({ tile, rating })}
            feedbackMap={feedbackMap}
            onRemove={(key) => setTiles((prev) => prev.filter((t) => (t.id || t.url) !== key))}
            onClearCanvas={() => {
              setTiles((prev) => prev.filter((t) => t.status === 'pending'));
              notify('已清屏（原作品仍保留在「我的资产」与「历史记录」中）');
            }}
            onReloadHistory={reloadHistoryIntoCanvas}
            onReuse={reuse}
            onDownload={download}
            onInlineEdited={(newTile) => {
              setTiles((prev) => [newTile, ...prev]);
              notify(newTile.modeLabel === '一键白底主图' ? '一键白底主图已生成（可在弹窗内直接对比）' : '局部修改完成，已切换至新图（可在「原图对比」查看前后差异）');
            }}
            onBatchEdited={(newTiles, failedCount = 0) => {
              setTiles((prev) => [...newTiles, ...prev]);
              notify(
                failedCount > 0
                  ? `批量局部替换完成：成功 ${newTiles.length}/${newTiles.length + failedCount} 张（${failedCount} 张失败）`
                  : `批量局部替换完成，已生成 ${newTiles.length} 张新图`,
              );
            }}
            /* 卡片快捷动作：**必须把图一起带过去**，只填提示词等于没带（之前就是这个毛病）。
               不同 tab 读的图片状态不一样，所以这里按 tab 分别写：
                 主图优化  → optRef（单张「商品原图」）
                 局部修改  → refs[0]
                 一键白底主图 → 直接原地发起纯白主图生成
                 其余      → reuse(tile, true) 走原来的复用逻辑
               转 dataURL 时先走 /api/image-to-base64，失败再退回浏览器端 fetch，
               避免一次接口异常就只剩提示词。 */
            onQuickAction={async (tile, action) => {
              const toDataUrl = async (): Promise<string> => {
                if (/^data:image\//i.test(tile.url)) return tile.url;
                try {
                  return await urlToDataUrl(tile.url);
                } catch {
                  const res = await fetch(tile.url, { credentials: 'include' });
                  if (!res.ok) throw new Error(`HTTP ${res.status}`);
                  const blob = await res.blob();
                  return await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(String(reader.result || ''));
                    reader.onerror = () => reject(new Error('图片读取失败'));
                    reader.readAsDataURL(blob);
                  });
                }
              };

              if (action === 'cutout') {
                setCutoutTile(tile);
                return;
              }
              if (action === 'toTask') {
                await reuse(tile, true);
                return;
              }

              let dataUrl = '';
              try {
                dataUrl = await toDataUrl();
              } catch (e) {
                notify(`图片读取失败：${e instanceof Error ? e.message : e}`);
                return;
              }

              if (action === 'whitebgHero') {
                const chosenModel = tile.model || model;
                if (!chosenModel) {
                  notify('请先在左侧选择出图模型');
                  return;
                }
                const heroPrompt =
                  '电商合规纯白底主图：保持参考图中核心商品主体的外形、结构、比例、颜色、材质、Logo、包装文字与细节 100% 完全不变；彻底移除原有场景背景、人物、文字水印与无关道具，仅替换为纯白 #FFFFFF 纯色背景；商品正面微侧居中摆放，占画面约 80%~85%，柔和棚拍光，保留自然细腻的底部接触阴影，去除环境杂乱投影与倒影，边缘干净锐利，无文字、无水印、无边框。';
                const pendingId = `pending-whitebg-${Date.now()}`;
                setTiles((prev) => [
                  {
                    id: pendingId,
                    url: '',
                    status: 'pending',
                    prompt: heroPrompt,
                    model: chosenModel,
                    kind: 'image',
                    createdAt: new Date().toISOString(),
                  },
                  ...prev,
                ]);
                notify('正在一键生成纯白底主图…');
                try {
                  const results = await submitImage({
                    module: 'whitebg',
                    model: chosenModel,
                    prompt: heroPrompt,
                    ratio: '1:1',
                    size: '1024x1024',
                    quality: 'high',
                    references: [dataUrl],
                  });
                  const made = results.map((r) => ({
                    ...r,
                    kind: 'image' as const,
                    sourceRefs: [tile.url],
                    modeLabel: '一键白底主图',
                  }));
                  made.forEach((m) => {
                    if (m.url) void saveSourceRefs(m.url, [tile.url], '一键白底主图');
                  });
                  setTiles((prev) => [...made, ...prev.filter((t) => t.id !== pendingId)]);
                  notify('一键白底主图已生成');
                } catch (e) {
                  const msg = e instanceof Error ? e.message : '生成失败';
                  setTiles((prev) =>
                    prev.map((t) => (t.id === pendingId ? { ...t, status: 'failed', error: msg } : t)),
                  );
                  notify(`一键白底主图失败：${msg}`);
                }
                return;
              }

              if (action === 'upscale') {
                setOptRef(dataUrl);
                patchTab('optimize');
                notify('已带入「主图优化」，点生成即可出高清版');
                return;
              }
              if (action === 'editText') {
                setRefs([dataUrl]);
                setEditRect(null);
                patchTab('edit');
                setPrompt('把图中的文字替换为新文案，字体、字号、颜色、描边与排版保持不变');
                notify('已带入「局部修改」，框选文字区域后生成');
                return;
              }
              if (action === 'removeWatermark') {
                setRefs([dataUrl]);
                setEditRect(null);
                patchTab('edit');
                setPrompt('去除画面中的水印与角标，补全被遮挡的画面内容，保持光影与材质一致');
                notify('已带入「局部修改」，框选水印区域后生成');
              }
            }}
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
      {cutoutTile?.url ? (
        <CutoutModal
          src={cutoutTile.url}
          model={model}
          onClose={() => setCutoutTile(null)}
          notify={notify}
        />
      ) : null}
      {feedbackTarget ? (
        <FeedbackModal
          tile={feedbackTarget.tile}
          initialRating={feedbackTarget.rating}
          onClose={() => setFeedbackTarget(null)}
          onSubmitted={(rating) => {
            const k = feedbackTarget.tile.id || feedbackTarget.tile.url;
            setFeedbackMap((prev) => ({ ...prev, [k]: rating }));
            notify(rating === 'up' ? '已记录好评，感谢反馈' : '已提交问题反馈，后台可直接查看原图与参数');
          }}
        />
      ) : null}
    </div>
  );
}
