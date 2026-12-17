'use client';

import React from 'react';
import { askConfirm, notify } from '@/lib/dialog';
import { TiltRefDock } from '@/components/ui/TiltRefDock';
import type { ModelArgSpec, ModelOption } from './api';
import { Dropdown } from './Dropdown';

export function Section({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="generate-control-section">
      <div className="generate-section-row">
        <span className="generate-control-label">{title}</span>
        {extra}
      </div>
      {children}
    </section>
  );
}

export function ModelPicker({
  models,
  value,
  onChange,
  hint,
  requireRef = false,
  modelSpecs,
}: {
  models: ModelOption[];
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  /** 当前模块必须传参考图时，不支持参考图的纯文生模型置灰不可选 */
  requireRef?: boolean;
  modelSpecs?: Record<string, ModelArgSpec>;
}) {
  const options = models.map((m) => {
    const spec = modelSpecs?.[m.displayName] || modelSpecs?.[m.id];
    const noRef = spec?.supportsRef === false;
    const disabled = Boolean(requireRef && noRef);
    const price = spec?.priceCredits !== undefined ? `${spec.priceCredits}币` : '';
    const badge = disabled ? '不支持参考图' : noRef ? `仅文生${price ? ` · ${price}` : ''}` : price || undefined;
    return { value: m.displayName, label: m.displayName, disabled, badge };
  });
  return (
    <Section title="模型">
      <Dropdown triggerClassName="mp-trigger"
        value={value}
        ariaLabel="模型"
        placeholder={models.length === 0 ? '加载中…' : '选择模型'}
        options={options}
        onChange={onChange}
      />
      {hint ? <div className="ec-card-hint">{hint}</div> : null}
    </Section>
  );
}

