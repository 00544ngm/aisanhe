/**
 * v1 媒体工具：真实字节嗅探 + ISOBMFF（MP4/MOV）元数据解析 + 上传预算
 *
 * 用途（对齐官方文档 §5/§6）：
 *   - 参考素材格式判定：不是 MP4/MOV → VIDEO_REFERENCE_FORMAT_UNSUPPORTED
 *   - 参考视频时长：解析 mvhd 得到 durationSec → TOO_SHORT / TOO_LONG / TOTAL_TOO_LONG / METADATA_UNREADABLE
 *   - 上传预算：512 MiB/小时（按 key 累计）
 */
import net from 'node:net';
import dns from 'node:dns/promises';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const UPLOAD_BUDGET_BYTES_PER_HOUR = 512 * 1024 * 1024;

// ---------------------------------------------------------------- 字节嗅探
const SNIFF = [
  { ext: 'png', type: 'image', mime: 'image/png', re: /^\x89PNG\r\n\x1a\n/ },
  { ext: 'jpg', type: 'image', mime: 'image/jpeg', re: /^\xff\xd8\xff/ },
  { ext: 'webp', type: 'image', mime: 'image/webp', re: /^RIFF....WEBP/s },
  { ext: 'mov', type: 'video', mime: 'video/quicktime', re: /^.{4}(ftypqt|moov|mdat|wide|free)/ },
  { ext: 'mp4', type: 'video', mime: 'video/mp4', re: /^.{4}ftyp/ },
  { ext: 'mp3', type: 'audio', mime: 'audio/mpeg', re: /^(ID3|\xff\xfb|\xff\xf3)/ },
  { ext: 'wav', type: 'audio', mime: 'audio/wav', re: /^RIFF....WAVE/s },
  { ext: 'ogg', type: 'audio', mime: 'audio/ogg', re: /^OggS/ },
];

/** 文档明确不支持的类型单独识别，便于给出更准确的错误 */
const UNSUPPORTED = [
  { name: 'SVG', re: /^\s*(<\?xml|<!--|<svg)/i },
  { name: 'GIF', re: /^GIF8[79]a/ },
  { name: 'BMP', re: /^BM/ },
  { name: 'HEIC/AVIF', re: /^.{4}ftyp(heic|heix|hevc|mif1|avif|avis)/ },
  { name: 'TIFF', re: /^(II\*|MM\x00\*)/ },
  { name: 'WebP动画/GIF87', re: /^GIF87a/ },
];

export function sniffMedia(buf) {
  const head = buf.toString('latin1');
  // 顺序要紧：先判「明确不支持」，再判「支持」。
  //
  // 反过来会让 HEIC/AVIF 被当成 mp4：HEIC 的文件结构开头也是 `\0\0\0\x18ftyp...`，
  // 所以 SNIFF 里那条 /^.{4}ftyp/ 会先命中，返回一个 ext: 'mp4' 的"合法视频"，
  // UNSUPPORTED 里写了 HEIC/AVIF 却永远匹配不到 —— iPhone 拍的照片会被当作视频
  // 收下来，前端再当视频播放就是一片黑。
  const uns = UNSUPPORTED.find((u) => u.re.test(head));
  if (uns) return { unsupported: true, name: uns.name };
  return SNIFF.find((s) => s.re.test(head)) || null;
}

// ---------------------------------------------------------------- ISOBMFF 元数据
function readBoxHeader(buf, off) {
  if (off + 8 > buf.length) return null;
  let size = buf.readUInt32BE(off);
  const type = buf.toString('latin1', off + 4, off + 8);
  let headerSize = 8;
  if (size === 1) {                                  // 64-bit largesize
    if (off + 16 > buf.length) return null;
    size = Number(buf.readBigUInt64BE(off + 8));
    headerSize = 16;
  } else if (size === 0) {
    size = buf.length - off;                         // 直到文件末尾
  }
  return { size, type, headerSize, end: off + size };
}

function* topLevelBoxes(buf, start = 0, end = buf.length) {
  let o = start;
  while (o + 8 <= end) {
    const h = readBoxHeader(buf, o);
    if (!h || h.size < h.headerSize) return;
    yield h;
    o = h.end;
  }
}

function* childBoxes(buf, box) {
  let o = box.end - box.size + box.headerSize;      // 子 box 起点 = 容器起点 + 头长度
  while (o + 8 <= box.end) {
    const h = readBoxHeader(buf, o);
    if (!h || h.size < h.headerSize) return;
    yield h;
    o += h.size;
  }
}

