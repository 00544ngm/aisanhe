'use client';

import * as React from 'react';
import { MosaicImage } from '@/components/ui/MosaicImage';

/**
 * 图片马赛克显现的试看页：/mosaic-demo
 * 用本地已有图片演示「骨架 → 粗块 → 逐级清晰 → 锐利」。
 */

const SAMPLES = [
  { src: '/spaces-showcase/hero-dark.png', alt: 'hero dark' },
  { src: '/spaces-showcase/starter-text-video.png', alt: 'starter text video' },
  { src: '/news/video-upscale.png', alt: 'video upscale' },
  { src: '/media/usecases/card-alltools.webp', alt: 'all tools' },
  { src: '/media/usecases/card-oneplace.webp', alt: 'one place' },
  { src: '/spaces-showcase/starter-image-video.png', alt: 'image to video' },
];

export default function MosaicDemoPage() {
  const [round, setRound] = React.useState(0);

  return (
    <div style={{ padding: 28, display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 20 }}>图片马赛克显现</h1>
        <button
          type="button"
          onClick={() => setRound((v) => v + 1)}
          style={{ padding: '7px 16px', borderRadius: 8, border: '1px solid var(--border, #2a3340)', background: 'transparent', color: 'inherit', cursor: 'pointer' }}
        >
          重新播放
        </button>
        <span style={{ fontSize: 12, color: 'var(--text-secondary, #9a9a9a)' }}>
          骨架 → 4×4 粗块 → 逐级清晰（约 0.6 秒）
        </span>
      </div>

      <div key={round} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
        {SAMPLES.map((s) => (
          <div key={s.src} className="mosaic-frame" style={{ aspectRatio: '4 / 3', borderRadius: 12 }}>
            <MosaicImage src={s.src} alt={s.alt} style={{ position: 'absolute', inset: 0 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
