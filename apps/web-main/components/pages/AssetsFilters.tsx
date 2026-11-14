'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/assets` 工具栏（**等价实现**）。
 *
 * 页面上这些都**完全没有行为**：
 *   - 5 个类型筛选（全部 / 视频 / 图片 / 音频 / 文本）
 *   - 搜索框（`value=""` 写死，连输入都不进去）
 *   - 网格 / 列表视图切换
 *   - 「新建创作」按钮
 *
 * 因为 `AssetsGrid` 是服务端渲染的静态快照，这里直接在 DOM 层过滤：
 * 给卡片加 `data-asset-kind` / `data-asset-title` / `data-asset-model`，
 * 切换时用 `display` 控制可见性，并同步「N 项」计数与 `aria-pressed`。
 *
 * 线上是否真的是纯前端过滤没抓到，但对同一批数据（当前页 120 条）
 * 纯前端过滤与重新请求后端的结果一致，且响应更快。
 */
type Filter = 'all' | 'video' | 'image' | 'audio' | 'text';

const KIND_MATCH: Record<Exclude<Filter, 'all'>, RegExp> = {
  video: /video|视频/i,
  image: /image|图片|照片/i,
  audio: /audio|音频/i,
  text: /text|文本/i,
};

export function AssetsFilters() {
  const router = useRouter();
  const [filter, setFilter] = React.useState<Filter>('all');
  const [query, setQuery] = React.useState('');
  const [view, setView] = React.useState<'grid' | 'list'>('grid');

  const cards = React.useCallback(
    () => Array.from(document.querySelectorAll<HTMLElement>('[data-asset-card]')),
    [],
  );

  const apply = React.useCallback(() => {
    const q = query.trim().toLowerCase();
    let shown = 0;
    for (const el of cards()) {
      const kind = el.getAttribute('data-asset-kind') || '';
      const title = (el.getAttribute('data-asset-title') || '').toLowerCase();
      const model = (el.getAttribute('data-asset-model') || '').toLowerCase();

      const kindOk = filter === 'all' || KIND_MATCH[filter].test(kind);
      const qOk = !q || title.includes(q) || model.includes(q);
      const ok = kindOk && qOk;

      el.style.display = ok ? '' : 'none';
      if (ok) shown += 1;
    }

    // 同步计数
    const countEl = document.querySelector<HTMLElement>('.assets-work-count');
    if (countEl) countEl.textContent = `${shown} 项`;

    // 空态提示
    let empty = document.getElementById('assets-filter-empty');
    const host = document.querySelector<HTMLElement>('[data-asset-grid], .assets-card-grid');
    if (shown === 0 && host) {
      if (!empty) {
        empty = document.createElement('div');
        empty.id = 'assets-filter-empty';
        empty.style.cssText = 'grid-column:1/-1;padding:48px 0;text-align:center;font-size:13px;color:var(--text-muted,#9aa6b2)';
        empty.textContent = filter === 'all' && !q ? '还没有素材。' : '没有符合条件的素材。';
        host.appendChild(empty);
      }
      empty.style.display = '';
    } else if (empty) {
      empty.style.display = 'none';
    }
  }, [filter, query]);

  const syncButtons = React.useCallback(() => {
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-asset-filter]'))) {
      const on = b.getAttribute('data-asset-filter') === filter;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-asset-view]'))) {
      const on = b.getAttribute('data-asset-view') === view;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const host = document.querySelector<HTMLElement>('.assets-card-grid, .AssetsGallery_grid__4IXRQ');
    if (host) {
      host.dataset.viewMode = view;
      if (view === 'list') {
        host.style.gridTemplateColumns = '1fr';
      } else {
        host.style.gridTemplateColumns = '';
      }
    }
  }, [filter, view]);

  React.useEffect(() => {
    apply();
    syncButtons();
  }, [apply, syncButtons]);

  // 服务端刷新（收藏/删除后）重新应用一次过滤
  React.useEffect(() => {
    const obs = new MutationObserver(() => {
      if (document.querySelector('[data-asset-card]')) apply();
    });
    const host = document.querySelector('.assets-card-grid');
    if (host) obs.observe(host, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [apply]);

  React.useEffect(() => {
    const onClick = (e: Event) => {
      const t = e.target as HTMLElement;
      const f = t.closest('[data-asset-filter]') as HTMLElement | null;
      if (f) {
        e.preventDefault();
        setFilter((f.getAttribute('data-asset-filter') || 'all') as Filter);
        return;
      }
      const v = t.closest('[data-asset-view]') as HTMLElement | null;
      if (v) {
        e.preventDefault();
        setView((v.getAttribute('data-asset-view') || 'grid') as 'grid' | 'list');
        return;
      }
      const n = t.closest('[data-asset-new]') as HTMLElement | null;
      if (n) {
        e.preventDefault();
        router.push('/generate');
      }
    };
    const onInput = (e: Event) => {
      const el = e.target as HTMLInputElement;
      if (el.matches?.('[data-asset-search]')) setQuery(el.value);
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('input', onInput, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('input', onInput, true);
    };
  }, [router]);

  return null;
}
