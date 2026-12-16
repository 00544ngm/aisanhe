'use client';

import * as React from 'react';
import { showToast } from '@/components/app/Toast';
import {
  downloadMediaWithFormat,
  getSavedDownloadFormat,
  IMAGE_FORMAT_OPTIONS,
  setSavedDownloadFormat,
  type ImageDownloadFormat,
} from '@/lib/image-download';
import {
  clearDefaultDownloadDir,
  getSavedDownloadDirName,
  pickDefaultDownloadDir,
  supportsDirectoryPicker,
} from '@/lib/download-dir';

/** 订阅用户设置的默认保存文件夹名（跨组件同步） */
function useDownloadDirName(): [string, () => Promise<void>, () => Promise<void>] {
  const [dirName, setDirName] = React.useState('');

  React.useEffect(() => {
    let alive = true;
    void getSavedDownloadDirName().then((n) => { if (alive) setDirName(n); });
    const sync = () => {
      void getSavedDownloadDirName().then((n) => { if (alive) setDirName(n); });
    };
    window.addEventListener('wangpai:download-dir-change', sync);
    return () => {
      alive = false;
      window.removeEventListener('wangpai:download-dir-change', sync);
    };
  }, []);

  const pick = React.useCallback(async () => {
    const picked = await pickDefaultDownloadDir();
    if (picked) {
      setDirName(picked);
      showToast(`已设默认保存文件夹：${picked}`);
    }
  }, []);

  const clear = React.useCallback(async () => {
    await clearDefaultDownloadDir();
    setDirName('');
    showToast('已恢复浏览器默认下载位置');
  }, []);

  return [dirName, pick, clear];
}

function FolderFooter({
  dirName,
  onPick,
  onClear,
}: {
  dirName: string;
  onPick: () => void;
  onClear: () => void;
}) {
  if (!supportsDirectoryPicker()) return null;
  return (
    <div
      style={{
        marginTop: 3,
        paddingTop: 5,
        borderTop: '1px solid var(--border-subtle, var(--border))',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      <button
        type="button"
        onClick={onPick}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          width: '100%',
          padding: '6px 9px',
          border: 0,
          borderRadius: 7,
          background: 'transparent',
          color: 'var(--text-primary)',
          fontSize: 11.5,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, opacity: 0.75 }}>
            <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {dirName ? `存至：${dirName}` : '设置默认文件夹'}
          </span>
        </span>
        <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', flexShrink: 0 }}>
          {dirName ? '更换' : '选择'}
        </span>
      </button>
      {dirName ? (
        <button
          type="button"
          onClick={onClear}
          style={{
            width: '100%',
            padding: '4px 9px',
            border: 0,
            borderRadius: 6,
            background: 'transparent',
            color: 'var(--text-secondary)',
            fontSize: 10.5,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          恢复浏览器默认下载
        </button>
      ) : null}
    </div>
  );
}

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
  const [dirName, pickDir, clearDir] = useDownloadDirName();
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
          <FolderFooter
            dirName={dirName}
            onPick={() => { setOpen(false); void pickDir(); }}
            onClear={() => { setOpen(false); void clearDir(); }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** 带格式选择菜单的单图下载按钮（用于大图预览、电商卡片或作品卡片右上角） */
export function DownloadWithFormatButton({
  url,
  baseName,
  className,
  style,
  label = '下载',
  compact = false,
  iconOnly = false,
  align = 'left',
  dropUp = false,
  onDone,
}: {
  url: string;
  baseName?: string;
  className?: string;
  style?: React.CSSProperties;
  label?: string;
  compact?: boolean;
  iconOnly?: boolean;
  align?: 'left' | 'right';
  dropUp?: boolean;
  onDone?: (fmt: ImageDownloadFormat) => void;
}) {
  const [fmt, setFmt] = useDownloadFormat();
  const [dirName, pickDir, clearDir] = useDownloadDirName();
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
      const res = await downloadMediaWithFormat(url, baseName, targetFmt);
      if (res?.savedToDir) {
        showToast(`已保存到 ${res.savedToDir}/${res.fileName || ''}`);
      } else {
        onDone?.(targetFmt);
      }
    } catch (e: unknown) {
      showToast(`下载失败：${e instanceof Error ? e.message : '请稍后重试'}`);
    } finally {
      setBusy(false);
    }
  };

  const triggerStyle: React.CSSProperties = compact
    ? {
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        whiteSpace: 'nowrap',
        padding: '0 8px',
        ...style,
      }
    : {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        whiteSpace: 'nowrap',
        ...style,
      };

  return (
    <div
      ref={wrapRef}
      style={{
        position: iconOnly ? 'static' : 'relative',
        display: 'inline-flex',
        alignItems: 'center',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={className}
        disabled={busy}
        aria-label={label}
        title={`选择格式并下载（当前：${fmt === 'original' ? '原图' : fmt.toUpperCase()}）`}
        style={iconOnly ? style : triggerStyle}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        {iconOnly ? (
          <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" />
          </svg>
        ) : compact ? (
          <>
            <span>{busy ? '转换中' : label}</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ opacity: 0.7 }}>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </>
        ) : (
          <>
            <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" />
            </svg>
            <span>{busy ? '转换中…' : label}</span>
          </>
        )}
      </button>

      {open ? (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            ...(align === 'right' ? { right: iconOnly ? 8 : 0 } : { left: 0 }),
            ...(dropUp
              ? { bottom: 'calc(100% + 6px)' }
              : iconOnly
                ? { top: 40 }
                : { top: 'calc(100% + 6px)' }),
            minWidth: 172,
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
          <FolderFooter
            dirName={dirName}
            onPick={() => { setOpen(false); void pickDir(); }}
            onClear={() => { setOpen(false); void clearDir(); }}
          />
        </div>
      ) : null}
    </div>
  );
}