export function PromptCard({
  value,
  onChange,
  placeholder,
  rows,
  showNegative,
  negative,
  onNegative,
  modelId,
  target = 'image',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  showNegative?: boolean;
  negative?: string;
  onNegative?: (v: string) => void;
  modelId?: string;
  target?: 'image' | 'video';
}) {
  const [busy, setBusy] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const improve = async () => {
    if (busy) return;
    const prompt = value.trim();
    if (!prompt) return notify('请先输入提示词');
    if (!modelId) return notify('请先选择模型');
    if (!await askConfirm('AI 扩写会消耗 2 积分，继续？')) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = { target, modelId, prompt };
      if (target === 'video') body.durationSec = 5;
      const res = await fetch('/api/generate/optimize-prompt', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      const improved = data?.result?.prompt;
      if (improved) {
        // 后端会把「负面词」作为单独一段追加；图片模块有独立的负向输入框，
        // 别把它塞进正文，否则正文和负向词都会被上游当成正向描述。
        const [main, ...neg] = String(improved).split(/\nnegative:\s*/i);
        onChange(main.trim());
        if (neg.length && onNegative) onNegative(neg.join(' ').trim());
      }
    } catch (e: any) {
      await notify(`AI 扩写失败：${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="提示词">
      <div className="generate-prompt-box">
        <textarea
          className="generate-prompt-textarea"
          style={rows ? { minHeight: rows * 24 } : undefined}
          value={value}
          placeholder={placeholder || '描述你想要的画面：主体、材质、构图、光线、风格'}
          onChange={(e) => onChange(e.target.value)}
        />
        <div className="generate-prompt-foot">
          <button
            type="button"
            className={`generate-ai-toggle${busy ? '' : ' is-live'}`}
            onClick={improve}
            disabled={busy || !value.trim()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
            </svg>
            <span>{busy ? '扩写中…' : 'AI 提示词'}</span>
          </button>
          <button type="button" className="generate-prompt-expand" aria-label="放大编辑" title="放大编辑" onClick={() => setExpanded(true)}>⤢</button>
          <span className="generate-prompt-count">{value.length}/5000</span>
        </div>
      </div>
      {showNegative ? (
        <>
          <label className="ec-label">禁止出现（负向提示词）</label>
          <textarea
            className="ec-textarea"
            style={{ minHeight: 64 }}
            value={negative}
            placeholder="例如：人脸、文字、水印、杂乱背景"
            onChange={(e) => onNegative?.(e.target.value)}
          />
        </>
      ) : null}
      {expanded ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="放大编辑提示词"
          onClick={() => setExpanded(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(8,8,10,.64)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(760px,92vw)',
              background: 'var(--bg-elevated, var(--bg-card))',
              border: '1px solid var(--border)',
              borderRadius: 14,
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              color: 'var(--text-primary)',
              boxShadow: '0 24px 64px rgba(0,0,0,.38)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 14.5 }}>放大编辑提示词</strong>
              <button
                type="button"
                aria-label="关闭"
                onClick={() => setExpanded(false)}
                style={{ width: 28, height: 28, borderRadius: 8, border: 0, background: 'transparent', color: 'var(--text-secondary)', fontSize: 18, lineHeight: 1, cursor: 'pointer' }}
              >
                ×
              </button>
            </div>
            <textarea
              autoFocus
              rows={12}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              style={{
                width: '100%',
                resize: 'vertical',
                fontSize: 14,
                lineHeight: 1.7,
                padding: 12,
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontFamily: 'inherit',
                outline: 'none',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, alignItems: 'center' }}>
              <span style={{ flex: 1, fontSize: 12, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{value.length} 字符</span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                style={{
                  height: 34,
                  padding: '0 16px',
                  borderRadius: 9,
                  border: '1px solid var(--text-primary)',
                  background: 'var(--text-primary)',
                  color: 'var(--bg-card)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                完成
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Section>
  );
}

export function ReferenceCard({
  images,
  onAdd,
  onRemove,
  onClear,
  max = 8,
  title = '参考图片',
  keepRefs,
  onToggleKeepRefs,
}: {
  images: string[];
  onAdd: (files: FileList | null) => void;
  onRemove: (index: number) => void;
  onClear?: () => void;
  max?: number;
  title?: string;
  keepRefs?: boolean;
  onToggleKeepRefs?: () => void;
  canAddSlot?: boolean;
  onAddSlot?: () => void;
}) {
  return (
    <Section
      title={title}
      extra={
        <span className="generate-reference-meta" style={{ gap: 6 }}>
          {onToggleKeepRefs ? (
            <button
              type="button"
              className="wp-keep-refs-pill"
              data-on={keepRefs ? '1' : '0'}
              onClick={onToggleKeepRefs}
              title="开启后，刷新页面或生成后保留已上传的参考图"
            >
              <i aria-hidden="true" />
              <span>刷新保留</span>
            </button>
          ) : null}
          {max > 1 ? <span className="generate-reference-multiselect-badge">可多选</span> : null}
          <span className="generate-reference-count">{images.length}/{max}</span>
        </span>
      }
    >
      <TiltRefDock
        images={images}
        max={max}
        onAdd={onAdd}
        onRemove={onRemove}
        onClear={onClear}
        enablePaste
      />
    </Section>
  );
}

const RATIOS = ['1:1', '3:4', '2:3', '4:3', '3:2', '9:16', '16:9', '21:9'];
/* 尺寸选项后面标出像素。1440×1440 是新增的电商主图常用档
 * （火山 Seedream 实测支持，size 回显精确；ArtCat 只认 1k/2k，会就近出 1254/2560）。 */
const SIZES = [
  { v: '1024x1024', short: '1K', label: '1:1 · 1K（1024×1024）' },
  { v: '1440x1440', short: '1.5K', label: '1:1 · 1.5K（1440×1440）' },
  { v: '2048x2048', short: '2K', label: '1:1 · 2K（2048×2048）' },
  { v: '1280x720', short: '16:9', label: '16:9（1280×720）' },
  { v: '720x1280', short: '9:16', label: '9:16（720×1280）' },
  { v: '1536x1024', short: '3:2', label: '3:2（1536×1024）' },
];
const QUALITIES = ['high', 'medium', 'low'];

export const PARAM_ICON_COUNT = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <rect width="13" height="13" x="8" y="8" rx="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </svg>
);

export const PARAM_ICON_RATIO = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <rect width="16" height="16" x="4" y="4" rx="2.5" />
  </svg>
);

export const PARAM_ICON_RES = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <rect width="20" height="14" x="2" y="3" rx="2" />
    <line x1="8" x2="16" y1="21" y2="21" />
    <line x1="12" x2="12" y1="17" y2="21" />
  </svg>
);

export function ParamsCard({
  ratio,
  onRatio,
  size,
  onSize,
  quality,
  onQuality,
  modelArgs,
  ratioOptions,
  count,
  onCount,
  maxCount = 10,
}: {
  ratio: string;
  onRatio: (v: string) => void;
  size: string;
  onSize: (v: string) => void;
  quality: string;
  onQuality: (v: string) => void;
  modelArgs?: string[];
  ratioOptions?: string[];
  count?: number;
  onCount?: (n: number) => void;
  maxCount?: number;
}) {
  const args = Array.isArray(modelArgs) && modelArgs.length ? modelArgs : null;
  const showRatio = !args || args.includes('aspect_ratio');
  const showSize = !args || args.includes('resolution') || args.includes('size');
  const showQuality = !args || args.includes('quality');

  const allowedRatios = React.useMemo(() => {
    const list = Array.isArray(ratioOptions) ? ratioOptions.filter((r) => RATIOS.includes(r)) : [];
    return list.length ? list : RATIOS;
  }, [ratioOptions]);

  if (!showRatio && !showSize && !showQuality && count === undefined) return null;

  const sizeShort = SIZES.find((s) => s.v === size)?.short || '1K';
  const qualityShort = quality === 'high' ? '高清' : quality === 'medium' ? '标准' : '快速';

  return (
    <div className="ec-seg-params">
      {count !== undefined && onCount ? (
        <Dropdown
          triggerClassName="ec-seg-cell"
          icon={PARAM_ICON_COUNT}
          triggerLabel={String(count)}
          hideChevron
          value={String(count)}
          ariaLabel="生成数量"
          options={Array.from({ length: maxCount }, (_, i) => ({ value: String(i + 1), label: `${i + 1} 张` }))}
          onChange={(v) => onCount(Number(v))}
        />
      ) : null}
      {showRatio ? (
        <Dropdown
          triggerClassName="ec-seg-cell"
          icon={PARAM_ICON_RATIO}
          triggerLabel={ratio}
          hideChevron
          value={ratio}
          ariaLabel="比例"
          options={allowedRatios.map((r) => ({ value: r, label: r }))}
          onChange={onRatio}
        />
      ) : null}
      {showSize ? (
        <Dropdown
          triggerClassName="ec-seg-cell"
          icon={PARAM_ICON_RES}
          triggerLabel={sizeShort}
          hideChevron
          value={size}
          ariaLabel="清晰度"
          options={SIZES.map((s) => ({ value: s.v, label: s.label }))}
          onChange={onSize}
        />
      ) : null}
      {showQuality ? (
        <Dropdown
          triggerClassName="ec-seg-cell"
          icon={PARAM_ICON_RES}
          triggerLabel={qualityShort}
          hideChevron
          value={quality}
          ariaLabel="质量"
          options={QUALITIES.map((q) => ({ value: q, label: q === 'high' ? '高清' : q === 'medium' ? '标准' : '快速' }))}
          onChange={onQuality}
        />
      ) : null}
    </div>
  );
}

export function SubmitBar({
  label,
  busy,
  disabled,
  onRun,
  extra,
}: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  onRun: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="generate-submit-row">
      <button type="button" className="generate-submit-button" disabled={busy || disabled} onClick={onRun}>
        {busy ? '生成中…' : label}
      </button>
      {extra}
    </div>
  );
}

export type ExtraFieldDef = {
  key: string;
  label: string;
  placeholder?: string;
  multiline?: boolean;
};

export function ExtraFields({
  fields,
  values,
  onChange,
}: {
  fields: ExtraFieldDef[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <Section title="模块信息">
      {fields.map((f) => (
        <div key={f.key} style={{ marginBottom: 10 }}>
          <label className="ec-label">{f.label}</label>
          {f.multiline ? (
            <textarea
              className="ec-textarea"
              rows={2}
              value={values[f.key] || ''}
              placeholder={f.placeholder}
              onChange={(e) => onChange(f.key, e.target.value)}
            />
          ) : (
            <input
              className="ec-input"
              value={values[f.key] || ''}
              placeholder={f.placeholder}
              onChange={(e) => onChange(f.key, e.target.value)}
            />
          )}
        </div>
      ))}
    </Section>
  );
}