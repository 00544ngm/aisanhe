'use client';

import * as React from 'react';

/**
 * The failed-generation "no signal" effect on /generate, ported from the site's
 * own bundle (`recon/js_all/app__generate__page-e56b3f4f343fd34b.js`).
 *
 * The live markup is a `<div data-failed-tv>` holding two `<canvas>` plus the
 * CSS scanline/vignette/dim layers (already converted in GenerateVideoContent);
 * only the canvases were empty, because their pixels are produced at runtime.
 * The effect, transcribed from the bundle:
 *
 *   const CELL = 96, FILL = 1, TIME_SCALE = 900, MAX_ALPHA = .42;
 *   const TINTS = [[255,255,255],[154,154,154],[42,42,42]];
 *
 *   // per-cell deterministic phase / rate / tint (no RNG, so the pattern is
 *   // stable across reloads)
 *   phase = frac(43758.5453 * sin(12.9898*k + 78.233)) * 2π
 *   rate  = .6 + .8 * frac(12345.6789 * sin(7.137*k + 33.71))
 *   tint  = frac(9876.54321 * sin(3.51*k + 5.91))
 *
 *   drawCells: alpha = (.5 + .5*sin(t*.05*TIME_SCALE*rate*2π + phase)) * MAX_ALPHA
 *              fillRect(col*cell, row*cell, cell*FILL, cell*FILL) tinted
 *   drawGlitch: copy canvas A onto canvas B at 0.78–1.0 alpha, then paste 1–3
 *              random horizontal bands of A at a horizontal offset, a rolling
 *              40px scanline, and an occasional full white flash
 *   loop: 30 fps while the tile intersects the viewport and the tab is visible;
 *         `prefers-reduced-motion: reduce` skips the whole effect
 *
 * What cannot be reproduced: the glitch bands and the flash use Math.random, so
 * two runs of the *same* implementation never agree pixel-for-pixel, and the
 * effect is animated besides. A frozen screenshot therefore cannot validate it;
 * this is verified by asserting the canvases actually paint.
 */
const CELL = 96;
const FILL = 1;
const TIME_SCALE = 900;
const MAX_ALPHA = 0.42;
const TINTS: [number, number, number][] = [
  [255, 255, 255],
  [154, 154, 154],
  [42, 42, 42],
];
const FRAME_MS = 1000 / 30;

type Cell = { phase: number; rate: number; tint: number };
type Band = { y: number; hgt: number; dx: number; until: number };

const frac = (v: number) => v - Math.floor(v);

