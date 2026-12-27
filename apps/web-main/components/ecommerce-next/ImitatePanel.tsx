'use client';

/**
 * 模仿设计套图 —— 左栏面板
 *
 * 功能与线上原版（43.173.104.92 C:\sanhe-aigc）完全一致，只是外壳换成我们自己的样式：
 *
 *   ① 三个上传区：商品主参考图（必填）/ 商品辅助参考图（可选）/ 模仿套图（必填）
 *   ② 专属参数：商品基础信息、品牌名、生成要求、比例、清晰度、每方案张数
 *   ③ 「生成方案」→ 每张模仿套图各调一次 /api/reverse，产出九段式描述（可编辑）
 *   ④ 方案列表：逐条出图 / 一键全部出图
 *
 * 提示词全部原样引用 imitatePrompt.ts（照抄原版，一字未改）。
 *
 * 与「一次出图」模块的区别：这里是**两步**——先反推出方案给你审核，确认后才出图。
 */

import * as React from 'react';
import { PARAM_ICON_RATIO, PARAM_ICON_RES, Section } from './Panels';
import { Dropdown } from './Dropdown';
import { TiltRefDock } from '@/components/ui/TiltRefDock';
import { PlanEditorModal } from './PlanEditorModal';
import { SubjectCircleModal, type SubjectCircleResult } from './SubjectCircleModal';
import { KeepRefsPill, useKeepRefs } from './useKeepRefs';
import { PlanHistorySection } from './PlanHistorySection';
import {
  deletePlanHistory,
  listPlanHistory,
  savePlanHistory,
  type SavedPlanRecord,
} from './planHistoryStore';
import { assembleFinalSuitePrompt, type SuitePlanItem } from './suitePrompts';
import { submitImage, fileToDataUrl, urlToDataUrl, type ModelOption } from './api';
import {
  IMITATION_SYSTEM_PROMPT,
  ORIGINAL_RECOMPOSE_SYSTEM_PROMPT,
  SINGLE_MOCK_ANALYZE_SYSTEM_PROMPT,
  TWO_STEP_REWRITE_SYSTEM_PROMPT,
  BLIND_ORIGINAL_REWRITE_SYSTEM_PROMPT,
  SUBJECT_FINGERPRINT_SYSTEM_PROMPT,
  LOCKED_MOCK_ANALYZE_SYSTEM_PROMPT,
  LOCKED_ANTI_INFRINGE_REWRITE_SYSTEM_PROMPT,
  buildImitationInstruction,
  buildOriginalRecomposeInstruction,
  buildSingleMockAnalyzeInstruction,
  buildTwoStepRewriteInstruction,
  buildBlindOriginalRewriteInstruction,
  buildSubjectFingerprintInstruction,
  buildLockedMockAnalyzeInstruction,
  buildLockedAntiInfringeRewriteInstruction,
  buildProductSwapPrompt,
  buildImitationPlanName,
  buildMarketDirective,
  extractThemeTag,
  extractThemeAndLogos,
  type ImitationMode,
  type TargetMarket,
} from './imitatePrompt';

/** 滑动并发池：始终维持最多 `limit` 个任务并行，任意一个完成立刻补下一个，彻底避免撞上后端 5 并发 429 */
async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const n = Math.max(1, Math.min(limit, items.length));
  const loop = async () => {
    for (;;) {
      const idx = cursor++;
      if (idx >= items.length) return;
      await worker(items[idx], idx);
    }
  };
  await Promise.all(Array.from({ length: n }, () => loop()));
}

/** 遇后端并发限流（429 / 不能超过 N 个）时自动退避重试，避免偶发少图 */
async function submitImageWithRetry(
  input: Parameters<typeof submitImage>[0],
  maxRetry = 3,
): Promise<Awaited<ReturnType<typeof submitImage>>> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetry; attempt += 1) {
    try {
      return await submitImage(input);
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : String(e);
      if (attempt < maxRetry && /429|不能超过|并发|太快/.test(msg)) {
        await new Promise((r) => setTimeout(r, 3500 + attempt * 2000));
        continue;
      }
      throw e;
    }
  }
  throw lastErr;
}

export type ImitatePlan = {
  id: string;
  name: string;
  mockIndex: number;
  promptDraft: string;
  status: 'draft' | 'running' | 'done' | 'error';
  error?: string;
  images: string[];
};

const RATIOS = ['1:1', '3:4', '2:3', '4:3', '3:2', '9:16', '16:9', '21:9'];
/* 尺寸档位后面直接标出像素，省得用户对着一串数字猜。
   1440×1440 是新增的电商主图常用档（火山实测支持，size 回显精确 1440x1440；
   ArtCat 只认 1k/2k，会就近出 1254 或 2560）。 */
const SIZES = [
  { v: '1024x1024', label: '1K（1024×1024）' },
  { v: '1440x1440', label: '1.5K（1440×1440）' },
  { v: '2048x2048', label: '2K（2048×2048）' },
];

/**
 * 识图专用瘦身 —— 照搬线上原版的 shrinkImageForReverse。
 *
 * 为什么必须有：反推要一次带「产品图 + 辅助图 + 竞品图」好几张，正片尺寸（1280px、~400KB/张）
 * base64 之后请求体轻松 2MB+。这个请求还要经过 Cloudflare 隧道 → Next rewrite → API 三层转发，
 * 实测 2.1MB 的 body 单次要 57 秒，很容易在中途被某一层判超时，前端拿到的就是一个没有 body 的
 * 502（用户看到「HTTP 502」、方案描述空白）。
 *
 * 但识图根本不需要那么高的分辨率 —— 768px、quality .72 对视觉模型完全够，
 * 体积降到 1/5 左右，耗时直接回到十几秒。出图那一步仍然用原图，不受影响。
 */
async function shrinkForReverse(dataUrl: string, maxEdge = 768, quality = 0.72): Promise<string> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片加载失败'));
      el.src = dataUrl;
    });
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale >= 1 && dataUrl.length < 260_000) return dataUrl; // 本来就小，不用动
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return dataUrl;
  }
}

/**
 * 反推（识图）可用的视觉模型 —— 全部实测过读图能力，标签里直接写明「描述详细度 + 速度」，
 * 免得用户对着一串模型名瞎猜。九段式对细节要求很高（色温、阴影模糊度、字号比例、位置百分比），
 * 太简单的小模型写不出来，所以在标签上就讲清楚。
 *
 * 实测数据（同一张商品图，问「图里是什么」）：
 *   pro      13.9s  描述最细
 *   lite     13.5s  描述丰富、更便宜   ← 默认
 *   mini      3.2s  快，但描述偏简短
 *   grok      4.5s  快，但描述偏简短
 */
const VISION_MODELS = [
  { value: 'doubao-seed-2-1-pro-260915', label: '豆包 2.1 Pro · 最细' },
  { value: 'doubao-seed-2-1-lite-260915', label: '豆包 2.1 Lite · 推荐' },
  { value: 'doubao-seed-2-0-mini-260428', label: '豆包 2.0 Mini · 极速' },
  { value: 'grok-4.7-build-fast', label: 'Grok 4.7 · 快速' },
];
const DEFAULT_VISION_MODEL = VISION_MODELS[1].value;

function FoldField({
  label,
  filled,
  children,
}: {
  label: string;
  filled?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="ec-fold">
      <button type="button" className="ec-fold-head" data-open={open ? '1' : '0'} onClick={() => setOpen((v) => !v)}>
        <span className="ec-fold-head__left">
          <span>{label}</span>
          {filled ? <i className="ec-fold-dot" aria-hidden="true" /> : null}
        </span>
        <svg className="ec-fold-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open ? <div className="ec-fold-body">{children}</div> : null}
    </div>
  );
}

