'use client';

import * as React from 'react';

/**
 * 首页 → 登录页 的过渡：先铺满屏播 SANHE 点亮动画，播完淡出露出登录表单。
 * 动画文件是 public/intro/sanhe-lighting.html（只跑点亮段，不显示演示页）。
 */
export function LoginIntroGate({
  durationMs = 5200,
  fadeMs = 600,
}: {
  durationMs?: number;
  fadeMs?: number;
}) {
  const [phase, setPhase] = React.useState<'playing' | 'fading' | 'done'>('playing');

  React.useEffect(() => {
    const t1 = window.setTimeout(() => setPhase('fading'), durationMs);
    const t2 = window.setTimeout(() => setPhase('done'), durationMs + fadeMs);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [durationMs, fadeMs]);

  if (phase === 'done') return null;

  return (
    <div
      className={`login-intro${phase === 'fading' ? ' is-out' : ''}`}
      style={{ transitionDuration: `${fadeMs}ms` }}
      aria-hidden="true"
    >
      <iframe src="/intro/sanhe-lighting.html" title="SANHE AI" tabIndex={-1} />
    </div>
  );
}
