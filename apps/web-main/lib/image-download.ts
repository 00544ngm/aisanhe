'use client';

import { writeBlobToSavedDir } from './download-dir';

/**
 * 统一图片格式转换与下载工具（纯前端 Canvas 实时转码，零服务器带宽开销）。
 * 支持：原图 (original) / JPG / PNG / WEBP，并自动记住用户上次选择的下载格式；
 * 若用户设置了默认保存文件夹，则直接静默写入该文件夹。
 */

export type ImageDownloadFormat = 'original' | 'jpg' | 'png' | 'webp';

export const IMAGE_FORMAT_OPTIONS: Array<{ value: ImageDownloadFormat; label: string; hint: string }> = [
  { value: 'original', label: '原图', hint: '保持原始格式' },
  { value: 'jpg', label: 'JPG', hint: '白底防黑边 · 体积小' },
  { value: 'png', label: 'PNG', hint: '无损清晰 · 保留透明' },
  { value: 'webp', label: 'WEBP', hint: '高压缩 · 网页轻量' },
];

const PREF_KEY = 'wangpai.download.format.v1';

export function getSavedDownloadFormat(): ImageDownloadFormat {
  if (typeof window === 'undefined') return 'original';
  try {
    const v = window.localStorage.getItem(PREF_KEY);
    if (v === 'original' || v === 'jpg' || v === 'png' || v === 'webp') return v;
  } catch { /* ignore */ }
  return 'original';
}

export function setSavedDownloadFormat(fmt: ImageDownloadFormat): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREF_KEY, fmt);
  } catch { /* ignore */ }
  try {
    window.dispatchEvent(new CustomEvent('wangpai:download-format-change', { detail: { format: fmt } }));
  } catch { /* ignore */ }
}

export function isImageUrl(url: string): boolean {
  if (!url) return false;
  if (/^data:image\//i.test(url)) return true;
  if (/\.(mp4|webm|mov|mkv|mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(url)) return false;
  return true;
}

function sanitizeBaseName(name?: string, fallback = 'sanhe-image'): string {
  return (name || fallback)
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\.(png|jpe?g|webp|gif|avif|mp4|webm|mov|mp3|wav)$/i, '')
    .trim()
    .slice(0, 48) || fallback;
}

function mimeFor(fmt: Exclude<ImageDownloadFormat, 'original'>): string {
  if (fmt === 'jpg') return 'image/jpeg';
  if (fmt === 'png') return 'image/png';
  return 'image/webp';
}

function extFromBlob(url: string, contentType: string): string {
  if (/mp4/i.test(contentType) || /\.mp4(\?|$)/i.test(url)) return 'mp4';
  if (/webm/i.test(contentType) || /\.webm(\?|$)/i.test(url)) return 'webm';
  if (/mpeg|mp3/i.test(contentType) || /\.mp3(\?|$)/i.test(url)) return 'mp3';
  if (/wav/i.test(contentType) || /\.wav(\?|$)/i.test(url)) return 'wav';
  if (/png/i.test(contentType) || /\.png(\?|$)/i.test(url)) return 'png';
  if (/webp/i.test(contentType) || /\.webp(\?|$)/i.test(url)) return 'webp';
  return 'jpg';
}

async function fetchRawBlob(url: string): Promise<{ blob: Blob; contentType: string }> {
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    return { blob, contentType: blob.type || res.headers.get('content-type') || '' };
  }

  let isSameOrigin = url.startsWith('/');
  if (!isSameOrigin && typeof window !== 'undefined') {
    try {
      isSameOrigin = new URL(url, window.location.href).origin === window.location.origin;
    } catch {
      isSameOrigin = false;
    }
  }

  // 1) 同源带 cookie 拉取；跨域外链绝不带 credentials: 'include'（否则 ACAO: * 会直接被 CORS 拦掉）
  try {
    const res = await fetch(url, {
      credentials: isSameOrigin ? 'include' : 'omit',
      mode: isSameOrigin ? 'same-origin' : 'cors',
    });
    if (res.ok) {
      const blob = await res.blob();
      return { blob, contentType: blob.type || res.headers.get('content-type') || '' };
    }
  } catch {
    // 跨域无 ACAO 头时走下方同源后端代理
  }

  // 2) 跨域图片兜底：走同源后端 /api/image-to-base64 拉取，彻底绕开浏览器 CORS 拦截
  if (/^https?:\/\//i.test(url) && isImageUrl(url)) {
    const proxyRes = await fetch('/api/image-to-base64', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ url }),
    });
    const data = (await proxyRes.json().catch(() => ({}))) as { ok?: boolean; dataUrl?: string; error?: string };
    if (proxyRes.ok && data?.dataUrl) {
      const dec = await fetch(data.dataUrl);
      const blob = await dec.blob();
      return { blob, contentType: blob.type || '' };
    }
    throw new Error(data?.error || `代理拉取失败 (HTTP ${proxyRes.status})`);
  }

  throw new Error('拉取媒体文件失败');
}

/** 把单个媒体 URL 拉取并按需转换为目标图片格式的 Blob 与扩展名 */
export async function fetchConvertedBlob(
  url: string,
  format: ImageDownloadFormat = 'original',
): Promise<{ blob: Blob; ext: string }> {
  const { blob: rawBlob, contentType } = await fetchRawBlob(url);

  // 非图片（视频/音频）或选了原图 → 直接原样返回
  if (format === 'original' || !isImageUrl(url) || (contentType && !contentType.startsWith('image/'))) {
    return { blob: rawBlob, ext: extFromBlob(url, contentType) };
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(rawBlob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: rawBlob, ext: extFromBlob(url, contentType) };

    // 转 JPG 时自动铺白底，防止透明通道变黑
    if (format === 'jpg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);

    const mime = mimeFor(format);
    const quality = format === 'png' ? undefined : 0.94;
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
    if (!out) return { blob: rawBlob, ext: extFromBlob(url, contentType) };
    return { blob: out, ext: format };
  } catch {
    return { blob: rawBlob, ext: extFromBlob(url, contentType) };
  } finally {
    bitmap?.close?.();
  }
}

/** 单文件转码并保存（若已设置默认保存文件夹则直写，否则走浏览器下载） */
export async function downloadMediaWithFormat(
  url: string,
  baseName?: string,
  format?: ImageDownloadFormat,
): Promise<{ savedToDir?: string; fileName?: string }> {
  const fmt = format ?? getSavedDownloadFormat();
  const safeBase = sanitizeBaseName(baseName);

  const { blob, ext } = await fetchConvertedBlob(url, fmt);
  const fileName = `${safeBase}.${ext}`;
  const direct = await writeBlobToSavedDir(blob, fileName);
  if (direct.written) {
    return { savedToDir: direct.dirName, fileName: direct.fileName };
  }
  triggerBlobDownload(blob, fileName);
  return { fileName };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
}
