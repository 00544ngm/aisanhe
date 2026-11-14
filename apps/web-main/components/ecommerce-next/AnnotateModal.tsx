'use client';

import React from 'react';

type Rect = { x: number; y: number; w: number; h: number };

/** 画布标注：框选局部区域 + 写一句修改要求，生成到「局部修改」 */
export function AnnotateModal({
  src,
  onClose,
  onApply,
}: {
  src: string;
  onClose: () => void;
  onApply: (data: { rect: Rect; instruction: string }) => void;
}) {
  const [rect, setRect] = React.useState<Rect | null>(null);
  const [instruction, setInstruction] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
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
    const p = point(event);
    if (!p) return;
    dragRef.current = p;
    setRect({ x: p.x, y: p.y, w: 0, h: 0 });
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const move = (event: React.PointerEvent) => {
    if (!dragRef.current) return;
    const p = point(event);
    if (!p) return;
    const s = dragRef.current;
    setRect({
      x: Math.min(s.x, p.x),
      y: Math.min(s.y, p.y),
      w: Math.abs(p.x - s.x),
      h: Math.abs(p.y - s.y),
    });
  };

  const up = () => {
    dragRef.current = null;
  };

  const apply = async () => {
    if (!rect || rect.w < 2 || rect.h < 2) {
      setError('请先在图片上框选要修改的区域');
      return;
    }
    if (!instruction.trim()) {
      setError('写一句修改要求，例如「换成浅灰色背景」');
      return;
    }
    setError('');
    setBusy(true);
    try {
      onApply({ rect, instruction: instruction.trim() });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ec-modal-mask" role="dialog" aria-modal="true" aria-label="局部修改标注">
      <div className="ec-modal">
        <div className="ec-modal-head">
          <span>局部修改 · 框选区域</span>
          <button type="button" className="ec-ghost" onClick={onClose}>关闭</button>
        </div>
        <div className="ec-modal-body">
          <div
            className="ec-annotate"
            ref={boxRef}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <img src={src} alt="待标注图片" draggable={false} />
            {rect ? (
              <span
                className="ec-annotate-rect"
                style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` }}
              />
            ) : null}
          </div>
          <div className="ec-card-hint">在图片上按住拖动，框出要改的地方（只影响框内，其余保持不变）。</div>
          <label className="ec-label">修改要求</label>
          <textarea
            className="ec-textarea"
            style={{ minHeight: 72 }}
            value={instruction}
            placeholder="例如：把框内换成浅灰色背景，保留杯子的光影"
            onChange={(e) => setInstruction(e.target.value)}
          />
          {error ? <div className="ec-error">{error}</div> : null}
        </div>
        <div className="ec-modal-foot">
          <button type="button" className="ec-ghost" onClick={onClose}>取消</button>
          <button type="button" className="ec-primary" style={{ width: 'auto', padding: '0 18px' }} onClick={apply} disabled={busy}>
            {busy ? '准备中…' : '带着选区去生成'}
          </button>
        </div>
      </div>
    </div>
  );
}
