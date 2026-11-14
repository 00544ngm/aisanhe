'use client';

import * as React from 'react';

/**
 * `/explore` 的点赞接线。
 *
 * 卡片由 ExploreContent 用真实社区流（`/api/explore`）服务端渲染，
 * 每张卡片底部的心形按钮带 `data-like-id` / `aria-pressed`。
 * 点击后调 `POST /api/explore/:id/like`（幂等切换），并用后端返回的
 * `{liked, likeCount}` 就地更新按钮，不整页刷新（保持瀑布流滚动位置）。
 */
export function ExploreLikes() {
  React.useEffect(() => {
    const busy = new WeakSet<HTMLElement>();

    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-like-id]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const id = btn.getAttribute('data-like-id');
      if (!id || busy.has(btn)) return;
      busy.add(btn);
      try {
        const res = await fetch(`/api/explore/${id}/like`, { method: 'POST' });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        btn.setAttribute('aria-pressed', String(!!data.liked));
        btn.style.color = data.liked ? 'var(--accent-pink, #ff58ae)' : '';
        const svg = btn.querySelector('svg');
        if (svg) svg.setAttribute('fill', data.liked ? 'currentColor' : 'none');
        // 数字是按钮里的文本节点
        const textNode = Array.from(btn.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim());
        if (textNode) textNode.textContent = ` ${data.likeCount}`;
      } catch (err: any) {
      } finally {
        busy.delete(btn);
      }
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return null;
}
