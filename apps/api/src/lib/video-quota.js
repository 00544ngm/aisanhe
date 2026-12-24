/**
 * 媒体生成（视频 + 生图）专属额度管控：
 *   - 支持「全局默认日/月上限」（存在 `quota_defaults` 表，管理台可随时修改，即时生效）
 *   - 支持「按人独立日/月上限」（视频存 `user_video_quotas`，生图存 `user_image_quotas`）
 *   - 取值约定：
 *       * null  → 跟随全局默认（普通用户走全局默认，管理员默认不限）
 *       * -1    → 明确不限额度
 *       * 0     → 禁止该类型生成
 *       * > 0   → 对应每日 / 每月最高积分消耗上限
 *   - 仅统计 `status <> 'failed'` 的任务（失败自动退还积分，不占额度）。
 */

let tablesReadyPromise = null;

export function ensureVideoQuotaTable(q) {
  if (!tablesReadyPromise) {
    tablesReadyPromise = Promise.all([
      q(
        `CREATE TABLE IF NOT EXISTS user_video_quotas (
          user_id TEXT PRIMARY KEY,
          daily_limit REAL,
          monthly_limit REAL,
          updated_by TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
      ),
      q(
        `CREATE TABLE IF NOT EXISTS user_image_quotas (
          user_id TEXT PRIMARY KEY,
          daily_limit REAL,
          monthly_limit REAL,
          updated_by TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
      ),
      q(
        `CREATE TABLE IF NOT EXISTS quota_defaults (
          key TEXT PRIMARY KEY,
          value REAL,
          updated_by TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
      ),
    ]).catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  return tablesReadyPromise;
}

function envDefault(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return n < 0 ? null : n;
}

const HARD_DEFAULTS = {
  video_daily: () => envDefault('VIDEO_DEFAULT_DAILY_LIMIT', 100),
  video_monthly: () => envDefault('VIDEO_DEFAULT_MONTHLY_LIMIT', 1000),
  image_daily: () => envDefault('IMAGE_DEFAULT_DAILY_LIMIT', null),
  image_monthly: () => envDefault('IMAGE_DEFAULT_MONTHLY_LIMIT', null),
};

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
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

function resolveLimit(customVal, isAdmin, globalDefault) {
  if (customVal !== null && customVal !== undefined) {
    const n = Number(customVal);
    if (Number.isFinite(n)) {
      if (n < 0) return null; // -1 = 不限
      return n;               // 0 = 禁用，>0 = 明确上限
    }
  }
  if (isAdmin) return null;
  return globalDefault;
}

function parseDbDefault(rowVal, fallback) {
  if (rowVal === null || rowVal === undefined) return fallback;
  const n = Number(rowVal);
  if (!Number.isFinite(n)) return fallback;
  return n < 0 ? null : round2(n);
}

export async function getGlobalQuotaDefaults(q) {
  await ensureVideoQuotaTable(q);
  const res = await q('SELECT key, value FROM quota_defaults');
  const map = new Map(res.rows.map((r) => [r.key, r.value]));
  return {
    videoDaily: parseDbDefault(map.get('video_daily'), HARD_DEFAULTS.video_daily()),
    videoMonthly: parseDbDefault(map.get('video_monthly'), HARD_DEFAULTS.video_monthly()),
    imageDaily: parseDbDefault(map.get('image_daily'), HARD_DEFAULTS.image_daily()),
    imageMonthly: parseDbDefault(map.get('image_monthly'), HARD_DEFAULTS.image_monthly()),
  };
}

export async function setGlobalQuotaDefaults(q, { videoDaily, videoMonthly, imageDaily, imageMonthly, updatedBy }) {
  await ensureVideoQuotaTable(q);
  const norm = (v) => {
    if (v === null || v === undefined || v === '') return -1;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error('全局默认额度必须为数字');
    return n < 0 ? -1 : round2(n);
  };
  const entries = [
    ['video_daily', videoDaily],
    ['video_monthly', videoMonthly],
    ['image_daily', imageDaily],
    ['image_monthly', imageMonthly],
  ].filter(([, v]) => v !== undefined);

  for (const [key, rawVal] of entries) {
    const val = norm(rawVal);
    await q(
      `INSERT INTO quota_defaults (key, value, updated_by, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_by = EXCLUDED.updated_by,
         updated_at = now()`,
      [key, val, updatedBy || null],
    );
  }
  return getGlobalQuotaDefaults(q);
}

function tableOfKind(kind) {
  return kind === 'image' ? 'user_image_quotas' : 'user_video_quotas';
}

export async function getUserMediaQuota(q, user, kind = 'video') {
  await ensureVideoQuotaTable(q);
  const tbl = tableOfKind(kind);
  const genType = kind === 'image' ? 'image' : 'video';
  const { dayStartUtc, monthStartUtc } = shanghaiWindowStarts();

  const [defaults, cfgRes, dayRes, monthRes] = await Promise.all([
    getGlobalQuotaDefaults(q),
    q(`SELECT daily_limit, monthly_limit FROM ${tbl} WHERE user_id = $1`, [user.id]),
    q(
      `SELECT COALESCE(SUM(cost_credits), 0) AS spent, COUNT(*) AS cnt
       FROM generations
       WHERE user_id = $1 AND type = $2 AND status <> 'failed' AND created_at >= $3`,
      [user.id, genType, dayStartUtc],
    ),
    q(
      `SELECT COALESCE(SUM(cost_credits), 0) AS spent, COUNT(*) AS cnt
       FROM generations
       WHERE user_id = $1 AND type = $2 AND status <> 'failed' AND created_at >= $3`,
      [user.id, genType, monthStartUtc],
    ),
  ]);

  const cfg = cfgRes.rows[0] || null;
  const isAdmin = Boolean(user.is_admin || user.isAdmin);
  const defD = kind === 'image' ? defaults.imageDaily : defaults.videoDaily;
  const defM = kind === 'image' ? defaults.imageMonthly : defaults.videoMonthly;
  const dailyLimit = resolveLimit(cfg?.daily_limit, isAdmin, defD);
  const monthlyLimit = resolveLimit(cfg?.monthly_limit, isAdmin, defM);

  const dailyUsed = round2(dayRes.rows[0]?.spent || 0);
  const monthlyUsed = round2(monthRes.rows[0]?.spent || 0);
  const dailyCount = Number(dayRes.rows[0]?.cnt || 0);
  const monthlyCount = Number(monthRes.rows[0]?.cnt || 0);

  return {
    kind: genType,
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

export async function getUserVideoQuota(q, user) {
  return getUserMediaQuota(q, user, 'video');
}

export async function checkMediaQuota(q, user, kind, cost) {
  if (kind !== 'video' && kind !== 'image') return null;
  const label = kind === 'image' ? '生图' : '视频';
  const quota = await getUserMediaQuota(q, user, kind);
  const need = round2(cost);
  if (quota.dailyLimit === 0 || quota.monthlyLimit === 0) {
    const e = new Error(`当前账号暂未开通${label}额度，如需开通请联系管理员设置${label}额度。`);
    e.code = kind === 'image' ? 'IMAGE_QUOTA_EXCEEDED' : 'VIDEO_QUOTA_EXCEEDED';
    e.quota = quota;
    throw e;
  }
  if (quota.dailyLimit !== null && round2(quota.dailyUsed + need) > quota.dailyLimit) {
    const e = new Error(
      `今日${label}额度不足：本次需 ${need} 币，今日已用 ${quota.dailyUsed}/${quota.dailyLimit} 币（剩余 ${quota.dailyRemaining} 币）。如需提额请联系管理员。`,
    );
    e.code = kind === 'image' ? 'IMAGE_QUOTA_EXCEEDED' : 'VIDEO_QUOTA_EXCEEDED';
    e.quota = quota;
    throw e;
  }
  if (quota.monthlyLimit !== null && round2(quota.monthlyUsed + need) > quota.monthlyLimit) {
    const e = new Error(
      `本月${label}额度不足：本次需 ${need} 币，本月已用 ${quota.monthlyUsed}/${quota.monthlyLimit} 币（剩余 ${quota.monthlyRemaining} 币）。如需提额请联系管理员。`,
    );
    e.code = kind === 'image' ? 'IMAGE_QUOTA_EXCEEDED' : 'VIDEO_QUOTA_EXCEEDED';
    e.quota = quota;
    throw e;
  }
  return quota;
}

export async function checkVideoQuota(q, user, cost) {
  return checkMediaQuota(q, user, 'video', cost);
}

export async function setUserMediaQuota(q, { userId, kind = 'video', dailyLimit, monthlyLimit, updatedBy }) {
  await ensureVideoQuotaTable(q);
  const tbl = tableOfKind(kind);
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
    await q(`DELETE FROM ${tbl} WHERE user_id = $1`, [userId]);
    return { dailyLimit: null, monthlyLimit: null };
  }
  await q(
    `INSERT INTO ${tbl} (user_id, daily_limit, monthly_limit, updated_by, updated_at)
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

export async function setUserVideoQuota(q, opts) {
  return setUserMediaQuota(q, { ...opts, kind: 'video' });
}

/** 批量查出一批用户的视频与生图额度及今日/本月已用（给管理台用户列表用） */
export async function batchUserMediaQuotas(q, users) {
  await ensureVideoQuotaTable(q);
  const videoMap = new Map();
  const imageMap = new Map();
  if (!users.length) return { videoMap, imageMap, defaults: await getGlobalQuotaDefaults(q) };

  const { dayStartUtc, monthStartUtc } = shanghaiWindowStarts();
  const ids = users.map((u) => u.id);

  const [defaults, vCfg, iCfg, dayRes, monthRes] = await Promise.all([
    getGlobalQuotaDefaults(q),
    q('SELECT user_id, daily_limit, monthly_limit FROM user_video_quotas WHERE user_id = ANY($1)', [ids]),
    q('SELECT user_id, daily_limit, monthly_limit FROM user_image_quotas WHERE user_id = ANY($1)', [ids]),
    q(
      `SELECT user_id, type, COALESCE(SUM(cost_credits), 0) AS spent, COUNT(*) AS cnt
       FROM generations
       WHERE user_id = ANY($1) AND type IN ('video', 'image') AND status <> 'failed' AND created_at >= $2
       GROUP BY user_id, type`,
      [ids, dayStartUtc],
    ),
    q(
      `SELECT user_id, type, COALESCE(SUM(cost_credits), 0) AS spent, COUNT(*) AS cnt
       FROM generations
       WHERE user_id = ANY($1) AND type IN ('video', 'image') AND status <> 'failed' AND created_at >= $2
       GROUP BY user_id, type`,
      [ids, monthStartUtc],
    ),
  ]);

  const vCfgMap = new Map(vCfg.rows.map((r) => [r.user_id, r]));
  const iCfgMap = new Map(iCfg.rows.map((r) => [r.user_id, r]));
  const dayByKey = new Map(dayRes.rows.map((r) => [`${r.user_id}:${r.type}`, r]));
  const monthByKey = new Map(monthRes.rows.map((r) => [`${r.user_id}:${r.type}`, r]));

  for (const u of users) {
    const isAdmin = Boolean(u.is_admin || u.isAdmin);
    const vc = vCfgMap.get(u.id);
    const ic = iCfgMap.get(u.id);
    const vd = dayByKey.get(`${u.id}:video`);
    const vm = monthByKey.get(`${u.id}:video`);
    const iday = dayByKey.get(`${u.id}:image`);
    const imonth = monthByKey.get(`${u.id}:image`);

    videoMap.set(u.id, {
      dailyLimit: resolveLimit(vc?.daily_limit, isAdmin, defaults.videoDaily),
      monthlyLimit: resolveLimit(vc?.monthly_limit, isAdmin, defaults.videoMonthly),
      rawDailyLimit: vc?.daily_limit ?? null,
      rawMonthlyLimit: vc?.monthly_limit ?? null,
      dailyUsed: round2(vd?.spent || 0),
      monthlyUsed: round2(vm?.spent || 0),
      dailyCount: Number(vd?.cnt || 0),
      monthlyCount: Number(vm?.cnt || 0),
    });
    imageMap.set(u.id, {
      dailyLimit: resolveLimit(ic?.daily_limit, isAdmin, defaults.imageDaily),
      monthlyLimit: resolveLimit(ic?.monthly_limit, isAdmin, defaults.imageMonthly),
      rawDailyLimit: ic?.daily_limit ?? null,
      rawMonthlyLimit: ic?.monthly_limit ?? null,
      dailyUsed: round2(iday?.spent || 0),
      monthlyUsed: round2(imonth?.spent || 0),
      dailyCount: Number(iday?.cnt || 0),
      monthlyCount: Number(imonth?.cnt || 0),
    });
  }
  return { videoMap, imageMap, defaults };
}

export async function batchUserVideoQuotas(q, users) {
  const { videoMap } = await batchUserMediaQuotas(q, users);
  return videoMap;
}
