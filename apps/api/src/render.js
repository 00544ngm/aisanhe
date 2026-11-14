/**
 * 媒体渲染器 —— 让"结果 URL 真的能打开"
 *
 * 背景：原来的占位实现只往数据库写了个 URL，磁盘上并没有文件，
 * 前端拿 resultUrl 去取必然 404。这里产出真实文件：
 *   - 图片：自研最小 PNG 编码器（真 PNG，浏览器可显示）
 *   - 视频：结构合法的最小 MP4 容器（ftyp/moov/mvhd/trak/mdia/minf/stbl/mdat）
 *          —— 能通过 ISOBMFF 解析（时长/尺寸正确），但内含占位数据，
 *             因为真正的编解码需要上游供应商（配了 provider 就走真调用）
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

// ---------------------------------------------------------------- PNG
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'latin1');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

/** 生成真 PNG。pixelFn(x,y) → [r,g,b] */
export function encodePng(width, height, pixelFn) {
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(height * stride);
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0;                                  // filter: none
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelFn(x, y);
      raw[o++] = r & 0xff; raw[o++] = g & 0xff; raw[o++] = b & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 2;   // color type: truecolor
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- MP4（最小合法容器）
const u8 = (n) => Buffer.from([n & 0xff]);
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n >>> 0, 0); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0, 0); return b; };
const zeros = (n) => Buffer.alloc(n);
const MATRIX = Buffer.concat([
  u32(0x00010000), u32(0), u32(0),
  u32(0), u32(0x00010000), u32(0),
  u32(0), u32(0), u32(0x40000000),
]);
function box(type, ...parts) {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}
const FLAGS = (f) => Buffer.concat([u8(0), u8((f >> 16) & 0xff), u8((f >> 8) & 0xff), u8(f & 0xff)]);

/** 生成结构合法的最小 MP4（可被 ISOBMFF 解析出时长/尺寸） */
export function encodeMp4({ width = 1280, height = 720, durationSec = 5, mdatBytes = 4096 } = {}) {
  const ms = Math.max(1, Math.round(durationSec * 1000));
  const TS = 1000;

  const ftyp = box('ftyp',
    Buffer.from('isom', 'latin1'), u32(512), Buffer.from('isomiso2mp41', 'latin1'));

  const mvhd = box('mvhd', FLAGS(0),
    u32(0), u32(0),            // creation / modification
    u32(TS), u32(ms),          // timescale / duration
    u32(0x00010000),           // rate 1.0
    u16(0x0100),               // volume 1.0
    zeros(2), zeros(8),
    MATRIX, zeros(24), u32(2));

  const tkhd = box('tkhd', FLAGS(7),
    u32(0), u32(0), u32(1), u32(0),
    u32(ms),
    zeros(8),
    u16(0), u16(0), u16(0), u16(0),
    MATRIX, u32(width << 16), u32(height << 16));

  const mdhd = box('mdhd', FLAGS(0), u32(0), u32(0), u32(TS), u32(ms), u16(0x55c4), u16(0));
  const hdlr = box('hdlr', FLAGS(0), u32(0), Buffer.from('vide', 'latin1'),
    zeros(12), Buffer.from('VideoHandler\u0000', 'latin1'));
  const vmhd = box('vmhd', FLAGS(1), u16(0), u16(0), u16(0), u16(0));
  const dref = box('dref', FLAGS(0), u32(1), box('url ', FLAGS(1)));
  const dinf = box('dinf', dref);
  const stbl = box('stbl',
    box('stsd', FLAGS(0), u32(0)),
    box('stts', FLAGS(0), u32(0)),
    box('stsc', FLAGS(0), u32(0)),
    box('stsz', FLAGS(0), u32(0), u32(0)),
    box('stco', FLAGS(0), u32(0)));
  const minf = box('minf', vmhd, dinf, stbl);
  const mdia = box('mdia', mdhd, hdlr, minf);
  const trak = box('trak', tkhd, mdia);
  const moov = box('moov', mvhd, trak);
  const mdat = box('mdat', zeros(Math.max(0, mdatBytes)));

  return Buffer.concat([ftyp, moov, mdat]);
}

// ---------------------------------------------------------------- 确定性外观
function hashSeed(text) {
  return parseInt(crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 8), 16);
}

