'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * Behaviour recovered from the site's own page chunk
 * (`recon/js_all/app__tools__page-bc7d9967aeed272b.js`):
 *
 *   const hrefs = [
 *     ['/generate?type=video&intent=text-to-video',
 *      '/generate?type=video&intent=image-to-video',
 *      '/generate?type=video&intent=mixed-to-video'],
 *     ['/generate?type=image', '#', '#'],
 *     ['#', '#', '#'],
 *     ['#', '#', '#'],
 *   ];
 *   <button disabled={href === '#'} onClick={() => href !== '#' && router.push(href)}>
 *
 * i.e. only the four video/image entries navigate; the rest are inert with the
 * 即将上线 badge already present in the captured markup.
 */
const HREFS: string[][] = [
  ['/generate?type=video&intent=text-to-video', '/generate?type=video&intent=image-to-video', '/generate?type=video&intent=mixed-to-video'],
  ['/generate?type=image', '#', '#'],
  ['#', '#', '#'],
  ['#', '#', '#'],
];

export function ToolsCardLinks() {
  const router = useRouter();

  React.useEffect(() => {
    const main = document.querySelector('main.app-shell-main');
    if (!main) return;

    // 卡片网格的容器特征是 `grid-template-columns: repeat(auto-fit, minmax(280px, 1fr))`。
    // 早先直接用 `main button` 会连侧栏「创作」、通知、客服气泡一起匹配，导致 HREFS
    // 的索引整体错位（第一个工具卡片被错绑到 /generate?type=video&intent=...）。
    const grids = [...main.querySelectorAll<HTMLElement>('div[style*="minmax(280px"]')];
    const cards = grids.length
      ? grids.flatMap((g) => [...g.querySelectorAll<HTMLButtonElement>('button')])
      : [...main.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.querySelector('span'));
    const flat = HREFS.flat();

    cards.forEach((card, index) => {
      const href = flat[index];
      if (!href || href === '#') return;
      const onCardClick = () => router.push(href);
      card.addEventListener('click', onCardClick);
      card.dataset.toolHref = href;
      card.style.cursor = 'pointer';
    });
  }, [router]);

  return null;
}