function setup(wrap: HTMLElement, a: HTMLCanvasElement, b: HTMLCanvasElement, reduced: boolean) {
  let cells: Cell[] = [];
  let key = '';
  let cols = 0;
  let rows = 0;
  let cell = CELL;
  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  let raf: number | null = null;
  let lastFrame = 0;
  let started = 0;
  let visible = false;
  let bands: Band[] = [];
  let nextBands = 0;
  let nextFlash = 0;
  let flashUntil = 0;

  const ctxA = a.getContext('2d');
  const ctxB = b.getContext('2d');

  const resize = () => {
    const rect = wrap.getBoundingClientRect();
    cssW = Math.max(1, Math.floor(rect.width) || 1);
    cssH = Math.max(1, Math.floor(rect.height) || 1);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [a, b]) {
      c.width = Math.floor(cssW * dpr);
      c.height = Math.floor(cssH * dpr);
    }
    buildCells();
  };

  // `!function(e,t){…}` in the bundle: cols/rows of CELL-sized squares, with the
  // per-cell constants derived from a sine hash of the index
  const buildCells = () => {
    cell = Math.max(cssW, cssH) / CELL;
    const c = Math.max(1, Math.ceil(cssW / cell));
    const r = Math.max(1, Math.ceil(cssH / cell));
    const id = `${c}x${r}`;
    if (key === id && cells.length === c * r) return;
    const next: Cell[] = [];
    for (let k = 0; k < c * r; k++) {
      next[k] = {
        phase: frac(43758.5453 * Math.sin(12.9898 * k + 78.233)) * Math.PI * 2,
        rate: 0.6 + 0.8 * frac(12345.6789 * Math.sin(7.137 * k + 33.71)),
        tint: frac(9876.54321 * Math.sin(3.51 * k + 5.91)),
      };
    }
    cells = next;
    key = id;
    cols = c;
    rows = r;
  };

  // x(e)
  const drawCells = (now: number) => {
    if (!ctxA) return;
    ctxA.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildCells();
    ctxA.clearRect(0, 0, cssW, cssH);
    const t = (now - started) / 1000;
    const speed = 0.05 * TIME_SCALE;
    const inset = (1 - FILL) * 0.5;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const c = cells[row * cols + col];
        if (!c) continue;
        const alpha = (0.5 + 0.5 * Math.sin(t * speed * c.rate * Math.PI * 2 + c.phase)) * MAX_ALPHA;
        if (alpha <= 0.002) continue;
        const tint = TINTS[Math.min(TINTS.length - 1, Math.floor(c.tint * TINTS.length))];
        ctxA.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${alpha.toFixed(3)})`;
        ctxA.fillRect(col * cell + cell * inset, row * cell + cell * inset, cell * FILL, cell * FILL);
      }
    }
  };

  // the body of j(e): glitch bands, rolling scanline, occasional flash
  const drawGlitch = (now: number) => {
    if (!ctxB) return;
    ctxB.setTransform(1, 0, 0, 1, 0, 0);
    ctxB.clearRect(0, 0, b.width, b.height);
    const dim = 0.78 + 0.22 * Math.random();
    ctxB.globalAlpha = dim;
    if (now > nextBands) {
      const count = 1 + Math.floor(3 * Math.random());
      for (let i = 0; i < count; i++) {
        bands.push({
          y: Math.random() * b.height,
          hgt: (4 + 26 * Math.random()) * dpr,
          dx: (Math.random() - 0.5) * 60 * dpr,
          until: now + 60 + 160 * Math.random(),
        });
      }
      nextBands = now + 120 + 380 * Math.random();
    }
    bands = bands.filter((band) => band.until > now);
    ctxB.drawImage(a, 0, 0);
    for (const band of bands) {
      ctxB.drawImage(a, 0, band.y, b.width, band.hgt, band.dx, band.y + (Math.random() - 0.5) * 3 * dpr, b.width, band.hgt);
    }
    const y = ((now / 9) % (b.height + 80 * dpr)) - 80 * dpr;
    ctxB.globalAlpha = 0.18 * dim;
    ctxB.fillStyle = '#000';
    ctxB.fillRect(0, y, b.width, 40 * dpr);
    if (now > nextFlash) {
      flashUntil = now + 40 + 60 * Math.random();
      nextFlash = now + 1800 + 3200 * Math.random();
    }
    if (now < flashUntil) {
      ctxB.globalAlpha = 0.55;
      ctxB.fillStyle = '#fff';
      ctxB.fillRect(0, 0, b.width, b.height);
    }
    ctxB.globalAlpha = 1;
  };

  const frame = (now: number) => {
    raf = null;
    started = started || now;
    if (visible && document.visibilityState !== 'hidden') {
      if (now - lastFrame >= FRAME_MS) {
        lastFrame = now;
        drawGlitch(now);
        drawCells(now);
      }
      raf = requestAnimationFrame(frame);
    }
  };

  const kick = () => {
    if (raf === null && !reduced) raf = requestAnimationFrame(frame);
  };

  if (reduced) return () => {};

  resize();
  const ro = new ResizeObserver(() => {
    resize();
    drawCells(performance.now());
  });
  ro.observe(wrap);
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) kick();
    },
    { threshold: 0.01 },
  );
  io.observe(wrap);
  const onVisibility = () => {
    if (document.visibilityState === 'visible') kick();
  };
  document.addEventListener('visibilitychange', onVisibility);
  kick();

  return () => {
    ro.disconnect();
    io.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    if (raf !== null) cancelAnimationFrame(raf);
  };
}

export function FailedTileEffect() {
  React.useEffect(() => {
    const root = document.querySelector('main.app-shell-main');
    if (!root) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cleanups = Array.from(root.querySelectorAll<HTMLElement>('[data-failed-tv]')).map((wrap) => {
      const canvases = wrap.querySelectorAll('canvas');
      if (canvases.length < 2) return () => {};
      return setup(wrap, canvases[0], canvases[1], reduced);
    });
    return () => cleanups.forEach((c) => c());
  }, []);

  return null;
}
