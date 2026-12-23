'use client';

import * as React from 'react';
import { PARAM_ICON_COUNT, PARAM_ICON_RATIO, PARAM_ICON_RES, Section, SubmitBar, ModelPicker } from './Panels';
import { Dropdown } from './Dropdown';
import { TiltRefDock } from '@/components/ui/TiltRefDock';
import { KeepRefsPill, useKeepRefs } from './useKeepRefs';
import { fileToDataUrl, submitImage, type ModelArgSpec, type ModelOption } from './api';
import {
  SINGLE_TOOLS,
  TRANSLATE_LANGUAGES,
  buildSingleToolPrompt,
  type SingleToolKey,
} from './singleToolPrompts';

const RATIOS = ['1:1', '3:4', '2:3', '4:3', '3:2', '9:16', '16:9', '21:9'];
const SIZES = [
  { value: '1024x1024', label: '1K（1024×1024）' },
  { value: '1440x1440', label: '1.5K（1440×1440）' },
  { value: '2048x2048', label: '2K（2048×2048）' },
];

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

export function SingleToolsPanel({
  model,
  models,
  modelSpecs,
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
  modelSpecs?: Record<string, ModelArgSpec>;
  modelArgs?: string[];
  ratioOptions?: string[];
  onModel: (id: string) => void;
  notify: (msg: string) => void;
  onGenerated: (urls: string[], prompt: string, sourceRefs?: string[], modeLabel?: string) => void;
  onPending?: (info: { id: string; name: string }) => void;
  onPendingDone?: (id: string) => void;
  onPendingFail?: (info: { id: string; error: string; prompt?: string; onRetry?: () => void }) => void;
}) {
  const [tool, setTool] = React.useState<SingleToolKey>('translate');
  const [mainRefs, setMainRefs] = React.useState<string[]>([]);
  const [assistRefs, setAssistRefs] = React.useState<string[]>([]);
  const [modelRefs, setModelRefs] = React.useState<string[]>([]);

  const refsKeep = useKeepRefs<string>('singleTools.main', mainRefs, setMainRefs, 1, { flagScope: 'singleTools' });
  useKeepRefs<string>('singleTools.assist', assistRefs, setAssistRefs, 2, { flagScope: 'singleTools', keep: refsKeep.keep });
  useKeepRefs<string>('singleTools.modelRefs', modelRefs, setModelRefs, 1, { flagScope: 'singleTools', keep: refsKeep.keep });

  const [productInfo, setProductInfo] = React.useState('商品名称：\n长宽高(cm)：');
  const [targetLang, setTargetLang] = React.useState(TRANSLATE_LANGUAGES[0].value);
  const [sellingPoint, setSellingPoint] = React.useState('');
  const [brandName, setBrandName] = React.useState('');
  const [extra, setExtra] = React.useState('');

  const [count, setCount] = React.useState(1);
  const [ratio, setRatio] = React.useState('1:1');
  const [size, setSize] = React.useState('1024x1024');
  const [running, setRunning] = React.useState(false);

  const meta = SINGLE_TOOLS.find((t) => t.key === tool) || SINGLE_TOOLS[0];
  const args = Array.isArray(modelArgs) && modelArgs.length ? modelArgs : null;
  const supportsSize = !args || args.includes('resolution') || args.includes('size');
  const supportsRatio = !args || args.includes('aspect_ratio');
  const allowedRatios = (() => {
    const list = Array.isArray(ratioOptions) ? ratioOptions.filter((r) => RATIOS.includes(r)) : [];
    return list.length ? list : RATIOS;
  })();

  const addFiles = async (
    files: FileList | null,
    current: string[],
    max: number,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    if (!files?.length) return;
    const picked = Array.from(files).slice(0, Math.max(0, max - current.length));
    if (!picked.length) return;
    const encoded = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    setter((prev) => [...prev, ...encoded].slice(0, max));
  };

  const canRun = Boolean(
    mainRefs.length > 0 &&
    !running &&
    (meta.sellingPointMode !== 'required' || sellingPoint.trim().length > 0),
  );

  const run = async () => {
    if (running) return;
    if (!mainRefs.length) return notify('请先上传商品主参考图 / 原图');
    if (meta.sellingPointMode === 'required' && !sellingPoint.trim()) return notify('请先填写商品卖点');
    if (!model) return notify('请先选择模型');

    setRunning(true);
    const promptText = buildSingleToolPrompt({
      tool,
      productInfo,
      targetLang,
      sellingPoint,
      brandName: meta.hasBrand ? brandName : '',
      extra,
      hasModelRef: Boolean(meta.hasModelRef && modelRefs.length > 0),
    });
    const sendRefs = [
      ...mainRefs,
      ...(meta.hasAssistRef ? assistRefs : []),
      ...(meta.hasModelRef ? modelRefs : []),
    ];
    const pendingId = `single-${Date.now()}`;
    onPending?.({ id: pendingId, name: meta.label });

    const executeSingle = async (pid: string) => {
      try {
        const res = await submitImage({
          model,
          prompt: promptText,
          module: `single_${tool}`,
          ratio: supportsRatio ? ratio : undefined,
          size: supportsSize ? size : undefined,
          count,
          references: sendRefs,
        });
        const urls = res.map((x) => x.url).filter(Boolean);
        if (!urls.length) throw new Error('上游未返回图片');
        onPendingDone?.(pid);
        onGenerated(urls, promptText, sendRefs, meta.label);
        notify(`${meta.label}已完成（${urls.length} 张）`);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        notify(`${meta.label}失败：${msg}`);
        if (onPendingFail) {
          onPendingFail({
            id: pid,
            error: msg,
            prompt: promptText,
            onRetry: () => { void executeSingle(pid); },
          });
        } else {
          onPendingDone?.(pid);
        }
      }
    };

    try {
      await executeSingle(pendingId);
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <Section title="单图功能">
        <Dropdown
          triggerClassName="mp-trigger"
          value={tool}
          ariaLabel="选择单图功能"
          options={SINGLE_TOOLS.map((t) => ({ value: t.key, label: t.label }))}
          onChange={(v) => setTool(v as SingleToolKey)}
        />
        <div className="ec-upload-subhint">{meta.desc}</div>
      </Section>

      <ModelPicker
        models={models}
        value={model}
        onChange={onModel}
        requireRef
        modelSpecs={modelSpecs}
      />

      <section className="generate-control-section">
        <div className="generate-section-row">
          <span className="generate-control-label">
            <span className="ec-req-star" aria-hidden="true">*</span>
            {tool === 'translate' || tool === 'upscale_hd' ? '待处理原图' : '商品主参考图'}
          </span>
          <span className="generate-reference-meta" style={{ gap: 6 }}>
            <KeepRefsPill keep={refsKeep.keep} onToggle={refsKeep.toggle} />
            <span className="generate-reference-count">{mainRefs.length}/1</span>
          </span>
        </div>
        <TiltRefDock
          images={mainRefs}
          max={1}
          enablePaste
          altPrefix="主参考图"
          onAdd={(f) => void addFiles(f, mainRefs, 1, setMainRefs)}
          onRemove={(i) => setMainRefs((prev) => prev.filter((_, k) => k !== i))}
          onClear={() => setMainRefs([])}
        />
        <div className="ec-upload-subhint">
          {tool === 'translate'
            ? '1 张需要翻译文案的电商原图'
            : tool === 'upscale_hd'
              ? '1 张需要提升清晰度的原图'
              : '1 张商品白底图供 AI 主要参考'}
        </div>
      </section>

      {meta.hasAssistRef ? (
        <section className="generate-control-section">
          <div className="generate-section-row">
            <span className="generate-control-label">商品辅助图</span>
            <span className="generate-reference-meta" style={{ gap: 6 }}>
              <span className="generate-reference-count">{assistRefs.length}/2</span>
            </span>
          </div>
          <TiltRefDock
            images={assistRefs}
            max={2}
            altPrefix="商品辅助图"
            onAdd={(f) => void addFiles(f, assistRefs, 2, setAssistRefs)}
            onRemove={(i) => setAssistRefs((prev) => prev.filter((_, k) => k !== i))}
            onClear={() => setAssistRefs([])}
          />
          <div className="ec-upload-subhint">0–2 张其他角度的商品图辅助 AI 强化理解</div>
        </section>
      ) : null}

      {meta.hasModelRef ? (
        <section className="generate-control-section">
          <div className="generate-section-row">
            <span className="generate-control-label">模特参考图</span>
            <span className="generate-reference-meta" style={{ gap: 6 }}>
              <span className="generate-reference-count">{modelRefs.length}/1</span>
            </span>
          </div>
          <TiltRefDock
            images={modelRefs}
            max={1}
            altPrefix="模特图"
            onAdd={(f) => void addFiles(f, modelRefs, 1, setModelRefs)}
            onRemove={(i) => setModelRefs((prev) => prev.filter((_, k) => k !== i))}
            onClear={() => setModelRefs([])}
          />
          <div className="ec-upload-subhint">可选，不传则由 AI 自动匹配契合商品的模特</div>
        </section>
      ) : null}

      {meta.hasLanguage ? (
        <Section title="目标语言">
          <Dropdown
            triggerClassName="mp-trigger"
            value={targetLang}
            ariaLabel="目标语言"
            options={TRANSLATE_LANGUAGES}
            onChange={setTargetLang}
          />
        </Section>
      ) : null}

      {meta.needsProductInfo ? (
        <section className="generate-control-section">
          <div className="generate-section-row">
            <span className="generate-control-label">
              <span className="ec-req-star" aria-hidden="true">*</span>
              商品基础信息（输入生图更精准）
            </span>
          </div>
          <textarea
            className="ec-textarea"
            style={{ minHeight: 62 }}
            value={productInfo}
            onChange={(e) => setProductInfo(e.target.value)}
            placeholder={'商品名称：\n长宽高(cm)：'}
          />
        </section>
      ) : null}

      {meta.sellingPointMode ? (
        <section className="generate-control-section">
          <div className="generate-section-row">
            <span className="generate-control-label">
              {meta.sellingPointMode === 'required' ? <span className="ec-req-star" aria-hidden="true">*</span> : null}
              商品卖点{meta.sellingPointMode === 'optional' ? '（选填）' : ''}
            </span>
          </div>
          <input
            className="ec-input"
            value={sellingPoint}
            onChange={(e) => setSellingPoint(e.target.value)}
            placeholder={meta.sellingPointMode === 'required' ? '如：安全无污染、持久稳固' : '请输入卖点（可选）'}
          />
        </section>
      ) : null}

      <section className="generate-control-section" style={{ gap: 0 }}>
        <FoldField label={tool === 'translate' || tool === 'upscale_hd' ? '补充要求' : '生成要求'} filled={Boolean(extra.trim())}>
          <textarea
            className="ec-textarea"
            style={{ minHeight: 56 }}
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            placeholder={meta.defaultExtraPlaceholder}
          />
        </FoldField>
        {meta.hasBrand ? (
          <FoldField label="品牌名" filled={Boolean(brandName.trim())}>
            <input
              className="ec-input"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="可输入品牌名"
            />
          </FoldField>
        ) : null}
      </section>

      <div className="ec-footer-dock">
        <div className="ec-seg-params">
          <Dropdown
            triggerClassName="ec-seg-cell"
            icon={PARAM_ICON_COUNT}
            triggerLabel={String(count)}
            hideChevron
            value={String(count)}
            ariaLabel="生成数量"
            options={Array.from({ length: 8 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} 张` }))}
            onChange={(v) => setCount(Number(v))}
          />
          {supportsRatio ? (
            <Dropdown
              triggerClassName="ec-seg-cell"
              icon={PARAM_ICON_RATIO}
              triggerLabel={ratio}
              hideChevron
              value={ratio}
              ariaLabel="比例"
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
              ariaLabel="清晰度"
              options={SIZES}
              onChange={setSize}
            />
          ) : null}
        </div>
        <SubmitBar
          label={`${meta.label} · 立即生成`}
          busy={running}
          disabled={!canRun}
          onRun={() => void run()}
        />
      </div>
    </>
  );
}
