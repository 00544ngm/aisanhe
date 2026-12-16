'use client';

import * as React from 'react';

/**
 * Top-centre status toasts.
 *
 * The markup, geometry and animation are the ones the live app renders for its
 * `role="status"` notices (`recon/captures/d_settings_2fa.html`), and the
 * `slideInDownFade` keyframes already ship in the site stylesheet.
 */
type Toast = { id: number; text: string };

const HOST_ID = 'wangpai-toast-host';

let seq = 0;
const listeners = new Set<(t: Toast) => void>();

/** Show the app's standard status toast (same call shape the live app uses). */
export function showToast(text: string) {
  const toast = { id: ++seq, text };
  listeners.forEach((fn) => fn(toast));
}

export function ToastHost() {
  const [items, setItems] = React.useState<Toast[]>([]);

  React.useEffect(() => {
    const onToast = (toast: Toast) => {
      setItems((prev) => [...prev, toast]);
      window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== toast.id)), 3200);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  return (
    <div
      id={HOST_ID}
      style={{
        position: 'fixed',
        top: 28,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
        pointerEvents: 'none',
        width: 'max-content',
        maxWidth: 'calc(100vw - 32px)',
      }}
    >
      {items.map((toast) => (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 18px',
            borderRadius: 12,
            background: 'color-mix(in srgb, var(--accent-pink, #ff58ae) 10%, var(--bg-elevated, var(--bg-card)))',
            border: '1px solid color-mix(in srgb, var(--accent-pink, #ff58ae) 44%, var(--border))',
            color: 'var(--text-primary)',
            fontSize: 13,
            fontWeight: 500,
            lineHeight: 1.4,
            boxShadow:
              '0 10px 30px rgba(0, 0, 0, 0.34), 0 0 0 1px color-mix(in srgb, var(--accent-pink, #ff58ae) 14%, transparent), 0 2px 14px color-mix(in srgb, var(--accent-pink, #ff58ae) 18%, transparent)',
            animation: '0.28s cubic-bezier(0.16, 1, 0.3, 1) 0s 1 normal none running slideInDownFade',
            minWidth: 160,
            maxWidth: 520,
            textAlign: 'left',
            pointerEvents: 'auto',
            backdropFilter: 'blur(12px)',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              flexShrink: 0,
              background: 'var(--accent-pink, #ff58ae)',
              boxShadow: '0 0 8px color-mix(in srgb, var(--accent-pink, #ff58ae) 65%, transparent)',
            }}
          />
          <span style={{ flex: '1 1 0%' }}>{toast.text}</span>
        </div>
      ))}
    </div>
  );
}
