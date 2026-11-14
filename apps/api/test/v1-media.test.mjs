/**
 * v1-media 的媒体识别 / 元数据解析 / 参考视频校验 / 上传预算（纯函数，无网络无磁盘）
 *
 * 这些逻辑决定「用户传上来的到底是什么」以及「能不能收」：
 * 识别错 = 把 HTML 当图片存下来；元数据解析错 = 参考视频时长校验形同虚设。
 * 与 ssrf.test.mjs 合起来覆盖 v1-media.js 的对外契约。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sniffMedia,
  parseIsoBmffMeta,
  validateReferenceVideo,
  chargeUploadBudget,
  uploadBudgetUsage,
  UPLOAD_BUDGET_BYTES_PER_HOUR,
} from '../src/v1-media.js';

const bytes = (...xs) => Buffer.from(xs.flatMap((x) => (typeof x === 'string' ? [...Buffer.from(x, 'latin1')] : x)));

/** 手工拼一个最小可解析的 MP4：ftyp + moov/mvhd(v0) */
function buildMp4({ brand = 'isom', timescale = 1000, duration = 5000 } = {}) {
  const ftyp = Buffer.alloc(16);
  ftyp.writeUInt32BE(16, 0);
  ftyp.write('ftyp', 4, 'latin1');
  ftyp.write(brand, 8, 'latin1');
  ftyp.writeUInt32BE(0, 12);

  const mvhd = Buffer.alloc(32);
  mvhd.writeUInt32BE(32, 0);       // 自身 size
  mvhd.write('mvhd', 4, 'latin1');
  mvhd.writeUInt8(0, 8);           // version 0
  mvhd.writeUInt32BE(0, 12);       // creation_time
  mvhd.writeUInt32BE(0, 16);       // modification_time
  mvhd.writeUInt32BE(timescale, 20);
  mvhd.writeUInt32BE(duration, 24);

  const moov = Buffer.alloc(40);
  moov.writeUInt32BE(40, 0);
  moov.write('moov', 4, 'latin1');
  mvhd.copy(moov, 8);

  return Buffer.concat([ftyp, moov]);
}

