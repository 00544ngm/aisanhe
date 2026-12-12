'use client';

import React from 'react';
import { BRUSH_COLORS, BRUSH_WIDTHS, type BrushStroke, type EditMode, type EditRect } from './localEdit';

/** 在参考图上用彩色画笔圈画或拖出矩形区域，标记局部修改位置 */
export function LocalEditSelector({
  src,
  mode,
  onModeChange,
  rect,
  onChange,
  strokes,
  onStrokesChange,
  disabled,
}: {
  src: string;
  mode: EditMode;
  onModeChange: (mode: EditMode) => void;
  rect: EditRect | null;
  onChange: (rect: EditRect | null) => void;
  strokes: BrushStroke[];
  onStrokesChange: (strokes: BrushStroke[]) => void;
  disabled?: boolean;
}) {
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const dragRef = React.useRef<{ x: number; y: number } | null>(null);
  const drawingRef = React.useRef<BrushStroke | null>(null);
  const [brushColor, setBrushColor] = React.useState<string>(BRUSH_COLORS[0].color);
  const [brushWidth, setBrushWidth] = React.useState<number>(BRUSH_WIDTHS[1].value);
  const [liveStroke, setLiveStroke] = React.useState<BrushStroke | null>(null);

  const point = (event: React.PointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return null;
    return {
      x: Math.min(Math.max(((event.clientX - box.left) / box.width) * 100, 0), 100),
      y: Math.min(Math.max(((event.clientY - box.top) / box.height) * 100, 0), 100),
    };
  };

  // 重绘画笔层
  const drawOverlay = React.useCallback(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    const rectBox = box.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rectBox.width * dpr));
    const h = Math.max(1, Math.round(rectBox.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (mode !== 'brush') return;

    const all = liveStroke ? [...strokes, liveStroke] : strokes;
    const refLen = Math.min(w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of all) {
      if (!s.points.length) continue;
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = Math.max(2, (s.width / 100) * refLen);
      if (s.points.length === 1) {
        const p = s.points[0];
        ctx.beginPath();
        ctx.arc((p.x / 100) * w, (p.y / 100) * h, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo((s.points[0].x / 100) * w, (s.points[0].y / 100) * h);
      for (let i = 1; i < s.points.length; i += 1) {
        ctx.lineTo((s.points[i].x / 100) * w, (s.points[i].y / 100) * h);
      }
      ctx.stroke();
    }
  }, [mode, strokes, liveStroke]);

  React.useEffect(() => {
    drawOverlay();
  }, [drawOverlay]);

  React.useEffect(() => {
    const onResize = () => drawOverlay();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [drawOverlay]);

  const down = (event: React.PointerEvent) => {
    if (disabled) return;
    const p = point(event);
    if (!p) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    if (mode === 'brush') {
      const next: BrushStroke = { color: brushColor, width: brushWidth, points: [p] };
      drawingRef.current = next;
      setLiveStroke(next);
      return;
    }
    dragRef.current = p;
    onChange({ x: p.x, y: p.y, w: 0, h: 0 });
  };

  const move = (event: React.PointerEvent) => {
    if (mode === 'brush') {
      if (!drawingRef.current) return;
      const p = point(event);
      if (!p) return;
      const last = drawingRef.current.points[drawingRef.current.points.length - 1];
      if (last && Math.hypot(p.x - last.x, p.y - last.y) < 0.35) return;
      drawingRef.current = { ...drawingRef.current, points: [...drawingRef.current.points, p] };
      setLiveStroke(drawingRef.current);
      return;
    }
    if (!dragRef.current) return;
    const p = point(event);
    if (!p) return;
    const s = dragRef.current;
    onChange({
      x: Math.min(s.x, p.x),
      y: Math.min(s.y, p.y),
      w: Math.abs(p.x - s.x),
      h: Math.abs(p.y - s.y),
    });
  };

  const up = () => {
    if (mode === 'brush') {
      if (drawingRef.current && drawingRef.current.points.length) {
        onStrokesChange([...strokes, drawingRef.current]);
      }
      drawingRef.current = null;
      setLiveStroke(null);
      return;
    }
    dragRef.current = null;
  };

  return (
    <div className="ec-local-edit">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <div className="ec-chips">
          <button type="button" className="ec-chip" data-active={mode === 'brush'} onClick={() => onModeChange('brush')}>
            画笔圈画
          </button>
          <button type="button" className="ec-chip" data-active={mode === 'rect'} onClick={() => onModeChange('rect')}>
            矩形框选
          </button>
        </div>
        {mode === 'brush' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {BRUSH_COLORS.map((c) => (
              <button
                key={c.color}
                type="button"
                title={c.label}
                aria-label={c.label}
                onClick={() => setBrushColor(c.color)}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  background: c.color,
                  border: brushColor === c.color ? '2px solid #111' : '2px solid #fff',
                  boxShadow: '0 0 0 1px rgba(0,0,0,.18)',
                  cursor: 'pointer',
                  padding: 0,
                }}
              />
            ))}
            <span style={{ width: 1, height: 14, background: '#e3e5ea', margin: '0 2px' }} />
            {BRUSH_WIDTHS.map((w) => (
              <button
                key={w.value}
                type="button"
                className="ec-ghost"
                style={{
                  height: 24,
                  padding: '0 7px',
                  fontSize: 11,
                  borderColor: brushWidth === w.value ? '#ec4899' : undefined,
                  color: brushWidth === w.value ? '#b0005c' : undefined,
                }}
                onClick={() => setBrushWidth(w.value)}
              >
                {w.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div
        className="ec-annotate"
        ref={boxRef}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{ position: 'relative', maxWidth: '100%', cursor: disabled ? 'not-allowed' : 'crosshair', touchAction: 'none' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="待修改的参考图" draggable={false} onLoad={drawOverlay} />
        <canvas
          ref={canvasRef}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            display: mode === 'brush' ? 'block' : 'none',
          }}
        />
        {mode === 'rect' && rect && rect.w > 0 && rect.h > 0 ? (
          <span
            className="ec-annotate-rect"
            style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` }}
          />
        ) : null}
      </div>

      <div className="ec-card-hint" style={{ marginTop: 8 }}>
        {mode === 'brush'
          ? strokes.length
            ? `已圈画 ${strokes.length} 笔，提示词里直接说明“红圈/标记处改成什么”即可（最终成图会自动去掉笔迹）`
            : '直接在图上用彩色画笔圈出要修改的位置，再写修改要求'
          : rect && rect.w > 0.5 && rect.h > 0.5
            ? `已框选：横向 ${rect.x.toFixed(0)}%–${(rect.x + rect.w).toFixed(0)}%，纵向 ${rect.y.toFixed(0)}%–${(rect.y + rect.h).toFixed(0)}%；只会替换这块区域`
            : '在图上按住拖动，框出要修改的地方；框外画面保持原样'}
      </div>

      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        {mode === 'brush' && strokes.length > 0 ? (
          <>
            <button type="button" className="ec-ghost" style={{ height: 28 }} onClick={() => onStrokesChange(strokes.slice(0, -1))} disabled={disabled}>
              撤销一笔
            </button>
            <button type="button" className="ec-ghost" style={{ height: 28 }} onClick={() => onStrokesChange([])} disabled={disabled}>
              清空笔迹
            </button>
          </>
        ) : null}
        {mode === 'rect' && rect && rect.w > 0 ? (
          <button type="button" className="ec-ghost" style={{ height: 28 }} onClick={() => onChange(null)} disabled={disabled}>
            清除选区
          </button>
        ) : null}
      </div>
    </div>
  );
}
