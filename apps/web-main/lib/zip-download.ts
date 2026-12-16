'use client';

import { fetchConvertedBlob, type ImageDownloadFormat } from './image-download';
import { writeBlobToSavedDir } from './download-dir';

/**
 * 零依赖前端 ZIP 打包下载工具（标准 STORE 无压缩格式，对已压缩的 JPG/PNG/WEBP/MP4 最快、不卡主线程）。
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries: Array<{ name: string; data: Uint8Array }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, entry.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  let centralSize = 0;
  for (const p of centralParts) centralSize += p.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], { type: 'application/zip' });
}

function guessExt(url: string, contentType: string): string {
  if (/mp4/i.test(contentType) || /\.mp4(\?|$)/i.test(url)) return 'mp4';
  if (/webm/i.test(contentType) || /\.webm(\?|$)/i.test(url)) return 'webm';
  if (/mpeg|mp3/i.test(contentType) || /\.mp3(\?|$)/i.test(url)) return 'mp3';
  if (/wav/i.test(contentType) || /\.wav(\?|$)/i.test(url)) return 'wav';
  if (/png/i.test(contentType) || /\.png(\?|$)/i.test(url)) return 'png';
  if (/webp/i.test(contentType) || /\.webp(\?|$)/i.test(url)) return 'webp';
  return 'jpg';
}

export async function downloadFilesAsZip(
  files: Array<{ url: string; baseName?: string }>,
  zipName = `sanhe-works-${new Date().toISOString().slice(0, 10)}.zip`,
  format: ImageDownloadFormat = 'original',
): Promise<{ ok: number; failed: number }> {
  const entries: Array<{ name: string; data: Uint8Array }> = [];
  let failed = 0;
  const usedNames = new Set<string>();

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (!f?.url) { failed++; continue; }
    try {
      const { blob, ext } = await fetchConvertedBlob(f.url, format);
      const buf = new Uint8Array(await blob.arrayBuffer());
      const rawBase = (f.baseName || `work-${i + 1}`)
        .replace(/[\\/:*?"<>|\r\n]+/g, '_')
        .trim()
        .slice(0, 48) || `work-${i + 1}`;
      let name = `${rawBase}.${ext}`;
      let seq = 2;
      while (usedNames.has(name)) {
        name = `${rawBase}_${seq++}.${ext}`;
      }
      usedNames.add(name);
      entries.push({ name, data: buf });
    } catch {
      failed++;
    }
  }

  if (!entries.length) return { ok: 0, failed };

  const blob = buildZip(entries);
  const direct = await writeBlobToSavedDir(blob, zipName);
  if (direct.written) {
    return { ok: entries.length, failed };
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { ok: entries.length, failed };
}
