/**
 * 极简 PNG 编码器 —— 只为种子数据生成占位图，不引入任何三方依赖。
 *
 * 为什么不用 sharp：sharp 是 web-main 的依赖，apps/api 没有声明它；pnpm 的
 * node_modules 是符号链接结构，跨 app 解析不到。为了种子脚本能独立跑，这里
 * 直接手写 PNG（zlib 是 node 内置）。
 */
import zlib from 'node:zlib';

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
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ CRC_TABLE[(c ^ buf[i]) & 0xff];
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

/** RGBA 原始像素 → PNG buffer */
export function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** 对角渐变图，用来当演示素材 */
export function gradientPng(width, height, from, to) {
  const buf = Buffer.alloc(width * height * 4);
  const denom = width + height - 2 || 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = (x + y) / denom;
      const i = (y * width + x) * 4;
      buf[i] = Math.round(from[0] + (to[0] - from[0]) * t);
      buf[i + 1] = Math.round(from[1] + (to[1] - from[1]) * t);
      buf[i + 2] = Math.round(from[2] + (to[2] - from[2]) * t);
      buf[i + 3] = 255;
    }
  }
  return encodePng(width, height, buf);
}
