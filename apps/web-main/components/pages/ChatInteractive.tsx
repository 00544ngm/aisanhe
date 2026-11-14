'use client';

import * as React from 'react';
import { showToast } from '@/components/app/Toast';

/**
 * Chat interactions (`/chat`).
 *
 * Captured behaviour (`recon/tasks_chat.json`):
 *   - 更多工具 opens a `role="dialog"` popover anchored above the composer
 *     toolbar (`chat_toolsMenu__OdNi7`, header `chat_toolsHeader__ye7SF`,
 *     four `chat_toolOption__GJkw3` rows whose copy is reproduced verbatim);
 *     the trigger gets `chat_toolsActive__TvzSJ` while it is open;
 *   - 新建对话 changes nothing for this account (no conversations exist yet);
 *   - the composer is a real `contenteditable` (`role="textbox"`,
 *     `data-placeholder="向 claude-fable-5-1 提问…"`).
 *
 * 发送和图片上传由 ChatSend 与后端会话接口统一处理。
 */
const TOOLS = [
  { key: 'image', label: '图片', hint: '每条消息最多 4 张图片', aria: '上传图片' },
  { key: 'search', label: '搜索', hint: '回答时查询网上的信息。', aria: null },
  { key: 'code', label: '代码', hint: '运行代码，辅助计算和处理数据。', aria: null },
  { key: 'create', label: '创作内容', hint: '生成文档、代码等结构化内容。', aria: null },
];

function ToolIcon({ kind }: { kind: string }) {
  const common = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (kind === 'image') {
    return (
      <svg {...common}>
        <path d="M16 5h6"></path>
        <path d="M19 2v6"></path>
        <rect width={18} height={18} x="3" y="3" rx="2"></rect>
        <circle cx="9" cy="9" r="2"></circle>
        <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path>
      </svg>
    );
  }
  if (kind === 'search') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="10"></circle>
        <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path>
        <path d="M2 12h20"></path>
      </svg>
    );
  }
  if (kind === 'code') {
    return (
      <svg {...common}>
        <path d="m18 16 4-4-4-4"></path>
        <path d="m6 8-4 4 4 4"></path>
        <path d="m14.5 4-5 16"></path>
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M12 3a6 6 0 0 0-6 6c0 6-3 7-3 7h18s-3-1-3-7a6 6 0 0 0-6-6Z"></path>
      <path d="M10 21a2 2 0 0 0 4 0"></path>
    </svg>
  );
}

export function ChatInteractive() {
  const [started, setStarted] = React.useState(false);
  const [fileCount, setFileCount] = React.useState(0);

  React.useEffect(() => {
    const trigger = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.getAttribute('aria-label') === '更多工具',
    );
    const composer = document.querySelector<HTMLElement>('.generate-prompt-textarea');
    const fileInput = document.querySelector<HTMLInputElement>('.chat-composer input[type="file"]');
    if (!trigger) return;

    const onTrigger = () => setStarted((v) => !v);
    trigger.addEventListener('click', onTrigger);

    const onComposerInput = () => {
      if (!composer) return;
      const empty = (composer.textContent ?? '').trim().length === 0;
      composer.classList.toggle('rich-empty', empty);
    };
    composer?.addEventListener('input', onComposerInput);
    onComposerInput();

    const onFiles = () => setFileCount(fileInput?.files?.length ?? 0);
    fileInput?.addEventListener('change', onFiles);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStarted(false);
    };
    window.addEventListener('keydown', onKey);

    return () => {
      trigger.removeEventListener('click', onTrigger);
      composer?.removeEventListener('input', onComposerInput);
      fileInput?.removeEventListener('change', onFiles);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // keep the trigger's active class and the popover anchor in sync
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const [anchor, setAnchor] = React.useState<{ left: number; bottom: number }>({ left: 0, bottom: 0 });

  React.useEffect(() => {
    const trigger = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.getAttribute('aria-label') === '更多工具',
    );
    triggerRef.current = trigger ?? null;
    if (trigger) trigger.classList.toggle('chat_toolsActive__TvzSJ', started);
    if (!trigger || !started) return;
    const rect = trigger.getBoundingClientRect();
    setAnchor({ left: Math.round(rect.left - 8), bottom: Math.round(window.innerHeight - rect.top + 8) });
  }, [started]);

  if (!started) return null;

  return (
    <div
      id="_r_chat_tools"
      className="chat_toolsMenu__OdNi7"
      role="dialog"
      aria-label="更多工具"
      style={{ left: anchor.left, bottom: anchor.bottom, width: 300, maxHeight: 477 }}
    >
      <div className="chat_toolsHeader__ye7SF">
        <strong>更多工具</strong>
        <button type="button" className="chat-icon-btn" aria-label="关闭工具菜单" onClick={() => setStarted(false)}>
          <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 6 6 18"></path>
            <path d="m6 6 12 12"></path>
          </svg>
        </button>
      </div>
      {TOOLS.map((tool) => (
        <button
          key={tool.key}
          type="button"
          className="chat_toolOption__GJkw3"
          {...(tool.aria ? { 'aria-label': tool.aria } : {})}
          {...(tool.key === 'image' ? {} : { 'aria-pressed': false })}
          onClick={() => {
            if (tool.key === 'image') {
              document.querySelector<HTMLInputElement>('.chat-composer input[type="file"]')?.click();
              return;
            }
            showToast(`${tool.label} 需要模型后端，复刻版未接入。`);
          }}
        >
          <ToolIcon kind={tool.key} />
          <span>
            <strong>{tool.label}</strong>
            <small>{tool.hint}</small>
          </span>
        </button>
      ))}
      {fileCount > 0 ? <span style={{ display: 'none' }} data-files={fileCount}></span> : null}
    </div>
  );
}
