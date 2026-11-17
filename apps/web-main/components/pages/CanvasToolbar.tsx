'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

/**
 * `/canvas` 顶部「布局 / 滤镜」两个按钮的**真实行为**（等价实现）
 *
 * 线上抓到的面板内容：
 *   布局 → `尺寸 / 字段 / 状态 / 标签`（控制卡片上显示哪些字段）
 *   滤镜 → `状态：待审核 / 进行中 / 已批准 / 已拒绝`
 *          `日期范围：自定义 / 过去 7 天 / 过去 30 天 / 过去 3 个月 / 过去 6 个月`
 *
 * 复刻版这两个按钮原来是**死按钮**（`.spaces_toolBtn__T5dL_`，点了没有任何反应）。
 *
 * 实现方式与项目里其它交互层一致：**不改静态快照**，在 client 侧接管这两个按钮的
 * 点击事件，然后在它们下方 portal 一个面板出来。
 */

const STATUS = ['待审核', '进行中', '已批准', '已拒绝'] as const;
const RANGES: Array<[string, number]> = [
  ['过去 7 天', 7],
  ['过去 30 天', 30],
  ['过去 3 个月', 90],
  ['过去 6 个月', 180],
];
const LAYOUT_FIELDS: Array<[string, string]> = [
  ['size', '尺寸'],
  ['field', '字段'],
  ['status', '状态'],
  ['tags', '标签'],
];

const chip = (on: boolean): React.CSSProperties => ({
  padding: '5px 12px',
  borderRadius: 8,
  fontSize: 12.5,
  cursor: 'pointer',
  border: `1px solid ${on ? 'var(--accent-pink, #e2408a)' : 'var(--border-subtle, #2a3340)'}`,
  background: on ? 'rgba(226,64,138,.14)' : 'transparent',
  color: on ? 'var(--accent-pink, #e2408a)' : 'inherit',
  fontWeight: on ? 600 : 400,
});

const panelStyle: React.CSSProperties = {
  position: 'fixed',
  zIndex: 3000,
  /* 原来只有 minWidth: 250，没有上限 —— 「状态」那排四个按钮横着撑开会把面板
     顶出视口右侧（「已批准」被切掉）。给个明确宽度 + 视口上限，内容在里面换行。 */
  width: 300,
  maxWidth: 'calc(100vw - 16px)',
  boxSizing: 'border-box',
  padding: 12,
  borderRadius: 12,
  border: '1px solid var(--border-subtle, #2a3340)',
  background: 'var(--bg-elevated, #1b222c)',
  boxShadow: '0 16px 40px rgba(0,0,0,.45)',
  display: 'grid',
  gap: 10,
};

