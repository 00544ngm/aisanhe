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
import { Section } from './Panels';
import { Dropdown } from './Dropdown';
import { submitImage, fileToDataUrl, type ModelOption } from './api';
import {
  IMITATION_SYSTEM_PROMPT,
  buildImitationInstruction,
  buildImitationPlanName,
} from './imitatePrompt';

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
  { value: 'doubao-seed-2-1-pro-260915', label: '豆包 2.1 Pro · 描述最细（13.9s）' },
  { value: 'doubao-seed-2-1-lite-260915', label: '豆包 2.1 Lite · 描述丰富且更便宜（13.5s）｜推荐' },
  { value: 'doubao-seed-2-0-mini-260428', label: '豆包 2.0 Mini · 最快（3.2s），描述偏简短' },
  { value: 'grok-4.7-build-fast', label: 'Grok 4.7 · 快（4.5s），描述偏简短' },
];
const DEFAULT_VISION_MODEL = VISION_MODELS[1].value;

/** 一个上传区，样式沿用画布现有的参考图宫格 */
function UploadZone({
  title,
  hint,
  max,
  images,
  onAdd,
  onRemove,
  onClear,
}: {
  title: string;
  hint: string;
  max: number;
  images: string[];
  onAdd: (files: FileList | null) => void;
  onRemove: (index: number) => void;
  onClear: () => void;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  /* 悬浮看大图：鼠标停在缩略图上时，在右侧浮出一张更大的预览 */
  const [hover, setHover] = React.useState<{ src: string; x: number; y: number } | null>(null);
  return (
    <Section
      title={title}
      extra={
        <span className="generate-reference-meta">
          <span className="generate-reference-multiselect-badge">可多选</span>
          <span className="generate-reference-count">{images.length}/{max}</span>
        </span>
      }
    >
      <div className="ec-card-hint" style={{ marginTop: 0, marginBottom: 8 }}>{hint}</div>
      <div className="wp-ref-strip">
        {images.map((src, i) => (
          <div className="wp-ref-card" key={`${i}-${src.slice(-16)}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={`${title} ${i + 1}`}
              style={{ cursor: 'zoom-in' }}
              onMouseEnter={(e) => {
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setHover({ src, x: r.right + 12, y: r.top });
              }}
              onMouseLeave={() => setHover(null)}
            />
            <button type="button" className="wp-ref-card__x" onClick={() => onRemove(i)} title="移除" aria-label="移除">
              ×
            </button>
          </div>
        ))}
        {images.length < max ? (
          <button
            type="button"
            className="wp-ref-card-btn"
            onClick={() => inputRef.current?.click()}
            title="选择图片"
            aria-label="选择图片"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
          </button>
        ) : null}
        {images.length > 0 ? (
          <button
            type="button"
            className="wp-ref-card-btn wp-ref-card-btn--clear"
            onClick={onClear}
            title="清空全部"
            aria-label="清空全部"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 6h18" />
              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
              <line x1="10" x2="10" y1="11" y2="17" />
              <line x1="14" x2="14" y1="11" y2="17" />
            </svg>
          </button>
        ) : null}
      </div>
      {hover ? (
        <div
          style={{
            position: 'fixed',
            left: Math.min(hover.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 320),
            top: Math.max(8, Math.min(hover.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 320)),
            width: 300,
            height: 300,
            zIndex: 3000,
            pointerEvents: 'none',
            borderRadius: 10,
            overflow: 'hidden',
            boxShadow: '0 12px 32px rgba(0,0,0,.28)',
            background: '#111',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hover.src} alt="预览" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={max > 1}
        hidden
        onChange={(e) => {
          onAdd(e.target.files);
          e.currentTarget.value = '';
        }}
      />
    </Section>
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
}: {
  model: string;
  models: ModelOption[];
  /** 当前模型支持哪些参数 —— 决定是否显示「清晰度」这类下拉 */
  modelArgs?: string[];
  /** 当前模型的 aspect_ratio 候选值；不传则显示全部 */
  ratioOptions?: string[];
  onModel: (id: string) => void;
  notify: (msg: string) => void;
  onGenerated: (urls: string[]) => void;
  /** 提交出图时立刻在画布上放一张「生成中」卡片，别让用户以为没反应 */
  onPending?: (info: { id: string; name: string }) => void;
  onPendingDone?: (id: string) => void;
}) {
  /* ---- 三组参考图 ---- */
  const [mainRefs, setMainRefs] = React.useState<string[]>([]);
  const [assistRefs, setAssistRefs] = React.useState<string[]>([]);
  const [mockRefs, setMockRefs] = React.useState<{ url: string; name: string }[]>([]);

  /* ---- 专属参数 ---- */
  const [productInfo, setProductInfo] = React.useState('');
  const [brandName, setBrandName] = React.useState('');
  const [extra, setExtra] = React.useState('');
  const [ratio, setRatio] = React.useState('1:1');
  const [size, setSize] = React.useState('1024x1024');
  const [count, setCount] = React.useState(1);
  /* 反推模型：默认 Lite（描述丰富 + 更便宜），用户可在「方案」区切换 */
  const [visionModel, setVisionModel] = React.useState(DEFAULT_VISION_MODEL);

  /* ---- 方案 ---- */
  const [plans, setPlans] = React.useState<ImitatePlan[]>([]);
  const [running, setRunning] = React.useState(false);
  const [message, setMessage] = React.useState('');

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
    setMessage('正在创建方案…');
    const stamp = Date.now();
    const seeds: ImitatePlan[] = mockRefs.map((mock, i) => ({
      id: `imit-${stamp}-${i}`,
      name: buildImitationPlanName(i, mock.name),
      mockIndex: i,
      promptDraft: '',
      status: 'draft',
      images: [],
    }));
    setPlans(seeds);

    const productImages = [...mainRefs, ...assistRefs];
    const instruction = buildImitationInstruction({
      productInfo,
      brandName,
      extra,
      productCount: productImages.length,
      hasMock: true,
      ratio,
    });

    /* 识图前先瘦身：产品图只算一次，竞品图每张单独缩。
       不缩的话 3~4 张正片 base64 就是 2MB+，走公网必然超时（见 shrinkForReverse 注释）。 */
    setMessage('正在压缩识别图片…');
    const productForVision = await Promise.all(productImages.map((u) => shrinkForReverse(u)));
    const mockForVision = await Promise.all(mockRefs.map((m) => shrinkForReverse(m.url)));

    /* 小并发：一次 2 个，避免把视觉模型打满 */
    const queue = [...seeds];
    const result: ImitatePlan[] = [];
    const worker = async () => {
      for (;;) {
        const plan = queue.shift();
        if (!plan) return;
        try {
          const res = await fetch('/api/reverse', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              images: [...productForVision, mockForVision[plan.mockIndex]],
              instructionTemplate: instruction,
              systemPrompt: IMITATION_SYSTEM_PROMPT,
              model: visionModel,
            }),
          });
          const data = (await res.json().catch(() => null)) as { prompt?: string; error?: string } | null;
          if (!res.ok) {
            /* 502/504 常常没有 body（转发层直接断的），裸的「HTTP 502」对用户毫无信息量 */
            if (res.status === 502 || res.status === 504) {
              throw new Error('识图超时：参考图太多或网络较慢，可减少辅助参考图，或把反推模型换成「豆包 2.0 Mini」');
            }
            throw new Error(data?.error || `识图失败（HTTP ${res.status}）`);
          }
          result.push({ ...plan, promptDraft: data?.prompt || '', status: data?.prompt ? 'done' : 'error', error: data?.prompt ? '' : '上游返回空内容' });
        } catch (e) {
          result.push({ ...plan, status: 'error', error: e instanceof Error ? e.message : String(e) });
        }
        setPlans(result.slice());
        setMessage(`已完成 ${result.length}/${seeds.length} 个方案…`);
      }
    };
    await Promise.all([worker(), worker()]);

    result.sort((a, b) => a.mockIndex - b.mockIndex);
    setPlans(result.slice());
    const ok = result.filter((p) => p.status === 'done').length;
    setMessage(`方案已生成（${ok}/${result.length} 个可用），请检查后出图。`);
    setRunning(false);
  };

  /** 第二步：出图 —— 用方案里（可能改过）的描述 + 商品主参考图 */
  const runPlan = async (planId: string) => {
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return;
    const prompt = plan.promptDraft.trim();
    if (!prompt) return notify('该方案还没有描述，请先生成或手动填写');
    if (!model) return notify('请先选择出图模型');

    setPlans((prev) => prev.map((p) => (p.id === planId ? { ...p, status: 'running', error: '' } : p)));
    /* 先在画布上摆一张「生成中」卡片 —— 之前要等整轮出完才出现，
       用户点完「出图」几十秒里画面毫无反馈，会以为没点上。 */
    const pendingId = `imit-pending-${planId}-${Date.now()}`;
    onPending?.({ id: pendingId, name: plan.name });
    const urls: string[] = [];
    try {
      for (let i = 0; i < Math.max(1, count); i += 1) {
        const made = await submitImage({
          module: 'image_imitation',
          model,
          prompt,
          ratio,
          size,
          references: mainRefs,
        });
        made.forEach((m) => { if (m.url) urls.push(m.url); });
      }
      setPlans((prev) => prev.map((p) => (p.id === planId ? { ...p, status: 'done', images: urls } : p)));
      if (urls.length) onGenerated(urls);
      notify(urls.length ? `「${plan.name}」出图完成：${urls.length} 张` : '出图失败');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setPlans((prev) => prev.map((p) => (p.id === planId ? { ...p, status: 'error', error: msg } : p)));
      notify(`「${plan.name}」出图失败：${msg}`);
    } finally {
      /* 不管成功失败，占位卡都要撤掉（成功时 onGenerated 已经塞了真图） */
      onPendingDone?.(pendingId);
    }
  };

  const runAll = async () => {
    const runnable = plans.filter((p) => p.status !== 'running' && p.promptDraft.trim());
    if (!runnable.length) return notify('没有可出图的方案');
    setRunning(true);
    /* 顺序出图：上游对并发很敏感，串行最稳 */
    for (const plan of runnable) {
      // eslint-disable-next-line no-await-in-loop
      await runPlan(plan.id);
    }
    setRunning(false);
  };

  const updateDraft = (id: string, text: string) => {
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, promptDraft: text } : p)));
  };

  const doneCount = plans.filter((p) => p.status === 'done').length;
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
      <UploadZone
        title="商品主参考图"
        hint="1 张以上。白底图最佳，AI 主要参考它来保证产品主体正确。"
        max={4}
        images={mainRefs}
        onAdd={(f) => addTo(f, mainRefs, 4, setMainRefs)}
        onRemove={(i) => setMainRefs((prev) => prev.filter((_, k) => k !== i))}
        onClear={() => setMainRefs([])}
      />

      <UploadZone
        title="商品辅助参考图（可选）"
        hint="其他角度的商品白底图，辅助 AI 强化对产品的理解。"
        max={5}
        images={assistRefs}
        onAdd={(f) => addTo(f, assistRefs, 5, setAssistRefs)}
        onRemove={(i) => setAssistRefs((prev) => prev.filter((_, k) => k !== i))}
        onClear={() => setAssistRefs([])}
      />

      <UploadZone
        title="模仿套图（要模仿的竞品设计图）"
        hint="1-20 张。传几张就生成几个方案，每个方案模仿对应的那一张。"
        max={20}
        images={mockRefs.map((m) => m.url)}
        onAdd={addMock}
        onRemove={(i) => setMockRefs((prev) => prev.filter((_, k) => k !== i))}
        onClear={() => setMockRefs([])}
      />

      <Section title="商品信息">
        <label className="ec-label">商品基础信息</label>
        <textarea
          className="ec-textarea"
          style={{ minHeight: 64 }}
          value={productInfo}
          placeholder="商品名称、基础功能或用途、大致的长宽高。填了出图更精准"
          onChange={(e) => setProductInfo(e.target.value)}
        />
        <label className="ec-label" style={{ marginTop: 10 }}>品牌名（可选）</label>
        <input
          className="ec-input"
          value={brandName}
          placeholder="可输入品牌名"
          onChange={(e) => setBrandName(e.target.value)}
        />
        <label className="ec-label" style={{ marginTop: 10 }}>生成要求（可选）</label>
        <textarea
          className="ec-textarea"
          style={{ minHeight: 56 }}
          value={extra}
          placeholder="额外要求，例如：全部做成白底图、文案用英文"
          onChange={(e) => setExtra(e.target.value)}
        />
      </Section>

      <Section title="出图参数">
        {/* 按模型动态显示：模型不支持的分辨率/比例就不给选，避免选了不生效。
            实测：image-2/3/8 与豆包支持 resolution；ArtCat 的 gptImage2/25、seedream5Pro
            只支持 aspect_ratio，没有 resolution 档位。 */}
        <div style={{ display: 'grid', gridTemplateColumns: supportsSize && supportsRatio ? '1fr 1fr' : '1fr', gap: 10 }}>
          {supportsRatio ? (
            <div>
              <label className="ec-label">图片比例</label>
              <Dropdown value={ratio} options={allowedRatios.map((r) => ({ value: r, label: r }))} onChange={setRatio} />
            </div>
          ) : null}
          {supportsSize ? (
            <div>
              <label className="ec-label">图片清晰度</label>
              <Dropdown value={size} options={SIZES.map((s) => ({ value: s.v, label: s.label }))} onChange={setSize} />
            </div>
          ) : null}
        </div>
        {!supportsSize ? (
          <div className="ec-card-hint" style={{ marginTop: 4 }}>
            当前模型不提供分辨率档位，尺寸由模型自身决定。
          </div>
        ) : null}
        <label className="ec-label" style={{ marginTop: 10 }}>每个方案出图张数</label>
        <Dropdown
          value={String(count)}
          options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: String(n), label: `${n} 张` }))}
          onChange={(v) => setCount(Number(v))}
        />
        <label className="ec-label" style={{ marginTop: 10 }}>出图模型</label>
        <Dropdown
          value={model}
          options={models.map((m) => ({ value: m.id, label: m.displayName || m.id }))}
          onChange={onModel}
        />
      </Section>

      <Section title="方案">
        <label className="ec-label">反推模型（分析竞品图、产出九段式描述）</label>
        <Dropdown value={visionModel} options={VISION_MODELS} onChange={setVisionModel} />
        <div className="ec-card-hint" style={{ marginTop: 4 }}>
          已上传 {mockRefs.length} 张模仿套图 → 将生成 {mockRefs.length || 1} 个方案 ｜ 总出图{' '}
          {Math.max(1, mockRefs.length || 1) * Math.max(1, count)} 张
        </div>
        {message ? <div className="ec-card-hint" style={{ color: 'var(--accent-pink, #ff58ae)' }}>{message}</div> : null}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          <button type="button" className="ec-primary" onClick={generatePlans} disabled={!canGenerate}>
            {running ? '⏳ 方案生成中…' : `🧩 生成方案（${Math.max(1, mockRefs.length)} 个）`}
          </button>
          <button type="button" className="ec-ghost" onClick={runAll} disabled={!plans.length || running}>
            📋 全部出图{doneCount ? `（${doneCount}/${plans.length} 已完成）` : ''}
          </button>
        </div>
        {!mainRefs.length || !mockRefs.length ? (
          <div className="ec-card-hint">
            {!mainRefs.length && !mockRefs.length
              ? '请上传「商品主参考图」和「模仿套图」'
              : !mainRefs.length
                ? '请上传「商品主参考图」'
                : '请上传「模仿套图」（要模仿的竞品设计图）'}
          </div>
        ) : null}
      </Section>

      {plans.length ? (
        <Section title={`方案列表（${plans.length}）`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {plans.map((plan) => (
              <div
                key={plan.id}
                style={{
                  border: '1px solid var(--border-subtle, rgba(0,0,0,.08))',
                  borderRadius: 10,
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  background: 'var(--bg-primary, #fff)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mockRefs[plan.mockIndex]?.url}
                    alt=""
                    style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover', flex: '0 0 auto' }}
                  />
                  <strong style={{ fontSize: 13, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {plan.name}
                  </strong>
                  <span style={{ fontSize: 11, opacity: 0.65 }}>
                    {plan.status === 'running' ? '出图中…' : plan.status === 'error' ? '失败' : plan.status === 'done' ? '已完成' : '待出图'}
                  </span>
                </div>
                <textarea
                  className="ec-textarea"
                  style={{ minHeight: 88, fontSize: 12 }}
                  value={plan.promptDraft}
                  placeholder="方案描述（反推结果，可直接修改）"
                  onChange={(e) => updateDraft(plan.id, e.target.value)}
                />
                {plan.error ? <div className="ec-card-hint" style={{ color: '#d33', marginTop: 0 }}>{plan.error}</div> : null}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="ec-primary"
                    style={{ height: 28, fontSize: 12, padding: '0 12px' }}
                    onClick={() => runPlan(plan.id)}
                    disabled={plan.status === 'running' || running || !plan.promptDraft.trim()}
                  >
                    出图
                  </button>
                  <button
                    type="button"
                    className="ec-ghost"
                    style={{ height: 28, fontSize: 12 }}
                    onClick={() => setPlans((prev) => prev.filter((p) => p.id !== plan.id))}
                  >
                    移除
                  </button>
                  {plan.images.length ? (
                    <span style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
                      {plan.images.slice(0, 4).map((u) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={u} src={u} alt="" style={{ width: 32, height: 32, borderRadius: 4, objectFit: 'cover' }} />
                      ))}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Section>
      ) : null}
    </>
  );
}
