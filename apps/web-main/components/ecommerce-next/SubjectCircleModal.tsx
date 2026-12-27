'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

export type SubjectCircleResult = {
  /** 带玫红色高亮轮廓的标注图（仅给视觉构思模型看，绝不喂给生图模型） */
  markedDataUrl: string;
  /** 无任何红线的纯净放大主体特写图（给生图模型做 1 号主参考图） */
  croppedDataUrl: string;
  /** 圈选像素占比百分比，用于界面提示 */
  coveragePct: number;
};

type ToolKind = 'brush' | 'rect' | 'eraser';

/**
 * 商品主体圈定弹窗（仅用于「锁体防侵权」模式）
 * 支持画笔涂抹、矩形框选、橡皮擦、撤销与清空。
 * 确认后自动输出两张图：
 *   1. markedDataUrl  — 给识图/构思模型看，精准提取「商品不可变结构指纹」
 *   2. croppedDataUrl — 干净无红线的主体放大特写，给生图模型做 1 号主参考图
 */
export function SubjectCircleModal({
  open,
  imageSrc,
  onClose,
  onConfirm,
}: {
  open: boolean;
  imageSrc: string;
  onClose: () => void;
  onConfirm: (result: SubjectCircleResult) => void;
}) {
  const [tool, setTool] = React.useState<ToolKind>('brush');
  const [brushSize, setBrushSize] = React.useState(32);
  const [imgSize, setImgSize] = React.useState<{ w: number; h: number } | null>(null);
  const [hasStroke, setHasStroke] = React.useState(false);
  const [canUndo, setCanUndo] = React.useState(false);
  const [tip, setTip] = React.useState('');

  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const maskCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const historyRef = React.useRef<ImageData[]>([]);
  const drawingRef = React.useRef(false);
  const lastPtRef = React.useRef<{ x: number; y: number } | null>(null);
  const rectStartRef = React.useRef<{ x: number; y: number } | null>(null);

  const checkHasStroke = React.useCallback(() => {
    const c = maskCanvasRef.current;
    if (!c) return false;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] > 20) return true;
    }
    return false;
  }, []);

  React.useEffect(() => {
    if (!open || !imageSrc) return;
    setTip('');
    setHasStroke(false);
    setCanUndo(false);
    historyRef.current = [];
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      // 内部画布最大边 960px，兼顾流畅绘制与精准裁切
      const scale = Math.min(1, 960 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      setImgSize({ w, h });
      requestAnimationFrame(() => {
        const mc = maskCanvasRef.current;
        const pc = previewCanvasRef.current;
        if (mc) {
          mc.width = w;
          mc.height = h;
          mc.getContext('2d')?.clearRect(0, 0, w, h);
        }
        if (pc) {
          pc.width = w;
          pc.height = h;
          pc.getContext('2d')?.clearRect(0, 0, w, h);
        }
      });
    };
    img.src = imageSrc;
  }, [open, imageSrc]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const pushHistory = () => {
    const c = maskCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    historyRef.current.push(ctx.getImageData(0, 0, c.width, c.height));
    if (historyRef.current.length > 20) historyRef.current.shift();
    setCanUndo(historyRef.current.length > 0);
  };

  const handleUndo = () => {
    const c = maskCanvasRef.current;
    const ctx = c?.getContext('2d');
    const prev = historyRef.current.pop();
    if (!c || !ctx || !prev) return;
    ctx.putImageData(prev, 0, 0);
    setCanUndo(historyRef.current.length > 0);
    setHasStroke(checkHasStroke());
  };

  const handleClear = () => {
    const c = maskCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    pushHistory();
    ctx.clearRect(0, 0, c.width, c.height);
    setHasStroke(false);
    setTip('');
  };

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = maskCanvasRef.current;
    if (!c) return { x: 0, y: 0 };
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * c.width,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * c.height,
    };
  };

  const drawSegment = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const c = maskCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize * (c.width / 520);
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255, 47, 146, 0.9)';
    }
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imgSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    pushHistory();
    drawingRef.current = true;
    setTip('');
    if (tool === 'rect') {
      rectStartRef.current = pt;
    } else {
      lastPtRef.current = pt;
      drawSegment(pt, { x: pt.x + 0.1, y: pt.y + 0.1 });
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getPoint(e);
    if (tool === 'rect' && rectStartRef.current) {
      const pc = previewCanvasRef.current;
      const pctx = pc?.getContext('2d');
      if (!pc || !pctx) return;
      pctx.clearRect(0, 0, pc.width, pc.height);
      const sx = rectStartRef.current.x;
      const sy = rectStartRef.current.y;
      const x = Math.min(sx, pt.x);
      const y = Math.min(sy, pt.y);
      const w = Math.abs(pt.x - sx);
      const h = Math.abs(pt.y - sy);
      pctx.fillStyle = 'rgba(255, 47, 146, 0.28)';
      pctx.fillRect(x, y, w, h);
      pctx.strokeStyle = '#ff2f92';
      pctx.lineWidth = 2.5;
      pctx.setLineDash([6, 4]);
      pctx.strokeRect(x, y, w, h);
    } else if (lastPtRef.current) {
      drawSegment(lastPtRef.current, pt);
      lastPtRef.current = pt;
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (tool === 'rect' && rectStartRef.current) {
      const pt = getPoint(e);
      const sx = rectStartRef.current.x;
      const sy = rectStartRef.current.y;
      const x = Math.min(sx, pt.x);
      const y = Math.min(sy, pt.y);
      const w = Math.abs(pt.x - sx);
      const h = Math.abs(pt.y - sy);
      const mc = maskCanvasRef.current;
      const mctx = mc?.getContext('2d');
      const pc = previewCanvasRef.current;
      pc?.getContext('2d')?.clearRect(0, 0, pc.width, pc.height);
      if (mctx && w > 6 && h > 6) {
        mctx.save();
        mctx.fillStyle = 'rgba(255, 47, 146, 0.9)';
        mctx.fillRect(x, y, w, h);
        mctx.restore();
      }
      rectStartRef.current = null;
    }
    lastPtRef.current = null;
    setHasStroke(checkHasStroke());
  };

  const handleConfirm = () => {
    const img = imgRef.current;
    const mc = maskCanvasRef.current;
    if (!img || !mc) return;
    const mctx = mc.getContext('2d');
    if (!mctx) return;

    const mw = mc.width;
    const mh = mc.height;
    const pixels = mctx.getImageData(0, 0, mw, mh).data;
    let minX = mw;
    let minY = mh;
    let maxX = -1;
    let maxY = -1;
    let painted = 0;

    for (let y = 0; y < mh; y += 1) {
      for (let x = 0; x < mw; x += 1) {
        if (pixels[(y * mw + x) * 4 + 3] > 20) {
          painted += 1;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY || painted < 16) {
      setTip('请先用画笔涂抹或拉框圈住图中的「商品本体」');
      return;
    }

    // 1. 生成给构思模型看的「带玫红圈定标注图」（最大边 768px）
    const mScale = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
    const outMw = Math.max(1, Math.round(img.naturalWidth * mScale));
    const outMh = Math.max(1, Math.round(img.naturalHeight * mScale));
    const markedCanvas = document.createElement('canvas');
    markedCanvas.width = outMw;
    markedCanvas.height = outMh;
    const markedCtx = markedCanvas.getContext('2d');
    if (!markedCtx) return;
    markedCtx.drawImage(img, 0, 0, outMw, outMh);
    markedCtx.save();
    markedCtx.globalAlpha = 0.36;
    markedCtx.drawImage(mc, 0, 0, outMw, outMh);
    markedCtx.restore();
    // 叠加醒目虚线外框方便视觉模型精准定位边界
    const bx = (minX / mw) * outMw;
    const by = (minY / mh) * outMh;
    const bw = ((maxX - minX + 1) / mw) * outMw;
    const bh = ((maxY - minY + 1) / mh) * outMh;
    markedCtx.save();
    markedCtx.strokeStyle = '#ff2f92';
    markedCtx.lineWidth = Math.max(2, Math.round(outMw * 0.004));
    markedCtx.setLineDash([8, 5]);
    markedCtx.strokeRect(bx, by, bw, bh);
    markedCtx.restore();
    const markedDataUrl = markedCanvas.toDataURL('image/jpeg', 0.8);

    // 2. 生成给生图模型看的「无红线纯净主体特写图」（按原图高分辨率紧密裁切 + 10% 留白）
    const sx0 = (minX / mw) * img.naturalWidth;
    const sy0 = (minY / mh) * img.naturalHeight;
    const sw0 = ((maxX - minX + 1) / mw) * img.naturalWidth;
    const sh0 = ((maxY - minY + 1) / mh) * img.naturalHeight;
    const padX = Math.max(12, sw0 * 0.1);
    const padY = Math.max(12, sh0 * 0.1);
    const cx = Math.max(0, Math.floor(sx0 - padX));
    const cy = Math.max(0, Math.floor(sy0 - padY));
    const cx2 = Math.min(img.naturalWidth, Math.ceil(sx0 + sw0 + padX));
    const cy2 = Math.min(img.naturalHeight, Math.ceil(sy0 + sh0 + padY));
    const cw = Math.max(1, cx2 - cx);
    const ch = Math.max(1, cy2 - cy);

    const cScale = Math.min(1, 1280 / Math.max(cw, ch));
    const outCw = Math.max(1, Math.round(cw * cScale));
    const outCh = Math.max(1, Math.round(ch * cScale));
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = outCw;
    cropCanvas.height = outCh;
    const cropCtx = cropCanvas.getContext('2d');
    if (!cropCtx) return;
    cropCtx.fillStyle = '#ffffff';
    cropCtx.fillRect(0, 0, outCw, outCh);
    cropCtx.drawImage(img, cx, cy, cw, ch, 0, 0, outCw, outCh);
    const croppedDataUrl = cropCanvas.toDataURL('image/jpeg', 0.94);

    const coveragePct = Math.max(1, Math.min(100, Math.round((painted / (mw * mh)) * 100)));
    onConfirm({ markedDataUrl, croppedDataUrl, coveragePct });
  };

  if (!open || typeof document === 'undefined') return null;

  const toolBtnStyle = (active: boolean): React.CSSProperties => ({
    height: 30,
    padding: '0 12px',
    borderRadius: 8,
    fontSize: 12.5,
    fontWeight: active ? 600 : 400,
    cursor: 'pointer',
    border: active ? '1px solid var(--accent-pink, #ff2f92)' : '1px solid var(--border, #2a3340)',
    background: active ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 16%, transparent)' : 'transparent',
    color: active ? 'var(--accent-pink, #ff2f92)' : 'var(--text-primary, #f4f4f5)',
  });

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="圈定商品主体"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(760px, 95vw)',
          maxHeight: '92vh',
          display: 'grid',
          gridTemplateRows: 'auto auto 1fr auto',
          gap: 12,
          padding: '18px 20px',
          borderRadius: 16,
          background: 'var(--bg-elevated, #18181b)',
          color: 'var(--text-primary, #f4f4f5)',
          border: '1px solid var(--border, #2a3340)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
        }}
      >
        {/* 顶栏 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <strong style={{ fontSize: 15.5 }}>圈定商品主体（全套自动锁定）</strong>
            <div style={{ fontSize: 12, color: 'var(--text-secondary, #9aa6b2)', marginTop: 3 }}>
              只需涂抹或框住图中的「商品本体」（背景留空不涂）；红线仅用于 AI 识别结构，绝不会画进成品图。
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              border: '1px solid var(--border, #2a3340)',
              background: 'transparent',
              color: 'var(--text-secondary, #a1a1aa)',
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        {/* 工具栏 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '8px 10px',
            borderRadius: 10,
            border: '1px solid var(--border, #2a3340)',
            background: 'var(--bg-secondary, #111113)',
          }}
        >
          <button type="button" style={toolBtnStyle(tool === 'brush')} onClick={() => setTool('brush')}>
            画笔涂抹
          </button>
          <button type="button" style={toolBtnStyle(tool === 'rect')} onClick={() => setTool('rect')}>
            矩形框选
          </button>
          <button type="button" style={toolBtnStyle(tool === 'eraser')} onClick={() => setTool('eraser')}>
            橡皮擦
          </button>
          {tool !== 'rect' ? (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary, #9aa6b2)', marginLeft: 4 }}>
              <span>笔刷 {brushSize}</span>
              <input
                type="range"
                min={12}
                max={64}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                style={{ width: 92, accentColor: 'var(--accent-pink, #ff2f92)' }}
              />
            </label>
          ) : null}
          <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6 }}>
            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndo}
              style={{
                ...toolBtnStyle(false),
                opacity: canUndo ? 1 : 0.45,
                cursor: canUndo ? 'pointer' : 'not-allowed',
              }}
            >
              撤销
            </button>
            <button type="button" onClick={handleClear} style={toolBtnStyle(false)}>
              清空重涂
            </button>
          </div>
        </div>

        {/* 画布区 */}
        <div
          style={{
            position: 'relative',
            minHeight: 280,
            maxHeight: '56vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            borderRadius: 12,
            border: '1px solid var(--border, #2a3340)',
            background: 'repeating-conic-gradient(#1f1f24 0% 25%, #16161a 0% 50%) 50% / 18px 18px',
          }}
        >
          {imgSize ? (
            <div
              style={{
                position: 'relative',
                maxWidth: '100%',
                maxHeight: '54vh',
                aspectRatio: `${imgSize.w} / ${imgSize.h}`,
                userSelect: 'none',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc}
                alt="商品主参考图"
                draggable={false}
                style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
              />
              <canvas
                ref={maskCanvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  opacity: 0.48,
                  cursor: tool === 'rect' ? 'crosshair' : 'cell',
                  touchAction: 'none',
                }}
              />
              <canvas
                ref={previewCanvasRef}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  pointerEvents: 'none',
                }}
              />
            </div>
          ) : (
            <span style={{ fontSize: 13, color: 'var(--text-secondary, #9aa6b2)' }}>正在加载主图…</span>
          )}
        </div>

        {/* 底栏 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontSize: 12, color: tip ? '#f87171' : 'var(--text-secondary, #9aa6b2)' }}>
            {tip || (hasStroke ? '已圈定区域，点击右侧确认即可锁定全套商品主体' : '提示：多件套商品可以一次把所有零件都涂上/框住')}
          </span>
          <div style={{ display: 'inline-flex', gap: 8 }}>
            <button type="button" onClick={onClose} style={toolBtnStyle(false)}>
              取消
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              style={{
                height: 32,
                padding: '0 16px',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                border: '1px solid var(--accent-pink, #ff2f92)',
                background: 'var(--accent-pink, #ff2f92)',
                color: '#fff',
              }}
            >
              确认圈定主体
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
