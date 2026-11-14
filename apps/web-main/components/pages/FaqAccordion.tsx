'use client';

import * as React from 'react';

/**
 * 落地页 `/console` 的 FAQ 手风琴（**等价实现**）。
 *
 * 页面上 6 个问答按钮都带 `aria-expanded`，内容区用 `grid-rows-[1fr]` /
 * `grid-rows-[0fr]` 控制展开，但**点击没有任何反应**。
 * 图标也是两套 path：`+`（M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z）与
 * `−`（M19 13H5v-2h14v2z）。
 *
 * 这里按 Tailwind 的类名直接切换，不改结构、不改样式。
 */
const PLUS = 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z';
const MINUS = 'M19 13H5v-2h14v2z';

export function FaqAccordion() {
  React.useEffect(() => {
    const onClick = (e: Event) => {
      const btn = (e.target as HTMLElement).closest('button[aria-expanded]') as HTMLButtonElement | null;
      if (!btn) return;
      // 只处理 FAQ：按钮里第一个 span 是标题，父级 li 紧跟一个内容 div
      const li = btn.parentElement;
      const panel = btn.nextElementSibling as HTMLElement | null;
      if (!li || !panel) return;
      if (!panel.className.includes('grid-rows-')) return;

      e.preventDefault();
      const open = btn.getAttribute('aria-expanded') === 'true';
      const next = !open;

      btn.setAttribute('aria-expanded', String(next));
      panel.classList.toggle('grid-rows-[1fr]', next);
      panel.classList.toggle('grid-rows-[0fr]', !next);
      if (next) panel.classList.add('pb-5');
      else panel.classList.remove('pb-5');

      const path = btn.querySelector('svg path');
      if (path) path.setAttribute('d', next ? MINUS : PLUS);
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return null;
}
