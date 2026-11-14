'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * `/history` 的统计时间范围切换（**等价实现**）。
 *
 * 后端 `GET /api/user/stats` 一直支持 `?range=<天数>`（还有 `from` / `to` / `type`），
 * 但前端写死成 `?range=30`，用户看不到 7 天 / 90 天 / 全部。
 *
 * 这里点 pill 改 URL，服务端重新取数（`/history` 是 force-dynamic）。
 * `data-stats-range="0"` 表示全部：后端按 range 天数过滤，用 3650 天近似「全部」。
 */
export function HistoryStatsRange() {
  const router = useRouter();
  const search = useSearchParams();

  React.useEffect(() => {
    const onClick = (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-stats-range]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      const d = btn.getAttribute('data-stats-range') || '30';
      const params = new URLSearchParams(search?.toString() ?? '');
      if (d === '30') params.delete('range');
      else params.set('range', d);
      const qs = params.toString();
      router.push(`/history${qs ? `?${qs}` : ''}`);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router, search]);

  return null;
}
