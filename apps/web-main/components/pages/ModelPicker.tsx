'use client';

import * as React from 'react';

/**
 * 模型选择器：点一下触发框 → 弹出可选面板（搜索 + 筛选 + 价格/能力标签 + 选中勾）。
 * 仅用于生成页（图像/视频/音频）；电商模块保持原来的下拉，不跟随。
 */

export type ModelOption = {
  name: string;
  price: string;
  tags: string[];
  star?: boolean;
};

const DEFAULT_MODELS: ModelOption[] = [
  { name: 'Seedream 4.5', price: '0.5 飞行币', tags: ['参考图', '2k', '1 种比例'], star: true },
  { name: 'Seedream v4', price: '1 飞行币', tags: ['参考图'], star: true },
  { name: 'Grok Imagine', price: '1 飞行币', tags: ['参考图', '5 种比例'], star: true },
  { name: 'GPT-2', price: '0.8 飞行币', tags: ['参考图', '4k', '5 种比例'], star: true },
  { name: 'GPT-2.5', price: '0.8 飞行币', tags: ['参考图', '1k', '7 种比例'], star: true },
  { name: 'GPT-2.6', price: '1 飞行币', tags: ['参考图', '4k', '5 种比例'] },
  { name: 'Nano Banana-2', price: '0.8 飞行币', tags: ['参考图', '4k', '14 种比例'] },
  { name: 'Nano Banana Pro', price: '0.8 飞行币', tags: ['参考图', '1k', '10 种比例'] },
];

const FILTERS = ['全部服务商', '特性', '适用于', '默认'];

/**
 * 模型选择器：（历史组件，当前未接线）
 *
 * ⚠️ 生成页实际生效的是 GenerateControls.tsx 里的 makePicker()（原生 DOM 版：
 *    搜索 / 服务商 / 特性 / 类型 / 排序 / 键盘上下 / 焦点归还）。
 *    本文件 + replica-overrides.css 里的 .mp-overlay/.mp-dialog 那套样式目前没有任何引用，
 *    保留只作样式参考；要做新页面时优先复用 makePicker，别再起第三套。
 */
export function ModelPicker({
  initial = 'Grok Imagine',
  models = DEFAULT_MODELS,
}: {
  initial?: string;
  models?: ModelOption[];
}) {
  const [value, setValue] = React.useState(initial);
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const current = models.find((m) => m.name === value) ?? models[0];

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const list = models.filter((m) => !q.trim() || m.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <div className="mp-root">
        <button className="mp-trigger" type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          <span className="mp-trigger-icon" style={{ width: '22px', height: '22px', borderRadius: '5px', overflow: 'hidden', justifyContent: 'center' }}>
            <img alt="" loading="lazy" src="/logo.png" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </span>
          <span className="mp-trigger-label" title={current.name}>{current.name}</span>
          <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-down mp-trigger-chevron" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>

      {open ? (
        <div className="mp-overlay" role="presentation" onClick={() => setOpen(false)}>
          <div className="mp-dialog" role="dialog" aria-modal="true" aria-label="模型" onClick={(e) => e.stopPropagation()}>
            <div className="mp-head">
              <h3>模型</h3>
              <button type="button" className="mp-close" aria-label="关闭" onClick={() => setOpen(false)}>×</button>
            </div>
            <div className="mp-toolbar">
              {FILTERS.map((f) => (
                <button key={f} type="button" className="mp-filter">{f} <span aria-hidden="true">▾</span></button>
              ))}
              <div className="mp-search">
                <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3-3" /></svg>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索" />
              </div>
            </div>
            <div className="mp-list">
              {list.map((m) => {
                const active = m.name === value;
                return (
                  <button
                    key={m.name}
                    type="button"
                    className={`mp-row${active ? ' is-active' : ''}`}
                    onClick={() => { setValue(m.name); setOpen(false); }}
                  >
                    <span className="mp-row-icon">
                      <img alt="" loading="lazy" src="/logo.png" />
                    </span>
                    <span className="mp-row-name">
                      {m.name}
                      {m.star ? <em className="mp-star">★精选</em> : null}
                    </span>
                    <span className="mp-row-meta">
                      <span className="mp-price">{m.price}</span>
                      {m.tags.map((t) => <span key={t} className="mp-tag">{t}</span>)}
                    </span>
                    {active ? <span className="mp-check" aria-hidden="true">✓</span> : null}
                  </button>
                );
              })}
              {!list.length ? <div className="mp-empty">没有匹配的模型</div> : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