test('sniffMedia：支持的格式按真实字节识别（不看扩展名、不看 Content-Type）', () => {
  assert.equal(sniffMedia(bytes([0x89], 'PNG\r\n\x1a\n', [0, 0])).ext, 'png');
  assert.equal(sniffMedia(bytes([0xff, 0xd8, 0xff, 0xe0], 'rest')).ext, 'jpg');
  assert.equal(sniffMedia(bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 ')).ext, 'webp');
  assert.equal(sniffMedia(buildMp4()).ext, 'mp4');
  assert.equal(sniffMedia(bytes([0, 0, 0, 0x18], 'ftypqt  ')).ext, 'mov');
  assert.equal(sniffMedia(bytes('ID3\x04', [0, 0])).ext, 'mp3');
  assert.equal(sniffMedia(bytes([0xff, 0xfb], 'rest')).ext, 'mp3');
  assert.equal(sniffMedia(bytes('RIFF', [0, 0, 0, 0], 'WAVEfmt ')).ext, 'wav');
  assert.equal(sniffMedia(bytes('OggS', [0, 0])).ext, 'ogg');
});

test('sniffMedia：明确不支持的类型要点出名字，而不是笼统失败', () => {
  assert.deepEqual(sniffMedia(bytes('<?xml version="1.0"?>', '<svg/>')), { unsupported: true, name: 'SVG' });
  assert.deepEqual(sniffMedia(bytes('GIF89a', [0, 0])), { unsupported: true, name: 'GIF' });
  assert.deepEqual(sniffMedia(bytes([0x42, 0x4d], 'BM rest')), { unsupported: true, name: 'BMP' });
  assert.deepEqual(sniffMedia(bytes([0, 0, 0, 0x20], 'ftypheic')), { unsupported: true, name: 'HEIC/AVIF' });
  assert.deepEqual(sniffMedia(bytes('II*', [0])), { unsupported: true, name: 'TIFF' });
});

test('sniffMedia：认不出来的字节返回 null（调用方据此拒绝，不是猜一个格式）', () => {
  assert.equal(sniffMedia(bytes('hello world, definitely not media')), null);
  assert.equal(sniffMedia(Buffer.alloc(0)), null);
});

test('parseIsoBmffMeta：读出 brand 与时长（按 timescale 换算成秒）', () => {
  const meta = parseIsoBmffMeta(buildMp4({ brand: 'isom', timescale: 1000, duration: 5000 }));
  assert.equal(meta.brand, 'isom');
  assert.equal(meta.timescale, 1000);
  assert.equal(meta.duration, 5000);
  assert.equal(meta.durationSec, 5);

  const fast = parseIsoBmffMeta(buildMp4({ timescale: 90000, duration: 90000 }));
  assert.equal(fast.durationSec, 1);

  const fractional = parseIsoBmffMeta(buildMp4({ timescale: 1000, duration: 1500 }));
  assert.equal(fractional.durationSec, 1.5);
});

test('parseIsoBmffMeta：结构不完整时返回 null，而不是抛越界', () => {
  assert.equal(parseIsoBmffMeta(Buffer.alloc(0)), null);
  assert.equal(parseIsoBmffMeta(bytes([0, 0, 0, 8], 'ftyp')), null, '只有 ftyp 没有 moov');
  // 截断的 moov：header 声明 40 字节但实际只给 20
  const full = buildMp4();
  assert.equal(parseIsoBmffMeta(full.subarray(0, 20)), null);
});

test('validateReferenceVideo：非 MP4/MOV 一律拒绝', () => {
  const png = bytes([0x89], 'PNG\r\n\x1a\n', [0, 0]);
  assert.equal(validateReferenceVideo(png, {}).code, 'VIDEO_REFERENCE_FORMAT_UNSUPPORTED');
  const svg = bytes('<svg/>');
  assert.equal(validateReferenceVideo(svg, {}).code, 'VIDEO_REFERENCE_FORMAT_UNSUPPORTED');
  assert.equal(validateReferenceVideo(Buffer.alloc(0), {}).code, 'VIDEO_REFERENCE_FORMAT_UNSUPPORTED');
});

test('validateReferenceVideo：时长上下限与累计上限', () => {
  const fiveSec = buildMp4({ timescale: 1000, duration: 5000 });

  assert.equal(validateReferenceVideo(fiveSec, { minSec: 10 }).code, 'VIDEO_REFERENCE_TOO_SHORT');
  assert.equal(validateReferenceVideo(fiveSec, { maxSec: 3 }).code, 'VIDEO_REFERENCE_TOO_LONG');
  assert.equal(
    validateReferenceVideo(fiveSec, { totalSec: 8, usedSec: 4 }).code,
    'VIDEO_REFERENCE_TOTAL_TOO_LONG',
  );

  const ok = validateReferenceVideo(fiveSec, { minSec: 1, maxSec: 10, totalSec: 60, usedSec: 0 });
  assert.equal(ok.ok, true);
  assert.equal(ok.durationSec, 5);
  assert.equal(ok.meta.brand, 'isom');

  // 恰好等于边界值时应通过（不能把「等于上限」当成超限）
  assert.equal(validateReferenceVideo(fiveSec, { minSec: 5, maxSec: 5 }).ok, true);
  assert.equal(validateReferenceVideo(fiveSec, { totalSec: 5, usedSec: 0 }).ok, true);
});

test('validateReferenceVideo：认不出时长时明确报 METADATA_UNREADABLE', () => {
  // 有合法 ftyp（能认成 mp4）但没有 moov/mvhd → 时长读不到
  const noMoov = Buffer.alloc(16);
  noMoov.writeUInt32BE(16, 0);
  noMoov.write('ftyp', 4, 'latin1');
  noMoov.write('isom', 8, 'latin1');
  assert.equal(validateReferenceVideo(noMoov, {}).code, 'VIDEO_REFERENCE_METADATA_UNREADABLE');
});

test('chargeUploadBudget / uploadBudgetUsage：累加、超限拒绝、按 key 隔离', () => {
  const key = `k-${Date.now()}-${Math.random()}`;
  const other = `${key}-other`;

  assert.deepEqual(uploadBudgetUsage(key), { used: 0, limit: UPLOAD_BUDGET_BYTES_PER_HOUR, remaining: UPLOAD_BUDGET_BYTES_PER_HOUR });

  const first = chargeUploadBudget(key, 1000);
  assert.equal(first.ok, true);
  assert.equal(first.used, 1000);

  const second = chargeUploadBudget(key, 2000);
  assert.equal(second.used, 3000);

  assert.equal(uploadBudgetUsage(key).used, 3000);
  assert.equal(uploadBudgetUsage(key).remaining, UPLOAD_BUDGET_BYTES_PER_HOUR - 3000);
  assert.equal(uploadBudgetUsage(other).used, 0, '不同 key 的额度必须隔离');

  // 用一个小 limit 单独验证「刚好用满能过、再多 1 字节就拒」
  const small = `${key}-small`;
  assert.equal(chargeUploadBudget(small, 90, 100).ok, true);
  const reject = chargeUploadBudget(small, 11, 100);
  assert.equal(reject.ok, false);
  assert.equal(reject.used, 90);
  assert.equal(reject.limit, 100);
  assert.equal(uploadBudgetUsage(small, 100).used, 90, '被拒绝的那次不能计入已用量');
});
