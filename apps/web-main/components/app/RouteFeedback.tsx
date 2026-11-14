'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';

/**
 * 路由切换反馈：
 *   1. 顶部 2px 进度条 —— 点击站内链接立刻出现，先冲到 18%，再缓慢爬；
 *   2. 到新页面后冲满并淡出；
 *   3. 若 9 秒还没跳完，自动收掉，避免一直挂在上面。
 *
 * 只做视觉，不拦截跳转、不改任何请求。
 */
export function RouteFeedback() {
  const pathname = usePathname() || '/';
  const barRef = React.useRef<HTMLDivElement | null>(null);
  const timers = React.useRef<number[]>([]);
  const active = React.useRef(false);
  const startedAt = React.useRef(0);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const paint = (width: number, opacity = 1) => {
    const el = barRef.current;
    if (!el) return;
    el.style.transition = 'width .35s ease-out, opacity .3s ease-out';
    el.style.width = `${width}%`;
    el.style.opacity = String(opacity);
  };

  const start = () => {
    if (active.current) return;
    active.current = true;
    startedAt.current = Date.now();
    clearTimers();
    paint(0);
    // 强制一次布局后再给宽度，保证 0 → 18 有过渡（不依赖 rAF，后台标签页也能跑）
    const el = barRef.current;
    if (el) {
      el.style.transition = 'none';
      void el.offsetWidth;
      el.style.transition = 'width .35s ease-out, opacity .3s ease-out';
    }
    paint(18);
    timers.current.push(window.setTimeout(() => paint(48), 350));
    timers.current.push(window.setTimeout(() => paint(72), 1400));
    timers.current.push(window.setTimeout(() => paint(86), 3200));
    timers.current.push(
      window.setTimeout(() => {
        active.current = false;
        paint(100, 0);
      }, 9000)
    );
  };

  const done = React.useCallback(() => {
    if (!active.current) return;
    active.current = false;
    clearTimers();
    // 路由命中预取时几乎瞬间完成，进度条会一闪而过；
    // 最短展示 420ms，让「点击有反馈」真的看得见。
    const wait = Math.max(0, 420 - (Date.now() - startedAt.current));
    timers.current.push(
      window.setTimeout(() => {
        paint(100);
        timers.current.push(
          window.setTimeout(() => {
            paint(100, 0);
            timers.current.push(window.setTimeout(() => paint(0, 1), 320));
          }, 220)
        );
      }, wait)
    );
  }, []);

  // 站内链接点击 → 立刻起进度条；popstate（前进/后退）同样处理
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement)?.closest?.('a') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;
      const href = anchor.getAttribute('href') || '';
      if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      start();
    };
    const onPop = () => start();
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPop);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPop);
      clearTimers();
    };
  }, []);

  // 路径变了 = 新页面已渲染
  React.useEffect(() => {
    done();
    // 新页面回到顶部（保留 hash 锚点行为）
    if (!window.location.hash) window.scrollTo({ top: 0 });
  }, [pathname, done]);

  return (
    <>
      <div
        ref={barRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '0%',
          height: 2,
          zIndex: 6000,
          opacity: 0,
          background: 'linear-gradient(90deg,#ff2f92,#ff7ab8 55%,#ff2f92)',
          boxShadow: '0 0 8px rgba(255,47,146,.55)',
          pointerEvents: 'none',
        }}
      />
      <style>{`
        @keyframes appPageIn {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: none; }
        }
        .app-page-enter { animation: appPageIn .28s cubic-bezier(.22,1,.36,1) both; }
        @media (prefers-reduced-motion: reduce) {
          .app-page-enter { animation: none; }
        }
      `}</style>
    </>
  );
}
