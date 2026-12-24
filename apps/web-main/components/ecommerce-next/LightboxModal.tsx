'use client';

import * as React from 'react';
import { fileToDataUrl, submitImage, urlToDataUrl, type GenImage } from './api';
import { BRUSH_COLORS, BRUSH_WIDTHS, cropStrokesBounds, renderAnnotatedImage, type BrushStroke } from './localEdit';
import { saveSourceRefs } from './sourceRefStore';
import { DownloadWithFormatButton } from '@/components/ui/DownloadFormatMenu';

type QuickAction = 'upscale' | 'editText' | 'removeWatermark' | 'toTask' | 'zoom' | 'cutout' | 'whitebgHero';

type Props = {
  tile: GenImage;
  modeLabel?: string;
  activeModel: string;
  resolvedRefs: string[];
  onClose: () => void;
  onReuse: (tile: GenImage, withImage?: boolean) => void;
  onDownload: (tile: GenImage) => void;
  onAnnotate?: (tile: GenImage) => void;
  onQuickAction?: (tile: GenImage, action: QuickAction) => void | Promise<void>;
  onAddLocalRefs: (files: FileList | null) => Promise<void>;
  onInlineEdited?: (newTile: GenImage) => void;
  /** 非电商页复用时可设为 false，隐藏依赖电商左栏的快捷工具项，仅保留「一键白底主图」 */
  showEcommerceTools?: boolean;
  /** 点击「一键白底主图」后是否保持弹窗打开（供非电商页直接原地查看结果） */
  keepOpenOnWhitebg?: boolean;
  /** 支持键盘 ← / → 与顶部按钮切换上一张/下一张作品 */
  onPrev?: () => void;
  onNext?: () => void;
  indexLabel?: string;
};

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

