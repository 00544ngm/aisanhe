'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { fileToDataUrl, submitImage, urlToDataUrl, type GenImage } from './api';
import { BRUSH_COLORS, BRUSH_WIDTHS, cropStrokesBounds, renderAnnotatedImage, type BrushStroke } from './localEdit';
import { saveSourceRefs } from './sourceRefStore';

type Props = {
  tiles: GenImage[];
  activeModel: string;
  onClose: () => void;
  onCompleted: (newTiles: GenImage[], failedCount: number) => void;
};

function detectClosestRatio(dataUrl: string): Promise<string> {
  const candidates = [
    { label: '1:1', r: 1 },
    { label: '3:4', r: 3 / 4 },
    { label: '4:3', r: 4 / 3 },
    { label: '2:3', r: 2 / 3 },
    { label: '3:2', r: 3 / 2 },
    { label: '9:16', r: 9 / 16 },
    { label: '16:9', r: 16 / 9 },
  ];
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) return resolve('1:1');
      const actual = img.naturalWidth / img.naturalHeight;
      let best = candidates[0];
      let minDiff = Math.abs(actual - best.r);
      for (const c of candidates) {
        const diff = Math.abs(actual - c.r);
        if (diff < minDiff) {
          minDiff = diff;
          best = c;
        }
      }
      resolve(best.label);
    };
    img.onerror = () => resolve('1:1');
    img.src = dataUrl;
  });
}

