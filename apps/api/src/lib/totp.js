/**
 * TOTP（RFC 6238）最小实现：base32 密钥 + SHA-1 + 30 秒步长 + 6 位码。
 *
 * 只依赖 node:crypto，不引第三方库；验证容忍前后各 1 个时间窗（±30s），
 * 并在比较时使用 timingSafeEqual，避免按位比较带来的时序差。
 */
import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input) {
  const clean = String(input || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of clean) {
    const idx = ALPHABET.indexOf(char);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** 生成一个新的 TOTP 密钥（160 bit，base32 后 32 个字符）。 */
export function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function hotp(secret, counter) {
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(code % 1_000_000).padStart(6, '0');
}

/** 按时间窗生成 6 位码（测试里需要主动算当前码）。 */
export function totpCode(secret, atMs = Date.now()) {
  return hotp(secret, Math.floor(atMs / 1000 / 30));
}

/** 校验用户输入的 6 位码；容忍前后各一个时间窗。 */
export function verifyTotp(secret, input, atMs = Date.now()) {
  const code = String(input || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code) || !secret) return false;
  const counter = Math.floor(atMs / 1000 / 30);
  for (const drift of [-1, 0, 1]) {
    const expected = hotp(secret, counter + drift);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code))) return true;
  }
  return false;
}

/** otpauth:// 链接，交给客户端生成二维码。 */
export function otpauthUrl(secret, account, issuer = 'SanHe AI') {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
  return `otpauth://totp/${label}?${params.toString()}`;
}
