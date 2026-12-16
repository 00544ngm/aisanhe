'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

const PLUS_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </svg>
);

const TRASH_ICON = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    <line x1="10" x2="10" y1="11" y2="17" />
    <line x1="14" x2="14" y1="11" y2="17" />
  </svg>
);

export function TiltRefDock({
  images,
  max = 8,
  onAdd,
  onRemove,
  onClear,
  onHoverImage,
  onLeaveImage,
  altPrefix = '参考图',
  enablePaste = false,
}: {
  images: string[];
  max?: number;
  onAdd: (files: FileList | null) => void;
  onRemove: (index: number) => void;
  onClear?: () => void;
  onHoverImage?: (src: string, rect: DOMRect) => void;
  onLeaveImage?: () => void;
  altPrefix?: string;
  enablePaste?: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const dockRef = React.useRef<HTMLDivElement | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);
  const onAddRef = React.useRef(onAdd);
  onAddRef.current = onAdd;
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ left: number; top: number } | null>(null);
  const [dragging, setDragging] = React.useState(false);

  // 支持 Ctrl+V 直接粘贴图片到参考图（纯文字粘贴照常进输入框，不拦截）
  React.useEffect(() => {
    if (!enablePaste) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      const dt = new DataTransfer();
      for (const f of files) dt.items.add(f);
      onAddRef.current(dt.files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [enablePaste]);

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openPopover = () => {
    cancelClose();
    if (!images.length || !dockRef.current) return;
    const r = dockRef.current.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.round(r.left - 6)), top: Math.round(r.top + r.height / 2) });
    setOpen(true);
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      onLeaveImage?.();
    }, 130);
  };

  React.useEffect(() => {
    if (!images.length) setOpen(false);
  }, [images.length]);

  React.useEffect(() => () => cancelClose(), []);

  const handleClear = () => {
    setOpen(false);
    onLeaveImage?.();
    if (onClear) {
      onClear();
      return;
    }
    for (let i = images.length - 1; i >= 0; i -= 1) onRemove(i);
  };

  const latest = images.length ? images[images.length - 1] : null;

  return (
    <div
      ref={dockRef}
      className="wp-tilt-dock"
      data-has-items={images.length > 0 ? '1' : '0'}
      data-drop={dragging ? '1' : undefined}
      onClick={() => inputRef.current?.click()}
      onMouseEnter={openPopover}
      onMouseLeave={scheduleClose}
      onDragOver={(e) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (!dragging) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer?.files?.length) onAdd(e.dataTransfer.files);
      }}
    >
      <button
        type="button"
        className="wp-tilt-card"
        title={images.length > 0 ? '悬停查看 / 管理参考图，点击添加' : '上传参考图片（支持多选或拖拽）'}
        aria-label="上传参考图片"
        onClick={(e) => {
          e.stopPropagation();
          inputRef.current?.click();
        }}
      >
        {latest ? (
          <>
            <span className="wp-tilt-card__media">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={latest} alt={altPrefix} />
            </span>
            <span className="wp-tilt-card__plus" aria-hidden="true">+</span>
            {images.length > 1 ? (
              <span className="wp-tilt-card__count" aria-hidden="true">{images.length}</span>
            ) : null}
          </>
        ) : (
          PLUS_ICON
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={max > 1}
        hidden
        onChange={(e) => {
          onAdd(e.target.files);
          e.currentTarget.value = '';
        }}
      />

      {open && pos && images.length > 0 && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="wp-tilt-popover"
              style={{ left: pos.left, top: pos.top }}
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
              onDragOver={(e) => {
                if (!e.dataTransfer?.types?.includes('Files')) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer?.files?.length) onAdd(e.dataTransfer.files);
              }}
            >
              {images.map((src, i) => (
                <div className="wp-tilt-pop-thumb" key={`${i}-${src.slice(-16)}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`${altPrefix} ${i + 1}`}
                    onMouseEnter={(e) => {
                      if (!onHoverImage) return;
                      onHoverImage(src, (e.currentTarget as HTMLElement).getBoundingClientRect());
                    }}
                    onMouseLeave={() => onLeaveImage?.()}
                  />
                  <button
                    type="button"
                    className="wp-tilt-pop-x"
                    aria-label="移除"
                    title="移除"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onLeaveImage?.();
                      onRemove(i);
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
              {images.length < max ? (
                <button
                  type="button"
                  className="wp-tilt-pop-btn"
                  title="继续添加参考图"
                  aria-label="继续添加参考图"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    inputRef.current?.click();
                  }}
                >
                  {PLUS_ICON}
                </button>
              ) : null}
              <button
                type="button"
                className="wp-tilt-pop-btn wp-tilt-pop-btn--clear"
                title="清空全部参考图"
                aria-label="清空全部参考图"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleClear();
                }}
              >
                {TRASH_ICON}
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
