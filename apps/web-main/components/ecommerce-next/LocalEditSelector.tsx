'use client';

import React from 'react';
import type { EditRect } from './localEdit';

/** 在参考图上拖出要修改的矩形区域 */
export function LocalEditSelector({
  src,
  rect,
  onChange,
  disabled,
}: {
  src: string;
  rect: EditRect | null;
  onChange: (rect: EditRect | null) => void;
  disabled?: boolean;
}) {
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<{ x: number; y: number } | null>(null);

  const point = (event: React.PointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return null;
    return {
      x: Math.min(Math.max(((event.clientX - box.left) / box.width) * 100, 0), 100),
      y: Math.min(Math.max(((event.clientY - box.top) / box.height) * 100, 0), 100),
    };
  };

  const down = (event: React.PointerEvent) => {
    if (disabled) return;
    const p = point(event);
    if (!p) return;
    dragRef.current = p;
    onChange({ x: p.x, y: p.y, w: 0, h: 0 });
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const move = (event: React.PointerEvent) => {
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
    dragRef.current = null;
  };

  return (
    <div className="ec-local-edit">
      <div
        className="ec-annotate"
        ref={boxRef}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{ maxWidth: '100%', cursor: disabled ? 'not-allowed' : 'crosshair' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="待修改的参考图" draggable={false} />
        {rect && rect.w > 0 && rect.h > 0 ? (
          <span
            className="ec-annotate-rect"
            style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` }}
          />
        ) : null}
      </div>
      <div className="ec-card-hint" style={{ marginTop: 8 }}>
        {rect && rect.w > 0.5 && rect.h > 0.5
          ? `已框选：横向 ${rect.x.toFixed(0)}%–${(rect.x + rect.w).toFixed(0)}%，纵向 ${rect.y.toFixed(0)}%–${(rect.y + rect.h).toFixed(0)}%；只会替换这块区域`
          : '在图上按住拖动，框出要修改的地方；框外画面保持原样'}
      </div>
      {rect && rect.w > 0 ? (
        <button type="button" className="ec-ghost" onClick={() => onChange(null)} disabled={disabled}>
          清除选区
        </button>
      ) : null}
    </div>
  );
}
