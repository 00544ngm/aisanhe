'use client';

import React from 'react';
import { LocalEditSelector } from './LocalEditSelector';
import type { BrushStroke, EditMode, EditRect } from './localEdit';

/** 画布标注：支持画笔圈画或框选局部区域 + 写一句修改要求，带到「局部修改」 */
export function AnnotateModal({
  src,
  onClose,
  onApply,
}: {
  src: string;
  onClose: () => void;
  onApply: (data: { mode: EditMode; rect: EditRect | null; strokes: BrushStroke[]; instruction: string }) => void;
}) {
  const [mode, setMode] = React.useState<EditMode>('brush');
  const [rect, setRect] = React.useState<EditRect | null>(null);
  const [strokes, setStrokes] = React.useState<BrushStroke[]>([]);
  const [instruction, setInstruction] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const apply = async () => {
    if (mode === 'brush' && !strokes.length) {
      setError('请先用画笔圈出要修改的区域');
      return;
    }
    if (mode === 'rect' && (!rect || rect.w < 2 || rect.h < 2)) {
      setError('请先在图片上框选要修改的区域');
      return;
    }
    if (!instruction.trim()) {
      setError('写一句修改要求，例如「把红圈这里换成浅灰色背景」');
      return;
    }
    setError('');
    setBusy(true);
    try {
      onApply({ mode, rect, strokes, instruction: instruction.trim() });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ec-modal-mask" role="dialog" aria-modal="true" aria-label="局部修改标注">
      <div className="ec-modal">
        <div className="ec-modal-head">
          <span>局部修改 · 标注区域</span>
          <button type="button" className="ec-ghost" onClick={onClose}>关闭</button>
        </div>
        <div className="ec-modal-body">
          <LocalEditSelector
            src={src}
            mode={mode}
            onModeChange={setMode}
            rect={rect}
            onChange={setRect}
            strokes={strokes}
            onStrokesChange={setStrokes}
          />
          <label className="ec-label">修改要求</label>
          <textarea
            className="ec-textarea"
            style={{ minHeight: 72 }}
            value={instruction}
            placeholder="例如：把红圈这里换成浅灰色背景，保留杯子的光影"
            onChange={(e) => setInstruction(e.target.value)}
          />
          {error ? <div className="ec-error">{error}</div> : null}
        </div>
        <div className="ec-modal-foot">
          <button type="button" className="ec-ghost" onClick={onClose}>取消</button>
          <button type="button" className="ec-primary" style={{ width: 'auto', padding: '0 18px' }} onClick={apply} disabled={busy}>
            {busy ? '准备中…' : '带着标注去生成'}
          </button>
        </div>
      </div>
    </div>
  );
}
