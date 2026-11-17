'use client';

import * as React from 'react';
import { MosaicImage } from '@/components/ui/MosaicImage';
import { MosaicVideo } from '@/components/ui/MosaicVideo';

/**
 * 作品缩略图：按媒体类型自动分流，**并且保住图片的马赛克渐显效果**。
 *
 * 为什么需要它：后端从来没生成过 thumbUrl（图片和视频都是 null），
 * 各处就都拿 resultUrl 兜底塞进 <img>。图片没问题，但视频的 resultUrl 是 .mp4，
 * <img> 无法解码 → 整块黑，看着像"加载失败"，其实是类型用错了。
 *
 * 分流规则：
 *   - 视频 → <video> + preload="metadata" + #t=0.1，让浏览器解出第 0.1 秒当封面；
 *            悬停时播放，移开回到首帧。
 *   - 图片 → 交给 <MosaicImage>：灰骨架 → 粗方块逐级变清晰 → 真图。
 *            这里是复用而不是自己画 <img>，否则每换一个新页面就把马赛克效果弄丢了
 *            （素材页/社区页都踩过这个坑）。
 *
 * 例外：收款二维码、营销页静态图不走这里。
 */
export function MediaThumb({
  src,
  alt = '',
  kind = '',
  className,
  style,
  hoverPlay = true,
  objectFit = 'cover',
  maxHeight,
}: {
  src?: string | null;
  alt?: string;
  /** 作品类型，'视频' / 'video' 等；不给就按扩展名判断 */
  kind?: string;
  className?: string;
  style?: React.CSSProperties;
  /** 悬停播放 / 移开回到首帧 */
  hoverPlay?: boolean;
  /** 缩略图用 cover，大图预览用 contain */
  objectFit?: 'cover' | 'contain';
  /** 大图预览时限制高度 */
  maxHeight?: number | string;
}) {
  const media = src || '';
  const isVideo = /视频|video/i.test(String(kind)) || /\.(mp4|webm|mov)(\?|$)/i.test(media);

  const boxStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit,
    display: 'block',
    ...(maxHeight !== undefined ? { maxHeight, maxWidth: '100%' } : {}),
    ...style,
  };

  if (!media) {
    return <div className={className} style={{ width: '100%', height: '100%', background: 'var(--bg-card-hover)', ...style }} />;
  }

  if (isVideo) {
    /* 视频也走马赛克渐显（抽第一帧到 canvas 逐级清晰），
       动画结束后如果要悬停播放，MosaicVideo 会把播放交给 <video>。
       内部带三道兜底：抽帧报错 / 2 秒超时 / 解码失败，
       任何一条触发都会直接显示视频首帧，不会留空白卡片。 */
    return <MosaicVideo src={media} className={className} style={boxStyle} hoverPlay={hoverPlay} />;
  }

  // 图片走马赛克渐显
  return <MosaicImage src={media} alt={alt} className={className} style={boxStyle} />;
}
