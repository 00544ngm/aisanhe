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
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '14px 24px',
            borderRadius: 12,
            background: 'var(--bg-elevated)',
            border: '2px solid var(--text-primary)',
            color: 'var(--text-primary)',
            fontSize: 14,
            fontWeight: 600,
            lineHeight: 1.4,
            boxShadow: 'rgba(0, 0, 0, 0.28) 0px 18px 48px',
            animation: '0.28s cubic-bezier(0.16, 1, 0.3, 1) 0s 1 normal none running slideInDownFade',
            minWidth: 240,
            maxWidth: 520,
            textAlign: 'center',
            pointerEvents: 'auto',
            backdropFilter: 'blur(6px)',
          }}
        >
          <span style={{ flex: '1 1 0%' }}>{toast.text}</span>
        </div>
      ))}
    </div>
  );
}
