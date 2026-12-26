'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

export type AdminSelectOption = { value: string; label: string };

type Props = {
  options: AdminSelectOption[];
  /** 受控值；不传则内部自己维护（配合 defaultValue） */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** 给隐藏 input 用，便于既有脚本按 id 读值 */
  id?: string;
  /** 选中后自动触发点击某个元素（例如筛选应用按钮） */
  autoClickSelector?: string;
  ariaLabel?: string;
  minWidth?: number;
  style?: React.CSSProperties;
};

const ACTIVE_BG = 'color-mix(in srgb, var(--accent-pink) 12%, var(--bg-elevated))';

const BTN: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
  minHeight: 34,
  padding: '0 12px',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--bg-secondary)',
  color: 'var(--text-primary)',
  fontSize: 13,
  cursor: 'pointer',
  textAlign: 'left',
};

/**
 * 管理台下拉：原生 <select> 的弹层由系统绘制（蓝底白字、与站点主题完全无关），
 * 这里换成自绘面板，跟随站点主题变量与粉色选中态。
 */
export function AdminSelect({
  options,
  value,
  defaultValue,
  onChange,
  id,
  autoClickSelector,
  ariaLabel,
  minWidth = 160,
  style,
}: Props) {
  const [inner, setInner] = React.useState(value ?? defaultValue ?? options[0]?.value ?? '');
  const current = value !== undefined ? value : inner;
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ left: number; top: number; width: number; maxH: number; placement: 'above' | 'below' } | null>(null);
  const hiddenRef = React.useRef<HTMLInputElement>(null);
  const btnRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (value !== undefined) setInner(value);
  }, [value]);

  const place = React.useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 14;
    const above = r.top - 14;
    const preferBelow = below >= 200 || below >= above;
    const placement = preferBelow ? 'below' : 'above';
    const maxH = Math.max(140, Math.min(320, preferBelow ? below : above));
    setPos({
      left: Math.max(12, Math.min(r.left, window.innerWidth - Math.max(r.width, minWidth) - 12)),
      top: preferBelow ? r.bottom + 6 : r.top - 6,
      width: Math.max(r.width, minWidth),
      maxH,
      placement,
    });
  }, [minWidth]);

  React.useEffect(() => {
    if (!open) return;
    place();
    const onDown = (event: MouseEvent) => {
      const t = event.target as Node;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onMove = (event: Event) => {
      // 面板自身的滚动不应关掉面板
      if (event.target instanceof Node && panelRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, place]);

  const currentLabel = options.find((o) => o.value === current)?.label ?? options[0]?.label ?? '';

  const pick = (next: string) => {
    if (value === undefined) setInner(next);
    if (hiddenRef.current) hiddenRef.current.value = next;
    onChange?.(next);
    setOpen(false);
    if (autoClickSelector) {
      const target = document.querySelector<HTMLElement>(autoClickSelector);
      if (target) target.click();
    }
  };

  return (
    <>
      {id ? <input ref={hiddenRef} type="hidden" id={id} value={current} readOnly /> : null}
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="admin-select"
        onClick={() => setOpen((v) => !v)}
        style={{ ...BTN, minWidth, ...style }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentLabel}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: '0 0 auto', opacity: 0.5 }}>
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && pos && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              role="listbox"
              aria-label={ariaLabel}
              className="admin-select-panel"
              style={{
                position: 'fixed',
                left: pos.left,
                top: pos.top,
                transform: pos.placement === 'above' ? 'translateY(-100%)' : undefined,
                width: pos.width,
                maxHeight: pos.maxH,
                overflowY: 'auto',
                padding: 6,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-elevated)',
                boxShadow: 'var(--shadow-md)',
                zIndex: 6000,
              }}
            >
              {options.map((option) => {
                const active = option.value === current;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => pick(option.value)}
                    onMouseEnter={(event) => {
                      if (!active) event.currentTarget.style.background = 'var(--bg-card-hover)';
                    }}
                    onMouseLeave={(event) => {
                      event.currentTarget.style.background = active ? ACTIVE_BG : 'transparent';
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      width: '100%',
                      height: 34,
                      padding: '0 10px',
                      border: 0,
                      borderRadius: 8,
                      background: active ? ACTIVE_BG : 'transparent',
                      color: active ? 'var(--accent-pink)' : 'var(--text-primary)',
                      fontSize: 13,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{option.label}</span>
                    {active ? <span style={{ fontSize: 12 }}>✓</span> : null}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
