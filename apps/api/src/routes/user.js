import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { genOf, makeProfileOf } from '../lib/view.js';
import { passwordPolicyError } from '../lib/password.js';
import { intParam } from '../lib/query.js';
import { generateTotpSecret, otpauthUrl, verifyTotp } from '../lib/totp.js';
import { listLogins, recordLogin } from '../lib/login-events.js';

const VAR_DIR = path.join(import.meta.dirname, '..', '..', '..', 'var');
function localMediaExists(u) {
  const m = /^\/media-cache\/([a-zA-Z0-9._-]+)$/.exec(String(u || '').split('?')[0]);
  if (!m) return true;
  return fs.existsSync(path.join(VAR_DIR, 'media-cache', m[1]));
}

/**
 * 用户域：个人资料 / 改密 / 注销 / 统计 / 作品历史 / 收藏 / 数据导出（11 条路由）。
 *
 * 挂载方式：`app.use('/api/user', createUserRouter(ctx))`。
 */
export function createUserRouter({
  requireAuth,
  q,
  send,
  err,
  now,
  bcrypt,
  rateLimit,
  rateBuckets,
  COOKIE,
  FAIL,
  EXPORT_COOLDOWN_MS,
  emitToUser,
}) {
  const r = Router();
  const profileOf = makeProfileOf(q);

  r.get('/profile', requireAuth, async (req, res) =>
    send(res, 200, { user: await profileOf(req.user) }));

  r.put('/profile', requireAuth, async (req, res) => {
    const allowed = ['name', 'avatar', 'phone', 'email'];   // 实测：isAdmin/plan/credits 被白名单丢弃
    const patch = Object.entries(req.body || {}).filter(([k]) => allowed.includes(k));
    if (!patch.length) return err(res, 400, '没有可更新的字段');
    const sets = patch.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    const { rows } = await q(
      `UPDATE users SET ${sets}, updated_at = now() WHERE id = $1 RETURNING *`,
      [req.user.id, ...patch.map(([, v]) => v)]
    );
    send(res, 200, { user: await profileOf(rows[0]) });
  });

  r.put('/password', requireAuth, async (req, res) => {
    // 受管成员（组织管理员代建）的密码由管理员设置：team.js 的 managed-members/:id/reset-password 负责
    const managed = req.user.is_managed_member ?? req.user.isManagedMember;
    if (managed) return err(res, 403, '账号由团队管理员托管，请联系管理员重置密码');
    const { currentPassword, newPassword } = req.body || {};
    // 与注册同一条策略：改密不能比注册更宽松，否则等于策略降级通道
    const pwError = passwordPolicyError(newPassword);
    if (pwError) return err(res, 400, pwError);
    if (req.user.password_hash) {
      if (!currentPassword) return err(res, 400, FAIL.needCurrent);
      if (!(await bcrypt.compare(String(currentPassword), req.user.password_hash)))
        return err(res, 400, '当前密码不正确');
    }
    await q(
      `UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1`,
      [req.user.id, await bcrypt.hash(String(newPassword), 10)]
    );
    send(res, 200, { ok: true });
  });

  // 账号注销（实测：需 confirmEmail）
  r.delete('/profile', requireAuth, async (req, res) => {
    const { confirmEmail } = req.body || {};
    if (String(confirmEmail || '').trim().toLowerCase() !== String(req.user.email).toLowerCase())
      return err(res, 400, '请输入正确的邮箱以确认注销');
    await q('UPDATE users SET email = $2, password_hash = NULL WHERE id = $1',
      [req.user.id, `deleted+${req.user.id}@invalid`]);
    res.clearCookie(COOKIE, { path: '/' });
    send(res, 200, { ok: true });
  });

  r.get('/stats', requireAuth, async (req, res) => {
    // range 来自 query string，可能是任意字符串（?range=abc → NaN）。原实现直接
    // Number() 后乘 86400000 再喂 Date，NaN 会让 toISOString() 抛
    // RangeError: Invalid time value —— async 路由里没人接这个 rejection，
    // 请求就挂在那里等客户端超时（实测能直接把探针进程带走）。夹到 1..3650 天。
    const rawRange = Number(req.query.range);
    const range = Number.isFinite(rawRange) && rawRange >= 1 && rawRange <= 3650
      ? Math.floor(rawRange)
      : 30;
    const { rows } = await q(
      `SELECT substr(CAST(created_at AS TEXT),1,10) AS d, status, count(*) AS n, sum(cost_credits) AS spent
       FROM generations WHERE user_id = $1 AND created_at > $2
       GROUP BY 1,2 ORDER BY 1`, [req.user.id, new Date(Date.now() - range * 86400000).toISOString()]
    );
    const byDate = new Map();
    for (const x of rows) {
      const key = String(x.d).slice(0, 10);        // substr() 出来的就是字符串
      const cur = byDate.get(key) || { date: key.slice(5).replace('-', '/'), fullDate: key, count: 0, done: 0, failed: 0, processing: 0 };
      cur.count += x.n;
      cur[x.status] = (cur[x.status] || 0) + x.n;
      byDate.set(key, cur);
    }
    const all = [...byDate.values()];
    const total = all.reduce((s, x) => s + x.count, 0);
    const done = all.reduce((s, x) => s + (x.done || 0), 0);
    const failed = all.reduce((s, x) => s + (x.failed || 0), 0);
    const spent = rows.reduce((s, x) => s + (x.spent || 0), 0);
    send(res, 200, {
      range, from: req.query.from || null, to: req.query.to || null, type: req.query.type || 'all',
      viewer: { isOrgAdmin: req.user.org_role === 'admin' || req.user.org_role === 'owner' },
      kpi: { total, done, failed, processing: total - done - failed, creditsSpent: spent,
             modelsUsed: 0, successRate: total ? Math.round((done / total) * 100) : 0 },
      trend: all,
    });
  });

  // 生成器工具栏上的三个计数：我的作品 / 我的模板 / 到期图片。
  // 前端那份是从线上 DOM 抄下来的字面量（1081 / 28 / 3899），跟数据库无关，
  // 任何账号看到的都是同一串数字。这里按当前登录用户实时统计。
  //   type=video|image|audio 时作品与到期只算该媒体类型，模板是账号级的。
  r.get('/counts', requireAuth, async (req, res) => {
    const type = ['video', 'image', 'audio'].includes(String(req.query.type)) ? String(req.query.type) : null;
    const typeCond = type ? ' AND type = $2' : '';
    const typeArg = type ? [type] : [];
    const nowIso = new Date().toISOString();
    const [works, templates, expired] = await Promise.all([
      q(`SELECT count(*)::int AS n FROM generations
         WHERE user_id = $1 AND deleted_at IS NULL AND media_deleted_at IS NULL
           AND (media_expires_at IS NULL OR media_expires_at > $${type ? 3 : 2})${typeCond}`,
        [req.user.id, ...typeArg, nowIso]),
      q('SELECT count(*)::int AS n FROM prompts WHERE user_id = $1', [req.user.id]),
      q(`SELECT count(*)::int AS n FROM generations
         WHERE user_id = $1 AND deleted_at IS NULL AND media_deleted_at IS NULL
           AND media_expires_at IS NOT NULL AND media_expires_at < $${type ? 3 : 2}${typeCond}`,
        [req.user.id, ...typeArg, nowIso]),
    ]);
    send(res, 200, {
      type: type ?? 'all',
      works: works.rows[0].n,
      templates: templates.rows[0].n,
      expired: expired.rows[0].n,
    });
  });

  r.get('/history', requireAuth, async (req, res) => {
    const limit = intParam(req.query.limit, { fallback: 20, min: 1, max: 100 });
    const page = intParam(req.query.page, { fallback: 1, min: 1 });
    // type 与 /generate/history 保持一致：生成页三个 tab 只取自己那一类作品
    const type = String(req.query.type || '').trim();
    const nowIso = new Date().toISOString();
    const conds = [
      'user_id = $1',
      'deleted_at IS NULL',
      'media_deleted_at IS NULL',
      '(media_expires_at IS NULL OR media_expires_at > $2)',
    ];
    const params = [req.user.id, nowIso];
    if (type) {
      params.push(type);
      conds.push(`type = $${params.length}`);
    }
    const where = conds.join(' AND ');
    params.push(limit, (page - 1) * limit);
    const { rows } = await q(
      `SELECT * FROM generations WHERE ${where}
       ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    const alive = [];
    for (const row of rows) {
      if (row.result_url && !localMediaExists(row.result_url)) {
        q('UPDATE generations SET media_deleted_at = $2 WHERE id = $1 AND media_deleted_at IS NULL', [row.id, nowIso]).catch(() => {});
        continue;
      }
      alive.push(row);
    }
    const total = (await q(
      `SELECT count(*)::int AS n FROM generations WHERE ${where}`,
      params.slice(0, params.length - 2))).rows[0].n;
    send(res, 200, { generations: alive.map(genOf), total: Math.max(alive.length, total - (rows.length - alive.length)), page, limit });
  });

  r.delete('/history/:id', requireAuth, async (req, res) => {
    // 实测：他人 id → 404 未找到（属主校验统一用 404）
    const { rowCount } = await q(
      'UPDATE generations SET deleted_at = now() WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [req.params.id, req.user.id]
    );
    if (!rowCount) return err(res, 404, FAIL.notFound);
    emitToUser(req.user.id, 'history-changed');
    send(res, 200, { ok: true });
  });

  r.delete('/history', requireAuth, async (req, res) => {
    const ids = Array.isArray(req.body?.generationIds) ? req.body.generationIds : [];
    if (!ids.length) return err(res, 400, '请选择要删除的作品');
    const { rowCount } = await q(
      'UPDATE generations SET deleted_at = now() WHERE id = ANY($1) AND user_id = $2',
      [ids, req.user.id]
    );
    emitToUser(req.user.id, 'history-changed');
    send(res, 200, { ok: true, deleted: rowCount });
  });

  // 收藏 / 取消收藏（线上素材卡片有「收藏」按钮，但没有对应接口 —— 按等价业务逻辑补）
  r.post('/history/:id/favorite', requireAuth, async (req, res) => {
    const gen = (await q(
      'SELECT id, is_favorite FROM generations WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [req.params.id, req.user.id]
    )).rows[0];
    if (gen) {
      const next = Number(gen.is_favorite) ? 0 : 1;
      await q('UPDATE generations SET is_favorite = $2 WHERE id = $1', [gen.id, next]);
      return send(res, 200, { ok: true, favorite: !!next });
    }
    const up = (await q(
      'SELECT id, is_favorite FROM uploads WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    )).rows[0];
    if (!up) return err(res, 404, FAIL.notFound);
    const next = Number(up.is_favorite) ? 0 : 1;
    await q('UPDATE uploads SET is_favorite = $2 WHERE id = $1', [up.id, next]);
    send(res, 200, { ok: true, favorite: !!next });
  });

  r.patch('/history/:id', requireAuth, async (req, res) => {
    const { action } = req.body || {};
    if (action !== 'restore') return err(res, 400, 'Invalid action');
    const { rowCount } = await q(
      'UPDATE generations SET deleted_at = NULL WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!rowCount) return err(res, 404, FAIL.notFound);
    emitToUser(req.user.id, 'history-changed');
    send(res, 200, { ok: true });
  });

  r.get('/data-export', requireAuth, async (_req, res) =>
    err(res, 405, '导出数据需要使用 POST 并输入当前账号密码'));

  r.post('/data-export', requireAuth, async (req, res) => {
    if (!req.user.password_hash) return err(res, 403, '当前账号未设置密码，请先设置密码后再导出');
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || !(await bcrypt.compare(password, req.user.password_hash))) {
      if (!(await rateLimit('export:password', req.user.id, 5, 15 * 60_000))) return err(res, 429, FAIL.rateLimited);
      return err(res, 401, '当前账号密码不正确');
    }
    const bucket = rateBuckets.get(`export:${req.user.id}`) || [];
    const last = bucket[bucket.length - 1] || 0;
    if (Date.now() - last < EXPORT_COOLDOWN_MS) {
      const wait = Math.ceil((EXPORT_COOLDOWN_MS - (Date.now() - last)) / 1000);
      return err(res, 400, `请等待 ${wait} 秒后再导出数据`);
    }
    if (!(await rateLimit('export', req.user.id, 1, EXPORT_COOLDOWN_MS))) return err(res, 400, '请稍后再导出数据');
    const gens = (await q(
      'SELECT * FROM generations WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id])).rows;
    const logs = (await q('SELECT * FROM credit_logs WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id])).rows;
    const redemptions = (await q('SELECT * FROM redemptions WHERE user_id = $1', [req.user.id])).rows;
    res.setHeader('Content-Disposition', `attachment; filename="sanhe-export-${Date.now()}.json"`);
    send(res, 200, {
      exportedAt: now().toISOString(),
      user: { id: req.user.id, email: req.user.email, phone: req.user.phone, name: req.user.name,
              avatar: req.user.avatar, credits: req.user.credits, plan: req.user.plan,
              createdAt: req.user.created_at, lastLoginAt: req.user.last_login_at },
      generations: gens, creditLog: logs, redemptions, posts: [], likes: [],
    });
  });

  // ================================================================ 账号安全（两步验证 / Google 登录配置）
  // 两步验证：totp_secret 先写入 users，用户用验证器 App 算出 6 位码再 enable；
  // 未 enable 前 totp_enabled_at 为空，登录不校验。密钥只在 start 时返回一次。
  const publicBaseOf = (req) => {
    const configured = String(process.env.PUBLIC_BASE_URL || '').trim()
      || String(process.env.PUBLIC_ORIGINS || '').split(',')[0].trim();
    return (configured || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  };

  r.get('/security', requireAuth, async (req, res) => {
    const row = (await q(
      'SELECT totp_enabled_at FROM users WHERE id = $1', [req.user.id]
    )).rows[0];
    const google = (await q(
      "SELECT value FROM site_settings WHERE key = 'google_oauth'"
    )).rows[0];
    let googleCfg = {};
    try { googleCfg = google ? JSON.parse(google.value) : {}; } catch { googleCfg = {}; }
    send(res, 200, {
      twoFactor: { enabled: Boolean(row?.totp_enabled_at), enabledAt: row?.totp_enabled_at ?? null },
      google: {
        configured: Boolean(googleCfg.clientId && googleCfg.clientSecret),
        clientId: googleCfg.clientId ?? '',
        redirectUri: `${publicBaseOf(req)}/api/auth/google/callback`,
      },
    });
  });

  r.get('/security/logins', requireAuth, async (req, res) => {
    const rows = await listLogins(req.user.id, 12);
    send(res, 200, {
      logins: rows.map((x) => ({
        ip: x.ip, ua: x.ua, ok: Boolean(x.ok), reason: x.reason ?? null, at: x.created_at,
      })),
    });
  });

  r.post('/security/logout-all', requireAuth, async (req, res) => {
    await q('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [req.user.id]);
    await recordLogin({
      userId: req.user.id,
      email: req.user.email || null,
      ip: req.ip || '',
      ua: String(req.get('user-agent') || ''),
      ok: true,
      reason: 'logout_all',
    });
    send(res, 200, { ok: true });
  });

  r.post('/security/2fa/start', requireAuth, async (req, res) => {
    const secret = generateTotpSecret();
    await q('UPDATE users SET totp_secret = $2, totp_enabled_at = NULL WHERE id = $1', [req.user.id, secret]);
    send(res, 200, { secret, otpauth: otpauthUrl(secret, req.user.email || req.user.id) });
  });

  r.post('/security/2fa/enable', requireAuth, async (req, res) => {
    const row = (await q('SELECT totp_secret FROM users WHERE id = $1', [req.user.id])).rows[0];
    if (!row?.totp_secret) return err(res, 400, '请先生成两步验证密钥');
    if (!verifyTotp(row.totp_secret, req.body?.code)) return err(res, 400, '验证码不正确');
    await q('UPDATE users SET totp_enabled_at = now() WHERE id = $1', [req.user.id]);
    send(res, 200, { ok: true, enabled: true });
  });

  r.post('/security/2fa/disable', requireAuth, async (req, res) => {
    const row = (await q('SELECT totp_secret, totp_enabled_at FROM users WHERE id = $1', [req.user.id])).rows[0];
    if (!row?.totp_enabled_at) return err(res, 400, '当前未启用两步验证');
    if (!verifyTotp(row.totp_secret, req.body?.code)) return err(res, 400, '验证码不正确');
    await q('UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL WHERE id = $1', [req.user.id]);
    send(res, 200, { ok: true, enabled: false });
  });

  // Google 登录配置：平台级（site_settings）。只有管理员能改，密钥永不回传。
  r.post('/security/google', requireAuth, async (req, res) => {
    if (!req.user.is_admin) return err(res, 403, '只有管理员可以配置 Google 登录');
    const clientId = String(req.body?.clientId || '').trim();
    const clientSecret = String(req.body?.clientSecret || '').trim();
    if (!clientId || !clientSecret) return err(res, 400, '请填写 Client ID 与 Client Secret');
    if (!/\.apps\.googleusercontent\.com$/.test(clientId)) return err(res, 400, 'Client ID 应以 .apps.googleusercontent.com 结尾');
    const value = JSON.stringify({ clientId, clientSecret });
    await q(
      `INSERT INTO site_settings(key, value) VALUES ('google_oauth', $1)
       ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = now()`, [value]
    );
    send(res, 200, { ok: true, configured: true, clientId });
  });

  return r;
}
