'use client';

import * as React from 'react';

/**
 * 视频马赛克显现：和 MosaicImage 同一套观感，但源是 <video>。
 *
 * 做法：
 *   1. <video> 始终挂着（不挂就抽不了帧），但动画期间 opacity:0
 *   2. 进视口 → loadedmetadata → seek 到 0.1 秒
 *   3. seeked → drawImage 到 canvas → 从粗方块逐级变清晰
 *   4. 动画结束 → <video> 显示，canvas 隐藏
 *
 * **三道兜底**（这是关键，视频比图片脆得多）：
 *   · 抽帧报错（codec 不支持 / 跨域污染）→ 立刻放弃动画，直接显示视频
 *   · 2 秒内没抽到帧 → 放弃动画，直接显示视频
 *   · 进视口后 8 秒还没 readyState>=2 → 放弃，显示首帧或纯色占位
 * 任何一条触发，用户看到的都是「正常首帧」，绝不会是空白卡片。
 */
export function MosaicVideo({
  src,
  className,
  style,
  steps = 5,
  duration = 800,
  hoverPlay = false,
  onReadyChange,
  onError,
}: {
  src: string;
  className?: string;
  style?: React.CSSProperties;
  steps?: number;
  duration?: number;
  /** 动画结束后，鼠标悬停播放 / 移开回到首帧 */
  hoverPlay?: boolean;
  onReadyChange?: (ready: boolean) => void;
  /** 视频本身加载失败时回调（父组件用来标记坏片） */
  onError?: () => void;
}) {
  const [inView, setInView] = React.useState(false);
  /** 动画结束（或已放弃）→ 显示真视频 */
  const [ready, setReady] = React.useState(false);
  /** 抽到帧了，可以开始马赛克 */
  const [loaded, setLoaded] = React.useState(false);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const hostRef = React.useRef<HTMLSpanElement>(null);

  /** 放弃动画，直接显示视频（兜底统一出口） */
  const bailOut = React.useCallback(() => {
    setReady(true);
  }, []);

  React.useEffect(() => {
    onReadyChange?.(ready);
  }, [ready, onReadyChange]);

  // 换源时重置
  React.useEffect(() => {
    setReady(false);
    setLoaded(false);
  }, [src]);

  // 进视口才开始（滚动时新冒出来的卡片一样有渐显）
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

  // 兜底一：进视口 3 秒还没抽到帧 → 放弃动画，直接显示视频首帧
  React.useEffect(() => {
    if (!inView || ready) return;
    const t = window.setTimeout(() => {
      // 只要视频本身能播，就让用户看首帧，不要卡在动画上
      bailOut();
    }, 3000);
    return () => window.clearTimeout(t);
  }, [inView, ready, bailOut]);

  // 兜底二：抽帧后画马赛克
  React.useEffect(() => {
    if (!loaded) return;
    const v = videoRef.current;
    const cv = canvasRef.current;
    if (!v || !cv) { bailOut(); return; }
    const w = v.videoWidth;
    const h = v.videoHeight;
    if (!w || !h) { bailOut(); return; }

    let dead = false;
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    if (!ctx) { bailOut(); return; }

    const small = document.createElement('canvas');
    let step = 0;
    let timer = 0;

    const draw = () => {
      if (dead) return;
      try {
        // blocks 是「每块的像素宽」，越大越糊；这里从粗到细递减
        const blocks = Math.max(3, Math.round(80 / Math.pow(2, step)));
        const sw = Math.max(1, Math.round(w / blocks));
        const sh = Math.max(1, Math.round(h / blocks));
        small.width = sw;
        small.height = sh;
        const sctx = small.getContext('2d');
        if (!sctx) { bailOut(); return; }
        sctx.imageSmoothingEnabled = true;
        sctx.drawImage(v, 0, 0, sw, sh);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(small, 0, 0, sw, sh, 0, 0, w, h);
        step += 1;
        if (step <= steps) timer = window.setTimeout(draw, duration / steps);
        else setReady(true);
      } catch {
        // 兜底三：抽帧抛异常（跨域污染 / 解码失败）→ 直接显示视频
        bailOut();
      }
    };
    draw();

    return () => {
      dead = true;
      window.clearTimeout(timer);
    };
  }, [loaded, src, steps, duration, bailOut]);

  /** 跳到 0.1 秒再抽帧，首帧常常是黑的 */
  const seekFirstFrame = (v: HTMLVideoElement) => {
    try {
      const target = v.duration && Number.isFinite(v.duration) ? Math.min(0.1, v.duration / 2) : 0.1;
      if (Math.abs(v.currentTime - target) > 0.01) v.currentTime = target;
      else setLoaded(true);
    } catch {
      bailOut();
    }
  };

  return (
    <span
      ref={hostRef}
      className={className}
      style={{ position: 'relative', display: 'block', width: '100%', height: '100%', overflow: 'hidden', borderRadius: 'inherit', ...style }}
    >
      {/* 骨架：视频还没到达时 */}
      {!loaded && !ready ? (
        <span aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'var(--bg-card-hover, rgba(255,255,255,.06))' }} />
      ) : null}

      {/* 视频常驻（抽帧要用它），动画期间透明。
          src 只在进视口后才挂 —— 否则 30 个视频同时 preload=auto 会很耗流量。
          这里用 preload="auto" 而不是 "metadata"：metadata 只拉头部，
          seek 时拿不到帧数据，seeked 根本不触发，马赛克就永远画不出来。 */}
      <video
        ref={videoRef}
        src={inView ? src : undefined}
        preload={inView ? 'auto' : 'none'}
        muted
        playsInline
        style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block',
          opacity: ready ? 1 : 0,
          transition: 'opacity .2s ease',
        }}
        onLoadedMetadata={(e) => seekFirstFrame(e.currentTarget)}
        onSeeked={() => setLoaded(true)}
        onError={() => { bailOut(); onError?.(); }}
        onMouseEnter={hoverPlay && ready ? (e) => { void e.currentTarget.play().catch(() => {}); } : undefined}
        onMouseLeave={hoverPlay && ready ? (e) => { e.currentTarget.pause(); e.currentTarget.currentTime = 0.1; } : undefined}
      />

      {/* 马赛克画布：抽到帧后、动画结束前 */}
      {loaded && !ready ? (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : null}
    </span>
  );
}
