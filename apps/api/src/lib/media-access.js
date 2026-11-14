import crypto from 'node:crypto';

const MEDIA_PATH = /^\/(?:uploads|media-cache)\/[a-zA-Z0-9._-]+$/;

function secret() {
  return process.env.MEDIA_SIGNING_SECRET || process.env.AUTH_SECRET || '';
}

function signature(pathname, expires) {
  return crypto.createHmac('sha256', secret()).update(`${pathname}:${expires}`).digest('base64url');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signMediaUrl(value, ttlSeconds = 3600) {
  if (typeof value !== 'string' || !value) return value;
  const pathname = value.split('?')[0].split('#')[0];
  if (!MEDIA_PATH.test(pathname) || !secret()) return value;
  const expires = Math.floor(Date.now() / 1000) + Math.max(60, Math.min(Number(ttlSeconds) || 3600, 86_400));
  const params = new URLSearchParams({ expires: String(expires), signature: signature(pathname, expires) });
  return `${pathname}?${params}`;
}

export function signMediaUrls(value) {
  if (typeof value === 'string') return signMediaUrl(value);
  if (Array.isArray(value)) return value.map((item) => signMediaUrls(item));
  return value;
}

export function hasValidMediaSignature(req, pathname) {
  if (!MEDIA_PATH.test(pathname) || !secret()) return false;
  const expires = Number(req.query?.expires || 0);
  if (!Number.isSafeInteger(expires) || expires < Math.floor(Date.now() / 1000)) return false;
  const provided = String(req.query?.signature || '');
  return provided && safeEqual(provided, signature(pathname, expires));
}

export async function canReadMedia(q, userId, pathname) {
  if (!userId || !MEDIA_PATH.test(pathname)) return false;
  const pattern = `%"${pathname}"%`;
  const owned = await q(
    `SELECT 1 FROM uploads WHERE url=$1 AND user_id=$2
     UNION SELECT 1 FROM feedback_attachments WHERE url=$1 AND user_id=$2
     UNION SELECT 1 FROM generations
       WHERE user_id=$2 AND (result_url=$1 OR thumb_url=$1 OR result_urls::text LIKE $3 OR reference_urls::text LIKE $3)
     LIMIT 1`,
    [pathname, userId, pattern],
  );
  return owned.rowCount > 0;
}

export function createMediaGuard({ q, kind }) {
  return async (req, res, next) => {
    const pathname = `/${kind}${req.path}`;
    try {
      if (hasValidMediaSignature(req, pathname)) return next();
      if (!req.user) return res.status(401).json({ error: '媒体需要登录或有效签名' });
      if (!(await canReadMedia(q, req.user.id, pathname))) return res.status(404).json({ error: '未找到' });
      next();
    } catch {
      res.status(500).json({ error: '媒体权限校验失败' });
    }
  };
}
