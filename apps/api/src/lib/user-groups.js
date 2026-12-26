/**
 * 管理台：用户分组 + 按日期筛选/排序的用户消耗统计 & 单用户使用记录/流水明细。
 *
 * 注意：数据库 `generations.cost_credits` 与 `credit_logs.delta` 均以「十分之一币（0.1 币 = 1）」
 * 存储（如 1.98 币存 20），这里对外统一同时提供原始单位或折算后的「币」（/ 10，保留 1 位小数），
 * 方便运营与财务直接对账。
 */

let groupTableReady = null;

export function ensureUserGroupsTable(q) {
  if (!groupTableReady) {
    groupTableReady = q(
      `CREATE TABLE IF NOT EXISTS user_groups (
        user_id TEXT PRIMARY KEY,
        group_name TEXT NOT NULL,
        updated_by TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
    ).catch((err) => {
      groupTableReady = null;
      throw err;
    });
  }
  return groupTableReady;
}

/** 把 YYYY-MM-DD（北京时间）转为 UTC ISO 边界；不传则默认本月 1 日 ~ 明天零点；from='all' 表示不限时间 */
export function resolveDateRange(fromRaw, toRaw) {
  const fromStr = String(fromRaw || '').trim();
  const toStr = String(toRaw || '').trim();
  if (fromStr === 'all') {
    return { fromIso: null, toIso: null, fromDate: '', toDate: '', preset: 'all' };
  }
  const now = new Date();
  const sh = new Date(now.getTime() + 8 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const todayStr = `${sh.getUTCFullYear()}-${pad(sh.getUTCMonth() + 1)}-${pad(sh.getUTCDate())}`;
  const monthFirstStr = `${sh.getUTCFullYear()}-${pad(sh.getUTCMonth() + 1)}-01`;

  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const useFrom = dateRe.test(fromStr) ? fromStr : monthFirstStr;
  const useTo = dateRe.test(toStr) ? toStr : todayStr;

  const [fy, fm, fd] = useFrom.split('-').map(Number);
  const [ty, tm, td] = useTo.split('-').map(Number);
  const fromIso = new Date(Date.UTC(fy, fm - 1, fd, 0, 0, 0) - 8 * 3600 * 1000).toISOString();
  // 结束日期包含当天 23:59:59.999，所以用次日 00:00:00 做开区间 < toIso
  const toIso = new Date(Date.UTC(ty, tm - 1, td + 1, 0, 0, 0) - 8 * 3600 * 1000).toISOString();

  let preset = 'custom';
  if (useFrom === todayStr && useTo === todayStr) preset = 'today';
  else if (useFrom === monthFirstStr && useTo === todayStr) preset = 'month';
  return { fromIso, toIso, fromDate: useFrom, toDate: useTo, preset };
}

const toCoins = (rawTenths) => Math.round((Number(rawTenths) || 0)) / 10;

export async function setUserGroup(q, { userId, groupName, updatedBy }) {
  await ensureUserGroupsTable(q);
  const clean = String(groupName || '').trim().slice(0, 40);
  if (!clean) {
    await q('DELETE FROM user_groups WHERE user_id = $1', [userId]);
    return null;
  }
  await q(
    `INSERT INTO user_groups (user_id, group_name, updated_by, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (user_id) DO UPDATE SET
       group_name = EXCLUDED.group_name,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()`,
    [userId, clean, updatedBy || null],
  );
  return clean;
}

export async function batchSetUserGroup(q, { userIds, groupName, updatedBy }) {
  await ensureUserGroupsTable(q);
  const clean = String(groupName || '').trim().slice(0, 40);
  let count = 0;
  for (const uid of userIds) {
    if (!uid) continue;
    await setUserGroup(q, { userId: uid, groupName: clean, updatedBy });
    count += 1;
  }
  return { count, groupName: clean || null };
}

/** 批量查出一批用户的分组 + 指定时间段的消耗汇总 + 分组汇总 + 模型消耗明细 */
export async function buildUsersAnalytics(q, allUsers, { from, to, groupFilter }) {
  await ensureUserGroupsTable(q);
  const range = resolveDateRange(from, to);

  const grpRes = await q('SELECT user_id, group_name FROM user_groups');
  const groupMap = new Map(grpRes.rows.map((r) => [r.user_id, r.group_name]));

  // 过滤用户（按分组）
  const gf = String(groupFilter || '').trim();
  const matchedUsers = gf
    ? allUsers.filter((u) => {
        const g = groupMap.get(u.id) || '';
        return gf === '__ungrouped__' ? !g : g === gf;
      })
    : allUsers;

  const allIds = allUsers.map((u) => u.id);
  const matchedIds = matchedUsers.map((u) => u.id);

  // 查询全量用户在时间段内的使用统计（用于分组汇总 & 用户表展示）
  const timeConds = [];
  const timeParams = [];
  if (range.fromIso) {
    timeParams.push(range.fromIso);
    timeConds.push(`created_at >= $${timeParams.length}`);
  }
  if (range.toIso) {
    timeParams.push(range.toIso);
    timeConds.push(`created_at < $${timeParams.length}`);
  }
  const timeWhere = timeConds.length ? `AND ${timeConds.join(' AND ')}` : '';

  let userUsageRows = [];
  let modelRows = [];
  if (allIds.length) {
    userUsageRows = (
      await q(
        `SELECT user_id,
                COUNT(*) AS total_cnt,
                COUNT(*) FILTER (WHERE status = 'done') AS done_cnt,
                COUNT(*) FILTER (WHERE status = 'failed') AS fail_cnt,
                COUNT(*) FILTER (WHERE type = 'image' AND status <> 'failed') AS img_cnt,
                COUNT(*) FILTER (WHERE type = 'video' AND status <> 'failed') AS vid_cnt,
                COALESCE(SUM(cost_credits) FILTER (WHERE status <> 'failed'), 0) AS net_cost
         FROM generations
         WHERE user_id = ANY($${timeParams.length + 1}) ${timeWhere}
         GROUP BY user_id`,
        [...timeParams, allIds],
      )
    ).rows;
  }
  if (matchedIds.length) {
    modelRows = (
      await q(
        `SELECT model,
                type,
                COUNT(*) AS total_cnt,
                COUNT(*) FILTER (WHERE status = 'done') AS done_cnt,
                COUNT(*) FILTER (WHERE status = 'failed') AS fail_cnt,
                COALESCE(SUM(cost_credits) FILTER (WHERE status <> 'failed'), 0) AS net_cost,
                COUNT(DISTINCT user_id) AS user_cnt
         FROM generations
         WHERE user_id = ANY($${timeParams.length + 1}) ${timeWhere}
         GROUP BY model, type
         ORDER BY net_cost DESC, total_cnt DESC
         LIMIT 30`,
        [...timeParams, matchedIds],
      )
    ).rows;
  }

  const usageMap = new Map();
  for (const r of userUsageRows) {
    usageMap.set(r.user_id, {
      totalCount: Number(r.total_cnt || 0),
      doneCount: Number(r.done_cnt || 0),
      failCount: Number(r.fail_cnt || 0),
      imageCount: Number(r.img_cnt || 0),
      videoCount: Number(r.vid_cnt || 0),
      netCredits: toCoins(r.net_cost || 0),
    });
  }

  // 分组汇总（涵盖所有分组 + 未分组）
  const groupSummaryMap = new Map();
  const ensureGrp = (name) => {
    if (!groupSummaryMap.has(name)) {
      groupSummaryMap.set(name, {
        name,
        userCount: 0,
        totalCount: 0,
        doneCount: 0,
        imageCount: 0,
        videoCount: 0,
        netCredits: 0,
        totalCredits: 0,
      });
    }
    return groupSummaryMap.get(name);
  };

  for (const u of allUsers) {
    const gName = groupMap.get(u.id) || '未分组';
    const g = ensureGrp(gName);
    const us = usageMap.get(u.id);
    g.userCount += 1;
    g.totalCredits = Math.round((g.totalCredits + (Number(u.credits) || 0)) * 10) / 10;
    if (us) {
      g.totalCount += us.totalCount;
      g.doneCount += us.doneCount;
      g.imageCount += us.imageCount;
      g.videoCount += us.videoCount;
      g.netCredits = Math.round((g.netCredits + us.netCredits) * 10) / 10;
    }
  }

  const groups = [...groupSummaryMap.values()].sort((a, b) => {
    if (a.name === '未分组') return 1;
    if (b.name === '未分组') return -1;
    return b.netCredits - a.netCredits || b.userCount - a.userCount;
  });

  const modelBreakdown = modelRows.map((r) => ({
    model: r.model,
    type: r.type,
    totalCount: Number(r.total_cnt || 0),
    doneCount: Number(r.done_cnt || 0),
    failCount: Number(r.fail_cnt || 0),
    netCredits: toCoins(r.net_cost || 0),
    userCount: Number(r.user_cnt || 0),
  }));

  return { groupMap, usageMap, groups, modelBreakdown, range, matchedUsers };
}

/** 单个用户的使用记录 & 消耗明细（支持日期范围筛选） */
export async function getUserUsageDetail(q, user, { from, to }) {
  await ensureUserGroupsTable(q);
  const range = resolveDateRange(from, to);
  const gRow = (await q('SELECT group_name FROM user_groups WHERE user_id = $1', [user.id])).rows[0];

  const genConds = ['user_id = $1'];
  const genParams = [user.id];
  const logConds = ['user_id = $1'];
  const logParams = [user.id];
  if (range.fromIso) {
    genParams.push(range.fromIso);
    genConds.push(`created_at >= $${genParams.length}`);
    logParams.push(range.fromIso);
    logConds.push(`created_at >= $${logParams.length}`);
  }
  if (range.toIso) {
    genParams.push(range.toIso);
    genConds.push(`created_at < $${genParams.length}`);
    logParams.push(range.toIso);
    logConds.push(`created_at < $${logParams.length}`);
  }

  const [sumRes, byModelRes, gensRes, logsRes] = await Promise.all([
    q(
      `SELECT COUNT(*) AS total_cnt,
              COUNT(*) FILTER (WHERE status = 'done') AS done_cnt,
              COUNT(*) FILTER (WHERE status = 'failed') AS fail_cnt,
              COUNT(*) FILTER (WHERE type = 'image' AND status <> 'failed') AS img_cnt,
              COUNT(*) FILTER (WHERE type = 'video' AND status <> 'failed') AS vid_cnt,
              COALESCE(SUM(cost_credits) FILTER (WHERE status <> 'failed'), 0) AS net_cost
       FROM generations WHERE ${genConds.join(' AND ')}`,
      genParams,
    ),
    q(
      `SELECT model, type,
              COUNT(*) AS total_cnt,
              COUNT(*) FILTER (WHERE status = 'done') AS done_cnt,
              COUNT(*) FILTER (WHERE status = 'failed') AS fail_cnt,
              COALESCE(SUM(cost_credits) FILTER (WHERE status <> 'failed'), 0) AS net_cost
       FROM generations WHERE ${genConds.join(' AND ')}
       GROUP BY model, type
       ORDER BY net_cost DESC, total_cnt DESC`,
      genParams,
    ),
    q(
      `SELECT id, type, model, status, cost_credits, left(coalesce(prompt, ''), 120) AS prompt,
              left(coalesce(error, ''), 80) AS error, thumb_url, result_url, created_at
       FROM generations WHERE ${genConds.join(' AND ')}
       ORDER BY created_at DESC LIMIT 120`,
      genParams,
    ),
    q(
      `SELECT id, delta, balance, kind, ref_id, meta, created_at
       FROM credit_logs WHERE ${logConds.join(' AND ')}
       ORDER BY created_at DESC LIMIT 120`,
      logParams,
    ),
  ]);

  const s = sumRes.rows[0] || {};
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      credits: user.credits,
      plan: user.plan,
      groupName: gRow?.group_name || null,
    },
    range,
    summary: {
      totalCount: Number(s.total_cnt || 0),
      doneCount: Number(s.done_cnt || 0),
      failCount: Number(s.fail_cnt || 0),
      imageCount: Number(s.img_cnt || 0),
      videoCount: Number(s.vid_cnt || 0),
      netCredits: toCoins(s.net_cost || 0),
    },
    byModel: byModelRes.rows.map((r) => ({
      model: r.model,
      type: r.type,
      totalCount: Number(r.total_cnt || 0),
      doneCount: Number(r.done_cnt || 0),
      failCount: Number(r.fail_cnt || 0),
      netCredits: toCoins(r.net_cost || 0),
    })),
    generations: gensRes.rows.map((r) => ({
      id: r.id,
      type: r.type,
      model: r.model,
      status: r.status,
      costCredits: toCoins(r.cost_credits || 0),
      prompt: r.prompt || '',
      error: r.error || '',
      thumbUrl: r.thumb_url || r.result_url || null,
      createdAt: r.created_at,
    })),
    creditLogs: logsRes.rows.map((r) => ({
      id: r.id,
      delta: r.delta,
      balance: r.balance,
      kind: r.kind,
      refId: r.ref_id || null,
      meta: r.meta || null,
      createdAt: r.created_at,
    })),
  };
}
