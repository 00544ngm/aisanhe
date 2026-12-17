'use client';

import * as React from 'react';
import { Section, SubmitBar, ModelPicker } from './Panels';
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

const PARAM_ICON_COUNT = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <rect x="8" y="8" width="12" height="12" rx="2.5" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </svg>
);
const PARAM_ICON_RATIO = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="4" width="16" height="16" rx="2.5" />
  </svg>
);
const PARAM_ICON_RES = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8" />
    <path d="M12 16v4" />
  </svg>
);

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
}: {
  model: string;
  models: ModelOption[];
  modelSpecs?: Record<string, ModelArgSpec>;
  modelArgs?: string[];
  ratioOptions?: string[];
  onModel: (id: string) => void;
  notify: (msg: string) => void;
  onGenerated: (urls: string[], prompt: string) => void;
  onPending?: (info: { id: string; name: string }) => void;
  onPendingDone?: (id: string) => void;
}) {
  const [tool, setTool] = React.useState<SingleToolKey>('translate');
  const [refs, setRefs] = React.useState<string[]>([]);
  const [modelRefs, setModelRefs] = React.useState<string[]>([]);

  const refsKeep = useKeepRefs<string>('singleTools.refs', refs, setRefs, 6, { flagScope: 'singleTools' });
  useKeepRefs<string>('singleTools.modelRefs', modelRefs, setModelRefs, 2, {
    flagScope: 'singleTools',
    keep: refsKeep.keep,
  });

  const [productInfo, setProductInfo] = React.useState('');
  const [targetLang, setTargetLang] = React.useState(TRANSLATE_LANGUAGES[0].value);
  const [copyHeadline, setCopyHeadline] = React.useState('');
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
    setter: (v: string[]) => void,
  ) => {
    if (!files?.length) return;
    const picked = Array.from(files).slice(0, Math.max(0, max - current.length));
    if (!picked.length) return;
    const encoded = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    setter([...current, ...encoded].slice(0, max));
  };

  const run = async () => {
    if (running) return;
    if (!refs.length) return notify('请先上传商品图 / 原图');
    if (!model) return notify('请先选择模型');

    setRunning(true);
    const promptText = buildSingleToolPrompt({
      tool,
      productInfo,
      targetLang,
      copyHeadline,
      extra,
      hasModelRef: Boolean(meta.hasModelRef && modelRefs.length > 0),
    });
    const sendRefs = meta.hasModelRef && modelRefs.length ? [...refs, ...modelRefs] : refs;
    const pendingId = `single-${Date.now()}`;
    onPending?.({ id: pendingId, name: `${meta.label}` });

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
      onGenerated(urls, promptText);
      notify(`${meta.label}已完成（${urls.length} 张）`);
    } catch (e) {
      notify(`${meta.label}失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      onPendingDone?.(pendingId);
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
        <div className="ec-card-hint" style={{ marginTop: 6 }}>{meta.desc}</div>
      </Section>

      <ModelPicker
        models={models}
        value={model}
        onChange={onModel}
        requireRef
        modelSpecs={modelSpecs}
      />

      <Section
        title={tool === 'translate' || tool === 'upscale_hd' ? '待处理原图' : '商品参考图'}
        extra={
          <span className="generate-reference-meta" style={{ gap: 6 }}>
            <KeepRefsPill keep={refsKeep.keep} onToggle={refsKeep.toggle} />
            <span className="generate-reference-multiselect-badge">可多选</span>
            <span className="generate-reference-count">{refs.length}/6</span>
          </span>
        }
      >
        <TiltRefDock
          images={refs}
          max={6}
          enablePaste
          altPrefix="商品图"
          onAdd={(f) => void addFiles(f, refs, 6, setRefs)}
          onRemove={(i) => setRefs((prev) => prev.filter((_, k) => k !== i))}
          onClear={() => setRefs([])}
        />
      </Section>

      {meta.hasModelRef ? (
        <Section
          title="模特参考图（可选）"
          extra={
            <span className="generate-reference-meta" style={{ gap: 6 }}>
              <span className="generate-reference-count">{modelRefs.length}/2</span>
            </span>
          }
        >
          <div className="ec-card-hint" style={{ marginTop: 0, marginBottom: 6 }}>
            不传则由 AI 自动匹配契合商品的模特
          </div>
          <TiltRefDock
            images={modelRefs}
            max={2}
            altPrefix="模特图"
            onAdd={(f) => void addFiles(f, modelRefs, 2, setModelRefs)}
            onRemove={(i) => setModelRefs((prev) => prev.filter((_, k) => k !== i))}
            onClear={() => setModelRefs([])}
          />
        </Section>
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
        <Section title="商品信息（可选）">
          <textarea
            className="ec-textarea"
            rows={2}
            value={productInfo}
            onChange={(e) => setProductInfo(e.target.value)}
            placeholder="商品名称、大致尺寸（cm）及用途，填写后比例更精准"
          />
        </Section>
      ) : null}

      {meta.hasCopy ? (
        <Section title="卖点文案（可选）">
          <input
            className="ec-input"
            value={copyHeadline}
            onChange={(e) => setCopyHeadline(e.target.value)}
            placeholder="例如：主标题「手工陶艺」｜副标题「釉面细腻 · 匠心之作」"
          />
        </Section>
      ) : null}

      <Section title="画面 / 风格要求（可选）">
        <textarea
          className="ec-textarea"
          rows={3}
          value={extra}
          onChange={(e) => setExtra(e.target.value)}
          placeholder={meta.defaultExtraPlaceholder}
        />
      </Section>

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
          disabled={!refs.length}
          onRun={() => void run()}
        />
      </div>
    </>
  );
}
