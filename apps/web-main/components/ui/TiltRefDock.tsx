'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

/** 全局智能 Ctrl+V 粘贴路由：鼠标悬停或点击哪个上传框，粘贴图片就精准进入那个框（不再全跑进第一个框） */
type PasteEntry = { id: symbol; enableDefault: boolean; onAdd: (files: FileList) => void };
const pasteRegistry: PasteEntry[] = [];
let activePasteId: symbol | null = null;
let globalPasteWired = false;

function handleGlobalImagePaste(e: ClipboardEvent) {
  if (!pasteRegistry.length) return;
  const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'));
  if (!files.length) return;
  const target =
    (activePasteId ? pasteRegistry.find((entry) => entry.id === activePasteId) : null) ||
    pasteRegistry.find((entry) => entry.enableDefault) ||
    pasteRegistry[0];
  if (!target) return;
  e.preventDefault();
  const dt = new DataTransfer();
  for (const f of files) dt.items.add(f);
  target.onAdd(dt.files);
}

function ensureGlobalPasteListener() {
  if (globalPasteWired || typeof window === 'undefined') return;
  window.addEventListener('paste', handleGlobalImagePaste);
  globalPasteWired = true;
}

const PLUS_ICON = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </svg>
);

const TRASH_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);
  const onAddRef = React.useRef(onAdd);
  onAddRef.current = onAdd;

  const [dockWidth, setDockWidth] = React.useState(260);
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ left: number; top: number; width: number } | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [preview, setPreview] = React.useState<{ src: string; left: number; top: number } | null>(null);
  const [scrollState, setScrollState] = React.useState({ left: false, right: false });

  React.useEffect(() => {
    const el = dockRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.clientWidth || el.getBoundingClientRect().width);
      if (w > 0) setDockWidth((prev) => (prev === w ? prev : w));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const canAdd = images.length < max;
  // 图多到铺满框，或达到多图上限（≥3 且打满）时，直接常驻顶满固定在框里（不再收缩）
  const isFull = React.useMemo(() => {
    if (!images.length) return false;
    if (max >= 3 && images.length >= max) return true;
    const thumbsW = images.length * 58 + Math.max(0, images.length - 1) * 6 + 4;
    const actionsNormalW = canAdd ? 116 : 58;
    return 14 + thumbsW + actionsNormalW > dockWidth;
  }, [dockWidth, images.length, max, canAdd]);

  const syncScrollState = React.useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const canLeft = el.scrollLeft > 2;
    const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setScrollState((prev) => (prev.left === canLeft && prev.right === canRight ? prev : { left: canLeft, right: canRight }));
  }, []);

  React.useEffect(() => {
    if (!images.length) {
      setOpen(false);
      setPreview(null);
      setScrollState({ left: false, right: false });
      return;
    }
    if (isFull) setOpen(false);
    const id = window.requestAnimationFrame(syncScrollState);
    return () => window.cancelAnimationFrame(id);
  }, [images.length, dockWidth, isFull, syncScrollState]);

  const showPreview = (src: string, rect: DOMRect) => {
    if (onHoverImage) {
      onHoverImage(src, rect);
      return;
    }
    const size = 240;
    const left = Math.max(10, Math.min(rect.left, window.innerWidth - size - 12));
    const preferTop = rect.top - size - 12;
    const top = preferTop >= 10 ? preferTop : Math.min(window.innerHeight - size - 12, rect.bottom + 12);
    setPreview({ src, left, top });
  };

  const hidePreview = () => {
    setPreview(null);
    onLeaveImage?.();
  };

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openPopover = () => {
    cancelClose();
    if (isFull || !images.length || !dockRef.current) return;
    const r = dockRef.current.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.round(r.left)),
      top: Math.round(r.top + r.height / 2),
      width: Math.max(200, Math.round(r.width)),
    });
    setOpen(true);
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      hidePreview();
    }, 130);
  };

  React.useEffect(() => () => cancelClose(), []);

  // 左侧栏或页面上下滚动 / 窗口尺寸变化时立刻收起悬浮条，防止 fixed 弹层脱节乱跑
  React.useEffect(() => {
    if (!open && !preview) return;
    const onScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('.wp-tilt-pop')) return;
      cancelClose();
      setOpen(false);
      hidePreview();
    };
    const onResize = () => {
      cancelClose();
      setOpen(false);
      hidePreview();
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, preview]);

  const pasteIdRef = React.useRef<symbol>(Symbol('tilt-ref-dock'));

  // 注册到全局智能 Ctrl+V 路由：悬停/点击哪个上传框，粘贴图片就精准进入那个框
  React.useEffect(() => {
    ensureGlobalPasteListener();
    const id = pasteIdRef.current;
    const entry: PasteEntry = {
      id,
      enableDefault: enablePaste,
      onAdd: (files) => onAddRef.current(files),
    };
    pasteRegistry.push(entry);
    return () => {
      const idx = pasteRegistry.findIndex((item) => item.id === id);
      if (idx >= 0) pasteRegistry.splice(idx, 1);
      if (activePasteId === id) activePasteId = null;
    };
  }, [enablePaste]);

  const handleClear = () => {
    setOpen(false);
    hidePreview();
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
      data-inline={isFull ? '1' : '0'}
      data-compact={isFull ? '1' : '0'}
      data-drop={dragging ? '1' : undefined}
      onPointerDown={() => {
        activePasteId = pasteIdRef.current;
      }}
      onClick={() => {
        activePasteId = pasteIdRef.current;
        if (!isFull) inputRef.current?.click();
      }}
      onMouseEnter={() => {
        activePasteId = pasteIdRef.current;
        openPopover();
      }}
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
      {isFull ? (
        <>
          {scrollState.left ? (
            <button
              type="button"
              className="wp-tilt-pop-nav"
              aria-label="向左滑动"
              title="向左滑动"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                trackRef.current?.scrollBy({ left: -140, behavior: 'smooth' });
              }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
          ) : null}

          <div
            ref={trackRef}
            className="wp-tilt-pop-track"
            onScroll={syncScrollState}
            onWheel={(e) => {
              const el = trackRef.current;
              if (!el || el.scrollWidth <= el.clientWidth) return;
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.preventDefault();
                el.scrollLeft += e.deltaY;
                syncScrollState();
              }
            }}
          >
            {images.map((src, i) => (
              <div className="wp-tilt-pop-thumb" key={`${i}-${src.slice(-16)}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`${altPrefix} ${i + 1}`}
                  style={{ cursor: 'zoom-in' }}
                  onMouseEnter={(e) => showPreview(src, (e.currentTarget as HTMLElement).getBoundingClientRect())}
                  onMouseLeave={hidePreview}
                />
                <button
                  type="button"
                  className="wp-tilt-pop-x"
                  aria-label="移除"
                  title="移除"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    hidePreview();
                    onRemove(i);
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          {scrollState.right ? (
            <button
              type="button"
              className="wp-tilt-pop-nav"
              aria-label="向右滑动"
              title="向右滑动"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                trackRef.current?.scrollBy({ left: 140, behavior: 'smooth' });
              }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          ) : null}

          <div className="wp-tilt-pop-actions">
            {canAdd ? (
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
          </div>
        </>
      ) : (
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
      )}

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

      {!isFull && open && pos && images.length > 0 && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="wp-tilt-popover"
              data-compact="0"
              style={{ left: pos.left, top: pos.top, maxWidth: pos.width }}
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
              <div className="wp-tilt-pop-track">
                {images.map((src, i) => (
                  <div className="wp-tilt-pop-thumb" key={`${i}-${src.slice(-16)}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`${altPrefix} ${i + 1}`}
                      style={{ cursor: 'zoom-in' }}
                      onMouseEnter={(e) => showPreview(src, (e.currentTarget as HTMLElement).getBoundingClientRect())}
                      onMouseLeave={hidePreview}
                    />
                    <button
                      type="button"
                      className="wp-tilt-pop-x"
                      aria-label="移除"
                      title="移除"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        hidePreview();
                        onRemove(i);
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div className="wp-tilt-pop-actions">
                {canAdd ? (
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
              </div>
            </div>,
            document.body,
          )
        : null}

      {preview && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="wp-tilt-hover-preview"
              style={{ left: preview.left, top: preview.top }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview.src} alt="参考图预览" />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