export function CanvasToolbar() {
  const [open, setOpen] = React.useState<'layout' | 'filter' | null>(null);
  const [anchor, setAnchor] = React.useState<DOMRect | null>(null);
  const [fields, setFields] = React.useState<Record<string, boolean>>({ size: false, field: true, status: true, tags: true });
  const [status, setStatus] = React.useState<string | null>(null);
  const [range, setRange] = React.useState<number | null>(null);
  const [count, setCount] = React.useState<{ shown: number; total: number } | null>(null);

  /* ---------------- 接管两个按钮 ---------------- */
  React.useEffect(() => {
    const btns = [...document.querySelectorAll<HTMLButtonElement>('button.spaces_toolBtn__T5dL_, button[class*="spaces_toolBtn"]')];
    const cleanup: Array<() => void> = [];

    for (const b of btns) {
      const label = (b.textContent || '').trim();
      const kind = label === '布局' ? 'layout' : label === '滤镜' ? 'filter' : null;
      if (!kind) continue;
      b.dataset.canvasTool = kind;
      const onClick = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        setAnchor(b.getBoundingClientRect());
        setOpen((v) => (v === kind ? null : kind));
        b.setAttribute('aria-expanded', String(open !== kind));
      };
      b.addEventListener('click', onClick, true);
      b.style.cursor = 'pointer';
      cleanup.push(() => b.removeEventListener('click', onClick, true));
    }
    return () => cleanup.forEach((f) => f());
  }, [open]);

  /* ---------------- 布局：字段显隐 ---------------- */
  React.useEffect(() => {
    for (const [k, on] of Object.entries(fields)) {
      document.querySelectorAll<HTMLElement>(`[data-space-card-field="${k}"]`).forEach((e) => {
        e.style.display = on ? '' : 'none';
      });
    }
  }, [fields]);

  /* ---------------- 滤镜：状态 + 日期 ---------------- */
  React.useEffect(() => {
    const cards = [...document.querySelectorAll<HTMLElement>('[data-space-open]')];
    const now = Date.now();
    let shown = 0;
    for (const c of cards) {
      let ok = true;
      if (status) ok = ok && (c.dataset.spaceStatus || '') === status;
      if (ok && range != null) {
        const u = c.dataset.spaceUpdated;
        const t = u ? new Date(u).getTime() : NaN;
        ok = Number.isFinite(t) ? now - t <= range * 86400_000 : false;
      }
      c.style.display = ok ? '' : 'none';
      if (ok) shown += 1;
    }
    setCount({ shown, total: cards.length });
  }, [status, range]);

  /* ---------------- 外部点击 / Esc 关闭 ---------------- */
  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e: Event) => {
      const t = e.target as HTMLElement;
      if (!t.closest('[data-canvas-tool-panel]')) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
    };
    document.addEventListener('click', onDoc, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onDoc, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open || !anchor || typeof document === 'undefined') return null;

  /* 定位要同时守住左右两边。原来只做了 Math.max(8, anchor.left)，
     按钮在窗口右侧时面板会整个溢出屏幕（用户截图就是这样）。
     现在按面板实际宽度把 left 夹在 [8, 视口宽 - 面板宽 - 8] 之间。 */
  const PANEL_W = Math.min(300, (typeof window !== 'undefined' ? window.innerWidth : 1024) - 16);
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const top = anchor.bottom + 8;
  const left = Math.min(Math.max(8, anchor.left), Math.max(8, vw - PANEL_W - 8));

  return createPortal(
    <div data-canvas-tool-panel={open} role="dialog" aria-label={open === 'layout' ? '布局' : '滤镜'} style={{ ...panelStyle, top, left }}>
      {open === 'layout' ? (
        <>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary, #9aa6b2)' }}>卡片显示字段</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {LAYOUT_FIELDS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                data-layout-field={k}
                aria-pressed={!!fields[k]}
                onClick={() => setFields((f) => ({ ...f, [k]: !f[k] }))}
                style={chip(!!fields[k])}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted, #9aa6b2)' }}>控制空间卡片上显示哪些信息（可多选）。</div>
        </>
      ) : (
        <>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary, #9aa6b2)' }}>状态</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {STATUS.map((s) => (
              <button
                key={s}
                type="button"
                data-filter-status={s}
                aria-pressed={status === s}
                onClick={() => setStatus((v) => (v === s ? null : s))}
                style={chip(status === s)}
              >
                {s}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary, #9aa6b2)' }}>日期范围</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {RANGES.map(([label, days]) => (
              <button
                key={days}
                type="button"
                data-filter-range={days}
                aria-pressed={range === days}
                onClick={() => setRange((v) => (v === days ? null : days))}
                style={chip(range === days)}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text-muted, #9aa6b2)' }}>
            <span data-filter-count="1">{count ? `显示 ${count.shown} / ${count.total} 个空间` : '—'}</span>
            <span style={{ flex: 1 }} />
            <button
              type="button"
              data-filter-reset="1"
              onClick={() => {
                setStatus(null);
                setRange(null);
              }}
              style={{ ...chip(false), padding: '3px 10px', fontSize: 11.5 }}
            >
              重置
            </button>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
