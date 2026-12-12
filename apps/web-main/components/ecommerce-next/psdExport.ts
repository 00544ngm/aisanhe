'use client';

import { writePsd } from 'ag-psd';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = src;
  });
}

/**
 * 边缘连通背景抠图（BFS 泛洪 + 软边羽化）：
 * 从四条边出发识别与背景色相近的像素设为透明，商品内部同色区域不会被误抠。
 */
export async function extractForegroundCutout(
  src: string,
  opts: { tolerance?: number; feather?: number; bgMode?: 'auto' | 'white'; maxEdge?: number } = {},
): Promise<{
  originalCanvas: HTMLCanvasElement;
  cutoutCanvas: HTMLCanvasElement;
  cutoutDataUrl: string;
  width: number;
  height: number;
}> {
  const tolerance = Math.max(5, Math.min(120, opts.tolerance ?? 32));
  const feather = Math.max(0, Math.min(5, opts.feather ?? 1));
  const maxEdge = opts.maxEdge ?? 1600;

  const img = await loadImage(src);
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const originalCanvas = document.createElement('canvas');
  originalCanvas.width = w;
  originalCanvas.height = h;
  const octx = originalCanvas.getContext('2d', { willReadFrequently: true });
  if (!octx) throw new Error('无法创建画布');
  octx.drawImage(img, 0, 0, w, h);

  const imgData = octx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // 计算背景基准色：white 模式固定 #FFFFFF；auto 模式取四角 8×8 区域均值
  let bgR = 255;
  let bgG = 255;
  let bgB = 255;
  if (opts.bgMode !== 'white') {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let cnt = 0;
    const samplePatch = (sx: number, sy: number) => {
      for (let y = sy; y < Math.min(h, sy + 6); y += 1) {
        for (let x = sx; x < Math.min(w, sx + 6); x += 1) {
          const i = (y * w + x) * 4;
          sr += data[i];
          sg += data[i + 1];
          sb += data[i + 2];
          cnt += 1;
        }
      }
    };
    samplePatch(0, 0);
    samplePatch(Math.max(0, w - 6), 0);
    samplePatch(0, Math.max(0, h - 6));
    samplePatch(Math.max(0, w - 6), Math.max(0, h - 6));
    if (cnt > 0) {
      bgR = sr / cnt;
      bgG = sg / cnt;
      bgB = sb / cnt;
    }
  }

  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tolSq = tolerance * tolerance * 3;
  const distSqAt = (idx: number) => {
    const i = idx * 4;
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    return dr * dr + dg * dg + db * db;
  };

  const tryPush = (idx: number) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (distSqAt(idx) <= tolSq) {
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x += 1) {
    tryPush(x);
    tryPush((h - 1) * w + x);
  }
  for (let y = 0; y < h; y += 1) {
    tryPush(y * w);
    tryPush(y * w + (w - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryPush(idx - 1);
    if (x + 1 < w) tryPush(idx + 1);
    if (y > 0) tryPush(idx - w);
    if (y + 1 < h) tryPush(idx + w);
  }

  // 构建输出透明通道 + 边缘平滑羽化
  const alpha = new Uint8ClampedArray(total);
  for (let i = 0; i < total; i += 1) {
    alpha[i] = isBg[i] ? 0 : 255;
  }

  if (feather > 0) {
    const soft = new Uint8ClampedArray(alpha);
    for (let pass = 0; pass < feather; pass += 1) {
      for (let y = 1; y < h - 1; y += 1) {
        const row = y * w;
        for (let x = 1; x < w - 1; x += 1) {
          const i = row + x;
          if (alpha[i] === 0) continue;
          const neighbors =
            alpha[i - 1] + alpha[i + 1] + alpha[i - w] + alpha[i + w] +
            alpha[i - w - 1] + alpha[i - w + 1] + alpha[i + w - 1] + alpha[i + w + 1];
          if (neighbors < 255 * 8) {
            soft[i] = Math.round((alpha[i] * 2 + neighbors) / 10);
          }
        }
      }
      alpha.set(soft);
    }
  }

  const outData = new Uint8ClampedArray(data);
  for (let i = 0; i < total; i += 1) {
    outData[i * 4 + 3] = alpha[i];
  }

  const cutoutCanvas = document.createElement('canvas');
  cutoutCanvas.width = w;
  cutoutCanvas.height = h;
  const cctx = cutoutCanvas.getContext('2d');
  if (!cctx) throw new Error('无法创建抠图画布');
  cctx.putImageData(new ImageData(outData, w, h), 0, 0);

  return {
    originalCanvas,
    cutoutCanvas,
    cutoutDataUrl: cutoutCanvas.toDataURL('image/png'),
    width: w,
    height: h,
  };
}

/**
 * 打包标准 Photoshop 分层 PSD 文件并触发下载：
 * - 图层 1（底）：原图背景（默认隐藏，PS 打开可随时勾选对照）
 * - 图层 2（顶）：商品主体（透明抠图层）
 */
export function downloadLayeredPsd(input: {
  originalCanvas: HTMLCanvasElement;
  cutoutCanvas: HTMLCanvasElement;
  filename: string;
}): void {
  const { originalCanvas, cutoutCanvas, filename } = input;
  const psd = {
    width: cutoutCanvas.width,
    height: cutoutCanvas.height,
    canvas: cutoutCanvas,
    children: [
      {
        name: '原图背景',
        hidden: true,
        canvas: originalCanvas,
      },
      {
        name: '商品主体（抠图）',
        hidden: false,
        canvas: cutoutCanvas,
      },
    ],
  };
  const buffer = writePsd(psd);
  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.psd') ? filename : `${filename}.psd`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * 像素级保文字/刻度换背景：
 * 将未经过 AI 重绘的原始抠图商品（100% 原始像素，零文字变形）直接合成到 AI 生成的新背景上，
 * 并自动补一层柔和自然接触阴影，输出无损 PNG dataURL。
 */
export async function compositeCutoutOnBackground(input: {
  backgroundSrc: string;
  cutoutCanvas: HTMLCanvasElement;
  addShadow?: boolean;
}): Promise<string> {
  const { backgroundSrc, cutoutCanvas, addShadow = true } = input;
  const bg = await loadImage(backgroundSrc);
  const w = bg.naturalWidth || cutoutCanvas.width;
  const h = bg.naturalHeight || cutoutCanvas.height;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建合成画布');

  // 1. 绘制 AI 生成的新背景
  ctx.drawImage(bg, 0, 0, w, h);

  // 2. 将原商品居中适配到背景画布（保持原始长宽比，占画布约 82%）
  const scale = Math.min((w * 0.84) / cutoutCanvas.width, (h * 0.84) / cutoutCanvas.height);
  const dw = Math.round(cutoutCanvas.width * scale);
  const dh = Math.round(cutoutCanvas.height * scale);
  const dx = Math.round((w - dw) / 2);
  const dy = Math.round((h - dh) / 2);

  // 3. 柔和自然投影 + 原始像素商品主体
  ctx.save();
  if (addShadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
    ctx.shadowBlur = Math.max(8, Math.round(Math.min(w, h) * 0.018));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(4, Math.round(Math.min(w, h) * 0.01));
  }
  ctx.drawImage(cutoutCanvas, dx, dy, dw, dh);
  ctx.restore();

  return canvas.toDataURL('image/png');
}
