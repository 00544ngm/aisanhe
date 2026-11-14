'use client';

import * as React from 'react';

/**
 * 「编辑工作台」——生成页作品区右上角的布局切换。
 *
 * 两种态：
 *   默认态：左工作区 + 右作品区（现在的样子）
 *   编辑态：左工作区隐藏，作品区铺满整个宽度，底部出现工作台，可对选中的作品做二次编辑
 *
 * 状态放在模块级，因为切换按钮在工具条里、工作台在 <main> 底部，
 * 两者是静态标记里的两个不同位置，用一个极小的外部 store 共享即可。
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

/** 工具条按钮：并进「列表 / 网格」那个滑块控件，作为第三格（最左），跟着滑块一起滑 */
export function WorkbenchToggle() {
  const on = useEnabled();
  const btnRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    const shell = document.querySelector('.generate-shell');
    if (shell) shell.setAttribute('data-workbench', on ? 'on' : 'off');

    // 滑块 --seg-index：0=工作台，1=列表，2=网格。不开工作台时回到当前视图那一格。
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
      shell?.removeAttribute('data-workbench');
    };
  }, [on]);

  return (
    <button
      ref={btnRef}
      type="button"
      aria-label="编辑工作台"
      title="编辑工作台"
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
        className="lucide lucide-square-pen"
        aria-hidden="true"
      >
        <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.375 2.625a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4Z" />
      </svg>
    </button>
  );
}

/** 编辑态下方的台子。只有开态才渲染，关态不占位。 */
export function WorkbenchBar({ mediaType }: { mediaType: 'video' | 'image' | 'audio' }) {
  const on = useEnabled();
  const [selected, setSelected] = React.useState<null | { id: string; label: string }>(null);
  const [mode, setMode] = React.useState('');
  const [prompt, setPrompt] = React.useState('');

  // 作品卡片被点击时同步过来：卡片上带 data-gen-id，点击后由卡片自己派发事件。
  React.useEffect(() => {
    if (!on) return;
    const onPick = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && typeof detail.id === 'string') {
        setSelected({ id: detail.id, label: String(detail.label || detail.id) });
      }
    };
    window.addEventListener('wangpai:workbench-pick', onPick as EventListener);
    return () => window.removeEventListener('wangpai:workbench-pick', onPick as EventListener);
  }, [on]);

  // 退出编辑态时清空，避免下次进来还挂着上次的选择
  React.useEffect(() => {
    if (!on) {
      setSelected(null);
      setPrompt('');
      setMode('');
    }
  }, [on]);

  if (!on) return null;

  const modes =
    mediaType === 'video'
      ? ['改视频', '转白膜', '超分']
      : mediaType === 'image'
        ? ['改图', '换背景', '超分']
        : ['改音频'];

  return (
    <div className="generate-workbench" data-media={mediaType}>
      <input
        className="generate-workbench-input"
        placeholder={
          selected ? `向「${selected.label}」提修改要求…` : '先在右侧点选一个作品，再写修改要求…'
        }
        value={prompt}
        disabled={!selected}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && selected && mode && prompt.trim()) {
            e.currentTarget.blur();
            window.dispatchEvent(
              new CustomEvent('wangpai:workbench-submit', {
                detail: { id: selected.id, mode, prompt },
              }),
            );
          }
        }}
      />

      <div className="generate-workbench-tools">
        <span className="generate-workbench-picked" title={selected?.label || ''}>
          <span className="generate-workbench-picked-dot" aria-hidden="true" />
          {selected ? selected.label : '未选作品'}
        </span>

        <div className="generate-workbench-modes" role="radiogroup" aria-label="修改方式">
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              className={mode === m ? 'is-active' : ''}
              onClick={() => setMode(m)}
            >
              {m}
            </button>
          ))}
        </div>

        <span className="generate-workbench-spacer" />

        <button
          type="button"
          className="generate-workbench-submit"
          aria-label="开始"
          title={!selected ? '先选一个作品' : !mode ? '先选修改方式' : !prompt.trim() ? '写点要求' : '开始'}
          disabled={!selected || !mode || !prompt.trim()}
          onClick={() => {
            window.dispatchEvent(
              new CustomEvent('wangpai:workbench-submit', {
                detail: { id: selected?.id, mode, prompt },
              }),
            );
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 19V5" />
            <path d="m5 12 7-7 7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
