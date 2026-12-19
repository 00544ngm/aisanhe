'use client';

import React from 'react';
import { fileToDataUrl, type GenImage } from './api';
import { loadAllModeLabels, loadSourceRefs, normalizeSourceKey, saveSourceRefs } from './sourceRefStore';
import { DownloadWithFormatButton, FormatSelectPill, useDownloadFormat } from '@/components/ui/DownloadFormatMenu';
import { downloadFilesAsZip } from '@/lib/zip-download';
import { downloadMediaWithFormat } from '@/lib/image-download';

type Props = {
  tiles: GenImage[];
  busy: boolean;
  prompt: string;
  modelLabel: string;
  onUseTemplate: (tpl: { prompt: string; model: string }) => void;
  onRemove: (key: string) => void;
  onReuse: (tile: GenImage, withImage?: boolean) => void;
  onDownload: (tile: GenImage) => void;
  onAnnotate?: (tile: GenImage) => void;
  onFeedback?: (tile: GenImage, rating: 'up' | 'down') => void;
  feedbackMap?: Record<string, 'up' | 'down'>;
  /** 卡片快捷动作条（常驻显示）。异步：需要先把图片转成 dataURL 再填到左栏。 */
  onQuickAction?: (tile: GenImage, action: 'upscale' | 'editText' | 'removeWatermark' | 'toTask' | 'zoom' | 'cutout') => void | Promise<void>;
};

const TPL_KEY = 'ecommerce-templates-v1';
type Template = { id: string; label: string; prompt: string; model: string; at: number };

const keyOf = (t: GenImage) => t.id || t.url;

function formatShortModel(model?: string): string {
  if (!model) return '';
  const cleaned = model
    .split(/\s*[·•–—]\s*|\s+-\s+/)
    .filter((part) => {
      const p = part.trim();
      if (!p) return false;
      if (/^(?:\d+(?:\.\d+)?[kKpP]|hd|uhd|fhd|sd|标清|高清|超清)$/i.test(p)) return false;
      if (/^(?:文生|图生|多图生|文生图|图生图|文生\/多图生|文生\/图生|多图|生图)$/i.test(p)) return false;
      return true;
    })
    .join(' · ')
    .trim();
  return cleaned || model;
}

function formatTileTime(raw?: string | number): string {
  if (raw == null || raw === '') return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return sameDay ? hm : `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`;
}

