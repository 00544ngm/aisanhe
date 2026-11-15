import { DelayedSkeleton } from '@/components/ui/DelayedSkeleton';

/**
 * 画布编辑器进入时的缓冲：原来 return null，进画布就是一片空白。
 * 这里和生成页用同一套延迟骨架（150ms 内起来就不闪）。
 */
export default function CanvasLoading() {
  return <DelayedSkeleton rows={6} />;
}