/** 一个上传区，样式沿用画布现有的参考图凹槽，提示文案放在框正下方（1:1 对齐笑驴） */
function UploadZone({
  title,
  required = false,
  hint,
  max,
  images,
  onAdd,
  onRemove,
  onClear,
  keep,
  onToggleKeep,
}: {
  title: string;
  required?: boolean;
  hint: string;
  max: number;
  images: string[];
  onAdd: (files: FileList | null) => void;
  onRemove: (index: number) => void;
  onClear: () => void;
  keep?: boolean;
  onToggleKeep?: () => void;
}) {
  return (
    <section className="generate-control-section">
      <div className="generate-section-row">
        <span className="generate-control-label">
          {required ? <span className="ec-req-star" aria-hidden="true">*</span> : null}
          {title}
        </span>
        <span className="generate-reference-meta" style={{ gap: 6 }}>
          {onToggleKeep ? <KeepRefsPill keep={Boolean(keep)} onToggle={onToggleKeep} /> : null}
          <span className="generate-reference-count">{images.length}/{max}</span>
        </span>
      </div>
      <TiltRefDock
        images={images}
        max={max}
        onAdd={onAdd}
        onRemove={onRemove}
        onClear={onClear}
        altPrefix={title}
      />
      <div className="ec-upload-subhint">{hint}</div>
    </section>
  );
}

