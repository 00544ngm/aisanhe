'use client';

import * as React from 'react';

/**
 * 图片马赛克显现：先灰色骨架，图片到达后从粗方块逐级变清晰，最后换成真实图片。
 * 只作用于图片，不用于整页过渡。
 */
export function MosaicImage({
  src,
  alt = '',
  className,
  style,
  steps = 8,
  duration = 620,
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

  React.useEffect(() => {
    setReady(false);
    setLoaded(false);
    // 兜底：图片迟迟不 onLoad（缓存/失败）也要在 2.5s 后显示出来
    const t = window.setTimeout(() => setReady(true), 2500);
    return () => window.clearTimeout(t);
  }, [src]);

  const handleLoad = () => {
    setLoaded(true);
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
    const draw = () => {
      const blocks = 4 + (Math.pow(2, step) - 1) * 5;
      const sw = Math.max(1, Math.round(w / blocks));
      const sh = Math.max(1, Math.round(h / blocks));
      small.width = sw;
      small.height = sh;
      const sctx = small.getContext('2d');
      if (sctx) {
        sctx.drawImage(img, 0, 0, sw, sh);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(small, 0, 0, sw, sh, 0, 0, w, h);
      }
      step += 1;
      if (step <= steps) window.setTimeout(draw, duration / steps);
      else setReady(true);
    };
    draw();
  };

  return (
    <span
      className={`mosaic-frame${className ? ` ${className}` : ''}`}
      style={{ position: 'relative', display: 'block', width: '100%', height: '100%', overflow: 'hidden', borderRadius: 'inherit', ...style }}
    >
      {!ready ? <span className="mosaic-skeleton" aria-hidden="true" style={{ position: 'absolute', inset: 0 }} /> : null}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        onLoad={handleLoad}
        onError={() => setReady(true)}
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
      />
      {loaded && !ready ? (
        <canvas ref={canvasRef} className="mosaic-canvas" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : null}
      {ready ? (
        <img src={src} alt={alt} className="mosaic-real" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : null}
    </span>
  );
}
