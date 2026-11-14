'use client';

export type EditRect = { x: number; y: number; w: number; h: number }; // 百分比 0-100

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = src;
  });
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
