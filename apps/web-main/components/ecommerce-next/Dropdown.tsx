'use client';

import React from 'react';
import { createPortal } from 'react-dom';

export type DropdownOption = { value: string; label: string; disabled?: boolean; badge?: string };

/** 与站点一致的下拉：自绘面板，不用系统 select 的原生弹层 */
export function Dropdown({
  value,
  options,
  onChange,
  placeholder = '请选择',
  ariaLabel,
  triggerClassName,
  icon,
  triggerLabel,
  hideChevron = false,
}: {
  value: string;
  options: DropdownOption[];
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  triggerClassName?: string;
  icon?: React.ReactNode;
  triggerLabel?: string;
  hideChevron?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ left: number; top?: number; bottom?: number; width: number; maxH: number } | null>(null);
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const menuRef = React.useRef<HTMLUListElement | null>(null);

  // 面板挂到 body：左栏是滚动容器，绝对定位会被裁掉/挡在卡片下面
  const place = React.useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    // 下方能放下 4 项（约 170px）就优先向下；实在不够才向上弹
    const preferBelow = below >= 170 || below >= above;
    const space = Math.max(80, preferBelow ? below : above);
    const maxH = Math.min(320, space);
    // 往上弹时用 bottom 贴住触发器：若按「top = 触发器顶 - 面板最大高度」算，
    // 选项少的时候面板实际高度远小于 maxH，中间会空出一大块，看起来像飘到了
    // 别的输入框上（实测 4 个尺寸选项时面板悬在「负向提示词」上面）。
    const menuWidth = Math.max(r.width, 118);
    setPos({
      left: Math.max(10, Math.min(r.left, window.innerWidth - menuWidth - 10)),
      top: preferBelow ? Math.min(r.bottom + 6, window.innerHeight - 40) : undefined,
      bottom: preferBelow ? undefined : Math.max(10, window.innerHeight - r.top + 6),
      width: menuWidth,
      maxH,
    });
  }, []);

  React.useEffect(() => {
    if (!open) return;
    place();
    const onDown = (event: MouseEvent) => {
      const t = event.target as Node;
      if (boxRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onMove = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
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

  const current = options.find((o) => o.value === value);

  return (
    <div className="ec-dd" ref={boxRef}>
      <button
        type="button"
        className={triggerClassName ? `ec-dd-trigger ${triggerClassName}` : 'ec-dd-trigger'}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        {icon ? <span className="ec-dd-icon" aria-hidden="true">{icon}</span> : null}
        <span className={current ? undefined : 'ec-dd-placeholder'}>{triggerLabel ?? current?.label ?? placeholder}</span>
        {!hideChevron ? (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        ) : null}
      </button>
      {open && pos && typeof document !== 'undefined'
        ? createPortal(
            <ul
              ref={menuRef}
              className="ec-dd-menu"
              role="listbox"
              aria-label={ariaLabel}
              style={{
                position: 'fixed',
                left: pos.left,
                top: pos.top ?? 'auto',
                bottom: pos.bottom ?? 'auto',
                width: pos.width,
                right: 'auto',
                maxHeight: pos.maxH,
                zIndex: 5000,
              }}
            >
              {options.map((opt) => (
                <li key={opt.value} role="option" aria-selected={opt.value === value} aria-disabled={opt.disabled || undefined}>
                  <button
                    type="button"
                    className="ec-dd-item"
                    data-active={opt.value === value}
                    disabled={opt.disabled}
                    style={opt.disabled ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange(opt.value);
                      setOpen(false);
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt.label}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      {opt.badge ? <span style={{ fontSize: 11, color: '#8a8f99' }}>{opt.badge}</span> : null}
                      {opt.value === value ? <span className="ec-dd-check">✓</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}
