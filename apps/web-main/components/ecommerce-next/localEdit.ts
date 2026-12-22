'use client';

export type EditRect = { x: number; y: number; w: number; h: number }; // 百分比 0-100
export type EditMode = 'brush' | 'rect';
export type BrushStroke = {
  color: string;
  /** 线条粗细（相对于图片短边的百分比，例如 0.8 ~ 2.4） */
  width: number;
  /** 归一化点位（0-100 百分比） */
  points: { x: number; y: number }[];
};

export const BRUSH_COLORS = [
  { color: '#ef4444', label: '红圈' },
  { color: '#2563eb', label: '蓝圈' },
  { color: '#16a34a', label: '绿圈' },
  { color: '#eab308', label: '黄圈' },
] as const;

export const BRUSH_WIDTHS = [
  { value: 0.7, label: '细' },
  { value: 1.3, label: '中' },
  { value: 2.2, label: '粗' },
] as const;

/** 把画笔笔迹直接合成到原图上，发给图像模型按圈画位置局部修改 */
export async function renderAnnotatedImage(src: string, strokes: BrushStroke[], maxEdge = 1280): Promise<string> {
  const img = await loadImage(src);
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  ctx.drawImage(img, 0, 0, w, h);

  const refLen = Math.min(w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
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
  return canvas.toDataURL('image/jpeg', 0.92);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = src;
  });
}

/** 把画笔圈选的外接矩形裁出来作为高精替换参考图（自动向外多留少量呼吸边，避免切边） */
export async function cropStrokesBounds(
  src: string,
  strokes: BrushStroke[],
  padPct = 5,
  maxEdge = 1024,
): Promise<string> {
  let minX = 100;
  let minY = 100;
  let maxX = 0;
  let maxY = 0;
  let count = 0;
  for (const s of strokes) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
      count += 1;
    }
  }
  if (!count) return src;
  const x = Math.max(0, minX - padPct);
  const y = Math.max(0, minY - padPct);
  const x2 = Math.min(100, maxX + padPct);
  const y2 = Math.min(100, maxY + padPct);
  const w = Math.max(8, x2 - x);
  const h = Math.max(8, y2 - y);
  return cropRegion(src, { x, y, w: Math.min(100 - x, w), h: Math.min(100 - y, h) }, maxEdge);
}

/** 把选中的局部裁出来交给模型，避免整张图重绘 */
export async function cropRegion(src: string, rect: EditRect, maxEdge = 1024): Promise<string> {
  const img = await loadImage(src);
  const sx = Math.round((rect.x / 100) * img.naturalWidth);
  const sy = Math.round((rect.y / 100) * img.naturalHeight);
  const sw = Math.max(1, Math.round((rect.w / 100) * img.naturalWidth));
  const sh = Math.max(1, Math.round((rect.h / 100) * img.naturalHeight));
  const scale = Math.min(1, maxEdge / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/** 把局部修改结果贴回原图，边缘做羽化，避免出现硬边 */
export async function compositeRegion(src: string, patchSrc: string, rect: EditRect): Promise<string> {
  const [img, patch] = await Promise.all([loadImage(src), loadImage(patchSrc)]);
  const maxEdge = 1600;
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const rx = (rect.x / 100) * canvas.width;
  const ry = (rect.y / 100) * canvas.height;
  const rw = Math.max(1, (rect.w / 100) * canvas.width);
  const rh = Math.max(1, (rect.h / 100) * canvas.height);

  const layer = document.createElement('canvas');
  layer.width = Math.max(1, Math.round(rw));
  layer.height = Math.max(1, Math.round(rh));
  const lctx = layer.getContext('2d');
  if (!lctx) throw new Error('无法创建画布');
  lctx.drawImage(patch, 0, 0, layer.width, layer.height);

  // 羽化遮罩：白色矩形 + 模糊，再以 destination-in 裁到补丁上
  const mask = document.createElement('canvas');
  mask.width = layer.width;
  mask.height = layer.height;
  const mctx = mask.getContext('2d');
  if (!mctx) throw new Error('无法创建画布');
  mctx.fillStyle = '#fff';
  const pad = Math.max(2, Math.round(Math.min(layer.width, layer.height) * 0.04));
  mctx.fillRect(pad, pad, layer.width - pad * 2, layer.height - pad * 2);
  if ('filter' in mctx) {
    // 再画一层模糊矩形，形成软边
    mctx.filter = `blur(${Math.max(2, Math.round(pad / 2))}px)`;
    mctx.fillRect(pad, pad, layer.width - pad * 2, layer.height - pad * 2);
    mctx.filter = 'none';
  }
  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(mask, 0, 0);
  lctx.globalCompositeOperation = 'source-over';

  ctx.drawImage(layer, rx, ry, rw, rh);
  // 用 PNG 输出，保证选区外的像素与原图完全一致（JPEG 会整图重新压缩）
  return canvas.toDataURL('image/png');
}
