'use client';

import * as React from 'react';

/**
 * 作品页（`/explore`）的本地搜索过滤。
 *
 * 分类 pill 已经是真链接（`/explore?pill=图片|视频|音频|精选`），由服务端
 * `/api/explore` 按真实字段过滤；这里只保留 `#explore-search` 的即时文字过滤，
 * 不再接管 pill —— 之前两套逻辑抢同一个工具栏，pill 点下去会把整页列表隐藏。
 */
export function ExploreFilters() {
  React.useEffect(() => {
    const scrollArea = document.querySelector<HTMLElement>('.explore-scroll-area');
    const search = document.querySelector<HTMLInputElement>('#explore-search');
    if (!scrollArea || !search) return;

    const wrapper = scrollArea.firstElementChild ?? scrollArea;
    const items = Array.from(wrapper.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );

    const apply = () => {
      const query = search.value.trim().toLowerCase();
      for (const item of items) {
        item.hidden = !!query && !(item.textContent ?? '').toLowerCase().includes(query);
      }
      const url = new URL(window.location.href);
      if (query) url.searchParams.set('q', query);
      else url.searchParams.delete('q');
      window.history.replaceState(null, '', url.toString());
    };

    search.addEventListener('input', apply);
    const initial = new URL(window.location.href).searchParams.get('q');
    if (initial) {
      search.value = initial;
      apply();
    }

    return () => search.removeEventListener('input', apply);
  }, []);

  return null;
}
