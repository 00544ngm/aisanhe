'use client';

import * as React from 'react';

/**
 * 图片马赛克显现：先灰色骨架，图片到达后从粗方块逐级变清晰，最后换成真实图片。
 * 只作用于图片，不用于整页过渡。
 *
 * 注意：骨架只在图片还没到达时显示。图片一到就换成马赛克画布，
 * 否则骨架会盖在画布上，用户只能看到灰框直接跳真图（看不到逐级清晰）。
 */
export function MosaicImage({
  src,
  alt = '',
  className,
  style,
  steps = 6,
  duration = 900,
}: {
  src: string;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
  steps?: number;
  duration?: number;
}) {
  const [ready, setReady] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const imgRef = React.useRef<HTMLImageElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  const [inView, setInView] = React.useState(false);
  const hostRef = React.useRef<HTMLSpanElement>(null);

  // 进入视口才开始加载/显现（下拉滚动时新出现的图片一样有这个感觉）
  React.useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setInView(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setInView(true); io.disconnect(); }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    setReady(false);
    setLoaded(false);
    const t = window.setTimeout(() => setReady(true), 2500);
    return () => window.clearTimeout(t);
  }, [src]);

  const handleLoad = () => setLoaded(true);

  // 逐级清晰的绘制必须放在 loaded 之后：canvas 只有 loaded 才被渲染，
  // 在 onLoad 里直接读 canvasRef 会拿到 null，那样画布永远是空白的。
  React.useEffect(() => {
    if (!loaded) return;
    const img = imgRef.current;
    const cv = canvasRef.current;
    if (!img || !cv) return;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) { setReady(true); return; }
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    if (!ctx) { setReady(true); return; }
    const small = document.createElement('canvas');
    let step = 0;
    let timer = 0;
    let dead = false;
    const draw = () => {
      if (dead) return;
      // blocks 其实是「每块的像素宽」：small 宽 = w / blocks，放大回原尺寸后每块正好占 blocks 像素，
      // 所以 blocks 越大越糊。要的是从粗到细，这里必须递减（曾经写成递增，观感越画越糊）。
      const blocks = Math.max(3, Math.round(96 / Math.pow(2, step)));
      const sw = Math.max(1, Math.round(w / blocks));
      const sh = Math.max(1, Math.round(h / blocks));
      small.width = sw;
      small.height = sh;
      const sctx = small.getContext('2d');
      if (sctx) {
        sctx.imageSmoothingEnabled = true;
        sctx.drawImage(img, 0, 0, sw, sh);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(small, 0, 0, sw, sh, 0, 0, w, h);
      }
      step += 1;
      if (step <= steps) timer = window.setTimeout(draw, duration / steps);
      else setReady(true);
    };
    draw();
    return () => {
      dead = true;
      window.clearTimeout(timer);
    };
  }, [loaded, src, steps, duration]);

  return (
    <span
      ref={hostRef}
      className={`mosaic-frame${className ? ` ${className}` : ''}`}
      style={{ position: 'relative', display: 'block', width: '100%', height: '100%', overflow: 'hidden', borderRadius: 'inherit', ...style }}
    >
      {!loaded ? <span className="mosaic-skeleton" aria-hidden="true" style={{ position: 'absolute', inset: 0 }} /> : null}
      {inView ? (
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        onLoad={handleLoad}
        onError={() => setReady(true)}
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
      />
      ) : null}
      {loaded && !ready ? (
        <canvas ref={canvasRef} className="mosaic-canvas" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : null}
      {ready ? (
        <img src={src} alt={alt} className="mosaic-real" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : null}
    </span>
  );
}
