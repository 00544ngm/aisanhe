'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

type PortalSelectProps<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  style?: CSSProperties;
  className?: string;
  disabled?: boolean;
};

const menuStyle: CSSProperties = {
  position: 'fixed',
  zIndex: 2147483647,
  minWidth: 160,
  maxHeight: 280,
  overflowY: 'auto',
  borderRadius: 8,
  border: '1px solid var(--line)',
  background: 'var(--bg-2)',
  boxShadow: '0 8px 40px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.06)',
  padding: 4,
};

const itemStyle: CSSProperties = {
  padding: '7px 12px',
  borderRadius: 6,
  cursor: 'pointer',
  fontSize: 13,
  color: 'var(--text-hi)',
  transition: 'background 0.1s',
};

export function PortalSelect<T extends string>({
  value,
  onChange,
  options,
  style,
  className,
  disabled,
}: PortalSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedLabel = options.find((o) => o.value === value)?.label || value;

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      // Close when clicking outside both trigger and menu
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }
    // Use mousedown so it fires before any click that could re-open
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  useEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menu = menuRef.current;
    if (!menu) return;

    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const menuHeight = Math.min(280, options.length * 36 + 8);

    if (spaceBelow >= menuHeight || spaceBelow > spaceAbove) {
      menu.style.top = `${rect.bottom + 4}px`;
      menu.style.left = `${rect.left}px`;
      menu.style.width = `${rect.width}px`;
      menu.style.maxHeight = `${spaceBelow - 4}px`;
    } else {
      // Open upward
      menu.style.bottom = `${window.innerHeight - rect.top + 4}px`;
      menu.style.left = `${rect.left}px`;
      menu.style.width = `${rect.width}px`;
      menu.style.maxHeight = `${spaceAbove - 4}px`;
      menu.style.top = 'auto';
    }
  }, [open, options.length]);

  return (
    <div ref={triggerRef} style={{ position: 'relative', ...style }} className={className}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!disabled) setOpen((v) => !v);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{
          padding: '8px 12px',
          borderRadius: 6,
          border: open ? '1px solid var(--accent)' : '1px solid var(--line)',
          background: 'color-mix(in srgb, var(--bg-0) 76%, var(--clear))',
          color: 'var(--text-hi)',
          fontSize: 13,
          cursor: disabled ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          opacity: disabled ? 0.5 : 1,
          outline: 'none',
          ...(open ? { boxShadow: 'var(--focus-ring)' } : {}),
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedLabel}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{
          flexShrink: 0,
          transition: 'transform 0.15s',
          transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
        }}>
          <path d="M3 5L6 8L9 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </div>

      {open && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          style={menuStyle}
        >
          {options.map((opt, idx) => (
            <div
              key={opt.value + '__' + idx}
              role="option"
              aria-selected={opt.value === value}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              style={{
                ...itemStyle,
                background: opt.value === value
                  ? 'var(--accent-soft)'
                  : 'transparent',
                color: opt.value === value
                  ? 'var(--accent-hi)'
                  : 'var(--text-hi)',
                fontWeight: opt.value === value ? 700 : 400,
              }}
              onMouseEnter={(e) => {
                if (opt.value !== value) (e.target as HTMLElement).style.background = 'var(--bg-1)';
              }}
              onMouseLeave={(e) => {
                if (opt.value !== value) (e.target as HTMLElement).style.background = 'transparent';
              }}
            >
              {opt.label}
            </div>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}
