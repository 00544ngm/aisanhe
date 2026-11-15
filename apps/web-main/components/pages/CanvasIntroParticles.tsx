'use client';

import * as React from 'react';
import {
  PARTICLE_BOX,
  PARTICLE_DEFAULTS,
  PARTICLE_PATHS,
  PARTICLE_PRESETS,
  type ParticleConfig,
} from './particle-assets';

/**
 * 空间页入场动画：把 SANHE 字标采样成粒子，粒子从四周聚拢成形。
 *
 * 渲染核心移植自《文字粒子化调节台.html》（Canvas 2D，无第三方依赖），
 * 参数与配色预设一一对应，后台改配置即可生效。
 */

const FONT = '"Helvetica Neue",Helvetica,Arial,"PingFang SC","Microsoft YaHei",sans-serif';
const BANDS = 24;

type P = {
  hx: number; hy: number; x: number; y: number;
  vx: number; vy: number; ph: number; d: number; b: number;
};

function lerpColor(preset: ParticleConfig['color'], v: number): number[] {
  const stops = PARTICLE_PRESETS[preset] ?? PARTICLE_PRESETS[0];
  for (let i = 1; i < stops.length; i += 1) {
    if (v <= stops[i][0]) {
      const prev = stops[i - 1];
      const cur = stops[i];
      const span = cur[0] - prev[0] || 1;
      const t = (v - prev[0]) / span;
      return prev[1].map((q, k) => Math.round(q + (cur[1][k] - q) * t));
    }
  }
  return stops[stops.length - 1][1];
}

