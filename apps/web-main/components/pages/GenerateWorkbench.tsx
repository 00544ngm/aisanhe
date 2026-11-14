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

/**
 * 「左侧工作区 ↔ 底部面板」两格滑块。
 * 和旁边的列表/网格滑块同一套外观，自己带一个滑动高亮块。
 */
export function WorkbenchToggle() {
  const on = useEnabled();
  const segRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    applyLayout(on);

    // 滑块与选中态：0=左侧，1=底部
    const seg = segRef.current;
    if (seg) {
      seg.style.setProperty('--seg-index', on ? '1' : '0');
      for (const b of Array.from(seg.querySelectorAll<HTMLButtonElement>('button'))) {
        const active = b.getAttribute('aria-label') === (on ? '底部面板' : '左侧工作区');
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      }
    }

    return () => {
      applyLayout(false);
    };
  }, [on]);

  return (
    <div
      ref={segRef}
      className="generate-toolbar-seg"
      style={{ '--seg-index': '0' } as React.CSSProperties}
    >
      <i className="generate-toolbar-seg-pill" aria-hidden="true"></i>
      <button
        type="button"
        aria-label="左侧工作区"
        title="创作面板放在左侧"
        aria-pressed={!on}
        className={on ? '' : 'is-active'}
        onClick={() => setEnabled(false)}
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
          className="lucide lucide-panel-left"
          aria-hidden="true"
        >
          <rect width="18" height="18" x="3" y="3" rx="2" />
          <path d="M9 3v18" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="底部面板"
        title="创作面板放在屏幕底部"
        aria-pressed={on}
        className={on ? 'is-active' : ''}
        onClick={() => setEnabled(true)}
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
    </div>
  );
}