function BrushCanvas({
  src,
  alt,
  strokes,
  brushColor,
  brushWidth,
  onAddStroke,
}: {
  src: string;
  alt: string;
  strokes: BrushStroke[];
  brushColor: string;
  brushWidth: number;
  onAddStroke: (s: BrushStroke) => void;
}) {
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [imgBox, setImgBox] = React.useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [drawing, setDrawing] = React.useState<BrushStroke | null>(null);

  const measure = React.useCallback(() => {
    const wrap = wrapRef.current;
    const img = imgRef.current;
    if (!wrap || !img) return;
    const wr = wrap.getBoundingClientRect();
    const ir = img.getBoundingClientRect();
    if (ir.width > 4 && ir.height > 4) {
      setImgBox({ left: ir.left - wr.left, top: ir.top - wr.top, width: ir.width, height: ir.height });
    }
  }, []);

  React.useEffect(() => {
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, src]);

  const toPct = (cx: number, cy: number) => {
    const img = imgRef.current;
    if (!img) return null;
    const r = img.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    const nx = (cx - r.left) / r.width;
    const ny = (cy - r.top) / r.height;
    return {
      x: Math.max(0, Math.min(100, nx * 100)),
      y: Math.max(0, Math.min(100, ny * 100)),
      inside: nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1,
    };
  };

  const allStrokes = drawing ? [...strokes, drawing] : strokes;

  return (
    <div
      ref={wrapRef}
      className="wp-stage-viewport"
      style={{ position: 'relative', cursor: 'crosshair', touchAction: 'none', overflow: 'hidden' }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const pt = toPct(e.clientX, e.clientY);
        if (!pt || !pt.inside) return;
        e.preventDefault();
        try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
        setDrawing({ color: brushColor, width: brushWidth, points: [{ x: pt.x, y: pt.y }] });
      }}
      onPointerMove={(e) => {
        if (!drawing) return;
        e.preventDefault();
        const pt = toPct(e.clientX, e.clientY);
        if (!pt) return;
        setDrawing((prev) => (prev ? { ...prev, points: [...prev.points, { x: pt.x, y: pt.y }] } : null));
      }}
      onPointerUp={() => {
        if (drawing?.points.length) onAddStroke(drawing);
        setDrawing(null);
      }}
      onPointerCancel={() => setDrawing(null)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        onLoad={measure}
        className="explore-detail-media"
        style={{ userSelect: 'none' }}
      />
      {imgBox && allStrokes.length > 0 ? (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{
            position: 'absolute',
            left: imgBox.left,
            top: imgBox.top,
            width: imgBox.width,
            height: imgBox.height,
            pointerEvents: 'none',
            zIndex: 8,
          }}
        >
          {allStrokes.map((s, idx) => {
            if (!s.points.length) return null;
            if (s.points.length === 1) {
              return <circle key={idx} cx={s.points[0].x} cy={s.points[0].y} r={Math.max(0.5, s.width / 2)} fill={s.color} opacity={0.9} />;
            }
            const d = s.points.map((p, pi) => `${pi === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
            return <path key={idx} d={d} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />;
          })}
        </svg>
      ) : null}
    </div>
  );
}

/**
 * 批量局部圈换弹窗：
 * 左侧依次切换多选的待改作品，每张用画笔圈出要替换的位置；
 * 右侧上传/粘贴 1 张共用替换商品图（可选圈选局部），一键并发全部替换。
 */
export function BatchLocalEditModal({ tiles, activeModel, onClose, onCompleted }: Props) {
  const [activeIdx, setActiveIdx] = React.useState(0);
  const [brushColor, setBrushColor] = React.useState<string>(BRUSH_COLORS[0].color);
  const [brushWidth, setBrushWidth] = React.useState<number>(BRUSH_WIDTHS[1].value);
  const [strokesByIdx, setStrokesByIdx] = React.useState<Record<number, BrushStroke[]>>({});
  const [swapUrl, setSwapUrl] = React.useState('');
  const [swapStrokes, setSwapStrokes] = React.useState<BrushStroke[]>([]);
  const [prompt, setPrompt] = React.useState('');
  const [running, setRunning] = React.useState(false);
  const [progress, setProgress] = React.useState({ done: 0, total: 0 });
  const [err, setErr] = React.useState('');
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  const curTile = tiles[Math.min(activeIdx, Math.max(0, tiles.length - 1))];
  const curStrokes = strokesByIdx[activeIdx] || [];
  const markedIndexes = React.useMemo(
    () => tiles.map((_, i) => i).filter((i) => (strokesByIdx[i] || []).length > 0),
    [tiles, strokesByIdx],
  );

  React.useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items?.length) return;
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            e.preventDefault();
            try {
              setSwapUrl(await fileToDataUrl(f));
              setSwapStrokes([]);
            } catch { /* ignore */ }
            return;
          }
        }
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !running) onClose();
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setStrokesByIdx((prev) => {
          const list = prev[activeIdx] || [];
          if (!list.length) return prev;
          return { ...prev, [activeIdx]: list.slice(0, -1) };
        });
      }
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKey);
    };
  }, [activeIdx, running, onClose]);

  const runBatch = async () => {
    if (running) return;
    if (!markedIndexes.length) return setErr('请先至少在 1 张待改图上用画笔圈出要替换的位置');
    if (!swapUrl && !prompt.trim()) return setErr('请上传 1 张替换参考图（支持 Ctrl+V），或输入统一修改说明');
    const chosenModel = activeModel || curTile?.model || '';
    if (!chosenModel) return setErr('请先在左侧选择出图模型');

    setRunning(true);
    setErr('');
    setProgress({ done: 0, total: markedIndexes.length });

    try {
      let preparedSwap = '';
      if (swapUrl) {
        const rawSwap = /^data:image\//i.test(swapUrl) ? swapUrl : await urlToDataUrl(swapUrl);
        preparedSwap = swapStrokes.length ? await cropStrokesBounds(rawSwap, swapStrokes, 5, 1024) : rawSwap;
      }

      const finalPrompt = [
        prompt.trim() || '将图 1 中画笔圈出的区域精准替换为图 2 中的商品/物体',
        preparedSwap
          ? '共提供 2 张参考图：图 1 是带彩色画笔标记的原图，图 2 是要换入的目标商品/物体参考图。请将图 1 中彩色画笔标记的区域自然替换为图 2 中的商品/物体，100% 保持图 2 主体的外观、颜色、材质、纹理与细节不变；根据图 1 的环境光方向、色温、透视自然融合并生成真实阴影与反光，严禁出现生硬贴图感；严格保持图 1 未标记的背景、人物/宠物、其他物品与全部文字 100% 不变，并彻底清除所有彩色画笔标记线条。'
          : '参考图中用彩色画笔圈出/标记的区域是需要修改的位置。请只按上述要求修改被标记的区域，未标记的背景、产品其他部分、光影与透视保持与原图完全一致；最终成图中必须彻底清除所有彩色画笔标记线条。',
      ]
        .filter(Boolean)
        .join('\n');

      const outTiles: GenImage[] = [];
      let failedCount = 0;
      let cursor = 0;
      const worker = async () => {
        for (;;) {
          const pos = cursor++;
          if (pos >= markedIndexes.length) return;
          const idx = markedIndexes[pos];
          const t = tiles[idx];
          const strokes = strokesByIdx[idx] || [];
          try {
            const baseDataUrl = /^data:image\//i.test(t.url) ? t.url : await urlToDataUrl(t.url);
            const [annotated, ratio] = await Promise.all([
              renderAnnotatedImage(baseDataUrl, strokes),
              detectClosestRatio(baseDataUrl),
            ]);
            const results = await submitImage({
              module: 'edit',
              model: t.model || chosenModel,
              prompt: finalPrompt,
              ratio,
              size: '1024x1024',
              quality: 'high',
              references: preparedSwap ? [annotated, preparedSwap] : [annotated],
            });
            const first = results.find((r) => r.url);
            if (first?.url) {
              const refs = [t.url, ...(swapUrl ? [swapUrl] : [])];
              void saveSourceRefs(first.url, refs, '批量局部替换');
              outTiles.push({
                ...first,
                kind: 'image',
                status: 'done',
                prompt: finalPrompt,
                model: t.model || chosenModel,
                sourceRefs: refs,
                modeLabel: '批量局部替换',
                createdAt: new Date().toISOString(),
              });
            } else {
              failedCount += 1;
            }
          } catch {
            failedCount += 1;
          } finally {
            setProgress((p) => ({ ...p, done: p.done + 1 }));
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, markedIndexes.length) }, () => worker()));
      if (!outTiles.length) throw new Error('批量替换未返回有效图片，请重试');
      onCompleted(outTiles, failedCount);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  if (typeof document === 'undefined' || !curTile) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="批量局部替换"
      className="explore-detail-backdrop"
      style={{ opacity: 1, zIndex: 3100 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !running) onClose();
      }}
    >
      <div className="explore-detail-shell wp-detail-shell-v2" data-compare="1" onClick={(e) => e.stopPropagation()}>
        <header className="wp-detail-topbar">
          <div className="wp-detail-topbar-left">
            <strong style={{ fontSize: 13 }}>批量局部替换</strong>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              已圈 {markedIndexes.length}/{tiles.length} 张 · 左侧逐张圈出要换的位置，右侧放 1 张共用替换图
            </span>
          </div>
          <div />
          <div className="wp-detail-topbar-right">
            <button type="button" className="wp-detail-close-btn" disabled={running} onClick={onClose} aria-label="关闭">
              <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18" /><path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        </header>

        <div className="wp-detail-body" data-compare="1" style={{ position: 'relative' }}>
          {running ? (
            <div className="wp-inline-job-overlay" role="status" aria-live="polite">
              <div className="wp-inline-job-card">
                <div className="wp-inline-job-head">
                  <strong>批量局部替换进行中</strong>
                  <span>{progress.done}/{progress.total}</span>
                </div>
                <div className="wp-inline-job-bar">
                  <span style={{ width: `${Math.max(10, Math.round((progress.done / Math.max(1, progress.total)) * 100))}%`, animation: 'none' }} />
                </div>
                <div className="wp-inline-job-stage">正在并发替换已标记的作品，完成后将自动加入画布…</div>
              </div>
            </div>
          ) : null}

          {/* 左侧：待改作品队列 */}
          <section className="explore-detail-stage wp-stage-column">
            <div className="wp-stage-bar">
              <span className="wp-stage-title">
                待改图 {activeIdx + 1}/{tiles.length}
                <em className="wp-stage-mark-hint"> · 圈出这张图要替换的位置</em>
              </span>
              <div className="wp-stage-thumbs-inline">
                {tiles.map((t, idx) => {
                  const marked = (strokesByIdx[idx] || []).length > 0;
                  return (
                    <button
                      key={t.id || t.url || idx}
                      type="button"
                      className="wp-stage-thumb-mini"
                      data-active={idx === activeIdx ? '1' : '0'}
                      onClick={() => setActiveIdx(idx)}
                      title={`第 ${idx + 1} 张${marked ? '（已圈）' : '（未圈）'}`}
                      style={{ position: 'relative' }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={t.url} alt={`待改图 ${idx + 1}`} />
                      {marked ? (
                        <i
                          style={{
                            position: 'absolute',
                            right: -1,
                            bottom: -1,
                            width: 11,
                            height: 11,
                            borderRadius: '50%',
                            background: '#22c55e',
                            color: '#fff',
                            fontSize: 8,
                            fontStyle: 'normal',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            lineHeight: 1,
                          }}
                        >
                          ✓
                        </i>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
            <BrushCanvas
              src={curTile.url}
              alt={`待改图 ${activeIdx + 1}`}
              strokes={curStrokes}
              brushColor={brushColor}
              brushWidth={brushWidth}
              onAddStroke={(s) =>
                setStrokesByIdx((prev) => ({ ...prev, [activeIdx]: [...(prev[activeIdx] || []), s] }))
              }
            />
          </section>

          {/* 右侧：共用替换源（支持上传 / Ctrl+V 粘贴 / 可选圈选局部） */}
          <section
            className="explore-detail-stage wp-stage-column wp-compare-stage"
            onDragOver={(e) => {
              if (!e.dataTransfer?.types?.includes('Files')) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={async (e) => {
              e.preventDefault();
              const f = e.dataTransfer?.files?.[0];
              if (f && f.type.startsWith('image/')) {
                try {
                  setSwapUrl(await fileToDataUrl(f));
                  setSwapStrokes([]);
                } catch { /* ignore */ }
              }
            }}
          >
            <div className="wp-stage-bar">
              <span className="wp-stage-title">
                共用替换源
                {swapUrl ? <em className="wp-stage-mark-hint"> · 可选：圈出只取其中某个物体</em> : null}
              </span>
              <div className="wp-stage-thumbs-inline">
                {swapStrokes.length > 0 ? (
                  <button type="button" className="wp-stage-add-ref-btn" onClick={() => setSwapStrokes([])}>
                    清右圈
                  </button>
                ) : null}
                <button type="button" className="wp-stage-add-ref-btn" onClick={() => fileRef.current?.click()}>
                  {swapUrl ? '更换参考图' : '+ 上传参考图'}
                </button>
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.currentTarget.value = '';
                if (!f) return;
                try {
                  setSwapUrl(await fileToDataUrl(f));
                  setSwapStrokes([]);
                } catch { /* ignore */ }
              }}
            />
            {swapUrl ? (
              <BrushCanvas
                src={swapUrl}
                alt="共用替换源"
                strokes={swapStrokes}
                brushColor={brushColor}
                brushWidth={brushWidth}
                onAddStroke={(s) => setSwapStrokes((prev) => [...prev, s])}
              />
            ) : (
              <div className="wp-compare-empty">
                <button type="button" className="wp-compare-pick-btn" onClick={() => fileRef.current?.click()}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                  </svg>
                  <span>上传或 Ctrl+V 粘贴满意的商品/替换图</span>
                  <small>左侧所有已圈选的作品将共用这张图做精准局部替换</small>
                </button>
              </div>
            )}
          </section>
        </div>

        <footer className="wp-inline-edit-dock">
          <div className="wp-inline-edit-row">
            <div className="wp-inline-edit-group">
              <div className="wp-inline-edit-colors">
                {BRUSH_COLORS.map((c) => (
                  <button
                    key={c.color}
                    type="button"
                    title={c.label}
                    className="wp-inline-color-dot"
                    data-active={brushColor === c.color ? '1' : '0'}
                    style={{ background: c.color }}
                    onClick={() => setBrushColor(c.color)}
                  />
                ))}
              </div>
              <div className="wp-inline-edit-seg">
                {BRUSH_WIDTHS.map((w) => (
                  <button
                    key={w.value}
                    type="button"
                    data-active={brushWidth === w.value ? '1' : '0'}
                    onClick={() => setBrushWidth(w.value)}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="ec-ghost"
                style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                disabled={!curStrokes.length}
                onClick={() =>
                  setStrokesByIdx((prev) => ({ ...prev, [activeIdx]: (prev[activeIdx] || []).slice(0, -1) }))
                }
              >
                撤销当前图 (Ctrl+Z)
              </button>
              <button
                type="button"
                className="ec-ghost"
                style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                disabled={!curStrokes.length}
                onClick={() => setStrokesByIdx((prev) => ({ ...prev, [activeIdx]: [] }))}
              >
                清空当前图
              </button>
            </div>
            <div style={{ display: 'inline-flex', gap: 6 }}>
              <button
                type="button"
                className="ec-ghost"
                style={{ height: 26, padding: '0 9px', fontSize: 11.5 }}
                disabled={activeIdx <= 0}
                onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              >
                上一张
              </button>
              <button
                type="button"
                className="ec-ghost"
                style={{ height: 26, padding: '0 9px', fontSize: 11.5 }}
                disabled={activeIdx >= tiles.length - 1}
                onClick={() => setActiveIdx((i) => Math.min(tiles.length - 1, i + 1))}
              >
                下一张
              </button>
            </div>
          </div>

          <div className="wp-inline-edit-submit-row">
            <input
              type="text"
              className="wp-inline-edit-input"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="选填统一替换说明（已上传替换图时可直接点右侧按钮开始批量替换）"
            />
            <button
              type="button"
              className="wp-inline-edit-go"
              disabled={running || !markedIndexes.length || (!swapUrl && !prompt.trim())}
              onClick={() => void runBatch()}
            >
              {running ? `替换中 ${progress.done}/${progress.total}…` : `一键批量局部替换（${markedIndexes.length} 张）`}
            </button>
          </div>
          {err ? <div className="wp-inline-edit-err">{err}</div> : null}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
