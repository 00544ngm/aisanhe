'use client';

import * as React from 'react';

type BuildMeta = {
  ok?: boolean;
  buildId?: string;
  updating?: boolean;
  message?: string;
};

/**
 * 全局站内升级守护：
 * 1) 发版重启 / 维护期间：自动展示全主题自适应的「SanHe AI 正在升级优化中」专属画面，
 *    每 3.5 秒探测恢复状态，服务就绪后自动刷新回原页面；
 * 2) 发版完成后：已打开的老页面顶部弹出极简骨架风小条，提示「系统已更新，点击刷新」。
 */
export function UpdateWatcher() {
  const initialBuildRef = React.useRef<string>('');
  const failCountRef = React.useRef(0);
  const [updating, setUpdating] = React.useState(false);
  const [updateMsg, setUpdateMsg] = React.useState('');
  const [elapsed, setElapsed] = React.useState(0);
  const [newVersionReady, setNewVersionReady] = React.useState(false);
  const [dismissedNew, setDismissedNew] = React.useState(false);
  const updatingStartedRef = React.useRef<number>(0);

  const probe = React.useCallback(async () => {
    if (typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 10000);
      const res = await fetch(`/api/build-meta?t=${Date.now()}`, {
        cache: 'no-store',
        signal: ctrl.signal,
      });
      window.clearTimeout(timer);
      if (!res.ok) {
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          throw new Error(`HTTP ${res.status}`);
        }
        // 404 等明确响应说明服务是活着的，如果此前误入升级画面应立刻退出，不能死卡
        failCountRef.current = 0;
        if (updatingStartedRef.current) {
          updatingStartedRef.current = 0;
          setUpdating(false);
        }
        return;
      }
      const data = (await res.json().catch(() => null)) as BuildMeta | null;
      if (!data?.ok) return;

      failCountRef.current = 0;

      if (data.updating) {
        if (!updatingStartedRef.current) updatingStartedRef.current = Date.now();
        setUpdateMsg(data.message || '系统正在升级优化中，通常在 1 分钟内完成');
        setUpdating(true);
        return;
      }

      // 之前在升级中 → 现在恢复了，自动刷新回到最新页面
      if (updatingStartedRef.current) {
        setUpdateMsg('升级完成，正在自动刷新…');
        window.setTimeout(() => window.location.reload(), 600);
        return;
      }

      if (data.buildId) {
        if (!initialBuildRef.current) {
          initialBuildRef.current = data.buildId;
        } else if (initialBuildRef.current !== data.buildId) {
          setNewVersionReady(true);
        }
      }
    } catch {
      failCountRef.current += 1;
      if (failCountRef.current >= 3) {
        if (!updatingStartedRef.current) updatingStartedRef.current = Date.now();
        setUpdateMsg('系统正在升级重启中，恢复后将自动为您刷新');
        setUpdating(true);
      }
    }
  }, []);

  // 正常态 45s 温和探测；升级态 3.5s 高频探测恢复
  React.useEffect(() => {
    void probe();
    const interval = window.setInterval(() => void probe(), updating ? 3500 : 45000);
    const onVis = () => {
      if (document.visibilityState === 'visible') void probe();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [probe, updating]);

  // 升级画面等待秒数
  React.useEffect(() => {
    if (!updating) {
      setElapsed(0);
      return;
    }
    const tick = () => {
      const start = updatingStartedRef.current || Date.now();
      setElapsed(Math.max(0, Math.round((Date.now() - start) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [updating]);

  if (updating) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="系统升级维护中"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: 'var(--bg-primary, #0a0a0a)',
          color: 'var(--text-primary, #f5f7fa)',
        }}
      >
        <style>{`
          @keyframes wpUpdPulse{0%,100%{transform:scale(1);opacity:.5}50%{transform:scale(1.08);opacity:1}}
          @keyframes wpUpdSlide{0%{transform:translateX(-110%)}100%{transform:translateX(310%)}}
        `}</style>
        <div
          style={{
            width: 'min(440px, 100%)',
            padding: '34px 28px 28px',
            borderRadius: 18,
            background: 'var(--bg-card, #141414)',
            border: '1px solid var(--border)',
            boxShadow: '0 24px 64px rgba(0,0,0,.32)',
            textAlign: 'center',
          }}
        >
          <div style={{ position: 'relative', width: 62, height: 62, margin: '0 auto 18px', display: 'grid', placeItems: 'center' }}>
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: -6,
                borderRadius: 18,
                border: '1.5px solid color-mix(in srgb, var(--accent-pink, #ff58ae) 45%, transparent)',
                animation: 'wpUpdPulse 2.2s ease-in-out infinite',
              }}
            />
            <div
              style={{
                width: 62,
                height: 62,
                borderRadius: 15,
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border)',
                display: 'grid',
                placeItems: 'center',
                overflow: 'hidden',
              }}
            >
              <img src="/logo.png" alt="SanHe AI" style={{ width: 38, height: 38, objectFit: 'contain' }} />
            </div>
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>SanHe AI 正在升级优化中</h2>
          <p style={{ margin: '0 0 20px', fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-secondary)' }}>
            {updateMsg || '系统正在升级优化中，通常在 1 分钟内完成。'}
            <br />
            恢复后页面会自动刷新，请稍候片刻。
          </p>
          <div style={{ position: 'relative', height: 4, borderRadius: 999, background: 'var(--bg-secondary)', overflow: 'hidden', marginBottom: 16 }}>
            <div
              style={{
                position: 'absolute',
                inset: '0 auto 0 0',
                width: '38%',
                borderRadius: 999,
                background: 'linear-gradient(90deg, transparent, var(--accent-pink, #ff58ae), transparent)',
                animation: 'wpUpdSlide 1.5s ease-in-out infinite',
              }}
            />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted, var(--text-secondary))', fontVariantNumeric: 'tabular-nums', marginBottom: 18 }}>
            自动检测恢复中 · 已等待 {elapsed}s
          </div>
          <button
            type="button"
            onClick={() => void probe()}
            style={{
              height: 34,
              padding: '0 16px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: 12.5,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            立即检查
          </button>
        </div>
      </div>
    );
  }

  if (newVersionReady && !dismissedNew) {
    return (
      <div
        role="status"
        style={{
          position: 'fixed',
          top: 14,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9990,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          padding: '7px 10px 7px 14px',
          borderRadius: 12,
          background: 'var(--bg-elevated, var(--bg-card))',
          border: '1px solid var(--border)',
          color: 'var(--text-primary)',
          boxShadow: '0 10px 30px rgba(0,0,0,.22)',
          fontSize: 12.5,
        }}
      >
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent-pink, #ff58ae)' }} aria-hidden="true" />
        <span>系统已更新至最新版本</span>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            height: 26,
            padding: '0 10px',
            borderRadius: 7,
            border: '1px solid var(--border)',
            background: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
            fontSize: 12,
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          刷新页面
        </button>
        <button
          type="button"
          aria-label="稍后刷新"
          onClick={() => setDismissedNew(true)}
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            border: 0,
            background: 'transparent',
            color: 'var(--text-secondary)',
            fontSize: 14,
            lineHeight: 1,
            cursor: 'pointer',
          }}
        >
          ×
        </button>
      </div>
    );
  }

  return null;
}