export function CanvasIntroParticles({
  config,
  onReady,
}: {
  config?: Partial<ParticleConfig>;
  onReady?: () => void;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const shellRef = React.useRef<HTMLDivElement>(null);
  const cfg = React.useMemo<ParticleConfig>(() => ({ ...PARTICLE_DEFAULTS, ...config }), [config]);

  React.useEffect(() => {
    const cv = canvasRef.current;
    const shell = shellRef.current;
    if (!cv || !shell) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const P = cfg;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let particles: P[] = [];
    let pal: string[] = [];
    let mx = -9999;
    let my = -9999;
    let started = 0;
    let cycleEnd = 0;
    let raf = 0;
    let dead = false;

    const buildPal = () => {
      pal = [];
      for (let b = 0; b < BANDS; b += 1) {
        const c = lerpColor(P.color, (b + 0.5) / BANDS);
        pal.push(`rgb(${c[0]},${c[1]},${c[2]})`);
      }
    };

    /** 把字标 + 文字行画进离屏 canvas，采样深色像素作为粒子的“家” */
    const mask = () => {
      const k = 1.5;
      const measure = document.createElement('canvas').getContext('2d');
      if (!measure) throw new Error('no 2d ctx');

      const lines = [0, 1, 2]
        .map((i) => ({
          t: String(P[`t${i}` as 't0'] || ''),
          fs: Number(P[`s${i}` as 's0'] || 0),
          ls: Number(P[`l${i}` as 'l0'] || 0) * Number(P[`s${i}` as 's0'] || 0),
          w: String(P[`w${i}` as 'w0'] || '400'),
          g: Number(P[`g${i}` as 'g0'] || 0),
          tw: 0,
          lh: 0,
          top: 0,
        }))
        .filter((l) => l.t && l.t.trim());

      const fnt = (l: { w: string; fs: number }, m: number) => `${l.w} ${l.fs * m}px ${FONT}`;
      const widthOf = (l: { t: string; ls: number; w: string; fs: number }) => {
        measure.font = fnt(l, 1);
        return [...l.t].reduce((a, c) => a + measure.measureText(c).width + l.ls, 0) - l.ls;
      };

      lines.forEach((l, i) => {
        l.tw = widthOf(l);
        l.lh = l.fs * 1.25;
        l.top = i ? lines[i - 1].top + lines[i - 1].lh + l.g : 0;
      });

      const textW = Math.max(0, ...lines.map((l) => l.tw));
      const textH = lines.length ? lines[lines.length - 1].top + lines[lines.length - 1].lh : 0;

      let totalW = PARTICLE_BOX.w;
      let totalH = PARTICLE_BOX.h;
      let logoX = 0;
      let logoY = 0;
      let textCx = 0;
      let textTop = 0;

      if (lines.length) {
        if (P.tpos === 'below') {
          totalW = Math.max(PARTICLE_BOX.w, textW);
          totalH = PARTICLE_BOX.h + P.tgap + textH;
          logoX = (totalW - PARTICLE_BOX.w) / 2;
          textCx = totalW / 2;
          textTop = PARTICLE_BOX.h + P.tgap;
        } else if (P.tpos === 'above') {
          totalW = Math.max(PARTICLE_BOX.w, textW);
          totalH = textH + P.tgap + PARTICLE_BOX.h;
          logoX = (totalW - PARTICLE_BOX.w) / 2;
          logoY = textH + P.tgap;
          textCx = totalW / 2;
          textTop = 0;
        } else {
          totalW = PARTICLE_BOX.w + P.tgap + textW;
          totalH = Math.max(PARTICLE_BOX.h, textH);
          logoY = (totalH - PARTICLE_BOX.h) / 2;
          textCx = PARTICLE_BOX.w + P.tgap + textW / 2;
          textTop = (totalH - textH) / 2;
        }
      }

      const w = Math.round(totalW * k);
      const h = Math.round(totalH * k);
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const ox = off.getContext('2d', { willReadFrequently: true });
      if (!ox) throw new Error('no offscreen ctx');

      ox.fillStyle = '#F9F8F4';
      ox.fillRect(0, 0, w, h);
      ox.save();
      ox.translate(logoX * k, logoY * k);
      ox.scale(k, k);
      ox.translate(-PARTICLE_BOX.x, -PARTICLE_BOX.y);
      for (const [fill, d] of PARTICLE_PATHS) {
        ox.fillStyle = fill;
        ox.fill(new Path2D(d));
      }
      ox.restore();

      ox.fillStyle = '#0C0F12';
      ox.textBaseline = 'middle';
      ox.textAlign = 'left';
      for (const l of lines) {
        ox.font = fnt(l, k);
        measure.font = fnt(l, 1);
        let cx = (textCx - l.tw / 2) * k;
        const y = (textTop + l.top + l.lh / 2) * k;
        for (const ch of l.t) {
          ox.fillText(ch, cx, y);
          cx += (measure.measureText(ch).width + l.ls) * k;
        }
      }

      const data = ox.getImageData(0, 0, w, h).data;
      const pts: number[] = [];
      for (let j = 0; j < h; j += 1) {
        for (let i = 0; i < w; i += 1) {
          if (data[(j * w + i) * 4] < 110) pts.push(i / w, j / h);
        }
      }

      return {
        pts,
        w,
        h,
        totalW,
        totalH,
        logoBox: [logoX, logoY, logoX + PARTICLE_BOX.w, logoY + PARTICLE_BOX.h] as const,
        rows: lines.map((l) => [textTop + l.top, textTop + l.top + l.lh] as const),
      };
    };

    type Mask = ReturnType<typeof mask>;
    let M: Mask | null = null;

    // 入场方式：与调节台里的 6 种 fx 一一对应
    const spawn = [
      (hx: number, hy: number) => ({ sx: hx + (Math.random() - 0.5) * 260, sy: hy + (Math.random() - 0.5) * 260, o: Math.random() }),
      (hx: number, hy: number, u: number) => ({ sx: hx + (Math.random() - 0.5) * 10, sy: hy + (Math.random() - 0.5) * 10, o: u }),
      (hx: number, hy: number) => ({
        sx: W / 2 + (Math.random() - 0.5) * 20,
        sy: H / 2 + (Math.random() - 0.5) * 20,
        o: Math.min(1, Math.hypot(hx - W / 2, hy - H / 2) / (Math.hypot(W, H) * 0.35)),
      }),
      (hx: number, _hy: number, _u: number, v: number) => ({ sx: hx + (Math.random() - 0.5) * 30, sy: H + 20 + Math.random() * 220, o: 1 - v }),
      (hx: number, _hy: number, _u: number, v: number) => ({ sx: hx + (Math.random() - 0.5) * 30, sy: -20 - Math.random() * 220, o: v }),
      (hx: number, hy: number) => ({ sx: hx + (Math.random() - 0.5) * 8, sy: hy + (Math.random() - 0.5) * 8, o: Math.random() }),
    ] as const;

    const regen = (play: boolean) => {
      if (!M || !M.pts.length) return;
      const s = Math.min(W * 0.84 / M.totalW, H * 0.62 / M.totalH) * P.scale;
      const oxBase = W / 2 - (M.totalW * s) / 2;
      const oyBase = H / 2 - (M.totalH * s) / 2;
      const count = M.pts.length / 2;
      const out: P[] = [];

      for (let n = 0; n < P.count; n += 1) {
        const idx = ((Math.random() * count) | 0) * 2;
        const u = M.pts[idx] + (Math.random() - 0.5) / M.w;
        const v = M.pts[idx + 1] + (Math.random() - 0.5) / M.h;
        const j = P.jit * 2;
        const hx = oxBase + u * M.totalW * s + (Math.random() - 0.5) * j;
        const hy = oyBase + v * M.totalH * s + (Math.random() - 0.5) * j;

        const inLogo = u * M.totalW >= M.logoBox[0] && u * M.totalW <= M.logoBox[2]
          && v * M.totalH >= M.logoBox[1] && v * M.totalH <= M.logoBox[3];
        let lineIdx = 0;
        if (!inLogo) {
          for (let r = 0; r < M.rows.length; r += 1) {
            const y = v * M.totalH;
            if (y >= M.rows[r][0] - 2 && y <= M.rows[r][1] + 2) {
              lineIdx = r + 1;
              break;
            }
          }
        }

        const e = spawn[P.fx as 0 | 1 | 2 | 3 | 4 | 5](hx, hy, u, v);
        const delay = play ? P.dur * ((1 - P.rnd) * e.o + P.rnd * Math.random()) + lineIdx * P.ld : 0;
        const band = Math.min(BANDS - 1, ((P.dir === 0 ? u : v) * BANDS) | 0);

        out.push({
          hx,
          hy,
          x: play ? e.sx : hx + (Math.random() - 0.5) * 14,
          y: play ? e.sy : hy + (Math.random() - 0.5) * 14,
          vx: 0,
          vy: 0,
          ph: Math.random() * 6.28,
          d: delay,
          b: band,
        });
      }

      out.sort((a, b) => a.b - b.b);
      particles = out;
      cycleEnd = out.reduce((mx, p) => Math.max(mx, p.d), 0) + 1400;
      started = performance.now();
      if (!play) onReady?.();
    };

    const resize = () => {
      const rect = shell.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      if (rect.width === W && rect.height === H && particles.length) return;
      W = rect.width;
      H = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      M = mask();
      buildPal();
      regen(true);
    };

    const frame = (t: number) => {
      if (dead) return;
      if (P.loop && cycleEnd > 0 && t - started > cycleEnd) {
        regen(true);
      }
      if (P.bg === 1) {
        ctx.fillStyle = '#F9F8F4';
        ctx.fillRect(0, 0, W, H);
      } else {
        ctx.clearRect(0, 0, W, H);
      }
      ctx.globalAlpha = P.alpha;
      let last = -1;
      const sz = P.size;
      const fl = P.float;
      const sp = P.spring;
      const mr = P.mr;
      const mf = P.mf * P.mode;

      for (const p of particles) {
        const age = t - started - p.d;
        if (age < 0) continue;
        const a = t * 0.0008 + p.ph;
        const tx = p.hx + Math.sin(a) * fl;
        const ty = p.hy + Math.cos(a * 1.3) * fl;
        const dx = p.x - mx;
        const dy = p.y - my;
        const dist = Math.hypot(dx, dy);
        if (dist < mr && dist > 0.1) {
          const f = (1 - dist / mr) * mf;
          p.vx += (dx / dist) * f;
          p.vy += (dy / dist) * f;
        }
        p.vx = (p.vx + (tx - p.x) * sp) * 0.85;
        p.vy = (p.vy + (ty - p.y) * sp) * 0.85;
        p.x += p.vx;
        p.y += p.vy;
        if (p.b !== last) {
          ctx.fillStyle = pal[p.b] ?? '#111';
          last = p.b;
        }
        const z = age < 220 ? (sz * age) / 220 : sz;
        ctx.fillRect(p.x, p.y, z, z);
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      const r = shell.getBoundingClientRect();
      mx = e.clientX - r.left;
      my = e.clientY - r.top;
    };
    const onLeave = () => {
      mx = -9999;
      my = -9999;
    };

    // 监听整个页面：鼠标在画布任何位置移动都能推开粒子，而不是只能悬在那一条上
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);

    const ro = new ResizeObserver(resize);
    ro.observe(shell);
    resize();
    raf = requestAnimationFrame(frame);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      shell.removeEventListener('pointermove', onMove);
      shell.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, [cfg, onReady]);

  return (
    <div ref={shellRef} className="canvas-intro-particles" data-canvas-intro="1">
      <canvas ref={canvasRef} />
    </div>
  );
}
