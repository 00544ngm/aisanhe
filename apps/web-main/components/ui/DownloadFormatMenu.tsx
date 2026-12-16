'use client';

import * as React from 'react';
import {
  downloadMediaWithFormat,
  getSavedDownloadFormat,
  IMAGE_FORMAT_OPTIONS,
  setSavedDownloadFormat,
  type ImageDownloadFormat,
} from '@/lib/image-download';

/** 订阅全局下载格式偏好（跨组件实时同步） */
export function useDownloadFormat(): [ImageDownloadFormat, (next: ImageDownloadFormat) => void] {
  const [fmt, setFmt] = React.useState<ImageDownloadFormat>('original');

  React.useEffect(() => {
    setFmt(getSavedDownloadFormat());
    const sync = () => setFmt(getSavedDownloadFormat());
    window.addEventListener('wangpai:download-format-change', sync);
    return () => window.removeEventListener('wangpai:download-format-change', sync);
  }, []);

  const update = React.useCallback((next: ImageDownloadFormat) => {
    setSavedDownloadFormat(next);
    setFmt(next);
  }, []);

  return [fmt, update];
}

/** 极简骨架风格式切换器（用于批量下载栏或工具栏） */
export function FormatSelectPill({
  format,
  onChange,
  dropUp = false,
}: {
  format: ImageDownloadFormat;
  onChange: (next: ImageDownloadFormat) => void;
  dropUp?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const currentLabel = IMAGE_FORMAT_OPTIONS.find((o) => o.value === format)?.label || '原图';

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        title="选择图片下载格式"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          height: 30,
          padding: '0 9px',
          borderRadius: 8,
          border: '1px solid var(--border)',
          background: 'var(--bg-secondary)',
          color: 'var(--text-primary)',
          fontSize: 12,
          fontWeight: 500,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <span>{currentLabel}</span>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ opacity: 0.65 }}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            right: 0,
            ...(dropUp ? { bottom: 'calc(100% + 6px)' } : { top: 'calc(100% + 6px)' }),
            minWidth: 168,
            padding: 4,
            borderRadius: 10,
            background: 'var(--bg-elevated, var(--bg-card))',
            border: '1px solid var(--border)',
            boxShadow: '0 12px 32px rgba(0,0,0,.24)',
            zIndex: 1400,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          {IMAGE_FORMAT_OPTIONS.map((opt) => {
            const active = opt.value === format;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  width: '100%',
                  padding: '6px 9px',
                  border: 0,
                  borderRadius: 7,
                  background: active ? 'var(--bg-card-hover, rgba(128,128,128,.14))' : 'transparent',
                  color: 'var(--text-primary)',
                  fontSize: 12,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontWeight: active ? 600 : 400 }}>{opt.label}</span>
                <span style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{opt.hint}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** 带格式选择菜单的单图下载按钮（用于大图预览或卡片操作行） */
export function DownloadWithFormatButton({
  url,
  baseName,
  className,
  label = '下载',
  onDone,
}: {
  url: string;
  baseName?: string;
  className?: string;
  label?: string;
  onDone?: (fmt: ImageDownloadFormat) => void;
}) {
  const [fmt, setFmt] = useDownloadFormat();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = async (targetFmt: ImageDownloadFormat) => {
    if (busy) return;
    setBusy(true);
    setOpen(false);
    setFmt(targetFmt);
    try {
      await downloadMediaWithFormat(url, baseName, targetFmt);
      onDone?.(targetFmt);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <button
        type="button"
        className={className}
        disabled={busy}
        title="选择格式并下载"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" />
        </svg>
        {busy ? '转换中…' : label}
      </button>

      {open ? (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            left: 0,
            top: 'calc(100% + 6px)',
            minWidth: 176,
            padding: 4,
            borderRadius: 10,
            background: 'var(--bg-elevated, var(--bg-card))',
            border: '1px solid var(--border)',
            boxShadow: '0 12px 32px rgba(0,0,0,.26)',
            zIndex: 1400,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          {IMAGE_FORMAT_OPTIONS.map((opt) => {
            const active = opt.value === fmt;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitem"
                onClick={() => void run(opt.value)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  width: '100%',
                  padding: '7px 9px',
                  border: 0,
                  borderRadius: 7,
                  background: active ? 'var(--bg-card-hover, rgba(128,128,128,.14))' : 'transparent',
                  color: 'var(--text-primary)',
                  fontSize: 12,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontWeight: active ? 600 : 500 }}>{opt.label}</span>
                <span style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{opt.hint}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
