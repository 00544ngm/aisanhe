import crypto from 'node:crypto';
import { query as q } from '../db.js';

/**
 * 登录事件与风控基础能力。
 * 表结构用 TEXT 时间戳，PG / SQLite 都能跑；建表懒执行且幂等。
 */
let ready = null;
export function ensureLoginEvents() {
  if (!ready) {
    ready = (async () => {
      await q(`CREATE TABLE IF NOT EXISTS login_events (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        email TEXT,
        ip TEXT,
        ua TEXT,
        ok INTEGER,
        reason TEXT,
        created_at TEXT
      )`).catch(() => {});
      await q('CREATE INDEX IF NOT EXISTS idx_login_events_email ON login_events(email, created_at)').catch(() => {});
      await q('CREATE INDEX IF NOT EXISTS idx_login_events_user ON login_events(user_id, created_at)').catch(() => {});
    })();
  }
  return ready;
}

export async function recordLogin({ userId = null, email = null, ip = '', ua = '', ok = false, reason = null }) {
  await ensureLoginEvents();
  const id = crypto.randomUUID();
  await q(
    `INSERT INTO login_events (id, user_id, email, ip, ua, ok, reason, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, userId, email, String(ip || '').slice(0, 64), String(ua || '').slice(0, 300), ok ? 1 : 0, reason, new Date().toISOString()],
  ).catch(() => {});
}

/** 最近 N 分钟内该邮箱的失败次数 */
export async function recentFailures(email, minutes = 15) {
  if (!email) return 0;
  await ensureLoginEvents();
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const row = (await q(
    'SELECT COUNT(*) AS n FROM login_events WHERE email = $1 AND ok = 0 AND created_at >= $2',
    [email, since],
  ).catch(() => ({ rows: [] }))).rows[0];
  return Number(row?.n || 0);
}

/** 该用户最近是否在这个 IP + UA 组合上成功登录过 */
export async function seenDevice(userId, ip, ua) {
  if (!userId) return true;
  await ensureLoginEvents();
  const row = (await q(
    'SELECT COUNT(*) AS n FROM login_events WHERE user_id = $1 AND ok = 1 AND ip = $2 AND ua = $3',
    [userId, String(ip || '').slice(0, 64), String(ua || '').slice(0, 300)],
  ).catch(() => ({ rows: [] }))).rows[0];
  return Number(row?.n || 0) > 0;
}

export async function hasAnyLogin(userId) {
  if (!userId) return false;
  await ensureLoginEvents();
  const row = (await q(
    'SELECT COUNT(*) AS n FROM login_events WHERE user_id = $1 AND ok = 1',
    [userId],
  ).catch(() => ({ rows: [] }))).rows[0];
  return Number(row?.n || 0) > 0;
}

export async function listLogins(userId, limit = 10) {
  if (!userId) return [];
  await ensureLoginEvents();
  const rows = (await q(
    `SELECT ip, ua, ok, reason, created_at FROM login_events
     WHERE user_id = $1 ORDER BY created_at DESC LIMIT ${Math.max(1, Math.min(50, Number(limit) || 10))}`,
    [userId],
  ).catch(() => ({ rows: [] }))).rows;
  return rows;
}

/** 一次性邮箱域名（可继续追加） */
const DISPOSABLE = new Set([
  'mailinator.com', 'mailinator.net', 'guerrillamail.com', 'guerrillamail.net', 'sharklasers.com',
  '10minutemail.com', '10minutemail.net', 'tempmail.com', 'temp-mail.org', 'tempmailo.com',
  'yopmail.com', 'yopmail.fr', 'getnada.com', 'nada.email', 'trashmail.com', 'trashmail.net',
  'maildrop.cc', 'fakeinbox.com', 'dispostable.com', 'spam4.me', 'mytemp.email', 'burnermail.io',
  'throwawaymail.com', 'mailnesia.com', 'tempail.com', 'moakt.com', 'emailondeck.com',
]);

export function isDisposableEmail(email) {
  const domain = String(email || '').toLowerCase().split('@').pop() || '';
  if (!domain) return false;
  if (DISPOSABLE.has(domain)) return true;
  // 子域也拦（user@foo.mailinator.com）
  return [...DISPOSABLE].some((d) => domain.endsWith(`.${d}`));
}