/** 由任务信息推导出稳定（同 id 同结果）的配色，用于生成缩略图 */
function palette(seed) {
  const h = seed % 360;
  const a = [80 + (seed % 100), 120 + ((seed >> 8) % 100), 200 - ((seed >> 16) % 80)];
  const b = [220 - (seed % 60), 90 + ((seed >> 4) % 120), 160 + ((seed >> 12) % 80)];
  const t = [h, h, h];
  return { a, b, t };
}

/**
 * 渲染一张确定性的缩略图（真 PNG）。
 * 效果：斜向渐变 + 中心方块 + 亮度条纹，肉眼可区分不同任务。
 */
export function renderThumbnail({ seedText, width = 512, height = 512 }) {
  const seed = hashSeed(seedText);
  const { a, b } = palette(seed);
  const band = 8 + (seed % 20);
  return encodePng(width, height, (x, y) => {
    const u = x / width;
    const v = y / height;
    const m = (u + v) / 2;
    let r = Math.round(a[0] * (1 - m) + b[0] * m);
    let g = Math.round(a[1] * (1 - m) + b[1] * m);
    let bl = Math.round(a[2] * (1 - m) + b[2] * m);
    if (((x + y) % (band * 2)) < band) { r = Math.min(255, r + 18); g = Math.min(255, g + 18); bl = Math.min(255, bl + 18); }
    const cx = Math.abs(u - 0.5); const cy = Math.abs(v - 0.5);
    if (cx < 0.22 && cy < 0.22) { r = 255 - r; g = 255 - g; bl = 255 - bl; }
    return [r, g, bl];
  });
}

/** 把结果写进 var/media-cache，返回站内 URL（与线上 /media-cache/<sha>.<ext> 形态一致） */
export function writeMedia({ varDir, generationId, kind, buffer, ext = null }) {
  const dir = path.join(varDir, 'media-cache');
  fs.mkdirSync(dir, { recursive: true });
  const sha = crypto.createHash('sha256').update(`${generationId}:${kind}`).digest('hex');
  // 扩展名默认按 kind 推断；上游返回 jpeg/webp 时由调用方显式指定，避免内容与后缀不符
  const name = `${sha}.${ext || (kind === 'video' ? 'mp4' : 'png')}`;
  const file = path.join(dir, name);
  fs.writeFileSync(file, buffer);
  return { url: `/media-cache/${name}`, file, sha, bytes: buffer.length };
}

/** 为一次生成任务产出结果与缩略图 */
export function renderLocal({ varDir, generationId, type, outputType, durationSec = 5, ratio = '16:9', quality = 'hd' }) {
  const dims = {
    '16:9': { w: 1280, h: 720 }, '9:16': { w: 720, h: 1280 },
    '1:1': { w: 1024, h: 1024 }, '4:3': { w: 1024, h: 768 }, auto: { w: 1024, h: 1024 },
  }[ratio] || { w: 1024, h: 1024 };
  const scale = /1080/.test(String(quality)) ? 1.5 : /720/.test(String(quality)) ? 1 : 0.75;
  const w = Math.round(dims.w * scale / 2) * 2;
  const h = Math.round(dims.h * scale / 2) * 2;

  const thumb = renderThumbnail({ seedText: generationId, width: 512, height: 512 });
  const thumbOut = writeMedia({ varDir, generationId: `${generationId}:thumb`, kind: 'image', buffer: thumb });

  if (type === 'video' || String(outputType || '').includes('ideo') || String(outputType || '').includes('video')) {
    const mp4 = encodeMp4({ width: w, height: h, durationSec: Number(durationSec) || 5, mdatBytes: 8192 });
    const main = writeMedia({ varDir, generationId, kind: 'video', buffer: mp4 });
    return { resultUrl: main.url, thumbUrl: thumbOut.url, kind: 'video', bytes: main.bytes, dims: { w, h } };
  }

  const img = renderThumbnail({ seedText: generationId, width: w, height: h });
  const main = writeMedia({ varDir, generationId, kind: 'image', buffer: img });
  return { resultUrl: main.url, thumbUrl: thumbOut.url, kind: 'image', bytes: main.bytes, dims: { w, h } };
}