function formatFullTime(raw?: string | number): string {
  if (raw == null || raw === '') return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function PendingTimer({ startedAt, busy }: { startedAt?: string | number; busy: boolean }) {
  const startMs = React.useMemo(() => {
    if (startedAt != null && startedAt !== '') {
      const t = new Date(startedAt).getTime();
      if (!Number.isNaN(t)) return t;
    }
    return Date.now();
  }, [startedAt]);
  const [sec, setSec] = React.useState(() => Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
  React.useEffect(() => {
    const id = window.setInterval(() => {
      setSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [startMs]);
  return <>{busy ? `正在生成 ${sec}s…` : `排队生成中 ${sec}s…`}</>;
}

export function Canvas({ tiles, busy, prompt, modelLabel, onUseTemplate, onRemove, onReuse, onDownload, onAnnotate, onFeedback, feedbackMap, onQuickAction }: Props) {
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = React.useState(1);
  /* 点图片看大图 */
  const [openTile, setOpenTile] = React.useState<GenImage | null>(null);
  const [pan, setPan] = React.useState({ x: 0, y: 0 });
  const zoomRef = React.useRef(1);
  const panRef = React.useRef({ x: 0, y: 0 });
  zoomRef.current = zoom;
  panRef.current = pan;
  const [panning, setPanning] = React.useState(false);
  const [panMode, setPanMode] = React.useState(false);
  const [spacePan, setSpacePan] = React.useState(false);
  const [filter, setFilter] = React.useState<'all' | 'done' | 'failed'>('all');
  const [onlyFav, setOnlyFav] = React.useState(false);
  const [listMode, setListMode] = React.useState(false);
  const [selecting, setSelecting] = React.useState(false);
  const [selectedKeys, setSelectedKeys] = React.useState<string[]>([]);
  const [batchDownloading, setBatchDownloading] = React.useState(false);
  const [downloadFmt, setDownloadFmt] = useDownloadFormat();
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [libTab, setLibTab] = React.useState<'works' | 'templates' | 'expired'>('works');
  const [templates, setTemplates] = React.useState<Template[]>([]);
  const [favs, setFavs] = React.useState<Record<string, boolean>>({});
  const [mm, setMm] = React.useState({ w: 44, h: 30, x: 12, y: 12 });
  const drag = React.useRef<{ pointerId: number; x: number; y: number; px: number; py: number } | null>(null);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(TPL_KEY);
      if (raw) setTemplates(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  const saveTemplates = (next: Template[]) => {
    setTemplates(next);
    try { localStorage.setItem(TPL_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const [previewZoom, setPreviewZoom] = React.useState(1);
  const [copiedPrompt, setCopiedPrompt] = React.useState(false);
  const [modeLabelMap, setModeLabelMap] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    let alive = true;
    void loadAllModeLabels().then((m) => {
      if (alive && Object.keys(m).length) setModeLabelMap(m);
    });
    return () => { alive = false; };
  }, [tiles.length]);

  const modeOfTile = (t: GenImage): string => {
    if (t.modeLabel) return t.modeLabel;
    const key = normalizeSourceKey(t.url);
    return (key && modeLabelMap[key]) || '';
  };

  React.useEffect(() => {
    setPreviewZoom(1);
    setCopiedPrompt(false);
  }, [openTile]);

  const [detailMode, setDetailMode] = React.useState<'prompt' | 'compare'>('prompt');
  const [compareIdx, setCompareIdx] = React.useState(0);
  const [resolvedRefs, setResolvedRefs] = React.useState<string[]>([]);
  const compareFileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setDetailMode('prompt');
    setCompareIdx(0);
    if (!openTile) {
      setResolvedRefs([]);
      return;
    }
    const inlineRefs = Array.isArray(openTile.sourceRefs) ? openTile.sourceRefs.filter(Boolean) : [];
    setResolvedRefs(inlineRefs);
    let alive = true;
    if (!inlineRefs.length && openTile.url && openTile.kind !== 'video') {
      void loadSourceRefs(openTile.url).then((saved) => {
        if (alive && saved.length) setResolvedRefs(saved);
      });
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenTile(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [openTile]);

  const addLocalCompareFile = async (files: FileList | null) => {
    if (!files?.length || !openTile?.url) return;
    const picked = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, 4);
    if (!picked.length) return;
    const urls = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    setResolvedRefs((prev) => {
      const next = Array.from(new Set([...urls, ...prev])).slice(0, 6);
      void saveSourceRefs(openTile.url, next);
      return next;
    });
    setCompareIdx(0);
  };

  const [expandedTools, setExpandedTools] = React.useState<Set<string>>(() => new Set());
  const toggleTileTools = (id: string) => {
    setExpandedTools((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expired = tiles.filter((t) => t.status === 'failed');

  const clampZoom = (z: number) => Math.min(3, Math.max(0.2, Number(z.toFixed(2))));

  // 空格键按住临时启用抓手，松开恢复（输入法/文本框内不拦截）
  React.useEffect(() => {
    const isEditing = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !isEditing(e.target)) {
        e.preventDefault();
        setSpacePan(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePan(false);
    };
    const onBlur = () => setSpacePan(false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  React.useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      // 触控板双指平移 / Shift+滚轮平滑移动；Ctrl+滚轮或普通滚轮以鼠标为中心缩放
      const rect = el.getBoundingClientRect();
      const mx = event.clientX - rect.left;
      const my = event.clientY - rect.top;
      const prevZoom = zoomRef.current;
      const prevPan = panRef.current;
      const factor = event.deltaY > 0 ? 0.92 : 1.08;
      const nextZoom = clampZoom(prevZoom * factor);
      if (nextZoom === prevZoom) return;
      const nextPan = {
        x: mx - ((mx - prevPan.x) / prevZoom) * nextZoom,
        y: my - ((my - prevPan.y) / prevZoom) * nextZoom,
      };
      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      setZoom(nextZoom);
      setPan(nextPan);
    };
    void onWheel;
    return undefined;
  }, []);

  const fit = React.useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const cols = Math.max(1, Math.floor((el.clientWidth - 56) / 298));
    const rows = Math.max(1, Math.ceil(tiles.length / cols));
    const w = 56 + cols * 298;
    const h = 56 + rows * 340;
    const next = clampZoom(Math.min(el.clientWidth / w, el.clientHeight / h));
    setZoom(next);
    setPan({ x: 0, y: 0 });
  }, [tiles.length]);

  React.useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const MW = 118;
    const MH = 74;
    const VW = 2400;
    const VH = 1600;
    const vr = el.getBoundingClientRect();
    const cw = Math.max(1, VW * zoom);
    const ch = Math.max(1, VH * zoom);
    const w = Math.max(12, Math.min(MW, (vr.width / cw) * MW));
    const h = Math.max(10, Math.min(MH, (vr.height / ch) * MH));
    const x = Math.min(MW - w, Math.max(0, (-pan.x / cw) * MW));
    const y = Math.min(MH - h, Math.max(0, (-pan.y / ch) * MH));
    setMm({ w, h, x: 7 + x, y: 7 + y });
  }, [pan.x, pan.y, zoom, tiles.length]);

  const visible = tiles.filter((t) => {
    if (onlyFav && !favs[keyOf(t)]) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${t.prompt || ''} ${t.model || ''} ${t.id || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filter === 'all') return true;
    if (filter === 'done') return t.status === 'done';
    return t.status === 'failed';
  });

  const toggleSelectKey = (k: string) => {
    setSelectedKeys((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));
  };

  const downloadSelectedBatch = async () => {
    if (!selectedKeys.length || batchDownloading) return;
    const picked = visible.filter((t) => selectedKeys.includes(keyOf(t)) && t.url);
    if (!picked.length) return;
    setBatchDownloading(true);
    try {
      if (picked.length === 1) {
        await downloadMediaWithFormat(picked[0].url, (picked[0].prompt || picked[0].id || 'ecommerce').slice(0, 28), downloadFmt);
      } else {
        await downloadFilesAsZip(
          picked.map((t, idx) => ({
            url: t.url,
            baseName: `${idx + 1}_${(t.prompt || t.id || 'ecommerce').slice(0, 24)}`,
          })),
          `sanhe-ecommerce-${picked.length}.zip`,
          downloadFmt,
        );
      }
    } finally {
      setBatchDownloading(false);
    }
  };

  const effectivePan = panMode || spacePan;

  const onPointerDown = (event: React.PointerEvent) => {
    const isMiddle = event.button === 1;
    const isPrimaryPan = effectivePan && event.button === 0;
    if (!isMiddle && !isPrimaryPan) return;
    // 阻止中键触发浏览器自动滚屏、阻止拖拽选中文字导致画面跳走
    event.preventDefault();
    const el = viewportRef.current;
    if (!el) return;
    try { el.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    setPanning(true);
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      px: panRef.current.x,
      py: panRef.current.y,
    };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.pointerId) return;
    event.preventDefault();
    const next = { x: d.px + (event.clientX - d.x), y: d.py + (event.clientY - d.y) };
    panRef.current = next;
    setPan(next);
  };
  const endDrag = (event?: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (event && event.pointerId !== d.pointerId) return;
    const el = viewportRef.current;
    if (el) {
      try { if (el.hasPointerCapture(d.pointerId)) el.releasePointerCapture(d.pointerId); } catch { /* ignore */ }
    }
    drag.current = null;
    setPanning(false);
  };

  return (
    <section className="ec-canvas" aria-label="画布">
      <div className="generate-main-toolbar ec-works-bar">
        <div className="generate-toolbar-tabs" role="tablist" aria-label="作品">
          {([
            ['works', '我的作品', tiles.length],
            ['templates', '我的模板', templates.length],
            ['expired', '到期图片', expired.length],
          ] as const).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              className={`generate-toolbar-seg${libTab === key ? ' is-active' : ''}`}
              role="tab"
              aria-selected={libTab === key}
              onClick={() => setLibTab(key)}
            >
              {label}<span className="generate-toolbar-tab-count">{count}</span>
            </button>
          ))}
        </div>
        <div className="generate-toolbar-actions">
          {searchOpen ? (
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索提示词或模型…"
              autoFocus
              style={{
                height: 28,
                width: 150,
                padding: '0 8px',
                borderRadius: 7,
                border: '1px solid var(--border)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: 12,
                outline: 'none',
              }}
            />
          ) : null}
          <button
            type="button"
            className={`generate-toolbar-seg${filter !== 'all' ? ' is-active' : ''}`}
            onClick={() => setFilter((f) => (f === 'all' ? 'done' : f === 'done' ? 'failed' : 'all'))}
            title="切换筛选：全部 / 已完成 / 失败"
          >
            {filter === 'all' ? '全部' : filter === 'done' ? '已完成' : '失败'}
          </button>
          <button
            type="button"
            className={`generate-toolbar-seg${selecting ? ' is-active' : ''}`}
            aria-pressed={selecting}
            onClick={() => {
              setSelecting((v) => {
                if (v) setSelectedKeys([]);
                return !v;
              });
            }}
            title="多选作品（批量打包下载或移出）"
          >
            {selecting ? '完成' : '选择'}
          </button>
          <button
            type="button"
            className="generate-toolbar-fav"
            data-on={onlyFav}
            aria-pressed={onlyFav}
            onClick={() => setOnlyFav((v) => !v)}
            aria-label="只看收藏"
            title="只看收藏"
            style={onlyFav ? { color: 'var(--accent-pink, #ff58ae)' } : undefined}
          >
            {onlyFav ? '♥' : '♡'}
          </button>
          <button
            type="button"
            className={`generate-toolbar-seg${listMode ? ' is-active' : ''}`}
            aria-pressed={listMode}
            onClick={() => setListMode((v) => !v)}
            title={listMode ? '切换宫格视图' : '切换列表视图'}
          >
            {listMode ? '☰' : '▦'}
          </button>
          <button
            type="button"
            className={`generate-toolbar-seg${searchOpen ? ' is-active' : ''}`}
            aria-label="搜索作品"
            title="搜索作品"
            onClick={() => {
              setSearchOpen((v) => {
                if (v) setSearchQuery('');
                return !v;
              });
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
            </svg>
          </button>
        </div>
      </div>
      {libTab === 'works' ? (
      <div
        ref={viewportRef}
        className="ec-viewport ec-viewport-grid"
      >
        {!visible.length ? (
          <div className="ec-lib" style={{ pointerEvents: 'none' }}>
            <div className="ec-lib-empty">
              {!tiles.length
                ? '还没有作品 — 左侧生成后，图片会出现在这里。'
                : onlyFav
                  ? '还没有收藏的作品 — 点作品卡右上角 ♡ 收藏后再看这里。'
                  : `当前筛选是「${filter === 'done' ? '已完成' : '失败'}」，没有符合条件的作品，点顶部按钮切回「全部」。`}
            </div>
          </div>
        ) : null}
        <div ref={stageRef} className="ec-stage ec-stage-grid" data-list={listMode}>
          {visible.map((tile) => {
            const k = keyOf(tile);
            const isSel = selectedKeys.includes(k);
            return (
            <article
              className="ec-tile"
              key={k}
              onClick={selecting ? () => toggleSelectKey(k) : undefined}
              style={selecting ? {
                cursor: 'pointer',
                outline: isSel ? '2px solid var(--text-primary)' : undefined,
                outlineOffset: isSel ? 2 : undefined,
              } : undefined}
            >
              <header
                className="ec-tile-head"
                style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4, height: 'auto', padding: '7px 10px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, minWidth: 0 }}>
                  <span
                    title={tile.createdAt ? `${tile.model || ''} · ${formatFullTime(tile.createdAt)}` : tile.model || ''}
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flex: '1 1 auto', fontSize: 12, fontWeight: 500 }}
                  >
                    {tile.status === 'pending'
                      ? tile.kind === 'video' ? '视频生成中' : '生成中'
                      : tile.status === 'failed'
                      ? '生成失败'
                      : formatShortModel(tile.model) || (tile.kind === 'video' ? '生成视频' : '生成图片')}
                  </span>
                  <span style={{ display: 'flex', gap: 2, alignItems: 'center', flexShrink: 0 }}>
                    {tile.status !== 'pending' && onFeedback ? (
                      <>
                        <button
                          type="button"
                          className="ec-ghost"
                          onClick={() => onFeedback(tile, 'up')}
                          title="点赞（好用，可写备注或贴截图）"
                          style={{
                            padding: '0 5px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            color: feedbackMap?.[keyOf(tile)] === 'up' ? 'var(--text-primary)' : undefined,
                            opacity: feedbackMap?.[keyOf(tile)] === 'up' ? 1 : 0.68,
                          }}
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill={feedbackMap?.[keyOf(tile)] === 'up' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M7 10v12" /><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          className="ec-ghost"
                          onClick={() => onFeedback(tile, 'down')}
                          title="反馈问题（可写原因或 Ctrl+V 贴截图）"
                          style={{
                            padding: '0 5px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            color: feedbackMap?.[keyOf(tile)] === 'down' ? 'var(--text-primary)' : undefined,
                            opacity: feedbackMap?.[keyOf(tile)] === 'down' ? 1 : 0.68,
                          }}
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill={feedbackMap?.[keyOf(tile)] === 'down' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M17 14V2" /><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
                          </svg>
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      className="ec-ghost"
                      onClick={() => setFavs((m) => ({ ...m, [keyOf(tile)]: !m[keyOf(tile)] }))}
                      title={favs[keyOf(tile)] ? '取消收藏' : '收藏'}
                      style={{ color: favs[keyOf(tile)] ? '#ff2f92' : undefined }}
                    >
                      {favs[keyOf(tile)] ? '♥' : '♡'}
                    </button>
                    <button type="button" className="ec-ghost" onClick={() => onRemove(keyOf(tile))} title="移除">×</button>
                  </span>
                </div>
                {tile.status !== 'pending' && (modeOfTile(tile) || tile.createdAt) ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, minHeight: 17 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                      {modeOfTile(tile) ? (
                        <span
                          style={{
                            fontSize: 10,
                            lineHeight: 1.25,
                            padding: '1px 6px',
                            borderRadius: 5,
                            background: 'color-mix(in srgb, var(--accent-pink, #ff58ae) 15%, var(--bg-secondary))',
                            border: '1px solid color-mix(in srgb, var(--accent-pink, #ff58ae) 36%, var(--border))',
                            color: 'var(--text-primary)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {modeOfTile(tile)}
                        </span>
                      ) : null}
                    </span>
                    {tile.createdAt ? (
                      <span
                        title={formatFullTime(tile.createdAt)}
                        style={{
                          flex: '0 0 auto',
                          fontSize: 10.5,
                          color: 'var(--text-muted, #8a8d94)',
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatTileTime(tile.createdAt)}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </header>
              <div className="ec-tile-media">
                {tile.status === 'pending' ? (
                  <div className="ec-curtain" aria-live="polite">
                    <div className="ec-curtain-glow" />
                    <div className="ec-curtain-brand">SanHe</div>
                    <div className="ec-curtain-bar"><span /></div>
                    <div className="ec-curtain-text"><PendingTimer startedAt={tile.createdAt} busy={busy} /></div>
                  </div>
                ) : tile.status === 'failed' ? (
                  <div className="ec-tile-pending" style={{ color: '#c62828' }}>{tile.error || '生成失败'}</div>
                ) : tile.kind === 'video' ? (
                  <video src={tile.url} controls playsInline preload="metadata" />
                ) : (
                  <img
                    src={tile.url}
                    alt={tile.prompt || '生成结果'}
                    loading="lazy"
                    style={{ cursor: 'zoom-in' }}
                    onClick={() => setOpenTile(tile)}
                    title="点击查看大图"
                  />
                )}
              </div>
              <footer className="ec-tile-foot" style={{ justifyContent: 'space-between' }} onClick={(e) => { if (selecting) e.stopPropagation(); }}>
                <span style={{ display: 'flex', gap: 4, flex: '1 1 auto', justifyContent: 'space-between', alignItems: 'center' }}>
                  {tile.kind !== 'video' && tile.status !== 'pending' && tile.status !== 'failed' && onAnnotate ? (
                    <button type="button" className="ec-ghost" style={{ whiteSpace: 'nowrap', padding: '0 6px' }} onClick={() => onAnnotate(tile)}>标注</button>
                  ) : null}
                  {/* 复用拆成两个：默认只回填提示词+模型；带「+图」的连同这张结果图一起进参考位。
                      分开是因为两者结果完全不同 —— 带图会走图生图，不带图是纯文生图重来。 */}
                  <button
                    type="button"
                    className="ec-ghost"
                    style={{ whiteSpace: 'nowrap', padding: '0 6px' }}
                    title="把提示词和模型填回左栏，参考图保持不变"
                    onClick={() => onReuse(tile, false)}
                  >
                    复用
                  </button>
                  <button
                    type="button"
                    className="ec-ghost"
                    style={{ whiteSpace: 'nowrap', padding: '0 5px' }}
                    title="连同这张图一起复用（填进参考图，走图生图）"
                    onClick={() => onReuse(tile, true)}
                  >
                    +图
                  </button>
                  {tile.kind !== 'video' && tile.url ? (
                    <DownloadWithFormatButton
                      url={tile.url}
                      baseName={(tile.prompt || tile.id || 'ecommerce').slice(0, 28)}
                      className="ec-ghost"
                      label="下载"
                      compact
                      align="right"
                    />
                  ) : (
                    <button type="button" className="ec-ghost" style={{ whiteSpace: 'nowrap', padding: '0 6px' }} onClick={() => onDownload(tile)}>下载</button>
                  )}
                  {tile.status === 'done' && tile.kind !== 'video' && onQuickAction ? (
                    <button
                      type="button"
                      className="ec-ghost"
                      aria-expanded={expandedTools.has(keyOf(tile))}
                      title={expandedTools.has(keyOf(tile)) ? '收起更多工具' : '展开更多工具（抠图/高清/去水印等）'}
                      style={{
                        whiteSpace: 'nowrap',
                        padding: '0 6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2,
                      }}
                      onClick={() => toggleTileTools(keyOf(tile))}
                    >
                      <span>更多</span>
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        style={{
                          transform: expandedTools.has(keyOf(tile)) ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform .16s ease',
                        }}
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                  ) : null}
                </span>
              </footer>
              {/* 快捷动作条按单张卡片独立展开/收起，默认收起保持卡片整齐利落 */}
              {tile.status === 'done' && tile.kind !== 'video' && onQuickAction && expandedTools.has(keyOf(tile)) ? (
                <div className="ec-tile-quick" onClick={(e) => { if (selecting) e.stopPropagation(); }}>
                  <button type="button" onClick={() => onQuickAction(tile, 'cutout')}>抠图/PSD</button>
                  <button type="button" onClick={() => onQuickAction(tile, 'upscale')}>变高清</button>
                  <button type="button" onClick={() => onQuickAction(tile, 'editText')}>编辑文字</button>
                  <button type="button" onClick={() => onQuickAction(tile, 'removeWatermark')}>去除水印</button>
                  <button type="button" onClick={() => onQuickAction(tile, 'toTask')}>添加到左侧任务</button>
                  <button type="button" onClick={() => setOpenTile(tile)}>放大查看</button>
                </div>
              ) : null}
            </article>
            );
          })}
        </div>
      </div>
      ) : libTab === 'templates' ? (
        <div className="ec-lib">
          <div className="ec-lib-head">
            <strong>我的模板</strong>
            <button
              type="button"
              className="ec-seg-btn"
              disabled={!prompt.trim()}
              onClick={() => {
                const label = prompt.trim().slice(0, 18) || '未命名模板';
                saveTemplates([{ id: `tpl-${Date.now()}`, label, prompt, model: modelLabel, at: Date.now() }, ...templates]);
                setLibTab('templates');
              }}
            >
              存当前提示词
            </button>
          </div>
          {templates.length ? (
            <div className="ec-lib-grid">
              {templates.map((tpl) => (
                <article className="ec-lib-card" key={tpl.id}>
                  <div className="ec-lib-card-title">{tpl.label}</div>
                  <div className="ec-lib-card-sub">{tpl.model || '未记录模型'} · {new Date(tpl.at).toLocaleDateString()}</div>
                  <p className="ec-lib-card-prompt">{tpl.prompt}</p>
                  <div className="ec-lib-card-foot">
                    <button type="button" className="ec-ghost" onClick={() => onUseTemplate({ prompt: tpl.prompt, model: tpl.model })}>套用</button>
                    <button type="button" className="ec-ghost" onClick={() => saveTemplates(templates.filter((x) => x.id !== tpl.id))}>删除</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="ec-lib-empty">还没有模板。在左侧写好提示词后点「存当前提示词」，就能在任意模块一键套用。</div>
          )}
        </div>
      ) : (
        <div className="ec-lib">
          <div className="ec-lib-head"><strong>到期 / 失败图片</strong></div>
          {expired.length ? (
            <div className="ec-lib-grid">
              {expired.map((t) => (
                <article className="ec-lib-card" key={keyOf(t)}>
                  <div className="ec-lib-card-title">{t.error || '生成失败'}</div>
                  <div className="ec-lib-card-sub">{t.model || '模型'} · {t.prompt ? t.prompt.slice(0, 40) : '无提示词'}</div>
                  <div className="ec-lib-card-foot">
                    <button type="button" className="ec-ghost" onClick={() => onReuse(t, false)}>复用提示词</button>
                    <button type="button" className="ec-ghost" onClick={() => onRemove(keyOf(t))}>清理</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="ec-lib-empty">暂时没有到期或失败的图片。图片默认保留 7 天，到期后会自动清理。</div>
          )}
        </div>
      )}

      {/* 多选底部毛玻璃悬浮胶囊岛 */}
      {selecting ? (
        <div className="wp-batch-island">
          <span className="wp-batch-count">
            已选 <strong>{selectedKeys.length}</strong> 项
          </span>
          <span className="wp-batch-divider" aria-hidden="true" />
          <button
            type="button"
            className="wp-batch-btn"
            onClick={() => {
              const all = visible.map(keyOf);
              setSelectedKeys((prev) => (prev.length === all.length ? [] : all));
            }}
          >
            {selectedKeys.length === visible.length && visible.length > 0 ? '取消全选' : `全选(${visible.length})`}
          </button>
          <FormatSelectPill format={downloadFmt} onChange={setDownloadFmt} dropUp />
          <button
            type="button"
            className="wp-batch-btn wp-batch-btn--primary"
            disabled={!selectedKeys.length || batchDownloading}
            onClick={() => void downloadSelectedBatch()}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" />
            </svg>
            {batchDownloading ? '打包中…' : selectedKeys.length > 1 ? '打包下载' : '下载'}
          </button>
          <button
            type="button"
            className="wp-batch-btn wp-batch-btn--danger"
            disabled={!selectedKeys.length}
            onClick={() => {
              for (const k of selectedKeys) onRemove(k);
              setSelectedKeys([]);
            }}
          >
            移出
          </button>
          <button
            type="button"
            className="wp-batch-btn wp-batch-btn--ghost"
            onClick={() => { setSelecting(false); setSelectedKeys([]); }}
          >
            取消
          </button>
        </div>
      ) : null}

      {/* 点图看大图：与全站统一的原生双栏详情弹窗（支持「提示词 / 1:1 原图对比」一键切换） */}
      {openTile ? (() => {
        const compareRefs = openTile.kind !== 'video' ? resolvedRefs : [];
        const canCompare = openTile.kind !== 'video';
        const isCompare = canCompare && detailMode === 'compare';
        const activeRef = compareRefs[Math.min(compareIdx, Math.max(0, compareRefs.length - 1))] || '';
        return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="作品预览"
          className="explore-detail-backdrop"
          style={{ opacity: 1, zIndex: 3000 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpenTile(null);
          }}
        >
          <div
            className="explore-detail-shell"
            data-compare={isCompare ? '1' : '0'}
            style={{ opacity: 1, transform: 'none', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
          >
            {canCompare ? (
              <div className="wp-detail-mode-switch" role="tablist" aria-label="详情视图切换">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isCompare}
                  data-active={!isCompare ? '1' : '0'}
                  onClick={() => setDetailMode('prompt')}
                >
                  提示词
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isCompare}
                  data-active={isCompare ? '1' : '0'}
                  onClick={() => setDetailMode('compare')}
                >
                  原图对比
                </button>
              </div>
            ) : null}
            <button
              type="button"
              className="explore-detail-close"
              aria-label="关闭"
              title="关闭 (Esc)"
              onClick={() => setOpenTile(null)}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
            <section
              className="explore-detail-stage"
              style={{ position: 'relative' }}
              onWheel={(e) => {
                if (openTile.kind === 'video') return;
                e.preventDefault();
                setPreviewZoom((z) => Math.max(0.5, Math.min(2.5, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2)))));
              }}
            >
              {isCompare ? <span className="wp-compare-badge">生成图</span> : null}
              <div className="explore-detail-media-frame" style={{ overflow: 'hidden' }}>
                {openTile.kind === 'video' ? (
                  <video className="explore-detail-media" src={openTile.url} controls autoPlay loop playsInline />
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    className="explore-detail-media"
                    src={openTile.url}
                    alt={openTile.prompt || '生成结果'}
                    style={{
                      transform: `scale(${previewZoom})`,
                      transition: 'transform .14s ease',
                    }}
                  />
                )}
              </div>
              {openTile.kind !== 'video' ? (
                <div
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: 14,
                    transform: 'translateX(-50%)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(15, 18, 24, .72)',
                    backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255, 255, 255, .14)',
                    color: '#fff',
                    fontSize: 12,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    style={{ border: 0, background: 'transparent', color: '#fff', cursor: 'pointer', padding: '0 4px', fontSize: 14 }}
                    aria-label="缩小"
                  >
                    −
                  </button>
                  <span style={{ minWidth: 42, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                    {Math.round(previewZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                    style={{ border: 0, background: 'transparent', color: '#fff', cursor: 'pointer', padding: '0 4px', fontSize: 14 }}
                    aria-label="放大"
                  >
                    +
                  </button>
                  {previewZoom !== 1 ? (
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(1)}
                      style={{ border: 0, background: 'rgba(255,255,255,.14)', color: '#fff', cursor: 'pointer', padding: '1px 7px', borderRadius: 999, fontSize: 11 }}
                    >
                      重置
                    </button>
                  ) : null}
                </div>
              ) : null}
            </section>

            {isCompare ? (
              <section
                className="explore-detail-stage wp-compare-stage"
                style={{ position: 'relative' }}
                onWheel={(e) => {
                  if (!activeRef) return;
                  e.preventDefault();
                  setPreviewZoom((z) => Math.max(0.5, Math.min(2.5, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2)))));
                }}
                onDragOver={(e) => {
                  if (!e.dataTransfer?.types?.includes('Files')) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  void addLocalCompareFile(e.dataTransfer?.files || null);
                }}
              >
                <span className="wp-compare-badge">
                  {compareRefs.length > 1
                    ? `${compareIdx === 0 ? '对比原图' : '商品参考图'} ${compareIdx + 1}/${compareRefs.length}`
                    : '参考原图'}
                </span>
                <input
                  ref={compareFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    void addLocalCompareFile(e.target.files);
                    e.currentTarget.value = '';
                  }}
                />
                {activeRef ? (
                  <div className="explore-detail-media-frame" style={{ overflow: 'hidden' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className="explore-detail-media"
                      src={activeRef}
                      alt="参考原图"
                      style={{
                        transform: `scale(${previewZoom})`,
                        transition: 'transform .14s ease',
                      }}
                    />
                  </div>
                ) : (
                  <div className="wp-compare-empty">
                    <button
                      type="button"
                      className="wp-compare-pick-btn"
                      onClick={() => compareFileInputRef.current?.click()}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="3" y="3" width="18" height="18" rx="3" />
                        <circle cx="9" cy="9" r="2" />
                        <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                      </svg>
                      <span>选择或拖入原图进行 1:1 对比</span>
                      <small>历史旧图未记录原图时可手动关联，之后自动记住</small>
                    </button>
                  </div>
                )}
                {activeRef ? (
                  <div className="wp-compare-thumbs">
                    {compareRefs.map((refUrl, idx) => (
                      <button
                        key={`${idx}-${refUrl.slice(-14)}`}
                        type="button"
                        className="wp-compare-thumb"
                        data-active={idx === compareIdx ? '1' : '0'}
                        onClick={() => setCompareIdx(idx)}
                        title={`切换参考图 ${idx + 1}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={refUrl} alt={`参考图 ${idx + 1}`} />
                      </button>
                    ))}
                    <button
                      type="button"
                      className="wp-compare-thumb wp-compare-thumb--add"
                      onClick={() => compareFileInputRef.current?.click()}
                      title="添加本地原图对比"
                      aria-label="添加本地原图对比"
                    >
                      +
                    </button>
                  </div>
                ) : null}
              </section>
            ) : (
            <aside className="explore-detail-panel">
              <div className="explore-detail-author">
                <div className="explore-detail-avatar">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt="" loading="lazy" src="/logo.png" />
                </div>
                <div className="explore-detail-author-copy">
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span>{formatShortModel(openTile.model) || '作品详情'}</span>
                    {modeOfTile(openTile) ? (
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 600,
                          lineHeight: 1.25,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: 'color-mix(in srgb, var(--accent-pink, #ff58ae) 16%, var(--bg-secondary))',
                          border: '1px solid color-mix(in srgb, var(--accent-pink, #ff58ae) 40%, var(--border))',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {modeOfTile(openTile)}
                      </span>
                    ) : null}
                  </strong>
                  <span>
                    {[
                      openTile.model && openTile.model !== formatShortModel(openTile.model) ? openTile.model : '电商生成作品',
                      openTile.createdAt ? formatFullTime(openTile.createdAt) : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
              </div>

              <div className="explore-detail-panel-scroll">
                <div className="explore-detail-engagement" style={{ gap: 8, flexWrap: 'wrap' }}>
                  {openTile.kind !== 'video' && openTile.url ? (
                    <DownloadWithFormatButton
                      url={openTile.url}
                      baseName={(openTile.prompt || openTile.id || 'ecommerce').slice(0, 28)}
                      className="explore-detail-plain-action"
                      label="下载"
                      align="left"
                    />
                  ) : (
                    <button type="button" className="explore-detail-plain-action" onClick={() => onDownload(openTile)}>
                      下载
                    </button>
                  )}
                  <button
                    type="button"
                    className="explore-detail-plain-action"
                    onClick={() => {
                      onReuse(openTile, false);
                      setOpenTile(null);
                    }}
                  >
                    复用提示词
                  </button>
                  <button
                    type="button"
                    className="explore-detail-plain-action"
                    onClick={() => {
                      onReuse(openTile, true);
                      setOpenTile(null);
                    }}
                  >
                    +当参考
                  </button>
                  {openTile.kind !== 'video' && onAnnotate ? (
                    <button
                      type="button"
                      className="explore-detail-plain-action"
                      onClick={() => {
                        onAnnotate(openTile);
                        setOpenTile(null);
                      }}
                    >
                      标注
                    </button>
                  ) : null}
                </div>

                {openTile.prompt ? (
                  <section className="explore-detail-section">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <h3 style={{ margin: 0 }}>提示词</h3>
                      <button
                        type="button"
                        className="ec-ghost"
                        style={{ height: 24, padding: '0 8px', fontSize: 11.5 }}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(openTile.prompt || '');
                            setCopiedPrompt(true);
                            window.setTimeout(() => setCopiedPrompt(false), 1600);
                          } catch { /* ignore */ }
                        }}
                      >
                        {copiedPrompt ? '已复制' : '复制'}
                      </button>
                    </div>
                    <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.65, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {openTile.prompt}
                    </p>
                  </section>
                ) : null}

                {openTile.status === 'done' && openTile.kind !== 'video' && onQuickAction ? (
                  <section className="explore-detail-section">
                    <h3>快捷工具</h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {([
                        ['cutout', '抠图/PSD'],
                        ['upscale', '变高清'],
                        ['editText', '编辑文字'],
                        ['removeWatermark', '去除水印'],
                        ['toTask', '添加到左侧任务'],
                      ] as const).map(([act, label]) => (
                        <button
                          key={act}
                          type="button"
                          className="ec-ghost"
                          style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                          onClick={() => {
                            onQuickAction(openTile, act);
                            setOpenTile(null);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            </aside>
            )}
          </div>
        </div>
        );
      })() : null}
    </section>
  );
}