export function ImitatePanel({
  model,
  models,
  modelArgs,
  ratioOptions,
  onModel,
  notify,
  onGenerated,
  onPending,
  onPendingDone,
  onPendingFail,
}: {
  model: string;
  models: ModelOption[];
  /** 当前模型支持哪些参数 —— 决定是否显示「清晰度」这类下拉 */
  modelArgs?: string[];
  /** 当前模型的 aspect_ratio 候选值；不传则显示全部 */
  ratioOptions?: string[];
  onModel: (id: string) => void;
  notify: (msg: string) => void;
  onGenerated: (urls: string[], prompt?: string, sourceRefs?: string[], modeLabel?: string) => void;
  /** 提交出图时立刻在画布上放一张「生成中」卡片，别让用户以为没反应 */
  onPending?: (info: { id: string; name: string }) => void;
  onPendingDone?: (id: string) => void;
  onPendingFail?: (info: { id: string; error: string; prompt?: string; onRetry?: () => void }) => void;
}) {
  /* ---- 三组参考图 ---- */
  const [mainRefs, setMainRefs] = React.useState<string[]>([]);
  const [assistRefs, setAssistRefs] = React.useState<string[]>([]);
  const [mockRefs, setMockRefs] = React.useState<{ url: string; name: string }[]>([]);
  const mainKeep = useKeepRefs<string>('imitate.main', mainRefs, setMainRefs, 1, { flagScope: 'imitate' });
  useKeepRefs<string>('imitate.assist', assistRefs, setAssistRefs, 5, { flagScope: 'imitate', keep: mainKeep.keep });
  useKeepRefs<{ url: string; name: string }>('imitate.mock', mockRefs, setMockRefs, 20, { flagScope: 'imitate', keep: mainKeep.keep });

  /* ---- 专属参数 ---- */
  const [imitateMode, setImitateMode] = React.useState<ImitationMode>('two_step');
  const [targetMarket, setTargetMarket] = React.useState<TargetMarket>('us');
  const [productInfo, setProductInfo] = React.useState('商品名称：\n长宽高(cm)：');
  const [brandName, setBrandName] = React.useState('');
  const [extra, setExtra] = React.useState('');
  const [ratio, setRatio] = React.useState('1:1');
  const [size, setSize] = React.useState('1024x1024');
  const count = 1;
  /* 反推模型：默认 Lite（描述丰富 + 更便宜），用户可在「方案」区切换 */
  const [visionModel, setVisionModel] = React.useState(DEFAULT_VISION_MODEL);
  /* 构思速度：默认 false（原版深度构思，质量不变）；用户可手动切到「极速构思」对比体验 */
  const [fastPlan, setFastPlan] = React.useState(false);
  /* 「锁体防侵权」专用状态（不影响其他模式） */
  const [circleModalOpen, setCircleModalOpen] = React.useState(false);
  const [subjectCircle, setSubjectCircle] = React.useState<SubjectCircleResult | null>(null);
  const [stripAllLogos, setStripAllLogos] = React.useState(true);
  const subjectFingerprintRef = React.useRef<string>('');
  const prevMainRef = React.useRef<string>('');

  React.useEffect(() => {
    const cur = mainRefs[0] || '';
    if (prevMainRef.current && prevMainRef.current !== cur) {
      setSubjectCircle(null);
      subjectFingerprintRef.current = '';
    }
    prevMainRef.current = cur;
  }, [mainRefs]);

  /* ---- 方案与历史存档 ---- */
  const [plans, setPlans] = React.useState<SuitePlanItem[]>([]);
  const [activePlanId, setActivePlanId] = React.useState<string | null>(null);
  const [savedProductImgs, setSavedProductImgs] = React.useState<string[]>([]);
  const [usingSavedPlan, setUsingSavedPlan] = React.useState(false);
  const [planHistory, setPlanHistory] = React.useState<SavedPlanRecord[]>([]);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [runPhase, setRunPhase] = React.useState<'idle' | 'planning' | 'generating'>('idle');
  const [planProgress, setPlanProgress] = React.useState<{ done: number; total: number; stage: string; startedAt: number } | null>(null);
  const [planElapsed, setPlanElapsed] = React.useState(0);
  const [regeneratingId, setRegeneratingId] = React.useState<string | null>(null);
  const [generatingIds, setGeneratingIds] = React.useState<string[]>([]);
  const [submittedIds, setSubmittedIds] = React.useState<string[]>([]);
  const [message, setMessage] = React.useState('');

  React.useEffect(() => {
    if (!planProgress) {
      setPlanElapsed(0);
      return;
    }
    setPlanElapsed(0);
    const id = window.setInterval(() => {
      setPlanElapsed(Math.max(0, Math.floor((Date.now() - planProgress.startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [planProgress]);

  React.useEffect(() => {
    void listPlanHistory('imitate').then(setPlanHistory);
  }, []);

  const modalProductImages = React.useMemo(() => {
    if (usingSavedPlan && savedProductImgs.length) return savedProductImgs;
    const live = [...mainRefs, ...assistRefs];
    return live.length ? live : savedProductImgs;
  }, [usingSavedPlan, mainRefs, assistRefs, savedProductImgs]);

  const persistCurrentPlan = React.useCallback(
    async (id: string, nextPlans: SuitePlanItem[], prodImgs: string[]) => {
      if (!nextPlans.length) return;
      const firstLine = productInfo.trim().split(/\r?\n/)[0]?.slice(0, 22);
      const title = firstLine || brandName.trim() || `模仿套图（${nextPlans.length} 条）`;
      const updated = await savePlanHistory({
        id,
        scope: 'imitate',
        title,
        createdAt: Date.now(),
        productImages: prodImgs,
        plans: nextPlans,
        ratio,
        size,
        perPlanCount: count,
      });
      setPlanHistory(updated);
    },
    [productInfo, brandName, ratio, size, count],
  );

  const addTo = async (
    files: FileList | null,
    current: string[],
    max: number,
    setter: (v: string[]) => void,
  ) => {
    if (!files?.length) return;
    const picked = Array.from(files).slice(0, Math.max(0, max - current.length));
    if (!picked.length) return;
    const encoded = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    setter([...current, ...encoded].slice(0, max));
  };

  const addMock = async (files: FileList | null) => {
    if (!files?.length) return;
    const picked = Array.from(files).slice(0, Math.max(0, 20 - mockRefs.length));
    if (!picked.length) return;
    const encoded = await Promise.all(picked.map(async (f) => ({ url: await fileToDataUrl(f), name: f.name })));
    setMockRefs((prev) => [...prev, ...encoded].slice(0, 20));
  };

  /**
   * 第一步：反推 —— 每张模仿套图调一次 /api/reverse，得到一段九段式描述。
   *
   * 关键：systemPrompt 原样传（后端会作为独立 system 消息），且**后端不会再追加
   * 「不要编号」之类的收尾** —— 一旦追加，九段式结构会被直接破坏。
   * images 里前面放产品图、最后一张放本次的竞品图，模型才知道「我的产品」长什么样。
   */
  const generatePlans = async () => {
    if (running) return;
    if (!mainRefs.length) return notify('请先上传商品主参考图');
    if (!mockRefs.length) return notify('请先上传模仿套图（要模仿的竞品设计图）');

    setRunning(true);
    setRunPhase('planning');
    setUsingSavedPlan(false);
    setPlanProgress({ done: 0, total: mockRefs.length, stage: '正在压缩识别图片…', startedAt: Date.now() });
    setMessage('正在构思方案…');
    const stamp = Date.now();
    const seeds: Array<{ plan: SuitePlanItem; mockIndex: number }> = mockRefs.map((mock, i) => ({
      mockIndex: i,
      plan: {
        id: `imit-${stamp}-${i}`,
        type: buildImitationPlanName(i, mock.name, imitateMode),
        referenceImage: mock.url,
        prompt: '',
        needProduct: true,
        selectedGoods: [],
        ratio,
        status: 'running',
      },
    }));
    setPlans(seeds.map((s) => s.plan));
    setSubmittedIds([]);
    // 点构思立刻弹开方案弹窗，每构思好一条实时刷出，用户可先勾选已就绪的直接出图
    setModalOpen(true);

    const productImages = [...mainRefs, ...assistRefs];
    const instructionInput = {
      productInfo,
      brandName,
      extra,
      productCount: productImages.length,
      hasMock: true,
      ratio,
      market: targetMarket,
    };
    const isBlindOriginal = imitateMode === 'blind_original';
    const isLockedAntiInfringe = imitateMode === 'locked_anti_infringe';
    const isTwoStep = imitateMode === 'two_step' || imitateMode === 'recompose_swap' || isBlindOriginal || isLockedAntiInfringe;
    const baseInstruction =
      imitateMode === 'recompose'
        ? buildOriginalRecomposeInstruction(instructionInput)
        : buildImitationInstruction(instructionInput);
    const baseSysPrompt =
      imitateMode === 'recompose' ? ORIGINAL_RECOMPOSE_SYSTEM_PROMPT : IMITATION_SYSTEM_PROMPT;

    setMessage('正在压缩识别图片…');
    const productForVision = await Promise.all(productImages.map((u) => shrinkForReverse(u)));
    const mockForVision = await Promise.all(mockRefs.map((m) => shrinkForReverse(m.url)));
    const croppedForVision =
      isLockedAntiInfringe && subjectCircle?.croppedDataUrl
        ? await shrinkForReverse(subjectCircle.croppedDataUrl)
        : '';
    const lockedVisionProd =
      isLockedAntiInfringe && croppedForVision
        ? [croppedForVision, ...productForVision.slice(1)]
        : productForVision;

    const callReverse = async (
      images: string[],
      instructionTemplate: string,
      systemPrompt: string,
      imageLabels?: string[],
    ) => {
      const res = await fetch('/api/reverse', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          images,
          imageLabels,
          instructionTemplate,
          systemPrompt,
          model: visionModel,
          fastMode: fastPlan,
        }),
      });
      const data = (await res.json().catch(() => null)) as { prompt?: string; error?: string } | null;
      if (!res.ok) {
        if (res.status === 502 || res.status === 504) {
          throw new Error('识图超时：参考图太多或网络较慢，可减少辅助参考图，或换用「豆包 2.0 Mini」');
        }
        throw new Error(data?.error || `识图失败（HTTP ${res.status}）`);
      }
      return String(data?.prompt || '').trim();
    };

    const buildLabeledImages = (mockImg: string) => {
      const imgs = [...productForVision, mockImg];
      const labels = [
        ...productForVision.map((_, idx) =>
          idx === 0
            ? '【图 1：我方商品主图（仅用于提取我方产品本体的外形、颜色、材质与细节）】'
            : `【图 ${idx + 1}：我方商品辅助参考图（仅用于补充我方产品多角度/配件细节，严禁把此图里的场景、人物、图表或文字带入本次主题！）】`,
        ),
        `【图 ${productForVision.length + 1}（最后一张）：本次唯一要模仿的竞品设计图（严格以这张图的主题和功能骨架为准）】`,
      ];
      return { imgs, labels };
    };

    // 「锁体防侵权」专用预处理：先提取一次全套共享的【商品不可变结构指纹】（不影响其他模式）
    let lockedFingerprint = '';
    if (isLockedAntiInfringe) {
      setPlanProgress((p) => (p ? { ...p, stage: '正在锁定我方商品结构指纹（全套共享）…' } : null));
      try {
        const fpImgs = subjectCircle?.markedDataUrl
          ? [subjectCircle.markedDataUrl, ...productForVision.slice(1)]
          : productForVision;
        const fpLabels = fpImgs.map((_, idx) =>
          idx === 0
            ? subjectCircle?.markedDataUrl
              ? '【图 1：带玫红圈定标记的我方商品主图（仅分析圈定区域内的商品本体）】'
              : '【图 1：我方商品主图】'
            : `【图 ${idx + 1}：我方商品辅助角度参考图】`,
        );
        lockedFingerprint = await callReverse(
          fpImgs,
          buildSubjectFingerprintInstruction({
            hasMark: Boolean(subjectCircle?.markedDataUrl),
            stripAllLogos,
            productInfo,
            brandName,
          }),
          SUBJECT_FINGERPRINT_SYSTEM_PROMPT,
          fpLabels,
        );
        subjectFingerprintRef.current = lockedFingerprint;
      } catch {
        lockedFingerprint = '';
      }
    }

    const queue = [...seeds];
    const result: Array<{ plan: SuitePlanItem; mockIndex: number }> = [];
    const worker = async () => {
      for (;;) {
        const entry = queue.shift();
        if (!entry) return;
        try {
          const mockImg = mockForVision[entry.mockIndex];
          const { imgs, labels } = buildLabeledImages(mockImg);
          let finalDraft = '';
          let themeTag = '';
          if (isLockedAntiInfringe) {
            setPlanProgress((p) => (p ? { ...p, stage: `第 ${entry.mockIndex + 1}/${seeds.length} 张：对照主图圈定，识别本图对应商品部件并清查 Logo…` } : null));
            const masterRefForMatch = subjectCircle?.markedDataUrl || productForVision[0];
            const step1Raw = await callReverse(
              [masterRefForMatch, mockImg],
              buildLockedMockAnalyzeInstruction({
                ratio,
                hasMark: Boolean(subjectCircle?.markedDataUrl),
                subjectFingerprint: lockedFingerprint,
              }),
              LOCKED_MOCK_ANALYZE_SYSTEM_PROMPT,
              [
                subjectCircle?.markedDataUrl
                  ? '【图 1：带玫红圈定标记的我方全套商品总清单】'
                  : '【图 1：我方全套商品总清单主图】',
                '【图 2：本次要对号入座识别商品部件与清查侵权 Logo 的参考套图】',
              ],
            );
            const parsed = extractThemeAndLogos(step1Raw);
            themeTag = parsed.theme;
            const step1Body = parsed.body || step1Raw;
            if (step1Body) {
              const logoHint = parsed.logos.length ? `（已屏蔽 ${parsed.logos.length} 项竞品标）` : '';
              setPlanProgress((p) =>
                p ? { ...p, stage: `第 ${entry.mockIndex + 1}/${seeds.length} 张：锁死本图商品部件不变 + 重构新构图${logoHint}…` } : null,
              );
              const lockedImgs = [...lockedVisionProd, mockImg];
              const lockedLabels = [
                ...lockedVisionProd.map((_, idx) =>
                  idx === 0
                    ? '【图 1：我方圈定商品纯净特写/主图（锁死真实材质、颜色与细节）】'
                    : `【图 ${idx + 1}：我方商品多角度辅助参考图】`,
                ),
                `【图 ${lockedVisionProd.length + 1}（最后一张）：本屏参考套图（仅用于锁定本图对应商品部件的真实立体结构与准确角度防形变；背景、构图、人物与文案必须全部换新防侵权！）】`,
              ];
              const lockedInstruction = buildLockedAntiInfringeRewriteInstruction({
                ...instructionInput,
                productCount: lockedVisionProd.length,
                hasMock: true,
                draftPrompt: step1Body,
                themeTag,
                matchedParts: parsed.matchedParts,
                subjectFingerprint: lockedFingerprint,
                detectedLogos: parsed.logos,
                stripAllLogos,
              });
              const rewritten = await callReverse(
                lockedImgs,
                lockedInstruction,
                LOCKED_ANTI_INFRINGE_REWRITE_SYSTEM_PROMPT,
                lockedLabels,
              );
              const cleaned2 = extractThemeAndLogos(rewritten || step1Body);
              finalDraft = cleaned2.body || rewritten || step1Body;
              if (!themeTag && cleaned2.theme) themeTag = cleaned2.theme;
            }
          } else if (isTwoStep) {
            setPlanProgress((p) => (p ? { ...p, stage: `第 ${entry.mockIndex + 1}/${seeds.length} 张：单图拆解竞品主题…` } : null));
            // 第一步：只传 1 张竞品图（零干扰），100% 锁死该竞品图的主题与功能骨架，彻底根治跨图串主题
            const step1Raw = await callReverse(
              [mockImg],
              buildSingleMockAnalyzeInstruction(ratio),
              SINGLE_MOCK_ANALYZE_SYSTEM_PROMPT,
              ['【本次唯一要拆解的竞品设计图】'],
            );
            const parsed = extractThemeTag(step1Raw);
            themeTag = parsed.theme;
            const step1Body = parsed.body || step1Raw;
            if (step1Body) {
              setPlanProgress((p) =>
                p
                  ? {
                      ...p,
                      stage: isBlindOriginal
                        ? `第 ${entry.mockIndex + 1}/${seeds.length} 张：按「${themeTag || '原主题'}」原创重构全新构图中…`
                        : `第 ${entry.mockIndex + 1}/${seeds.length} 张：按「${themeTag || '原主题'}」防侵权改写中…`,
                    }
                  : null,
              );
              let rewritten = '';
              if (isBlindOriginal) {
                // 「原创重构」第二步：不传竞品原图，只传我方商品图 + 第一步抽出的主题卖点，彻底打破竞品构图惯性
                const prodLabels = productForVision.map((_, idx) =>
                  idx === 0
                    ? '【图 1：我方商品主图（仅用于提取我方产品本体的外形、颜色、材质与细节）】'
                    : `【图 ${idx + 1}：我方商品辅助参考图（仅用于补充我方产品多角度/配件细节，严禁把此图里的场景、人物、图表或文字带入本次主题！）】`,
                );
                const blindInstruction = buildBlindOriginalRewriteInstruction({
                  ...instructionInput,
                  hasMock: false,
                  draftPrompt: step1Body,
                  themeTag,
                });
                rewritten = await callReverse(
                  productForVision,
                  blindInstruction,
                  BLIND_ORIGINAL_REWRITE_SYSTEM_PROMPT,
                  prodLabels,
                );
              } else {
                // 「两步重构」第二步：带身份标签传入我方商品图 + 竞品图，保留版式骨架换品换景
                const rewriteInstruction = buildTwoStepRewriteInstruction({
                  ...instructionInput,
                  draftPrompt: step1Body,
                  themeTag,
                });
                rewritten = await callReverse(imgs, rewriteInstruction, TWO_STEP_REWRITE_SYSTEM_PROMPT, labels);
              }
              const cleaned2 = extractThemeTag(rewritten || step1Body);
              finalDraft = cleaned2.body || rewritten || step1Body;
              if (!themeTag && cleaned2.theme) themeTag = cleaned2.theme;
            }
          } else {
            finalDraft = await callReverse(imgs, baseInstruction, baseSysPrompt, labels);
          }
          const finishedPlan: SuitePlanItem = {
            ...entry.plan,
            themeTag: themeTag || undefined,
            prompt: finalDraft,
            status: finalDraft ? 'done' : 'error',
            error: finalDraft ? '' : '上游返回空内容',
          };
          result.push({ mockIndex: entry.mockIndex, plan: finishedPlan });
          // 实时把构思好的这一条刷进弹窗（不覆盖其他条目的编辑或状态）
          setPlans((prev) => prev.map((p) => (p.id === finishedPlan.id ? { ...p, themeTag: finishedPlan.themeTag, prompt: finishedPlan.prompt, status: finishedPlan.status, error: finishedPlan.error } : p)));
        } catch (e) {
          const errPlan: SuitePlanItem = {
            ...entry.plan,
            status: 'error',
            error: e instanceof Error ? e.message : String(e),
          };
          result.push({ mockIndex: entry.mockIndex, plan: errPlan });
          setPlans((prev) => prev.map((p) => (p.id === errPlan.id ? { ...p, status: 'error', error: errPlan.error } : p)));
        }
        setPlanProgress((p) => (p ? { ...p, done: result.length } : null));
        setMessage(`已完成 ${result.length}/${seeds.length} 条方案（已就绪的可先勾选出图）…`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, seeds.length) }, () => worker()));

    result.sort((a, b) => a.mockIndex - b.mockIndex);
    const ordered = result.map((r) => r.plan);
    const recId = `imit-rec-${Date.now()}`;
    setActivePlanId(recId);
    setSavedProductImgs(productImages);
    const ok = ordered.filter((p) => p.prompt.trim()).length;
    if (ok > 0) void persistCurrentPlan(recId, ordered, productImages);
    setMessage(`方案已生成（${ok}/${ordered.length} 条可用），已自动存入历史方案，可在弹窗中勾选出图。`);
    setPlanProgress(null);
    setRunning(false);
    setRunPhase('idle');
  };

  /** 单条重新拆解（方案弹窗中对某一条不满意时单独重拆，无需整套重来） */
  const regenerateSinglePlan = async (planId: string) => {
    if (regeneratingId) return;
    const target = plans.find((p) => p.id === planId);
    if (!target?.referenceImage) return;
    const prodImgs = modalProductImages.length ? modalProductImages : [...mainRefs, ...assistRefs];
    if (!prodImgs.length) return notify('缺少商品参考图');

    setRegeneratingId(planId);
    try {
      const [prodVision, mockVision] = await Promise.all([
        Promise.all(prodImgs.map((u) => shrinkForReverse(u))),
        shrinkForReverse(target.referenceImage),
      ]);
      const callOne = async (images: string[], instructionTemplate: string, systemPrompt: string, imageLabels: string[]) => {
        const res = await fetch('/api/reverse', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ images, imageLabels, instructionTemplate, systemPrompt, model: visionModel, fastMode: fastPlan }),
        });
        const data = (await res.json().catch(() => null)) as { prompt?: string; error?: string } | null;
        if (!res.ok) throw new Error(data?.error || `重拆失败（HTTP ${res.status}）`);
        return String(data?.prompt || '').trim();
      };
      let rewritten = '';
      let parsedTheme = '';
      if (imitateMode === 'locked_anti_infringe') {
        const masterRefForMatch = subjectCircle?.markedDataUrl || prodVision[0];
        const step1Raw = await callOne(
          [masterRefForMatch, mockVision],
          buildLockedMockAnalyzeInstruction({
            ratio: target.ratio || ratio,
            hasMark: Boolean(subjectCircle?.markedDataUrl),
            subjectFingerprint: subjectFingerprintRef.current,
          }),
          LOCKED_MOCK_ANALYZE_SYSTEM_PROMPT,
          [
            subjectCircle?.markedDataUrl
              ? '【图 1：带玫红圈定标记的我方全套商品总清单】'
              : '【图 1：我方全套商品总清单主图】',
            '【图 2：本次要对号入座识别商品部件与清查侵权 Logo 的参考套图】',
          ],
        );
        const parsedLocked = extractThemeAndLogos(step1Raw);
        parsedTheme = parsedLocked.theme;
        const step1Body = parsedLocked.body || step1Raw;
        const croppedVision = subjectCircle?.croppedDataUrl ? await shrinkForReverse(subjectCircle.croppedDataUrl) : '';
        const lockedProd = croppedVision ? [croppedVision, ...prodVision.slice(1)] : prodVision;
        const lockedImgs = [...lockedProd, mockVision];
        const lockedLabels = [
          ...lockedProd.map((_, idx) =>
            idx === 0
              ? '【图 1：我方圈定商品纯净特写/主图（锁死真实材质、颜色与细节）】'
              : `【图 ${idx + 1}：我方商品多角度辅助参考图】`,
          ),
          `【图 ${lockedProd.length + 1}（最后一张）：本屏参考套图（仅用于锁定本图对应商品部件的真实立体结构与准确角度防形变；背景、构图、人物与文案必须全部换新防侵权！）】`,
        ];
        const lockedInstruction = buildLockedAntiInfringeRewriteInstruction({
          productInfo,
          brandName,
          extra,
          productCount: lockedProd.length,
          hasMock: true,
          ratio: target.ratio || ratio,
          market: targetMarket,
          draftPrompt: step1Body,
          themeTag: parsedLocked.theme,
          matchedParts: parsedLocked.matchedParts,
          subjectFingerprint: subjectFingerprintRef.current,
          detectedLogos: parsedLocked.logos,
          stripAllLogos,
        });
        rewritten = await callOne(lockedImgs, lockedInstruction, LOCKED_ANTI_INFRINGE_REWRITE_SYSTEM_PROMPT, lockedLabels);
        const cleanedLocked = extractThemeAndLogos(rewritten || step1Body);
        const finalPrompt = cleanedLocked.body || rewritten || step1Body;
        const finalTheme = parsedTheme || cleanedLocked.theme || target.themeTag;
        patchPlan(planId, { prompt: finalPrompt, themeTag: finalTheme, status: 'done', error: '' });
        notify(`已重拆完成（主题：${finalTheme || '已更新'}）`);
        return;
      }
      const step1Raw = await callOne(
        [mockVision],
        buildSingleMockAnalyzeInstruction(target.ratio || ratio),
        SINGLE_MOCK_ANALYZE_SYSTEM_PROMPT,
        ['【本次唯一要拆解的竞品设计图】'],
      );
      const parsed = extractThemeTag(step1Raw);
      const step1Body = parsed.body || step1Raw;
      const prodLabels = prodVision.map((_, idx) =>
        idx === 0
          ? '【图 1：我方商品主图（仅用于提取我方产品本体的外形、颜色、材质与细节）】'
          : `【图 ${idx + 1}：我方商品辅助参考图（仅用于补充我方产品多角度/配件细节，严禁把此图里的场景、人物、图表或文字带入本次主题！）】`,
      );
      if (imitateMode === 'blind_original') {
        const blindInstruction = buildBlindOriginalRewriteInstruction({
          productInfo,
          brandName,
          extra,
          productCount: prodVision.length,
          hasMock: false,
          ratio: target.ratio || ratio,
          market: targetMarket,
          draftPrompt: step1Body,
          themeTag: parsed.theme,
        });
        rewritten = await callOne(prodVision, blindInstruction, BLIND_ORIGINAL_REWRITE_SYSTEM_PROMPT, prodLabels);
      } else {
        const imgs = [...prodVision, mockVision];
        const labels = [
          ...prodLabels,
          `【图 ${prodVision.length + 1}（最后一张）：本次唯一要模仿的竞品设计图（严格以这张图的主题和功能骨架为准）】`,
        ];
        const rewriteInstruction = buildTwoStepRewriteInstruction({
          productInfo,
          brandName,
          extra,
          productCount: prodVision.length,
          hasMock: true,
          ratio: target.ratio || ratio,
          market: targetMarket,
          draftPrompt: step1Body,
          themeTag: parsed.theme,
        });
        rewritten = await callOne(imgs, rewriteInstruction, TWO_STEP_REWRITE_SYSTEM_PROMPT, labels);
      }
      const cleaned2 = extractThemeTag(rewritten || step1Body);
      const finalPrompt = cleaned2.body || rewritten || step1Body;
      const finalTheme = parsed.theme || cleaned2.theme || target.themeTag;
      patchPlan(planId, { prompt: finalPrompt, themeTag: finalTheme, status: 'done', error: '' });
      notify(`已重拆完成（主题：${finalTheme || '已更新'}）`);
    } catch (e) {
      notify(`重拆失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRegeneratingId(null);
    }
  };

  const modeLabelOf = (m: ImitationMode) =>
    m === 'exact'
      ? '精准复刻'
      : m === 'blind_original'
        ? '原创重构'
        : m === 'locked_anti_infringe'
          ? '锁体防侵权'
          : m === 'two_step'
            ? '两步重构'
            : m === 'recompose_swap'
              ? '先构图后换品'
              : '防侵权重构';

  /** 第二步：按审核后的方案并发出图（支持单条手动指定商品图 & needProduct 开关） */
  const runPlan = async (plan: SuitePlanItem, prePendingId?: string) => {
    const body = plan.prompt.trim();
    if (!body) return;
    if (!model) return notify('请先选择出图模型');

    const isAntiInfringe = imitateMode !== 'exact';
    const marketGuard = buildMarketDirective(targetMarket);
    const antiInfringeExtra = [
      extra.trim(),
      marketGuard,
      imitateMode === 'locked_anti_infringe'
        ? stripAllLogos
          ? '参考图角色铁律：图 1 为我方圈定商品本体（锁定材质与细节），最后一张参考套图仅用于锁定本屏对应商品部件的真实立体结构与准确角度（避免换角度变形）；必须 100% 保住该商品部件外形、件数与结构零形变，同时彻底更换最后一张图的构图排布、背景环境、人物道具、光线色系与文案（绝不照搬原构图）；商品表面与整张画面 100% 白牌无标，严禁出现任何品牌文字、Logo、®/™/© 或水印'
          : '参考图角色铁律：图 1 为我方圈定商品本体（锁定材质与细节），最后一张参考套图仅用于锁定本屏对应商品部件的真实立体结构与准确角度（避免换角度变形）；必须 100% 保住该商品部件外形、件数与结构零形变，同时彻底更换最后一张图的构图排布、背景环境、人物道具、光线色系与文案（绝不照搬原构图）；彻底屏蔽一切竞品品牌文字、Logo、®/™/© 或水印，仅保留我方主图原有标识'
        : isAntiInfringe
          ? imitateMode === 'recompose_swap'
            ? '严格原创构图，严禁出现任何第三方商标、Logo 或水印'
            : '参考图仅用于提取核心产品本体的外形、颜色与材质，严禁照搬白底参考图的拼贴构图或无关配件；严格原创构图，严禁出现任何第三方商标、Logo 或水印'
          : '',
    ]
      .filter(Boolean)
      .join('；');
    const finalPrompt = assembleFinalSuitePrompt({
      productInfo,
      extra: antiInfringeExtra,
      planPrompt: body,
      brandName: imitateMode === 'locked_anti_infringe' && stripAllLogos ? '' : brandName,
    });
    const fallbackGoods =
      usingSavedPlan && savedProductImgs.length
        ? savedProductImgs.slice(0, 4)
        : mainRefs.length
          ? mainRefs
          : savedProductImgs.slice(0, 4);
    const baseGoodsRefs = plan.needProduct
      ? (plan.selectedGoods.length ? plan.selectedGoods : fallbackGoods)
      : (plan.referenceImage ? [plan.referenceImage] : fallbackGoods);
    const goodsRefs =
      imitateMode === 'locked_anti_infringe' && plan.needProduct
        ? Array.from(
            new Set(
              [
                !plan.selectedGoods.length && subjectCircle?.croppedDataUrl ? subjectCircle.croppedDataUrl : '',
                ...baseGoodsRefs,
                plan.referenceImage || '',
              ].filter(Boolean),
            ),
          )
        : baseGoodsRefs;

    setGeneratingIds((prev) => (prev.includes(plan.id) ? prev : [...prev, plan.id]));
    setSubmittedIds((prev) => (prev.includes(plan.id) ? prev : [...prev, plan.id]));
    const pendingId = prePendingId || `imit-pending-${plan.id}-${Date.now()}`;
    if (!prePendingId) onPending?.({ id: pendingId, name: plan.type });
    const urls: string[] = [];
    const stage1Urls: string[] = [];
    let failed = false;
    try {
      for (let i = 0; i < Math.max(1, count); i += 1) {
        if (imitateMode === 'recompose_swap' && plan.needProduct && goodsRefs.length) {
          // 做法 B 第 1 步：纯文生全新原创底图（不喂白底主图，彻底摆脱主图构图惯性）
          const baseMade = await submitImageWithRetry({
            module: 'image_imitation',
            model,
            prompt: finalPrompt,
            ratio: plan.ratio || ratio,
            size,
            references: [],
          });
          const baseUrl = baseMade.find((m) => m.url)?.url;
          if (!baseUrl) throw new Error('第一步原创底图未返回图片');
          stage1Urls.push(baseUrl);
          // 做法 B 第 2 步：把底图里的产品 100% 精准替换成我方真实商品
          const baseRef = await urlToDataUrl(baseUrl).catch(() => baseUrl);
          const swapPrompt = buildProductSwapPrompt({
            goodsCount: goodsRefs.length,
            productInfo,
            brandName,
            extra,
            ratio: plan.ratio || ratio,
          });
          const swapped = await submitImageWithRetry({
            module: 'image_imitation',
            model,
            prompt: swapPrompt,
            ratio: plan.ratio || ratio,
            size,
            references: [...goodsRefs, baseRef],
          });
          swapped.forEach((m) => { if (m.url) urls.push(m.url); });
        } else {
          const made = await submitImageWithRetry({
            module: 'image_imitation',
            model,
            prompt: finalPrompt,
            ratio: plan.ratio || ratio,
            size,
            references: goodsRefs,
          });
          made.forEach((m) => { if (m.url) urls.push(m.url); });
        }
      }
      if (!urls.length) throw new Error('上游未返回图片');
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, status: 'done' } : p)));
      const compareRefs = Array.from(
        new Set([plan.referenceImage, ...goodsRefs, ...stage1Urls].filter(Boolean) as string[]),
      );
      onPendingDone?.(pendingId);
      onGenerated(urls, finalPrompt, compareRefs, modeLabelOf(imitateMode));
      return true;
    } catch (e) {
      failed = true;
      const msg = e instanceof Error ? e.message : String(e);
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, status: 'error', error: msg } : p)));
      notify(`「${plan.type}」出图失败：${msg}`);
      if (onPendingFail) {
        onPendingFail({
          id: pendingId,
          error: msg,
          prompt: finalPrompt,
          onRetry: () => { void runPlan(plan, pendingId); },
        });
      } else {
        onPendingDone?.(pendingId);
      }
      return false;
    } finally {
      setGeneratingIds((prev) => prev.filter((id) => id !== plan.id));
      if (!failed && !urls.length) onPendingDone?.(pendingId);
    }
  };

  const runSelected = async (selectedIds?: string[]) => {
    const idSet = selectedIds ? new Set(selectedIds) : null;
    const runnable = plans.filter(
      (p) => p.prompt.trim() && !generatingIds.includes(p.id) && (!idSet || idSet.has(p.id)),
    );
    if (!runnable.length) return notify('请先勾选至少 1 条已就绪的方案');
    setModalOpen(false);
    let finished = 0;
    let okCount = 0;
    const concurrency = Math.min(5, runnable.length);
    setMessage(`正在并发出图（0/${runnable.length}，${concurrency} 路并行）…`);
    // 点开始设计时一次性把全部选中 N 张占位卡摆上画布
    const stamp = Date.now();
    const pendingEntries = runnable.map((plan, idx) => ({
      plan,
      pendingId: `imit-pending-${plan.id}-${stamp}-${idx}`,
    }));
    for (let i = pendingEntries.length - 1; i >= 0; i -= 1) {
      onPending?.({ id: pendingEntries[i].pendingId, name: pendingEntries[i].plan.type });
    }
    await runWithConcurrency(pendingEntries, 5, async ({ plan, pendingId }) => {
      const ok = await runPlan(plan, pendingId);
      if (ok) okCount += 1;
      finished += 1;
      setMessage(`正在并发出图（${finished}/${runnable.length}）…`);
    });
    const failCount = runnable.length - okCount;
    setMessage(
      failCount > 0
        ? `方案出图完成：成功 ${okCount}/${runnable.length} 张（${failCount} 张失败，可在画布卡片直接点「重试生成」）`
        : `已选方案出图完成（共 ${runnable.length} 张）`,
    );
  };

  const runSingleFromModal = (planId: string) => {
    const target = plans.find((p) => p.id === planId);
    if (!target || !target.prompt.trim()) return;
    if (generatingIds.includes(planId)) return;
    notify(`已提交「${target.type}」到画布出图，可继续查看其他方案`);
    void runPlan(target);
  };

  const runAll = () => {
    void runSelected();
  };

  const patchPlan = (id: string, patch: Partial<SuitePlanItem>) => {
    setPlans((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, ...patch } : p));
      if (activePlanId) void persistCurrentPlan(activePlanId, next, modalProductImages);
      return next;
    });
  };

  const deletePlan = (id: string) => {
    setPlans((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (activePlanId) void persistCurrentPlan(activePlanId, next, modalProductImages);
      return next;
    });
  };

  const openSavedPlan = (rec: SavedPlanRecord) => {
    setPlans(rec.plans);
    setActivePlanId(rec.id);
    setSavedProductImgs(rec.productImages || []);
    setUsingSavedPlan(true);
    if (rec.ratio) setRatio(rec.ratio);
    if (rec.size) setSize(rec.size);
    setModalOpen(true);
  };

  const removeSavedPlan = (id: string) => {
    void deletePlanHistory(id, 'imitate').then(setPlanHistory);
    if (activePlanId === id) setActivePlanId(null);
  };

  const doneCount = plans.filter((p) => p.prompt.trim()).length;
  const canGenerate = mainRefs.length >= 1 && mockRefs.length >= 1 && !running;
  /* 没拿到参数表时（接口失败/首次加载）默认全显示，宁可多给选项也别把功能藏了 */
  const args = Array.isArray(modelArgs) && modelArgs.length ? modelArgs : null;
  /* 选项级过滤：模型只声明了 1:1/4:3/3:4 时只显示这三项；过滤后为空则回落全部 */
  const allowedRatios = (() => {
    const list = Array.isArray(ratioOptions) ? ratioOptions.filter((r) => RATIOS.includes(r)) : [];
    return list.length ? list : RATIOS;
  })();
  const supportsSize = !args || args.includes('resolution') || args.includes('size');
  const supportsRatio = !args || args.includes('aspect_ratio');

  return (
    <>
      <Section title="出图模型">
        <Dropdown
          triggerClassName="mp-trigger"
          value={model}
          ariaLabel="出图模型"
          options={models.map((m) => ({ value: m.id, label: m.displayName || m.id }))}
          onChange={onModel}
        />
      </Section>

      <Section title="创作模式">
        <div className="ec-bgseg ec-bgseg--grid2">
          {([
            { key: 'blind_original', label: '原创重构', sub: '构图大改 · 强防侵权', locked: false, span2: false },
            { key: 'exact', label: '精准复刻', sub: '1:1 构图', locked: true, span2: false },
            { key: 'two_step', label: '两步重构', sub: '保留版式 · 换品换景', locked: false, span2: false },
            { key: 'recompose_swap', label: '先构图后换品', sub: '原创底图 · 2 次出图', locked: true, span2: false },
            { key: 'locked_anti_infringe', label: '锁体防侵权', sub: '主图圈主体防变形 · 自动去竞品 Logo', locked: false, span2: true },
          ] as const).map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={item.locked}
              data-on={!item.locked && imitateMode === item.key}
              data-locked={item.locked ? '1' : undefined}
              title={item.locked ? '该模式暂未开放' : item.sub}
              style={item.span2 ? { gridColumn: '1 / -1' } : undefined}
              onClick={() => {
                if (item.locked) return;
                setImitateMode(item.key);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {item.locked ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ opacity: 0.72, flexShrink: 0 }}>
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                ) : null}
                <span>{item.label}</span>
              </span>
              <em>{item.locked ? '暂未开放' : item.sub}</em>
            </button>
          ))}
        </div>
        <div className="ec-upload-subhint">
          {imitateMode === 'locked_anti_infringe'
            ? '锁体防侵权（新增独立模式）：在第 1 张全套主图圈出产品总清单，下面每张套图自动对号入座认出自己对应的商品部件并锁死形态/角度不变形，只把周围构图、背景、光影、文案和竞品 Logo 全部换新'
            : imitateMode === 'blind_original'
              ? '原创重构（强防侵权）：第 1 步仅提取主题与卖点，第 2 步不看竞品原图、完全围绕我方商品重画全新构图与版式，绝不串题且视觉差异最大'
              : imitateMode === 'recompose'
                ? '单步反推重构：保留每张图的功能类型，全面重构构图、场景、人物与版式，1 次出图'
                : imitateMode === 'two_step'
                  ? '两步重构（保留版式）：先反推竞品骨架，再按原版式大框架换品换景，适合想保留高转化排版的图'
                  : imitateMode === 'recompose_swap'
                    ? '先构图后换品：第 1 步纯文生全新原创底图摆脱主图惯性，第 2 步把我方商品 100% 换进底图（每条耗 2 次生图）'
                    : '1:1 复刻竞品构图与版式，仅将画面主体替换为你上传的商品'}
        </div>
      </Section>

      <Section title="目标市场 / 模特风格">
        <div className="ec-bgseg">
          <button
            type="button"
            data-on={targetMarket === 'us'}
            onClick={() => setTargetMarket('us')}
          >
            <span>美国 / 欧美</span>
            <em>欧美模特 · 英文</em>
          </button>
          <button
            type="button"
            data-on={targetMarket === 'cn'}
            onClick={() => setTargetMarket('cn')}
          >
            <span>国内 / 亚洲</span>
            <em>亚洲模特 · 中文</em>
          </button>
          <button
            type="button"
            data-on={targetMarket === 'auto'}
            onClick={() => setTargetMarket('auto')}
          >
            <span>跟随原图</span>
            <em>不限地区</em>
          </button>
        </div>
      </Section>

      <UploadZone
        title="商品主参考图"
        required
        hint="1 张商品白底图供 AI 主要参考"
        max={1}
        images={mainRefs}
        keep={mainKeep.keep}
        onToggleKeep={mainKeep.toggle}
        onAdd={(f) => addTo(f, mainRefs, 1, setMainRefs)}
        onRemove={(i) => setMainRefs((prev) => prev.filter((_, k) => k !== i))}
        onClear={() => setMainRefs([])}
      />

      {imitateMode === 'locked_anti_infringe' ? (
        <section
          className="generate-control-section"
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            border: '1px solid color-mix(in srgb, var(--accent-pink, #ff2f92) 38%, var(--border))',
            background: 'color-mix(in srgb, var(--accent-pink, #ff2f92) 6%, var(--bg-secondary))',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
              锁体防侵权设置
            </span>
            {subjectCircle ? (
              <span style={{ fontSize: 11, color: 'var(--accent-pink, #ff2f92)', fontWeight: 600 }}>
                已圈定主体 ✓
              </span>
            ) : (
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>推荐圈定主体</span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {subjectCircle?.croppedDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={subjectCircle.croppedDataUrl}
                alt="已提取纯净主体特写"
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 8,
                  objectFit: 'contain',
                  background: '#fff',
                  border: '1.5px solid var(--accent-pink, #ff2f92)',
                  flexShrink: 0,
                }}
              />
            ) : null}
            <button
              type="button"
              className="ec-ghost"
              disabled={!mainRefs.length}
              onClick={() => setCircleModalOpen(true)}
              style={{
                flex: 1,
                height: 32,
                fontSize: 12,
                fontWeight: 600,
                borderColor: mainRefs.length ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 60%, var(--border))' : undefined,
                color: mainRefs.length ? 'var(--accent-pink, #ff2f92)' : undefined,
                opacity: mainRefs.length ? 1 : 0.5,
              }}
            >
              {!mainRefs.length
                ? '请先上传商品主参考图'
                : subjectCircle
                  ? '重新圈定商品主体'
                  : '第一步：圈定商品主体（全套锁死）'}
            </button>
            {subjectCircle ? (
              <button
                type="button"
                className="ec-ghost"
                onClick={() => {
                  setSubjectCircle(null);
                  subjectFingerprintRef.current = '';
                }}
                style={{ height: 32, padding: '0 8px', fontSize: 11.5 }}
                title="清除当前主体圈定"
              >
                清除
              </button>
            ) : null}
          </div>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 11.5, color: 'var(--text-secondary)', cursor: 'pointer', lineHeight: 1.45 }}>
            <input
              type="checkbox"
              checked={stripAllLogos}
              onChange={(e) => setStripAllLogos(e.target.checked)}
              style={{ marginTop: 2, accentColor: 'var(--accent-pink, #ff2f92)', cursor: 'pointer' }}
            />
            <span>
              <strong style={{ color: 'var(--text-primary)', fontWeight: 500 }}>白牌强去标（严禁出现任何 Logo/商标/®™）</strong>
              <br />
              如商品自带自家 Logo 可取消勾选，仍会自动清查并屏蔽竞品 Logo
            </span>
          </label>
        </section>
      ) : null}

      <UploadZone
        title="商品辅助参考图"
        hint="2–5 张其他角度的商品白底图辅助 AI 强化理解"
        max={5}
        images={assistRefs}
        onAdd={(f) => addTo(f, assistRefs, 5, setAssistRefs)}
        onRemove={(i) => setAssistRefs((prev) => prev.filter((_, k) => k !== i))}
        onClear={() => setAssistRefs([])}
      />

      <section className="generate-control-section">
        <div className="generate-section-row">
          <span className="generate-control-label">
            <span className="ec-req-star" aria-hidden="true">*</span>
            商品基础信息（输入生图更精准）
          </span>
        </div>
        <textarea
          className="ec-textarea"
          style={{ minHeight: 64 }}
          value={productInfo}
          placeholder={'商品名称：\n长宽高(cm)：'}
          onChange={(e) => setProductInfo(e.target.value)}
        />
      </section>

      <UploadZone
        title="模仿套图"
        required
        hint="模仿的整套详情图，至多 20 张"
        max={20}
        images={mockRefs.map((m) => m.url)}
        onAdd={addMock}
        onRemove={(i) => setMockRefs((prev) => prev.filter((_, k) => k !== i))}
        onClear={() => setMockRefs([])}
      />

      <section className="generate-control-section" style={{ gap: 0 }}>
        <FoldField label="生成要求" filled={Boolean(extra.trim())}>
          <textarea
            className="ec-textarea"
            style={{ minHeight: 56 }}
            value={extra}
            placeholder="额外要求，例如：全部做成白底图、文案用英文"
            onChange={(e) => setExtra(e.target.value)}
          />
        </FoldField>
        <FoldField label="品牌名" filled={Boolean(brandName.trim())}>
          <input
            className="ec-input"
            value={brandName}
            placeholder="可输入品牌名"
            onChange={(e) => setBrandName(e.target.value)}
          />
        </FoldField>
        <FoldField label="反推模型" filled={visionModel !== DEFAULT_VISION_MODEL}>
          <Dropdown
            triggerClassName="mp-trigger"
            value={visionModel}
            ariaLabel="反推模型"
            options={VISION_MODELS}
            onChange={setVisionModel}
          />
        </FoldField>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>构思模式</span>
          <div style={{ display: 'inline-flex', gap: 4 }}>
            <button
              type="button"
              className="ec-ghost"
              onClick={() => setFastPlan(false)}
              title="原版深度思考构思（默认，细节更充分）"
              style={{
                height: 26,
                padding: '0 10px',
                fontSize: 11.5,
                fontWeight: !fastPlan ? 600 : 400,
                borderColor: !fastPlan ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 60%, var(--border))' : undefined,
                background: !fastPlan ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 12%, transparent)' : undefined,
                color: !fastPlan ? 'var(--accent-pink, #ff2f92)' : undefined,
              }}
            >
              深度构思
            </button>
            <button
              type="button"
              className="ec-ghost"
              onClick={() => setFastPlan(true)}
              title="关闭豆包长思考链，速度更快，可自行对比效果"
              style={{
                height: 26,
                padding: '0 10px',
                fontSize: 11.5,
                fontWeight: fastPlan ? 600 : 400,
                borderColor: fastPlan ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 60%, var(--border))' : undefined,
                background: fastPlan ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 12%, transparent)' : undefined,
                color: fastPlan ? 'var(--accent-pink, #ff2f92)' : undefined,
              }}
            >
              极速构思
            </button>
          </div>
        </div>
        {planProgress ? (
          <div className="wp-plan-progress" role="status" aria-live="polite" style={{ marginTop: 8 }}>
            <div className="wp-plan-progress-head">
              <span>构思进度 {planProgress.done}/{planProgress.total}</span>
              <em>{planElapsed}s</em>
            </div>
            <div className="wp-plan-progress-track">
              <div
                className="wp-plan-progress-fill"
                style={{ width: `${Math.max(8, Math.round((planProgress.done / Math.max(1, planProgress.total)) * 100))}%` }}
              />
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{planProgress.stage}</div>
          </div>
        ) : message ? (
          <div className="ec-card-hint" style={{ color: 'var(--text-primary)', marginTop: 6 }}>{message}</div>
        ) : null}
      </section>

      <PlanHistorySection
        records={planHistory}
        activeId={activePlanId}
        onOpen={openSavedPlan}
        onDelete={removeSavedPlan}
      />

      <div className="ec-footer-dock">
        {supportsRatio || supportsSize ? (
          <div className="ec-seg-params">
            {supportsRatio ? (
              <Dropdown
                triggerClassName="ec-seg-cell"
                icon={PARAM_ICON_RATIO}
                triggerLabel={ratio}
                hideChevron
                value={ratio}
                ariaLabel="图片比例"
                options={allowedRatios.map((r) => ({ value: r, label: r }))}
                onChange={setRatio}
              />
            ) : null}
            {supportsSize ? (
              <Dropdown
                triggerClassName="ec-seg-cell"
                icon={PARAM_ICON_RES}
                triggerLabel={size === '2048x2048' ? '2K' : size === '1440x1440' ? '1.5K' : '1K'}
                hideChevron
                value={size}
                ariaLabel="图片清晰度"
                options={SIZES.map((s) => ({ value: s.v, label: s.label }))}
                onChange={setSize}
              />
            ) : null}
          </div>
        ) : null}
        <button
          type="button"
          className="generate-submit-button"
          onClick={generatePlans}
          disabled={!canGenerate}
        >
          {running
            ? runPhase === 'generating'
              ? '批量出图中…'
              : '构思方案中…'
            : `构思方案 · 免费（${Math.max(1, mockRefs.length)} 条）`}
        </button>
        {plans.length > 0 ? (
          <button
            type="button"
            className="ec-plan-open-btn"
            onClick={() => setModalOpen(true)}
          >
            <span>
              {runPhase === 'planning'
                ? `查看构思进度 / 先选出图（${doneCount}/${plans.length} 条就绪）`
                : `打开方案编辑弹窗（${doneCount}/${plans.length} 条）`}
            </span>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" x2="21" y1="14" y2="3" />
            </svg>
          </button>
        ) : null}
      </div>

      <PlanEditorModal
        open={modalOpen}
        title={
          imitateMode === 'exact'
            ? '编辑方案 · 精准复刻套图'
            : imitateMode === 'blind_original'
              ? '编辑方案 · 原创重构（构图大改 · 强防侵权）'
              : imitateMode === 'locked_anti_infringe'
                ? '编辑方案 · 锁体防侵权（锁主体 · 自动去竞品 Logo）'
                : imitateMode === 'two_step'
                  ? '编辑方案 · 两步重构（保留版式）'
                  : imitateMode === 'recompose_swap'
                    ? '编辑方案 · 先构图后换品（2 步出图）'
                    : '编辑方案 · 防侵权原创重构'
        }
        productImages={modalProductImages}
        plans={plans}
        perPlanCount={count}
        running={generatingIds.length > 0}
        planning={runPhase === 'planning'}
        planningProgress={planProgress}
        generatingIds={generatingIds}
        submittedIds={submittedIds}
        regeneratingId={regeneratingId}
        onChangePlan={patchPlan}
        onDeletePlan={deletePlan}
        onRegeneratePlan={(id) => void regenerateSinglePlan(id)}
        onClose={() => setModalOpen(false)}
        onConfirm={runAll}
        onConfirmSelected={(ids) => void runSelected(ids)}
        onRunSingle={runSingleFromModal}
      />

      <SubjectCircleModal
        open={circleModalOpen}
        imageSrc={mainRefs[0] || ''}
        onClose={() => setCircleModalOpen(false)}
        onConfirm={(res) => {
          setSubjectCircle(res);
          subjectFingerprintRef.current = '';
          setCircleModalOpen(false);
          notify(`已圈定商品主体（覆盖 ${res.coveragePct}%），整套图将自动锁定该主体`);
        }}
      />
    </>
  );
}
