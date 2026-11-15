'use client';

import * as React from 'react';
import { MosaicImage } from '@/components/ui/MosaicImage';

/** 最小验证页：确认图片被严格关在格子里、圆角裁切、周边可点。 */
export default function MosaicCheckPage() {
  const [n, setN] = React.useState(0);
  return (
    <div style={{ padding: 32, display: 'grid', gap: 20 }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <button type="button" onClick={() => setN((v) => v + 1)} style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid #444', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
          重播 {n}
        </button>
        <span style={{ fontSize: 13, opacity: 0.7 }}>三张图分别放在 320×240 / 200×200 / 全宽 里，看是否溢出</span>
      </div>

      <div key={n} style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ width: 320, height: 240, border: '2px solid #2fd08a', borderRadius: 12, overflow: 'hidden', position: 'relative' }}>
          <MosaicImage src="/spaces-showcase/hero-dark.png" alt="" />
        </div>
        <div style={{ width: 200, height: 200, border: '2px solid #4a8cff', borderRadius: 12, overflow: 'hidden', position: 'relative' }}>
          <MosaicImage src="/news/video-upscale.png" alt="" />
        </div>
        <div style={{ width: 400, height: 160, border: '2px solid #ff9f3d', borderRadius: 12, overflow: 'hidden', position: 'relative' }}>
          <MosaicImage src="/media/usecases/card-alltools.webp" alt="" />
        </div>
      </div>
    </div>
  );
}
