'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';

/**
 * Gallery re-layout.
 *
 * The 最近作品 / 我的素材 / 我的项目 grids on the live site are virtualised: every
 * tile is absolutely positioned and the column count is derived from the
 * measured container width (`floor((width + gap) / (tile + gap))`).
 *
 * Because the captures freeze one measurement, the tiles arrive with the column
 * count of whatever width the page had at crawl time. This component re-runs the
 * same computation against the real container width (and on resize), which is
 * what the original virtualiser does, so the grids match at every viewport.
 */
export function MasonryRelayout({ gap = 12 }: { gap?: number }) {
  const pathname = usePathname();

  React.useEffect(() => {
    let frame = 0;

    const run = () => {
      const canvases = new Set<HTMLElement>();
      const tiles = Array.from(document.querySelectorAll<HTMLElement>('img.work-tile-image'))
        .map((img) => img.parentElement)
        .filter((el): el is HTMLElement => !!el && !!el.style && el.style.position === 'absolute');

      for (const tile of tiles) {
        const canvas = tile.parentElement;
        if (canvas) canvases.add(canvas);
      }

      for (const canvas of canvases) {
        const children = Array.from(canvas.children).filter(
          (el): el is HTMLElement => el instanceof HTMLElement && el.style.position === 'absolute',
        );
        if (!children.length) continue;

        const first = children[0];
        const tileW = parseFloat(first.style.width) || 222;
        const tileH = parseFloat(first.style.height) || tileW;
        const canvasW = canvas.getBoundingClientRect().width;
        if (!canvasW) continue;

        // The live virtualiser fits the largest whole number of tiles and rounds
        // the remainder up, which is why 1156px of canvas still holds five
        // 222px tiles with a 12px gutter.
        const cols = Math.max(1, Math.round((canvasW + gap) / (tileW + gap)));
        children.forEach((tile, index) => {
          tile.style.left = `${(index % cols) * (tileW + gap)}px`;
          tile.style.top = `${Math.floor(index / cols) * (tileH + gap)}px`;
        });
        const rows = Math.ceil(children.length / cols);
        canvas.style.height = `${rows * (tileH + gap) + gap}px`;
      }
    };

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
    };

    schedule();
    const timers = [300, 1200].map((ms) => window.setTimeout(schedule, ms));
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('resize', schedule);
    };
  }, [gap, pathname]);

  return null;
}
