'use client';

import * as React from 'react';

/**
 * 页面切换的加载缓冲：前 150ms 什么都不显示——响应快就直接进新页面，不闪骨架；
 * 超过 150ms 才淡入骨架，避免"每次切页都闪一下"。
 */
export function DelayedSkeleton({ rows = 6 }: { rows?: number }) {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    const t = window.setTimeout(() => setShow(true), 150);
    return () => window.clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="page-skeleton" aria-hidden="true">
      <div className="page-skeleton-row page-skeleton-row--title" />
      <div className="page-skeleton-grid">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="page-skeleton-cell" />
        ))}
      </div>
    </div>
  );
}
