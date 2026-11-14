'use client';

import * as React from 'react';

/**
 * 「创作面板在左侧 / 在底部」切换。
 *
 * 线上那套布局在仓库里本来就是完整的：把 `.generate-shell` 与 `.generate-side-panel`
 * 上的 `data-layout` 从 `sidebar` 换成 `composer`，捕获下来的样式表就会
 * 把整个创作面板变成一个贴底的圆角浮层卡片（媒体 tab / 模型 / 参数排在上沿，
 * 参考图与提示词在中间，生成按钮在右下），作品区同时铺满整宽。
 *
 * 所以这里不再自己画一套对话框，只负责切这个属性。
 */

const listeners = new Set<() => void>();
let enabled = false;

function setEnabled(next: boolean) {
  if (enabled === next) return;
  enabled = next;
  listeners.forEach((fn) => fn());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function useEnabled() {
  return React.useSyncExternalStore(
    subscribe,
    () => enabled,
    () => false,
  );
}

function applyLayout(on: boolean) {
  const shell = document.querySelector('.generate-shell');
  const panel = document.querySelector('.generate-side-panel');
  const next = on ? 'composer' : 'sidebar';
  shell?.setAttribute('data-layout', next);
  panel?.setAttribute('data-layout', next);
}

/** 并进「列表 / 网格」那个滑块控件，作为第三格（最左），跟着滑块一起滑 */
export function WorkbenchToggle() {
  const on = useEnabled();
  const btnRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    applyLayout(on);

    // 滑块 --seg-index：0=底部面板，1=列表，2=网格。关掉时回到当前视图那一格。
    const seg = btnRef.current?.closest('.generate-toolbar-seg') as HTMLElement | null;
    if (seg) {
      if (on) {
        seg.style.setProperty('--seg-index', '0');
      } else {
        const active = seg.querySelector<HTMLElement>(
          'button.is-active[aria-label="列表视图"], button.is-active[aria-label="网格视图"]',
        );
        seg.style.setProperty('--seg-index', active?.getAttribute('aria-label') === '列表视图' ? '1' : '2');
      }
    }

    return () => {
      applyLayout(false);
    };
  }, [on]);

  return (
    <button
      ref={btnRef}
      type="button"
      aria-label="底部面板"
      title="创作面板放到屏幕底部"
      aria-pressed={on}
      className=""
      onClick={() => setEnabled(!on)}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={16}
        height={16}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="lucide lucide-panel-bottom"
        aria-hidden="true"
      >
        <rect width="18" height="18" x="3" y="3" rx="2" />
        <path d="M3 15h18" />
      </svg>
    </button>
  );
}