function formatFullTime(raw?: string | number): string {
  if (raw == null || raw === '') return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function detectClosestRatio(dataUrl: string): Promise<string> {
  const candidates: Array<{ label: string; r: number }> = [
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

type LoupeState = {
  /** 归一化坐标 0..1，用于左右图同步联动放大 */
  nx: number;
  ny: number;
  /** 鼠标所在侧（用于定位放大镜） */
  side: 'left' | 'right';
} | null;

/**
 * 带同步放大镜 + 可选画笔标记的图片视口。
 * 绝不在图片画面内叠加任何浮动按钮/缩略图条，确保 100% 零遮挡。
 */
function StageImageViewport({
  src,
  alt,
  zoom,
  side,
  magnifierOn,
  magScale = 1.8,
  loupe,
  onLoupeChange,
  drawActive,
  strokes,
  brushColor,
  brushWidth,
  onAddStroke,
}: {
  src: string;
  alt: string;
  zoom: number;
  side: 'left' | 'right';
  magnifierOn: boolean;
  magScale?: number;
  loupe: LoupeState;
  onLoupeChange: (next: LoupeState) => void;
  drawActive: boolean;
  strokes: BrushStroke[];
  brushColor: string;
  brushWidth: number;
  onAddStroke: (s: BrushStroke) => void;
}) {
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const [imgBox, setImgBox] = React.useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [drawing, setDrawing] = React.useState<BrushStroke | null>(null);
  const wrapRef = React.useRef<HTMLDivElement | null>(null);

  const measureImg = React.useCallback(() => {
    const wrap = wrapRef.current;
    const img = imgRef.current;
    if (!wrap || !img) return;
    const wr = wrap.getBoundingClientRect();
    const ir = img.getBoundingClientRect();
    if (ir.width > 4 && ir.height > 4) {
      setImgBox({
        left: ir.left - wr.left,
        top: ir.top - wr.top,
        width: ir.width,
        height: ir.height,
      });
    }
  }, []);

  React.useEffect(() => {
    measureImg();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureImg) : null;
    if (ro && wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener('resize', measureImg);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureImg);
    };
  }, [measureImg, src, zoom]);

  const toImgPercent = (clientX: number, clientY: number) => {
    const img = imgRef.current;
    if (!img) return null;
    const r = img.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    const nx = (clientX - r.left) / r.width;
    const ny = (clientY - r.top) / r.height;
    return {
      nx: Math.max(0, Math.min(1, nx)),
      ny: Math.max(0, Math.min(1, ny)),
      inside: nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (drawActive && drawing) {
      e.preventDefault();
      const pt = toImgPercent(e.clientX, e.clientY);
      if (!pt) return;
      setDrawing((prev) =>
        prev ? { ...prev, points: [...prev.points, { x: pt.nx * 100, y: pt.ny * 100 }] } : null,
      );
      return;
    }
    if (magnifierOn && !drawActive) {
      const pt = toImgPercent(e.clientX, e.clientY);
      if (pt && pt.inside) {
        onLoupeChange({ nx: pt.nx, ny: pt.ny, side });
      } else {
        onLoupeChange(null);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!drawActive || e.button !== 0) return;
    const pt = toImgPercent(e.clientX, e.clientY);
    if (!pt || !pt.inside) return;
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch { /* ignore */ }
    setDrawing({
      color: brushColor,
      width: brushWidth,
      points: [{ x: pt.nx * 100, y: pt.ny * 100 }],
    });
  };

  const finishDraw = () => {
    if (!drawing) return;
    if (drawing.points.length) onAddStroke(drawing);
    setDrawing(null);
  };

  const LOUPE_SIZE = 172;
  const MAG = magScale;

  const allStrokes = drawing ? [...strokes, drawing] : strokes;

  return (
    <div
      ref={wrapRef}
      className="explore-detail-media-frame wp-stage-viewport"
      style={{
        overflow: 'hidden',
        position: 'relative',
        cursor: drawActive ? 'crosshair' : magnifierOn ? 'zoom-in' : 'default',
        touchAction: drawActive ? 'none' : undefined,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDraw}
      onPointerCancel={finishDraw}
      onPointerLeave={() => {
        if (magnifierOn) onLoupeChange(null);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        className="explore-detail-media"
        src={src}
        alt={alt}
        draggable={false}
        onLoad={measureImg}
        style={{
          transform: drawActive ? 'scale(1)' : `scale(${zoom})`,
          transition: 'transform .14s ease',
          userSelect: 'none',
        }}
      />

      {/* 画笔标记 SVG 覆盖层（严格贴合图片实际渲染矩形） */}
      {imgBox && (drawActive || allStrokes.length > 0) ? (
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
              return (
                <circle
                  key={idx}
                  cx={s.points[0].x}
                  cy={s.points[0].y}
                  r={Math.max(0.5, s.width / 2)}
                  fill={s.color}
                  opacity={0.9}
                />
              );
            }
            const d = s.points.map((p, pi) => `${pi === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
            return (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke={s.color}
                strokeWidth={s.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.9}
              />
            );
          })}
        </svg>
      ) : null}

      {/* 高清同步放大镜镜片（开启放大镜且鼠标悬停图片时显示；对比模式下左右同步放大） */}
      {magnifierOn && !drawActive && loupe && imgBox ? (() => {
        const cx = imgBox.left + loupe.nx * imgBox.width;
        const cy = imgBox.top + loupe.ny * imgBox.height;
        const bgW = imgBox.width * MAG;
        const bgH = imgBox.height * MAG;
        const bgX = -(loupe.nx * bgW - LOUPE_SIZE / 2);
        const bgY = -(loupe.ny * bgH - LOUPE_SIZE / 2);
        const left = Math.max(8, Math.min((wrapRef.current?.clientWidth || 400) - LOUPE_SIZE - 8, cx - LOUPE_SIZE / 2));
        const top = Math.max(8, Math.min((wrapRef.current?.clientHeight || 400) - LOUPE_SIZE - 8, cy - LOUPE_SIZE / 2));
        return (
          <div
            className="wp-magnifier-loupe"
            style={{
              width: LOUPE_SIZE,
              height: LOUPE_SIZE,
              left,
              top,
              backgroundImage: `url("${src}")`,
              backgroundSize: `${bgW}px ${bgH}px`,
              backgroundPosition: `${bgX}px ${bgY}px`,
            }}
            aria-hidden="true"
          >
            <span className="wp-magnifier-crosshair" />
          </div>
        );
      })() : null}
    </div>
  );
}

export function LightboxModal({
  tile,
  modeLabel,
  activeModel,
  resolvedRefs,
  onClose,
  onReuse,
  onDownload,
  onAnnotate,
  onQuickAction,
  onAddLocalRefs,
  onInlineEdited,
  showEcommerceTools = true,
  keepOpenOnWhitebg = true,
  onPrev,
  onNext,
  indexLabel,
}: Props) {
  const [detailMode, setDetailMode] = React.useState<'prompt' | 'compare'>('prompt');
  const [compareLayout, setCompareLayout] = React.useState<'side' | 'curtain'>('side');
  const [curtainPct, setCurtainPct] = React.useState(50);
  const [compareIdx, setCompareIdx] = React.useState(0);
  const [previewZoom, setPreviewZoom] = React.useState(1);
  const [copiedPrompt, setCopiedPrompt] = React.useState(false);
  const [magnifierOn, setMagnifierOn] = React.useState(false);
  const [magScale, setMagScale] = React.useState<number>(1.8);
  const [loupe, setLoupe] = React.useState<LoupeState>(null);

  /* 弹窗内当场生成进度（局部替换 / 一键白底主图共用实时阶段+计时器） */
  const [inlineJob, setInlineJob] = React.useState<{ label: string; stage: string; startedAt: number } | null>(null);
  const [jobElapsed, setJobElapsed] = React.useState(0);

  React.useEffect(() => {
    if (!inlineJob) {
      setJobElapsed(0);
      return;
    }
    setJobElapsed(0);
    const id = window.setInterval(() => {
      setJobElapsed(Math.max(0, Math.floor((Date.now() - inlineJob.startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [inlineJob]);

  /* 弹窗内当场局部修改状态：左图永远是「要被修改的生成图」，右图（或自传图）是「替换源」
     统一历史栈记录左右两图每一笔顺序，支持 Ctrl+Z 撤回 / Ctrl+Y 重做 */
  const [localEditOpen, setLocalEditOpen] = React.useState(false);
  const [brushColor, setBrushColor] = React.useState<string>(BRUSH_COLORS[0].color);
  const [brushWidth, setBrushWidth] = React.useState<number>(BRUSH_WIDTHS[1].value);
  const [strokeHistory, setStrokeHistory] = React.useState<Array<{ side: 'left' | 'right'; stroke: BrushStroke }>>([]);
  const [redoStack, setRedoStack] = React.useState<Array<{ side: 'left' | 'right'; stroke: BrushStroke }>>([]);
  const [rightCropPreview, setRightCropPreview] = React.useState('');
  const [editPrompt, setEditPrompt] = React.useState('');
  const [swapRefUrl, setSwapRefUrl] = React.useState('');
  const [editBusy, setEditBusy] = React.useState(false);
  const [editErr, setEditErr] = React.useState('');

  const leftStrokes = React.useMemo(
    () => strokeHistory.filter((item) => item.side === 'left').map((item) => item.stroke),
    [strokeHistory],
  );
  const rightStrokes = React.useMemo(
    () => strokeHistory.filter((item) => item.side === 'right').map((item) => item.stroke),
    [strokeHistory],
  );

  const pushStroke = React.useCallback((side: 'left' | 'right', stroke: BrushStroke) => {
    setStrokeHistory((prev) => [...prev, { side, stroke }]);
    setRedoStack([]);
  }, []);

  const undoStroke = React.useCallback(() => {
    setStrokeHistory((prev) => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, last]);
      return prev.slice(0, -1);
    });
  }, []);

  const redoStroke = React.useCallback(() => {
    setRedoStack((prev) => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      setStrokeHistory((h) => [...h, last]);
      return prev.slice(0, -1);
    });
  }, []);

  const clearSideStrokes = React.useCallback((side: 'left' | 'right' | 'all') => {
    if (side === 'all') {
      setStrokeHistory([]);
    } else {
      setStrokeHistory((prev) => prev.filter((item) => item.side !== side));
    }
    setRedoStack([]);
  }, []);

  const compareFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const swapFileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setPreviewZoom(1);
    setCopiedPrompt(false);
    setCompareIdx(0);
    setLoupe(null);
    setStrokeHistory([]);
    setRedoStack([]);
    setRightCropPreview('');
    setEditErr('');
  }, [tile.url]);

  /* 切换右侧参考图时清空旧的右图圈选，避免误取另一张图的位置 */
  React.useEffect(() => {
    setStrokeHistory((prev) => prev.filter((item) => item.side !== 'right'));
    setRedoStack((prev) => prev.filter((item) => item.side !== 'right'));
    setRightCropPreview('');
  }, [compareIdx]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (localEditOpen) setLocalEditOpen(false);
        else if (!inlineJob) onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (typing) return;
      if (!localEditOpen && !inlineJob) {
        if (e.key === 'ArrowLeft' && onPrev) {
          e.preventDefault();
          onPrev();
          return;
        }
        if (e.key === 'ArrowRight' && onNext) {
          e.preventDefault();
          onNext();
          return;
        }
      }
      if (!localEditOpen) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoStroke();
        else undoStroke();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoStroke();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [localEditOpen, inlineJob, onClose, onPrev, onNext, undoStroke, redoStroke]);

  /* 局部修改模式下支持 Ctrl+V 直接粘贴替换参考图 */
  React.useEffect(() => {
    if (!localEditOpen) return;
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items?.length) return;
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            e.preventDefault();
            try {
              const dataUrl = await fileToDataUrl(f);
              setSwapRefUrl(dataUrl);
            } catch { /* ignore */ }
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [localEditOpen]);

  const compareRefs = tile.kind !== 'video' ? resolvedRefs : [];
  const canCompare = tile.kind !== 'video';
  const isCompare = canCompare && detailMode === 'compare';
  const activeRef = compareRefs[Math.min(compareIdx, Math.max(0, compareRefs.length - 1))] || '';
  const hasRightCropSource = isCompare && Boolean(activeRef) && rightStrokes.length > 0 && !swapRefUrl;

  /* 实时生成右图圈选区域的裁切预览小图，方便一眼核对圈得准不准 */
  React.useEffect(() => {
    if (!hasRightCropSource || !activeRef) {
      setRightCropPreview('');
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const refDataUrl = /^data:image\//i.test(activeRef) ? activeRef : await urlToDataUrl(activeRef);
        const cropped = await cropStrokesBounds(refDataUrl, rightStrokes, 5, 256);
        if (alive) setRightCropPreview(cropped);
      } catch {
        if (alive) setRightCropPreview(activeRef);
      }
    })();
    return () => {
      alive = false;
    };
  }, [hasRightCropSource, activeRef, rightStrokes]);

  const runInlineWhitebg = async () => {
    if (editBusy || inlineJob || !tile.url) return;
    const chosenModel = tile.model || activeModel;
    if (!chosenModel) return setEditErr('请先在左侧选择出图模型');
    setEditBusy(true);
    setEditErr('');
    setLocalEditOpen(false);
    setInlineJob({ label: '一键白底主图', stage: '正在读取商品原图并识别比例…', startedAt: Date.now() });
    try {
      const baseDataUrl = /^data:image\//i.test(tile.url) ? tile.url : await urlToDataUrl(tile.url);
      const detectedRatio = await detectClosestRatio(baseDataUrl);
      const heroPrompt =
        '电商合规纯白底主图：保持参考图中核心商品主体的外形、结构、比例、颜色、材质、Logo、包装文字与细节 100% 完全不变；彻底移除原有场景背景、人物、文字水印与无关道具，仅替换为纯白 #FFFFFF 纯色背景；商品正面微侧居中摆放，占画面约 80%~85%，柔和棚拍光，保留自然细腻的底部接触阴影，去除环境杂乱投影与倒影，边缘干净锐利，无文字、无水印、无边框。';
      setInlineJob((prev) => (prev ? { ...prev, stage: 'AI 棚拍纯白主图渲染中…' } : null));
      const results = await submitImage({
        module: 'whitebg',
        model: chosenModel,
        prompt: heroPrompt,
        ratio: detectedRatio,
        size: '1024x1024',
        quality: 'high',
        references: [baseDataUrl],
      });
      const first = results.find((r) => r.url);
      if (!first?.url) throw new Error('模型未返回白底主图');
      const nextRefs = Array.from(new Set([tile.url, ...compareRefs].filter(Boolean))).slice(0, 6);
      void saveSourceRefs(first.url, nextRefs, '一键白底主图');
      const newTile: GenImage = {
        ...first,
        kind: 'image',
        status: 'done',
        prompt: heroPrompt,
        model: chosenModel,
        sourceRefs: nextRefs,
        modeLabel: '一键白底主图',
        createdAt: new Date().toISOString(),
      };
      setDetailMode('compare');
      setCompareIdx(0);
      onInlineEdited?.(newTile);
    } catch (e) {
      setEditErr(e instanceof Error ? e.message : String(e));
    } finally {
      setEditBusy(false);
      setInlineJob(null);
    }
  };

  const runInlineLocalEdit = async () => {
    if (editBusy || inlineJob) return;
    if (!tile.url) return setEditErr('未找到可修改的生成图');
    if (!leftStrokes.length) return setEditErr('请先在左侧「生成图」上圈出要修改/替换的位置');
    if (!editPrompt.trim() && !swapRefUrl && !hasRightCropSource) {
      return setEditErr('请在右侧原图圈出要换入的物体、或上传替换参考图、或输入修改要求');
    }
    const chosenModel = tile.model || activeModel;
    if (!chosenModel) return setEditErr('请先在左侧选择出图模型');

    setEditBusy(true);
    setEditErr('');
    setInlineJob({ label: '当场局部替换', stage: '正在合成画笔标记与裁切替换源…', startedAt: Date.now() });
    try {
      // 图 1：永远是左侧生成图 + 左图画笔标记，并自动匹配当前生成图的真实宽高比
      const baseDataUrl = /^data:image\//i.test(tile.url) ? tile.url : await urlToDataUrl(tile.url);
      const [annotated, detectedRatio] = await Promise.all([
        renderAnnotatedImage(baseDataUrl, leftStrokes),
        detectClosestRatio(baseDataUrl),
      ]);

      // 图 2（可选替换源）：优先使用手动上传/粘贴的替换图；否则若右图圈选了物体，则自动裁出右图圈选区域作为高清替换源
      let swapDataUrl = '';
      if (swapRefUrl) {
        swapDataUrl = /^data:image\//i.test(swapRefUrl) ? swapRefUrl : await urlToDataUrl(swapRefUrl);
      } else if (hasRightCropSource && activeRef) {
        const refDataUrl = /^data:image\//i.test(activeRef) ? activeRef : await urlToDataUrl(activeRef);
        swapDataUrl = await cropStrokesBounds(refDataUrl, rightStrokes, 5, 1024);
      }

      const promptText = [
        editPrompt.trim() || '将图 1 中画笔圈出的区域精准替换为图 2 中的商品/物体',
        swapDataUrl
          ? '共提供 2 张参考图：图 1 是带彩色画笔标记的生成主图，图 2 是要换入的目标商品/物体参考图。请将图 1 中彩色画笔标记的区域自然替换为图 2 中的商品/物体，100% 保持图 2 主体的外观、颜色、材质、纹理与细节不变；根据图 1 的环境光方向、色温、透视与空间比例自然融合并生成真实阴影与反光，绝不出现生硬贴图感；严格保持图 1 未标记的背景、人物/宠物、其他物品与全部文字 100% 不变，并彻底清除所有彩色画笔标记线条。'
          : '参考图中用彩色画笔圈出/标记的区域是需要修改的位置。请只按上述要求修改被标记的区域，未标记的背景、产品其他部分、光影与透视保持与原图完全一致；最终成图中必须彻底清除所有彩色画笔标记线条。',
      ]
        .filter(Boolean)
        .join('\n');

      setInlineJob((prev) => (prev ? { ...prev, stage: 'AI 局部融合渲染中…' } : null));
      const results = await submitImage({
        module: 'edit',
        model: chosenModel,
        prompt: promptText,
        ratio: detectedRatio,
        size: '1024x1024',
        quality: 'high',
        references: swapDataUrl ? [annotated, swapDataUrl] : [annotated],
      });
      const first = results.find((r) => r.url);
      if (!first?.url) throw new Error('模型未返回新图片');

      const nextRefs = Array.from(new Set([tile.url, ...(swapRefUrl ? [swapRefUrl] : []), ...compareRefs].filter(Boolean))).slice(0, 6);
      void saveSourceRefs(first.url, nextRefs, '当场局部修改');
      const newTile: GenImage = {
        ...first,
        kind: 'image',
        status: 'done',
        prompt: promptText,
        model: chosenModel,
        sourceRefs: nextRefs,
        modeLabel: '当场局部修改',
        createdAt: new Date().toISOString(),
      };
      setStrokeHistory([]);
      setRedoStack([]);
      setRightCropPreview('');
      setEditPrompt('');
      setLocalEditOpen(false);
      setDetailMode('compare');
      setCompareIdx(0);
      onInlineEdited?.(newTile);
    } catch (e) {
      setEditErr(e instanceof Error ? e.message : String(e));
    } finally {
      setEditBusy(false);
      setInlineJob(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="作品预览"
      className="explore-detail-backdrop"
      style={{ opacity: 1, zIndex: 3000 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !editBusy) onClose();
      }}
    >
      <div
        className="explore-detail-shell wp-detail-shell-v2"
        data-compare={isCompare ? '1' : '0'}
        style={{ opacity: 1, transform: 'none' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 独立顶栏：左工具组（放大镜 / 局部修改 / 一键白底） · 中视图切换 · 右关闭，100% 脱离图片区 */}
        <header className="wp-detail-topbar">
          <div className="wp-detail-topbar-left">
            {canCompare ? (
              <>
                <button
                  type="button"
                  className="wp-detail-tool-btn"
                  data-active={magnifierOn && !localEditOpen ? '1' : '0'}
                  onClick={() => {
                    setLocalEditOpen(false);
                    setMagnifierOn((v) => !v);
                    setLoupe(null);
                  }}
                  title="开启放大镜：鼠标悬停图片即可局部放大（原图对比模式下左右同步放大）"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /><path d="M11 8v6" /><path d="M8 11h6" />
                  </svg>
                  <span>放大镜</span>
                </button>
                {magnifierOn && !localEditOpen ? (
                  <div className="wp-inline-edit-seg" role="group" aria-label="放大镜倍率">
                    {[1.5, 1.8, 2.5].map((scale) => (
                      <button
                        key={scale}
                        type="button"
                        data-active={magScale === scale ? '1' : '0'}
                        onClick={() => setMagScale(scale)}
                      >
                        {scale}x
                      </button>
                    ))}
                  </div>
                ) : null}
                <button
                  type="button"
                  className="wp-detail-tool-btn"
                  data-active={localEditOpen ? '1' : '0'}
                  disabled={Boolean(inlineJob)}
                  onClick={() => {
                    setLocalEditOpen((v) => {
                      const next = !v;
                      if (next) {
                        setMagnifierOn(false);
                        setLoupe(null);
                        setPreviewZoom(1);
                        setCompareLayout('side');
                      }
                      return next;
                    });
                  }}
                  title="当场在图片上画笔标记并局部修改（支持现场补传替换参考图）"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                  <span>{localEditOpen ? '退出修改' : '当场局部修改'}</span>
                </button>
                {tile.status !== 'pending' && tile.status !== 'failed' && Boolean(tile.url) && (onInlineEdited || onQuickAction) ? (
                  <button
                    type="button"
                    className="wp-detail-tool-btn"
                    disabled={Boolean(inlineJob)}
                    onClick={() => {
                      if (onInlineEdited && keepOpenOnWhitebg) {
                        void runInlineWhitebg();
                      } else if (onQuickAction) {
                        void onQuickAction(tile, 'whitebgHero');
                        if (!keepOpenOnWhitebg) onClose();
                      }
                    }}
                    title="原地一键生成 Amazon/Walmart 纯白底主图（完成后直接在弹窗内对比查看）"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 12h6" /><path d="M12 9v6" />
                    </svg>
                    <span>{inlineJob?.label === '一键白底主图' ? `白底生成中 ${jobElapsed}s…` : '一键白底主图'}</span>
                  </button>
                ) : null}
              </>
            ) : null}
          </div>

          {canCompare ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <div className="wp-detail-mode-switch-inline" role="tablist" aria-label="详情视图切换">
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
              {isCompare && activeRef && !localEditOpen ? (
                <div className="wp-inline-edit-seg" role="group" aria-label="对比方式">
                  <button
                    type="button"
                    data-active={compareLayout === 'side' ? '1' : '0'}
                    onClick={() => setCompareLayout('side')}
                    title="左右 1:1 并排对比"
                  >
                    并排
                  </button>
                  <button
                    type="button"
                    data-active={compareLayout === 'curtain' ? '1' : '0'}
                    onClick={() => { setCompareLayout('curtain'); setMagnifierOn(false); }}
                    title="左右拖拉卷帘对比"
                  >
                    卷帘
                  </button>
                </div>
              ) : null}
            </div>
          ) : <div />}

          <div className="wp-detail-topbar-right" style={{ gap: 6 }}>
            {onPrev || onNext ? (
              <div className="wp-inline-edit-seg" aria-label="切换作品">
                <button type="button" disabled={!onPrev || Boolean(inlineJob)} onClick={onPrev} title="上一张 (←)">‹</button>
                {indexLabel ? <span style={{ padding: '0 6px', fontSize: 11, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center' }}>{indexLabel}</span> : null}
                <button type="button" disabled={!onNext || Boolean(inlineJob)} onClick={onNext} title="下一张 (→)">›</button>
              </div>
            ) : null}
            <button
              type="button"
              className="wp-detail-close-btn"
              aria-label="关闭"
              title="关闭 (Esc)"
              onClick={onClose}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        </header>

        {/* 主体内容区（带实时生成阶段进度浮层 + 支持并排/卷帘两种对比） */}
        <div className="wp-detail-body" data-compare={isCompare && compareLayout === 'side' ? '1' : '0'} data-curtain={isCompare && compareLayout === 'curtain' && activeRef ? '1' : '0'} style={{ position: 'relative' }}>
          {inlineJob ? (
            <div className="wp-inline-job-overlay" role="status" aria-live="polite">
              <div className="wp-inline-job-card">
                <div className="wp-inline-job-head">
                  <strong>{inlineJob.label}</strong>
                  <span>{jobElapsed}s</span>
                </div>
                <div className="wp-inline-job-bar"><span /></div>
                <div className="wp-inline-job-stage">{inlineJob.stage}</div>
              </div>
            </div>
          ) : null}

          {isCompare && compareLayout === 'curtain' && activeRef ? (
            <section className="explore-detail-stage wp-stage-column" style={{ gridColumn: '1 / -1' }}>
              <div className="wp-stage-bar">
                <span className="wp-stage-title">卷帘拖拉对比（左：生成图 · 右：参考原图）</span>
                <div className="wp-stage-thumbs-inline">
                  {compareRefs.map((refUrl, idx) => (
                    <button
                      key={`c-${idx}-${refUrl.slice(-14)}`}
                      type="button"
                      className="wp-stage-thumb-mini"
                      data-active={idx === compareIdx ? '1' : '0'}
                      onClick={() => setCompareIdx(idx)}
                      title={`切换参考图 ${idx + 1}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={refUrl} alt={`参考图 ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div
                className="wp-curtain-stage"
                onPointerDown={(e) => {
                  const el = e.currentTarget;
                  const update = (cx: number) => {
                    const r = el.getBoundingClientRect();
                    if (r.width > 0) setCurtainPct(Math.max(2, Math.min(98, ((cx - r.left) / r.width) * 100)));
                  };
                  update(e.clientX);
                  const onMove = (ev: PointerEvent) => update(ev.clientX);
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={activeRef} alt="参考原图" className="wp-curtain-img" draggable={false} />
                <div className="wp-curtain-clip" style={{ clipPath: `inset(0 ${100 - curtainPct}% 0 0)` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={tile.url} alt="生成图" className="wp-curtain-img" draggable={false} />
                </div>
                <div className="wp-curtain-handle" style={{ left: `${curtainPct}%` }}>
                  <span>⇄</span>
                </div>
              </div>
            </section>
          ) : (
          <>
          {/* 左侧：生成图舞台（顶条放标签+缩放，中间纯图片，零遮挡） */}
          <section
            className="explore-detail-stage wp-stage-column"
            onWheel={(e) => {
              if (tile.kind === 'video' || localEditOpen) return;
              e.preventDefault();
              setPreviewZoom((z) => Math.max(0.5, Math.min(2.5, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2)))));
            }}
          >
            <div className="wp-stage-bar">
              <span className="wp-stage-title">
                生成图
                {localEditOpen ? (
                  <em className="wp-stage-mark-hint"> · 圈出要修改/替换的位置</em>
                ) : null}
              </span>
              {tile.kind !== 'video' ? (
                <div className="wp-stage-zoom-inline">
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    aria-label="缩小"
                  >
                    −
                  </button>
                  <span>{Math.round(previewZoom * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                    aria-label="放大"
                  >
                    +
                  </button>
                  {previewZoom !== 1 ? (
                    <button type="button" className="wp-stage-zoom-reset" onClick={() => setPreviewZoom(1)}>
                      重置
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {tile.kind === 'video' ? (
              <div className="explore-detail-media-frame" style={{ overflow: 'hidden' }}>
                <video className="explore-detail-media" src={tile.url} controls autoPlay loop playsInline />
              </div>
            ) : (
              <StageImageViewport
                src={tile.url}
                alt={tile.prompt || '生成结果'}
                zoom={previewZoom}
                side="left"
                magnifierOn={magnifierOn}
                magScale={magScale}
                loupe={loupe}
                onLoupeChange={setLoupe}
                drawActive={localEditOpen}
                strokes={leftStrokes}
                brushColor={brushColor}
                brushWidth={brushWidth}
                onAddStroke={(s) => pushStroke('left', s)}
              />
            )}
          </section>

          {/* 右侧：原图对比舞台 OR 提示词信息侧栏 */}
          {isCompare ? (
            <section
              className="explore-detail-stage wp-stage-column wp-compare-stage"
              onWheel={(e) => {
                if (!activeRef || localEditOpen) return;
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
                void onAddLocalRefs(e.dataTransfer?.files || null);
              }}
            >
              <div className="wp-stage-bar">
                <span className="wp-stage-title">
                  {compareRefs.length > 1
                    ? `${compareIdx === 0 ? '对比原图' : '商品参考图'} ${compareIdx + 1}/${compareRefs.length}`
                    : '参考原图'}
                  {localEditOpen && activeRef ? (
                    <em className="wp-stage-mark-hint"> · 可选：圈出要拿来换进左图的物体</em>
                  ) : null}
                </span>
                {activeRef ? (
                  <div className="wp-stage-thumbs-inline">
                    {compareRefs.map((refUrl, idx) => (
                      <button
                        key={`${idx}-${refUrl.slice(-14)}`}
                        type="button"
                        className="wp-stage-thumb-mini"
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
                      className="wp-stage-add-ref-btn"
                      onClick={() => compareFileInputRef.current?.click()}
                      title="添加本地原图进行对比"
                    >
                      + 添加原图
                    </button>
                  </div>
                ) : null}
              </div>

              <input
                ref={compareFileInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  void onAddLocalRefs(e.target.files);
                  e.currentTarget.value = '';
                }}
              />

              {activeRef ? (
                <StageImageViewport
                  src={activeRef}
                  alt="参考原图"
                  zoom={previewZoom}
                  side="right"
                  magnifierOn={magnifierOn}
                  magScale={magScale}
                  loupe={loupe}
                  onLoupeChange={setLoupe}
                  drawActive={localEditOpen}
                  strokes={rightStrokes}
                  brushColor={brushColor}
                  brushWidth={brushWidth}
                  onAddStroke={(s) => {
                    setSwapRefUrl('');
                    pushStroke('right', s);
                  }}
                />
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
                    <span>{formatShortModel(tile.model) || '作品详情'}</span>
                    {modeLabel ? (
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
                        {modeLabel}
                      </span>
                    ) : null}
                  </strong>
                  <span>
                    {[
                      tile.model && tile.model !== formatShortModel(tile.model) ? tile.model : '电商生成作品',
                      tile.createdAt ? formatFullTime(tile.createdAt) : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
              </div>

              <div className="explore-detail-panel-scroll">
                <div className="explore-detail-engagement" style={{ gap: 8, flexWrap: 'wrap' }}>
                  {tile.kind !== 'video' && tile.url ? (
                    <DownloadWithFormatButton
                      url={tile.url}
                      baseName={(tile.prompt || tile.id || 'ecommerce').slice(0, 28)}
                      className="explore-detail-plain-action"
                      label="下载"
                      align="left"
                    />
                  ) : (
                    <button type="button" className="explore-detail-plain-action" onClick={() => onDownload(tile)}>
                      下载
                    </button>
                  )}
                  <button
                    type="button"
                    className="explore-detail-plain-action"
                    onClick={() => {
                      onReuse(tile, false);
                      onClose();
                    }}
                  >
                    复用提示词
                  </button>
                  <button
                    type="button"
                    className="explore-detail-plain-action"
                    onClick={() => {
                      onReuse(tile, true);
                      onClose();
                    }}
                  >
                    +当参考
                  </button>
                  {tile.kind !== 'video' && onAnnotate ? (
                    <button
                      type="button"
                      className="explore-detail-plain-action"
                      onClick={() => {
                        onAnnotate(tile);
                        onClose();
                      }}
                    >
                      标注
                    </button>
                  ) : null}
                </div>

                {tile.prompt ? (
                  <section className="explore-detail-section">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <h3 style={{ margin: 0 }}>提示词</h3>
                      <button
                        type="button"
                        className="ec-ghost"
                        style={{ height: 24, padding: '0 8px', fontSize: 11.5 }}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(tile.prompt || '');
                            setCopiedPrompt(true);
                            window.setTimeout(() => setCopiedPrompt(false), 1600);
                          } catch { /* ignore */ }
                        }}
                      >
                        {copiedPrompt ? '已复制' : '复制'}
                      </button>
                    </div>
                    <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.65, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {tile.prompt}
                    </p>
                  </section>
                ) : null}

                {tile.status !== 'pending' && tile.status !== 'failed' && Boolean(tile.url) && tile.kind !== 'video' && onQuickAction ? (
                  <section className="explore-detail-section">
                    <h3>快捷工具</h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {(showEcommerceTools
                        ? ([
                            ['whitebgHero', '一键白底主图'],
                            ['cutout', '抠图/PSD'],
                            ['upscale', '变高清'],
                            ['editText', '编辑文字'],
                            ['removeWatermark', '去除水印'],
                            ['toTask', '添加到左侧任务'],
                          ] as const)
                        : ([['whitebgHero', '一键白底主图']] as const)
                      ).map(([act, label]) => (
                        <button
                          key={act}
                          type="button"
                          className="ec-ghost"
                          style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                          onClick={() => {
                            if (act === 'whitebgHero' && onInlineEdited && keepOpenOnWhitebg) {
                              void runInlineWhitebg();
                              return;
                            }
                            void onQuickAction(tile, act);
                            if (act !== 'whitebgHero' || !keepOpenOnWhitebg) onClose();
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
          </>
          )}
        </div>

        {/* 底部独立「当场局部修改」控制条（只修改左图：左图圈「改哪里」，右图圈或上传「换什么」） */}
        {localEditOpen ? (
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
                  disabled={!strokeHistory.length}
                  title="撤回刚刚画的那一笔（无论左图还是右图，快捷键 Ctrl+Z）"
                  onClick={undoStroke}
                >
                  撤销 (Ctrl+Z)
                </button>
                <button
                  type="button"
                  className="ec-ghost"
                  style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                  disabled={!redoStack.length}
                  title="重做已撤回的一笔（快捷键 Ctrl+Y / Ctrl+Shift+Z）"
                  onClick={redoStroke}
                >
                  重做
                </button>
                {leftStrokes.length > 0 ? (
                  <button
                    type="button"
                    className="ec-ghost"
                    style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                    onClick={() => clearSideStrokes('left')}
                  >
                    清左圈
                  </button>
                ) : null}
                {rightStrokes.length > 0 ? (
                  <button
                    type="button"
                    className="ec-ghost"
                    style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                    onClick={() => clearSideStrokes('right')}
                  >
                    清右圈
                  </button>
                ) : null}
                <button
                  type="button"
                  className="ec-ghost"
                  style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                  disabled={!strokeHistory.length}
                  onClick={() => clearSideStrokes('all')}
                >
                  清空全部
                </button>
              </div>

              {/* 替换来源：方式 1 右图直接圈选物体 / 方式 2 自己上传或 Ctrl+V 粘贴参考图 */}
              <div className="wp-inline-edit-ref">
                <input
                  ref={swapFileInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.currentTarget.value = '';
                    if (!f) return;
                    try {
                      setSwapRefUrl(await fileToDataUrl(f));
                      clearSideStrokes('right');
                    } catch { /* ignore */ }
                  }}
                />
                {swapRefUrl ? (
                  <div className="wp-inline-swap-chip">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={swapRefUrl} alt="替换参考图" />
                    <span>自传替换图</span>
                    <button type="button" onClick={() => setSwapRefUrl('')} aria-label="移除替换参考图">×</button>
                  </div>
                ) : hasRightCropSource ? (
                  <div className="wp-inline-swap-chip" title="已自动裁出右侧圈选区域作为替换参考">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={rightCropPreview || activeRef} alt="右图裁切替换预览" />
                    <span>已裁出右图替换源</span>
                    <button type="button" onClick={() => clearSideStrokes('right')} aria-label="清除右图圈选">×</button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="ec-ghost"
                    style={{ height: 26, padding: '0 9px', fontSize: 11.5 }}
                    onClick={() => swapFileInputRef.current?.click()}
                    title="上传一张商品/替换参考图（也支持直接 Ctrl+V 粘贴，或直接在右图圈出要换入的物体）"
                  >
                    + 上传替换参考图（支持 Ctrl+V）
                  </button>
                )}
                {!swapRefUrl && !hasRightCropSource && compareRefs.length > 0 ? (
                  <button
                    type="button"
                    className="ec-ghost"
                    style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                    onClick={() => setSwapRefUrl(activeRef || compareRefs[0])}
                    title="使用当前整张右侧参考图作为替换源"
                  >
                    用整张右图
                  </button>
                ) : null}
              </div>
            </div>

            <div className="wp-inline-edit-submit-row">
              <input
                type="text"
                className="wp-inline-edit-input"
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !editBusy) {
                    e.preventDefault();
                    void runInlineLocalEdit();
                  }
                }}
                placeholder="选填补充说明（已圈右图或已传替换图时可直接点右侧按钮；也可写如：换进左图红圈位置、去掉多余配件…）"
              />
              <button
                type="button"
                className="wp-inline-edit-go"
                disabled={editBusy || !leftStrokes.length || (!editPrompt.trim() && !swapRefUrl && !hasRightCropSource)}
                onClick={() => void runInlineLocalEdit()}
              >
                {editBusy ? '局部替换中…' : '立即替换左图'}
              </button>
            </div>
            {editErr ? <div className="wp-inline-edit-err">{editErr}</div> : null}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