/** 解析 ftyp/mvhd，返回 { brand, timescale, duration, durationSec } */
export function parseIsoBmffMeta(buf) {
  let brand = null;
  for (const box of topLevelBoxes(buf)) {
    if (box.type === 'ftyp') {
      const s = box.end - box.size + box.headerSize;
      brand = buf.toString('latin1', s, s + 4).trim() || null;
    }
  }
  for (const box of topLevelBoxes(buf)) {
    if (box.type !== 'moov') continue;
    for (const inner of childBoxes(buf, box)) {
      if (inner.type !== 'mvhd') continue;
      const base = inner.end - inner.size;           // mvhd box 起点
      if (base + 32 > buf.length) break;
      const version = buf.readUInt8(base + 8);
      let timescale; let duration;
      if (version === 1) {
        timescale = buf.readUInt32BE(base + 28);
        duration = Number(buf.readBigUInt64BE(base + 32));
      } else {
        timescale = buf.readUInt32BE(base + 20);
        duration = buf.readUInt32BE(base + 24);
      }
      return {
        brand,
        timescale,
        duration,
        durationSec: timescale ? Math.round((duration / timescale) * 1000) / 1000 : null,
      };
    }
  }
  return null;
}

/** 参考视频校验：格式 + 时长上下限 + 累计时长 */
export function validateReferenceVideo(buf, { minSec, maxSec, totalSec, usedSec }) {
  const kind = sniffMedia(buf);
  if (!kind || kind.unsupported || kind.type !== 'video') {
    return { ok: false, code: 'VIDEO_REFERENCE_FORMAT_UNSUPPORTED', message: '参考视频不是 MP4/MOV' };
  }
  if (!['mp4', 'mov'].includes(kind.ext)) {
    return { ok: false, code: 'VIDEO_REFERENCE_FORMAT_UNSUPPORTED', message: '参考视频必须是 MP4 或 MOV' };
  }
  const meta = parseIsoBmffMeta(buf);
  if (!meta || !meta.durationSec) {
    return { ok: false, code: 'VIDEO_REFERENCE_METADATA_UNREADABLE', message: '无法读取参考视频格式或时长' };
  }
  const d = meta.durationSec;
  if (minSec != null && d < minSec) {
    return { ok: false, code: 'VIDEO_REFERENCE_TOO_SHORT', message: `参考视频短于 ${minSec} 秒`, durationSec: d };
  }
  if (maxSec != null && d > maxSec) {
    return { ok: false, code: 'VIDEO_REFERENCE_TOO_LONG', message: `参考视频超过 ${maxSec} 秒`, durationSec: d };
  }
  if (totalSec != null && usedSec + d > totalSec) {
    return { ok: false, code: 'VIDEO_REFERENCE_TOTAL_TOO_LONG', message: `单次提交参考视频总时长超过 ${totalSec} 秒`, durationSec: d };
  }
  return { ok: true, durationSec: d, meta };
}

