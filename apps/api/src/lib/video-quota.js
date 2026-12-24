/**
 * 视频生成专属额度管控（按人设每日/每月视频消费积分上限）。
 *
 * 规则：
 *   - 独立表 `user_video_quotas`，不修改 `users` 表结构，兼容 PG 与 SQLite；
 *   - `daily_limit` / `monthly_limit` 取值约定：
 *       * null  → 跟随系统默认（普通用户默认日限 100 币 / 月限 1000 币，管理员默认不限）
 *       * -1    → 明确不限额度
 *       * 0     → 禁止生成视频
 *       * > 0   → 对应每日 / 每月最高视频积分消耗上限
 *   - 仅统计 `status != 'failed'` 的视频任务（失败自动退还积分，不占额度）。
 */

let tableReadyPromise = null;

export function ensureVideoQuotaTable(q) {
  if (!tableReadyPromise) {
    tableReadyPromise = q(
      `CREATE TABLE IF NOT EXISTS user_video_quotas (
        user_id TEXT PRIMARY KEY,
        daily_limit REAL,
        monthly_limit REAL,
        updated_by TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
    ).catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  return tableReadyPromise;
}

function defaultDailyLimit() {
  const raw = process.env.VIDEO_DEFAULT_DAILY_LIMIT;
  if (raw === undefined || raw === '') return 100;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function defaultMonthlyLimit() {
  const raw = process.env.VIDEO_DEFAULT_MONTHLY_LIMIT;
  if (raw === undefined || raw === '') return 1000;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** 计算北京时间今日零点与本月 1 日零点的 UTC ISO 串，PG 与 SQLite 通用 */
function shanghaiWindowStarts() {
  const now = new Date();
  const shanghaiMs = now.getTime() + 8 * 3600 * 1000;
  const sh = new Date(shanghaiMs);
  const y = sh.getUTCFullYear();
  const m = sh.getUTCMonth();
  const d = sh.getUTCDate();
  const dayStartUtc = new Date(Date.UTC(y, m, d, 0, 0, 0) - 8 * 3600 * 1000).toISOString();
  const monthStartUtc = new Date(Date.UTC(y, m, 1, 0, 0, 0) - 8 * 3600 * 1000).toISOString();
  return { dayStartUtc, monthStartUtc };
}

function resolveLimit(customVal, isAdmin, fallbackDefault) {
  if (customVal !== null && customVal !== undefined) {
    const n = Number(customVal);
    if (Number.isFinite(n)) {
      if (n < 0) return null; // -1 = 不限
      return n;               // 0 = 禁用，>0 = 明确上限
    }
  }
  if (isAdmin) return null;
  return fallbackDefault;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export async function getUserVideoQuota(q, user) {
  await ensureVideoQuotaTable(q);
  const { dayStartUtc, monthStartUtc } = shanghaiWindowStarts();

  const [cfgRes, dayRes, monthRes] = await Promise.all([
    q('SELECT daily_limit, monthly_limit FROM user_video_quotas WHERE user_id = $1', [user.id]),
    q(
      `SELECT COALESCE(SUM(cost_credits), 0) AS spent, COUNT(*) AS cnt
       FROM generations
       WHERE user_id = $1 AND type = 'video' AND status <> 'failed' AND created_at >= $2`,
      [user.id, dayStartUtc],
    ),
    q(
      `SELECT COALESCE(SUM(cost_credits), 0) AS spent, COUNT(*) AS cnt
       FROM generations
       WHERE user_id = $1 AND type = 'video' AND status <> 'failed' AND created_at >= $2`,
      [user.id, monthStartUtc],
    ),
  ]);

  const cfg = cfgRes.rows[0] || null;
  const isAdmin = Boolean(user.is_admin || user.isAdmin);
  const dailyLimit = resolveLimit(cfg?.daily_limit, isAdmin, defaultDailyLimit());
  const monthlyLimit = resolveLimit(cfg?.monthly_limit, isAdmin, defaultMonthlyLimit());

  const dailyUsed = round2(dayRes.rows[0]?.spent || 0);
  const monthlyUsed = round2(monthRes.rows[0]?.spent || 0);
  const dailyCount = Number(dayRes.rows[0]?.cnt || 0);
  const monthlyCount = Number(monthRes.rows[0]?.cnt || 0);

  return {
    dailyLimit,
    monthlyLimit,
    rawDailyLimit: cfg?.daily_limit ?? null,
    rawMonthlyLimit: cfg?.monthly_limit ?? null,
    dailyUsed,
    monthlyUsed,
    dailyCount,
    monthlyCount,
    dailyRemaining: dailyLimit === null ? null : round2(Math.max(0, dailyLimit - dailyUsed)),
    monthlyRemaining: monthlyLimit === null ? null : round2(Math.max(0, monthlyLimit - monthlyUsed)),
    isCustom: Boolean(cfg),
  };
}

export async function checkVideoQuota(q, user, cost) {
  const quota = await getUserVideoQuota(q, user);
  const need = round2(cost);
  if (quota.dailyLimit === 0 || quota.monthlyLimit === 0) {
    const e = new Error('当前账号暂未开通视频生成额度，如需开通请联系管理员设置视频额度。');
    e.code = 'VIDEO_QUOTA_EXCEEDED';
    e.quota = quota;
    throw e;
  }
  if (quota.dailyLimit !== null && round2(quota.dailyUsed + need) > quota.dailyLimit) {
    const e = new Error(
      `今日视频额度不足：本条需 ${need} 币，今日已用 ${quota.dailyUsed}/${quota.dailyLimit} 币（剩余 ${quota.dailyRemaining} 币）。如需提额请联系管理员。`,
    );
    e.code = 'VIDEO_QUOTA_EXCEEDED';
    e.quota = quota;
    throw e;
  }
  if (quota.monthlyLimit !== null && round2(quota.monthlyUsed + need) > quota.monthlyLimit) {
    const e = new Error(
      `本月视频额度不足：本条需 ${need} 币，本月已用 ${quota.monthlyUsed}/${quota.monthlyLimit} 币（剩余 ${quota.monthlyRemaining} 币）。如需提额请联系管理员。`,
    );
    e.code = 'VIDEO_QUOTA_EXCEEDED';
    e.quota = quota;
    throw e;
  }
  return quota;
}

export async function setUserVideoQuota(q, { userId, dailyLimit, monthlyLimit, updatedBy }) {
  await ensureVideoQuotaTable(q);
  const norm = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error('额度必须为数字');
    if (n < 0) return -1;
    return round2(n);
  };
  const d = norm(dailyLimit);
  const m = norm(monthlyLimit);
  if (d === null && m === null) {
    await q('DELETE FROM user_video_quotas WHERE user_id = $1', [userId]);
    return { dailyLimit: null, monthlyLimit: null };
  }
  await q(
    `INSERT INTO user_video_quotas (user_id, daily_limit, monthly_limit, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (user_id) DO UPDATE SET
       daily_limit = EXCLUDED.daily_limit,
       monthly_limit = EXCLUDED.monthly_limit,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()`,
    [userId, d, m, updatedBy || null],
  );
  return { dailyLimit: d, monthlyLimit: m };
}

/** 批量查出一批用户的视频额度与今日/本月已用（给管理台用户列表用） */
export async function batchUserVideoQuotas(q, users) {
  await ensureVideoQuotaTable(q);
  const out = new Map();
  if (!users.length) return out;
  const { dayStartUtc, monthStartUtc } = shanghaiWindowStarts();
  const ids = users.map((u) => u.id);

  const [cfgRes, dayRes, monthRes] = await Promise.all([
    q('SELECT user_id, daily_limit, monthly_limit FROM user_video_quotas WHERE user_id = ANY($1)', [ids]),
    q(
      `SELECT user_id, COALESCE(SUM(cost_credits), 0) AS spent, COUNT(*) AS cnt
       FROM generations
       WHERE user_id = ANY($1) AND type = 'video' AND status <> 'failed' AND created_at >= $2
       GROUP BY user_id`,
      [ids, dayStartUtc],
    ),
    q(
      `SELECT user_id, COALESCE(SUM(cost_credits), 0) AS spent, COUNT(*) AS cnt
       FROM generations
       WHERE user_id = ANY($1) AND type = 'video' AND status <> 'failed' AND created_at >= $2
       GROUP BY user_id`,
      [ids, monthStartUtc],
    ),
  ]);

  const cfgMap = new Map(cfgRes.rows.map((r) => [r.user_id, r]));
  const dayMap = new Map(dayRes.rows.map((r) => [r.user_id, r]));
  const monthMap = new Map(monthRes.rows.map((r) => [r.user_id, r]));

  for (const u of users) {
    const cfg = cfgMap.get(u.id);
    const isAdmin = Boolean(u.is_admin || u.isAdmin);
    const dailyLimit = resolveLimit(cfg?.daily_limit, isAdmin, defaultDailyLimit());
    const monthlyLimit = resolveLimit(cfg?.monthly_limit, isAdmin, defaultMonthlyLimit());
    const dailyUsed = round2(dayMap.get(u.id)?.spent || 0);
    const monthlyUsed = round2(monthMap.get(u.id)?.spent || 0);
    out.set(u.id, {
      dailyLimit,
      monthlyLimit,
      rawDailyLimit: cfg?.daily_limit ?? null,
      rawMonthlyLimit: cfg?.monthly_limit ?? null,
      dailyUsed,
      monthlyUsed,
      dailyCount: Number(dayMap.get(u.id)?.cnt || 0),
      monthlyCount: Number(monthMap.get(u.id)?.cnt || 0),
    });
  }
  return out;
}