// ---------------------------------------------------------------- 地址校验 / 抓取
//
// 把 IPv6 展开成 8 个 16 位整数；解析不了返回 null。
//
// 必须真展开，不能靠字符串前缀判断：URL 里 [::ffff:7f00:1] 就是 127.0.0.1 的
// 合法写法，[0:0:0:0:0:0:0:1] 是 ::1 的完全展开形式，而旧实现只比对
// '::1' / 'fe80*' / 'fc*' / 'fd*' / '::' 五个字面前缀 —— 上面两种写法全部漏过去，
// 第六轮审核正是用 [::ffff:127.0.0.1] 与 [::ffff:a9fe:a9fe]（169.254.169.254，
// 云元数据服务）端到端打穿了 SSRF 防护。
function expandIPv6(ip) {
  let s = String(ip || '').trim().toLowerCase();
  if (!net.isIPv6(s)) return null;
  s = s.split('%')[0]; // 去掉 zone id（fe80::1%eth0）
  const v4 = s.match(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const p = v4.slice(1).map(Number);
    if (p.some((n) => n > 255)) return null;
    const hi = ((p[0] << 8) | p[1]).toString(16);
    const lo = ((p[2] << 8) | p[3]).toString(16);
    s = `${s.slice(0, s.length - v4[0].length)}${hi}:${lo}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 0 : fill !== 0) return null;
  const groups = [...head, ...Array(Math.max(fill, 0)).fill('0'), ...tail]
    .map((x) => parseInt(x, 16));
  return groups.length === 8 && groups.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff)
    ? groups
    : null;
}

function isForbiddenIpv4(ip) {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 169 && b === 254)
    || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

function isForbiddenIpv6(ip) {
  const g = expandIPv6(ip);
  // 解析不出来一律当不可信（fail-closed）：拼错的地址不该成为绕过点。
  if (!g) return true;
  // ::1（回环）与 ::（未指定）
  if (g.slice(0, 7).every((x) => x === 0) && g[7] <= 1) return true;
  // IPv4-mapped（::ffff:a.b.c.d）与 IPv4-compatible（::a.b.c.d）
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    return isForbiddenIpv4(`${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`);
  }
  if ((g[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10（fe80–febf）
  if ((g[0] & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast ff00::/8
  return false;
}

export function isForbiddenIp(ip) {
  const raw = String(ip || '').trim().toLowerCase();
  if (!raw) return true;
  if (net.isIPv4(raw)) return isForbiddenIpv4(raw);
  if (net.isIPv6(raw)) return isForbiddenIpv6(raw);
  return true; // 不是 IP 就当不可信
}

export async function assertPublicUrl(rawUrl) {
  let u;
  try { u = new URL(String(rawUrl)); } catch { return { ok: false, why: 'url 不是合法 http(s) 地址' }; }
  if (!/^https?:$/.test(u.protocol)) return { ok: false, why: '只接受 http(s)' };
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return { ok: false, why: 'no private / loopback / metadata hosts' };
  if (net.isIP(host)) {
    return isForbiddenIp(host)
      ? { ok: false, why: 'no private / loopback / metadata hosts' }
      : { ok: true, url: u };
  }
  try {
    const addrs = await dns.lookup(host, { all: true });
    if (!addrs.length) return { ok: false, why: 'DNS 解析失败' };
    if (addrs.some((x) => isForbiddenIp(x.address))) return { ok: false, why: 'no private / loopback / metadata hosts' };
    return { ok: true, url: u };
  } catch { return { ok: false, why: 'DNS 解析失败' }; }
}

/** 抓取公网素材，逐跳校验重定向 */
export async function fetchPublic(rawUrl, maxBytes = MAX_UPLOAD_BYTES) {
  let cur = rawUrl;
  for (let hop = 0; hop <= 3; hop++) {
    const chk = await assertPublicUrl(cur);
    if (!chk.ok) return { ok: false, why: `could not fetch url: ${chk.why}` };
    let res;
    try {
      res = await fetch(cur, { redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      return { ok: false, why: `could not fetch url: ${e.message}` };
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      if (!loc) return { ok: false, why: 'invalid redirect' };
      cur = new URL(loc, cur).toString();
      continue;
    }
    if (!res.ok) return { ok: false, why: `origin responded HTTP ${res.status} (needs an unauthenticated GET direct link)` };
    const len = Number(res.headers.get('content-length') || 0);
    if (len > maxBytes) return { ok: false, why: 'file too large (max 50 MB)', tooLarge: true };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) return { ok: false, why: 'file too large (max 50 MB)', tooLarge: true };
    return { ok: true, buf, contentType: res.headers.get('content-type') || '', finalUrl: cur };
  }
  return { ok: false, why: 'too many redirects' };
}

// ---------------------------------------------------------------- 上传预算（512 MiB/小时，按 key）
const budget = new Map();
export function chargeUploadBudget(keyId, bytes, limit = UPLOAD_BUDGET_BYTES_PER_HOUR) {
  const now = Date.now();
  const cut = now - 3600_000;
  const arr = (budget.get(keyId) || []).filter((x) => x.ts > cut);
  const used = arr.reduce((s, x) => s + x.bytes, 0);
  if (used + bytes > limit) return { ok: false, used, limit };
  arr.push({ ts: now, bytes });
  budget.set(keyId, arr);
  return { ok: true, used: used + bytes, limit };
}
export function uploadBudgetUsage(keyId, limit = UPLOAD_BUDGET_BYTES_PER_HOUR) {
  const cut = Date.now() - 3600_000;
  const used = (budget.get(keyId) || []).filter((x) => x.ts > cut).reduce((s, x) => s + x.bytes, 0);
  return { used, limit, remaining: Math.max(limit - used, 0) };
}
