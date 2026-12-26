/**
 * 平台管理端 —— /api/admin/*
 *
 * 说明：线上这一域**全部只返回 403**（无管理员账号可观测），因此按合理后台逻辑**等价实现**，
 * 字段命名对齐已观测碎片（admin/users、admin/stats、admin/daily-report、admin/api-keys…），
 * 并在 docs 中标注为"等价重写"。
 *
 * 覆盖：
 *   users（列表/详情/改额度/改状态/改角色）      stats / daily-report（统计）
 *   system（运行状态）                          audit（审计日志）
 *   codes（兑换码 生成/列表/作废）               orgs（组织）
 *   providers（上游渠道，脱敏）                  sites（多站点）
 *   support（客服会话 列表/详情/回复/关闭）      feedback（意见反馈）
 *   api-keys（列表/作废/改 scope）              pending-applications / team-applications（见 team.js）
 *
 * 安全约定：所有写操作落 audit_logs；渠道密钥只以引用名存在，接口永不回显密钥明文。
 */
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { tx } from './db.js';
import { intParam } from './lib/query.js';
import { pipelineStats } from './pipeline.js';
import { sharedRateLimitStatus } from './lib/shared-rate-limit.js';
import {
  batchUserMediaQuotas,
  setUserMediaQuota,
  getUserMediaQuota,
  getGlobalQuotaDefaults,
  setGlobalQuotaDefaults,
} from './lib/video-quota.js';
import {
  buildUsersAnalytics,
  setUserGroup,
  batchSetUserGroup,
  getUserUsageDetail,
} from './lib/user-groups.js';
import { ensurePromptPresets, listPromptPresets } from './routes/ecomm.js';
import { createAdminGenFeedbackRouter } from './routes/admin-gen-feedback.js';
import { upstreamFetch } from './lib/upstream-fetch.js';
import { sendMail, verifyMailer } from './lib/mailer.js';
import { ensureModelCost, seedModelCost, listCosts, setCost } from './lib/model-cost.js';

export function createAdminRouter({ requireAuth, requireAdmin, q, cuid, send, err, emitToUser }) {
  const a = express.Router();
  a.use(requireAuth, requireAdmin);

  async function audit(actorId, action, target, detail) {
    await q(
      `INSERT INTO audit_logs(id, actor_id, action, target, detail) VALUES ($1,$2,$3,$4,$5)`,
      [cuid(), actorId, action, target, detail ? JSON.stringify(detail) : null]
    );
  }
  const pageOf = (req) => {
    const page = intParam(req.query.page, { fallback: 1, min: 1 });
    const limit = intParam(req.query.limit, { fallback: 20, min: 1, max: 200 });
    return { page, limit, offset: (page - 1) * limit };
  };

  async function sensitiveActionAllowed(req) {
    if (!req.user.password_hash || typeof req.body?.currentPassword !== 'string') return false;
    const bcrypt = (await import('bcryptjs')).default;
    return bcrypt.compare(req.body.currentPassword, req.user.password_hash);
  }

  // ================================================================ 用户
  a.get('/users', async (req, res) => {
    const { page, limit, offset } = pageOf(req);
    const conds = []; const params = [];
    if (req.query.q) {
      params.push(`%${String(req.query.q).toLowerCase()}%`);
      conds.push(`(lower(email) LIKE $${params.length} OR lower(name) LIKE $${params.length} OR id LIKE $${params.length})`);
    }
    if (req.query.plan) { params.push(String(req.query.plan)); conds.push(`plan = $${params.length}`); }
    if (req.query.orgId) { params.push(String(req.query.orgId)); conds.push(`org_id = $${params.length}`); }
    /* is_admin 是 boolean 列，`= 1` 会抛 operator does not exist: boolean = integer */
    if (req.query.isAdmin === '1') conds.push('is_admin = true');
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const allRows = (await q(
      `SELECT id,email,name,avatar,credits,plan,is_admin,admin_role,org_id,org_role,is_managed_member,
              referral_enabled,last_login_at,created_at
       FROM users ${where} ORDER BY created_at DESC LIMIT 500`,
      params
    )).rows;

    const from = typeof req.query.from === 'string' ? req.query.from : '';
    const to = typeof req.query.to === 'string' ? req.query.to : '';
    const groupFilter = typeof req.query.group === 'string' ? req.query.group : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'spent_desc';

    const analytics = await buildUsersAnalytics(q, allRows, { from, to, groupFilter }).catch(() => ({
      groupMap: new Map(),
      usageMap: new Map(),
      groups: [],
      modelBreakdown: [],
      range: { fromDate: '', toDate: '', preset: 'month' },
      matchedUsers: allRows,
    }));

    const sortedUsers = [...analytics.matchedUsers].sort((a, b) => {
      const ua = analytics.usageMap.get(a.id);
      const ub = analytics.usageMap.get(b.id);
      const sa = ua?.netCredits || 0;
      const sb = ub?.netCredits || 0;
      const ca = ua?.totalCount || 0;
      const cb = ub?.totalCount || 0;
      if (sort === 'spent_asc') return sa - sb || ca - cb;
      if (sort === 'count_desc') return cb - ca || sb - sa;
      if (sort === 'credits_desc') return (Number(b.credits) || 0) - (Number(a.credits) || 0);
      if (sort === 'created_desc') return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      // 默认 spent_desc：按消耗从高到低
      return sb - sa || cb - ca || (Number(b.credits) || 0) - (Number(a.credits) || 0);
    });

    const total = sortedUsers.length;
    const rows = sortedUsers.slice(offset, offset + limit);
    const quotaBundle = await batchUserMediaQuotas(q, rows).catch(() => ({
      videoMap: new Map(),
      imageMap: new Map(),
      defaults: null,
    }));
    send(res, 200, {
      users: rows.map((u) => ({
        id: u.id, email: u.email, name: u.name, avatar: u.avatar, credits: u.credits,
        plan: u.plan, isAdmin: !!u.is_admin, adminRole: u.admin_role || (u.is_admin ? 'superadmin' : null), orgId: u.org_id, orgRole: u.org_role,
        isManagedMember: !!u.is_managed_member, referralEnabled: !!u.referral_enabled,
        groupName: analytics.groupMap.get(u.id) || null,
        usage: analytics.usageMap.get(u.id) || { totalCount: 0, doneCount: 0, failCount: 0, imageCount: 0, videoCount: 0, netCredits: 0 },
        videoQuota: quotaBundle.videoMap.get(u.id) || null,
        imageQuota: quotaBundle.imageMap.get(u.id) || null,
        lastLoginAt: u.last_login_at, createdAt: u.created_at,
      })),
      groups: analytics.groups,
      modelBreakdown: analytics.modelBreakdown,
      range: analytics.range,
      sort,
      groupFilter,
      quotaDefaults: quotaBundle.defaults,
      total, page, limit,
    });
  });

  /** 给单个用户设置/清除分组 */
  a.patch('/users/:id/group', async (req, res) => {
    const target = (await q('SELECT id, email FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!target) return err(res, 404, '未找到');
    const groupName = await setUserGroup(q, {
      userId: target.id,
      groupName: req.body?.groupName,
      updatedBy: req.user.id,
    });
    await audit(req.user.id, 'admin.user.group', target.id, { email: target.email, groupName });
    send(res, 200, { ok: true, groupName });
  });

  /** 批量给勾选的用户分配分组 */
  a.post('/users/batch-group', async (req, res) => {
    const userIds = Array.isArray(req.body?.userIds) ? req.body.userIds.map(String).filter(Boolean) : [];
    if (!userIds.length) return err(res, 400, '请先勾选用户');
    const result = await batchSetUserGroup(q, {
      userIds,
      groupName: req.body?.groupName,
      updatedBy: req.user.id,
    });
    await audit(req.user.id, 'admin.user.batch_group', 'batch', { count: result.count, groupName: result.groupName });
    send(res, 200, { ok: true, ...result });
  });

  /** 单个用户的使用记录、按模型消耗明细与积分流水（支持日期范围） */
  a.get('/users/:id/usage-detail', async (req, res) => {
    const target = (await q('SELECT id, email, name, credits, plan FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!target) return err(res, 404, '未找到');
    const detail = await getUserUsageDetail(q, target, {
      from: typeof req.query.from === 'string' ? req.query.from : '',
      to: typeof req.query.to === 'string' ? req.query.to : '',
    });
    send(res, 200, { ok: true, ...detail });
  });

  a.get('/users/:id', async (req, res) => {
    const u = (await q('SELECT * FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!u) return err(res, 404, '未找到');
    const stats = (await q(
      `SELECT count(*) AS generations, sum(cost_credits) AS spent FROM generations WHERE user_id = $1`,
      [u.id]
    )).rows[0];
    const logs = (await q(
      `SELECT id,delta,balance,kind,ref_id,created_at FROM credit_logs WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 20`, [u.id]
    )).rows;
    send(res, 200, {
      user: {
        id: u.id, email: u.email, name: u.name, phone: u.phone, avatar: u.avatar,
        credits: u.credits, plan: u.plan, isAdmin: !!u.is_admin, adminRole: u.admin_role || (u.is_admin ? 'superadmin' : null), tokenVersion: u.token_version,
        orgId: u.org_id, orgRole: u.org_role, isManagedMember: !!u.is_managed_member,
        createdAt: u.created_at, lastLoginAt: u.last_login_at,
      },
      stats: { generations: Number(stats.generations || 0), creditsSpent: Number(stats.spent || 0) },
      creditLogs: logs,
    });
  });

  /** 调整余额：targetCredits（绝对值）或 delta（增量），二选一
   *
   * 这里**不再校验管理员密码**（2026-11-19 按需求去掉）。
   * 原因：改额度是日常运营动作，一条一条弹密码框太碎（批量改额度时更是要反复确认）。
   * 保留的兜底：
   *   · 必须已登录且具备 users.credits 权限（路由级 requireAdmin 已拦）
   *   · 每次改动都写 credit_logs + audit，谁在什么时候给谁加了多少全都有记录
   *   · 余额不能为负
   * 其它高危操作（改角色、设/取消管理员、重置密码、封禁）**仍然要密码**，见下面 PATCH。
   */
  a.post('/users/:id/credits', async (req, res) => {
    const target = (await q('SELECT * FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!target) return err(res, 404, '未找到');
    const hasTarget = req.body?.targetCredits !== undefined;
    const hasDelta = req.body?.delta !== undefined;
    if (hasTarget === hasDelta) return err(res, 400, 'targetCredits 与 delta 必须二选一');
    const value = Number(hasTarget ? req.body.targetCredits : req.body.delta);
    if (!Number.isFinite(value)) return err(res, 400, '金额不合法');
    const newBalance = hasTarget ? value : target.credits + value;
    if (newBalance < 0) return err(res, 402, '余额不能为负');
    const delta = newBalance - target.credits;
    await tx(async (c) => {
      await c.query('UPDATE users SET credits = $2, updated_at = $3 WHERE id = $1',
        [target.id, newBalance, new Date().toISOString()]);
      await c.query(
        `INSERT INTO credit_logs(id,user_id,delta,balance,kind,ref_id,meta)
         VALUES ($1,$2,$3,$4,'admin',$5,$6)`,
        [cuid(), target.id, delta, newBalance, req.user.id,
         JSON.stringify({ by: req.user.email, reason: req.body?.reason ?? null })]
      );
    });
    await audit(req.user.id, 'admin.user.credits', target.id, { delta, newBalance, reason: req.body?.reason ?? null });
    emitToUser(target.id, 'history-changed');
    send(res, 200, { ok: true, credits: newBalance, delta });
  });

  /** 设置用户视频每日/每月积分消费上限（null=默认，-1=不限，0=禁止生视频，>0=上限积分） */
  a.patch('/users/:id/video-quota', async (req, res) => {
    const target = (await q('SELECT * FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!target) return err(res, 404, '未找到');
    try {
      await setUserMediaQuota(q, {
        userId: target.id,
        kind: 'video',
        dailyLimit: req.body?.dailyLimit,
        monthlyLimit: req.body?.monthlyLimit,
        updatedBy: req.user.id,
      });
      const videoQuota = await getUserMediaQuota(q, target, 'video');
      await audit(req.user.id, 'admin.user.video_quota', target.id, {
        email: target.email,
        dailyLimit: videoQuota.rawDailyLimit,
        monthlyLimit: videoQuota.rawMonthlyLimit,
      });
      send(res, 200, { ok: true, videoQuota });
    } catch (e) {
      return err(res, 400, e instanceof Error ? e.message : '设置视频额度失败');
    }
  });

  /** 设置用户生图每日/每月积分消费上限（null=默认，-1=不限，0=禁止生图，>0=上限积分） */
  a.patch('/users/:id/image-quota', async (req, res) => {
    const target = (await q('SELECT * FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!target) return err(res, 404, '未找到');
    try {
      await setUserMediaQuota(q, {
        userId: target.id,
        kind: 'image',
        dailyLimit: req.body?.dailyLimit,
        monthlyLimit: req.body?.monthlyLimit,
        updatedBy: req.user.id,
      });
      const imageQuota = await getUserMediaQuota(q, target, 'image');
      await audit(req.user.id, 'admin.user.image_quota', target.id, {
        email: target.email,
        dailyLimit: imageQuota.rawDailyLimit,
        monthlyLimit: imageQuota.rawMonthlyLimit,
      });
      send(res, 200, { ok: true, imageQuota });
    } catch (e) {
      return err(res, 400, e instanceof Error ? e.message : '设置生图额度失败');
    }
  });

  /** 查询/设置全员默认视频 & 生图日/月额度（管理台一键调整，即时生效） */
  a.get('/quota-defaults', async (_req, res) => {
    try {
      const defaults = await getGlobalQuotaDefaults(q);
      send(res, 200, { ok: true, defaults });
    } catch (e) {
      err(res, 500, '读取全局默认额度失败');
    }
  });

  a.patch('/quota-defaults', async (req, res) => {
    try {
      const defaults = await setGlobalQuotaDefaults(q, {
        videoDaily: req.body?.videoDaily,
        videoMonthly: req.body?.videoMonthly,
        imageDaily: req.body?.imageDaily,
        imageMonthly: req.body?.imageMonthly,
        updatedBy: req.user.id,
      });
      await audit(req.user.id, 'admin.quota_defaults.update', 'global', defaults);
      send(res, 200, { ok: true, defaults });
    } catch (e) {
      return err(res, 400, e instanceof Error ? e.message : '更新全局默认额度失败');
    }
  });

  /** 改状态 / 角色 / 重置密码：ban、unban、setAdmin、setPlan、resetPassword */
  a.patch('/users/:id', async (req, res) => {
    const target = (await q('SELECT * FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!target) return err(res, 404, '未找到');
    const b = req.body || {};
    if ((b.isAdmin !== undefined || b.adminRole !== undefined || b.password !== undefined || b.action === 'ban')
        && !(await sensitiveActionAllowed(req))) return err(res, 401, '请输入当前管理员密码以执行高危操作');
    const sets = []; const params = [target.id];
    const push = (col, val) => { params.push(val); sets.push(`${col} = $${params.length}`); };

    if (b.isAdmin !== undefined) {
      push('is_admin', b.isAdmin ? 1 : 0);
      if (!b.isAdmin) push('admin_role', null);
      else if (!target.is_admin && b.adminRole === undefined) push('admin_role', 'content');
    }
    if (b.adminRole !== undefined) {
      const role = String(b.adminRole);
      if (!['superadmin', 'content', 'support', 'finance', 'auditor'].includes(role)) return err(res, 400, '管理员角色不合法');
      push('admin_role', role);
    }
    if (b.plan !== undefined) {
      if (!['free', 'pro', 'enterprise', 'disabled'].includes(String(b.plan))) return err(res, 400, '套餐不合法');
      push('plan', String(b.plan));
    }
    if (b.referralEnabled !== undefined) push('referral_enabled', b.referralEnabled ? 1 : 0);
    if (b.email !== undefined) push('email', String(b.email).toLowerCase());
    if (b.name !== undefined) push('name', String(b.name));
    if (b.password !== undefined) {
      if (String(b.password).length < 8) return err(res, 400, '密码格式不正确');
      const bcrypt = (await import('bcryptjs')).default;
      push('password_hash', await bcrypt.hash(String(b.password), 10));
      params.push(1); sets.push(`token_version = token_version + $${params.length}`);   // 强制下线
    }
    if (b.action === 'ban') { push('plan', 'disabled'); params.push(1); sets.push(`token_version = token_version + $${params.length}`); }
    if (b.action === 'unban') push('plan', 'free');
    if (!sets.length) return err(res, 400, '没有可更新的字段');

    await q(`UPDATE users SET ${sets.join(', ')}, updated_at = $${params.length + 1} WHERE id = $1`,
      [...params, new Date().toISOString()]);
    await audit(req.user.id, 'admin.user.update', target.id, { fields: Object.keys(b), action: b.action ?? null });
    if (b.password || b.action === 'ban') emitToUser(target.id, 'history-changed');
    const after = (await q('SELECT * FROM users WHERE id = $1', [target.id])).rows[0];
    send(res, 200, {
      user: {
        id: after.id, email: after.email, name: after.name, credits: after.credits,
        plan: after.plan, isAdmin: !!after.is_admin, tokenVersion: after.token_version,
      },
    });
  });

  a.delete('/users/:id', async (req, res) => {
    const target = (await q('SELECT * FROM users WHERE id = $1', [req.params.id])).rows[0];
    if (!target) return err(res, 404, '未找到');
    await q('UPDATE users SET plan = $2, email = $3, token_version = token_version + 1 WHERE id = $1',
      [target.id, 'disabled', `deleted+${target.id}@invalid`]);
    await audit(req.user.id, 'admin.user.delete', target.id, { email: target.email });
    send(res, 200, { ok: true });
  });

  // ================================================================ 统计
  a.get('/stats', async (req, res) => {
    const g = (await q(
      `SELECT count(*) AS total,
              SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) AS done,
              SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed,
              SUM(CASE WHEN status='processing' THEN 1 ELSE 0 END) AS processing,
              SUM(cost_credits) AS spent
       FROM generations`
    )).rows[0];
    const users = (await q('SELECT count(*) AS n FROM users')).rows[0].n;
    const credits = (await q('SELECT SUM(credits) AS s FROM users')).rows[0].s;
    const byModel = (await q(
      `SELECT model, count(*) AS n, SUM(cost_credits) AS spent FROM generations
       GROUP BY model ORDER BY n DESC LIMIT 20`
    )).rows;
    const byDay = (await q(
      `SELECT substr(CAST(created_at AS TEXT),1,10) AS day, count(*) AS n, SUM(cost_credits) AS spent
       FROM generations WHERE created_at > $1 GROUP BY 1 ORDER BY 1`,
      [new Date(Date.now() - 30 * 86400000).toISOString()]
    )).rows;
    const statuses = { done: Number(g.done || 0), failed: Number(g.failed || 0), processing: Number(g.processing || 0) };
    send(res, 200, {
      users: Number(users),
      creditsOutstanding: Number(credits || 0),
      generations: {
        total: Number(g.total || 0),
        ...statuses,
        creditsSpent: Number(g.spent || 0),
        successRate: g.total ? Math.round((Number(g.done || 0) / Number(g.total)) * 100) : 0,
      },
      statuses,
      byModel: byModel.map((x) => ({ model: x.model, count: Number(x.n), creditsSpent: Number(x.spent || 0) })),
      byDay: byDay.map((x) => ({ day: x.day, count: Number(x.n), creditsSpent: Number(x.spent || 0) })),
    });
  });

  a.get('/daily-report', async (req, res) => {
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const days = (await q(
      `SELECT substr(CAST(created_at AS TEXT),1,10) AS day, count(*) AS count, SUM(cost_credits) AS credits
       FROM generations WHERE created_at > $1 GROUP BY 1 ORDER BY 1`, [since]
    )).rows;
    const newUsers = (await q(
      `SELECT substr(CAST(created_at AS TEXT),1,10) AS day, count(*) AS n FROM users WHERE created_at > $1 GROUP BY 1 ORDER BY 1`,
      [since]
    )).rows;
    const redeems = (await q(
      `SELECT substr(CAST(created_at AS TEXT),1,10) AS day, count(*) AS n, SUM(amount) AS amount
       FROM redemptions WHERE created_at > $1 GROUP BY 1 ORDER BY 1`, [since]
    )).rows;
    const merge = (rows, key, mapper) => rows.map((r) => ({ day: r.day, ...mapper(r) }));
    const map = new Map();
    const put = (day, obj) => map.set(day, { ...(map.get(day) || { day }), ...obj });
    merge(days, 'g', (r) => ({ generations: Number(r.count), creditsSpent: Number(r.credits || 0) })).forEach((x) => put(x.day, x));
    merge(newUsers, 'u', (r) => ({ newUsers: Number(r.n) })).forEach((x) => put(x.day, x));
    merge(redeems, 'r', (r) => ({ redemptions: Number(r.n), redeemedAmount: Number(r.amount || 0) })).forEach((x) => put(x.day, x));
    send(res, 200, { days: [...map.values()].sort((x, y) => (x.day < y.day ? -1 : 1)) });
  });

  // ================================================================ 系统
  a.get('/system', async (req, res) => {
    const counts = {};
    for (const t of ['users', 'organizations', 'generations', 'api_keys', 'notifications', 'conversations', 'messages', 'audit_logs', 'team_invites', 'sites', 'providers', 'feedbacks']) {
      try { counts[t] = Number((await q(`SELECT count(*) AS n FROM ${t}`)).rows[0].n); }
      catch { counts[t] = null; }
    }
    send(res, 200, {
      runtime: {
        version: '0.2.0-clone',
        node: process.version,
        uptimeSec: Math.round(process.uptime()),
        memoryMB: Math.round(process.memoryUsage().rss / 1048576),
        driver: process.env.DB_DRIVER || 'sqlite',
        sqlitePath: process.env.DB_DRIVER === 'pg' ? null : (process.env.SQLITE_PATH || 'apps/var/wangpai.db'),
        env: process.env.NODE_ENV || 'development',
        captchaRequired: process.env.SKIP_CAPTCHA !== '1',
        strictLogout: process.env.STRICT_LOGOUT === '1',
        rateLimits: { submit: 100, query: 120, upload: 100, redeemPerMinute: 1, exportCooldownSec: 11 },
      },
      counts,
      queue: await pipelineStats(),
      redis: sharedRateLimitStatus(),
      now: new Date().toISOString(),
    });
  });

  a.get('/audit', async (req, res) => {
    const { page, limit, offset } = pageOf(req);
    const conds = []; const params = [];
    if (req.query.action) { params.push(`${String(req.query.action)}%`); conds.push(`al.action LIKE $${params.length}`); }
    if (req.query.actorId) { params.push(String(req.query.actorId)); conds.push(`al.actor_id = $${params.length}`); }
    if (req.query.q) { params.push(`%${String(req.query.q).toLowerCase()}%`); conds.push(`(lower(al.target) LIKE $${params.length} OR lower(al.detail) LIKE $${params.length})`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = (await q(
      `SELECT al.*, u.email AS actor_email FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id ${where}
       ORDER BY al.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    )).rows;
    const total = (await q(`SELECT count(*) AS n FROM audit_logs al ${where}`, params)).rows[0].n;
    send(res, 200, {
      logs: rows.map((x) => ({
        id: x.id, action: x.action, target: x.target,
        detail: typeof x.detail === 'string' ? JSON.parse(x.detail) : (x.detail ?? null),
        actor: x.actor_id ? { id: x.actor_id, email: x.actor_email } : null,
        createdAt: x.created_at,
      })),
      total: Number(total), page, limit,
    });
  });

  // ================================================================ 兑换码
  a.get('/codes', async (req, res) => {
    const { page, limit, offset } = pageOf(req);
    const conds = []; const params = [];
    if (req.query.q) { params.push(`%${String(req.query.q).toUpperCase()}%`); conds.push(`code LIKE $${params.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = (await q(
      `SELECT * FROM redeem_codes ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    )).rows;
    const total = (await q(`SELECT count(*) AS n FROM redeem_codes ${where}`, params)).rows[0].n;
    send(res, 200, {
      codes: rows.map((c) => ({
        code: c.code, amount: c.amount, maxUses: c.max_uses, usedCount: c.used_count,
        expiresAt: c.expires_at, createdAt: c.created_at,
        used: c.used_count >= c.max_uses,
      })),
      total: Number(total), page, limit,
    });
  });

  a.post('/codes', async (req, res) => {
    const amount = Number(req.body?.amount);
    const count = Math.min(Math.max(Number(req.body?.count || 1), 1), 500);
    const maxUses = Math.max(Number(req.body?.maxUses || 1), 1);
    const days = req.body?.expiresInDays ? Math.max(Number(req.body.expiresInDays), 1) : null;
    const prefix = String(req.body?.prefix || 'WPAN').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'WPAN';
    if (!Number.isFinite(amount) || amount <= 0) return err(res, 400, '金额不合法');
    const expiresAt = days ? new Date(Date.now() + days * 86400000).toISOString() : null;
    const created = [];
    for (let i = 0; i < count; i++) {
      const code = `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      await q(
        `INSERT OR IGNORE INTO redeem_codes(code, amount, max_uses, used_count, expires_at)
         VALUES ($1,$2,$3,0,$4)`, [code, amount, maxUses, expiresAt]
      );
      created.push({ code, amount, maxUses, expiresAt });
    }
    await audit(req.user.id, 'admin.codes.create', null, { amount, count, maxUses, prefix });
    send(res, 201, { created });
  });

  a.delete('/codes/:code', async (req, res) => {
    const { rowCount } = await q('DELETE FROM redeem_codes WHERE code = $1', [String(req.params.code).toUpperCase()]);
    if (!rowCount) return err(res, 404, '未找到');
    await audit(req.user.id, 'admin.codes.delete', req.params.code, {});
    send(res, 200, { ok: true });
  });

  // ================================================================ 组织
  a.get('/orgs', async (req, res) => {
    const { page, limit, offset } = pageOf(req);
    const rows = (await q(
      `SELECT o.*, u.email AS owner_email,
              (SELECT count(*) FROM team_members tm WHERE tm.org_id = o.id) AS member_count
       FROM organizations o LEFT JOIN users u ON u.id = o.owner_id
       ORDER BY o.created_at DESC LIMIT $1 OFFSET $2`, [limit, offset]
    )).rows;
    const total = (await q('SELECT count(*) AS n FROM organizations')).rows[0].n;
    send(res, 200, {
      orgs: rows.map((o) => ({
        id: o.id, name: o.name, credits: o.credits, status: o.status, createdAt: o.created_at,
        owner: { id: o.owner_id, email: o.owner_email },
        memberCount: Number(o.member_count || 0),
      })),
      total: Number(total), page, limit,
    });
  });

  a.patch('/orgs/:id', async (req, res) => {
    const org = (await q('SELECT * FROM organizations WHERE id = $1', [req.params.id])).rows[0];
    if (!org) return err(res, 404, '未找到');
    const b = req.body || {}; const sets = []; const params = [org.id];
    const push = (c, v) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (b.name !== undefined) push('name', String(b.name));
    if (b.credits !== undefined) {
      const v = Number(b.credits);
      if (!Number.isFinite(v) || v < 0) return err(res, 402, '额度不合法');
      push('credits', v);
    }
    if (b.status !== undefined) {
      if (!['active', 'suspended'].includes(String(b.status))) return err(res, 400, '状态不合法');
      push('status', String(b.status));
    }
    if (!sets.length) return err(res, 400, '没有可更新的字段');
    await q(`UPDATE organizations SET ${sets.join(', ')} WHERE id = $1`, params);
    await audit(req.user.id, 'admin.org.update', org.id, { fields: Object.keys(b) });
    const after = (await q('SELECT * FROM organizations WHERE id = $1', [org.id])).rows[0];
    send(res, 200, { org: { id: after.id, name: after.name, credits: after.credits, status: after.status } });
  });

  // ================================================================ 上游渠道（脱敏）
  a.get('/providers', async (req, res) => {
    const rows = (await q('SELECT * FROM providers ORDER BY created_at')).rows;
    // models 列历史数据可能是空串 / 非 JSON / 已是数组：任何一条解析失败都不能拖垮整个列表
    const parseModels = (value) => {
      if (Array.isArray(value)) return value;
      if (!value) return [];
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        // 兼容历史脏数据：形如 [a,b,c] 但没有引号，按逗号拆开还原
        const inner = String(value).trim().replace(/^\[/, '').replace(/\]$/, '');
        return inner
          .split(',')
          .map((item) => item.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }
    };
    send(res, 200, {
      providers: rows.map((p) => ({
        id: p.id, name: p.name, style: p.style, baseUrl: p.base_url,
        status: p.status, models: parseModels(p.models),
        // ⚠️ 只回显"是否配置了密钥"，永不返回密钥本身
        hasCredential: !!p.credential_ref,
        createdAt: p.created_at,
      })),
    });
  });

  a.post('/providers', async (req, res) => {
    const { name, style, baseUrl, credentialRef, models } = req.body || {};
    if (!name || !baseUrl) return err(res, 400, '缺少参数');
    const id = cuid();
    await q(
      `INSERT INTO providers(id,name,style,base_url,credential_ref,models,status)
       VALUES ($1,$2,$3,$4,$5,$6,'active')`,
      [id, String(name), String(style || 'other'), String(baseUrl),
       credentialRef ? String(credentialRef) : null,
       Array.isArray(models) ? JSON.stringify(models) : null]
    );
    await audit(req.user.id, 'admin.provider.create', id, { name, style });
    send(res, 201, { provider: { id, name, style, baseUrl, hasCredential: !!credentialRef } });
  });

  a.post('/providers/:id/test', async (req, res) => {
    const p = (await q('SELECT * FROM providers WHERE id = $1', [req.params.id])).rows[0];
    if (!p) return err(res, 404, '未找到');
    const credential = p.credential_ref ? process.env[p.credential_ref] : '';
    let reachable = false;
    let httpStatus = 0;
    let modelCount = null;
    let sampleModels = [];
    let modelDetails = [];
    let note = '';
    try {
      const base = new URL(p.base_url);
      if (base.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(base.hostname)) {
        return err(res, 400, '供应商地址必须使用 HTTPS');
      }
      if (p.credential_ref && !credential) {
        note = `未配置密钥环境变量 ${p.credential_ref}`;
      } else {
        const response = await upstreamFetch(`${p.base_url.replace(/\/$/, '')}/models`, {
          headers: {
            accept: 'application/json',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/155.0.0.0 Safari/537.36',
            ...(credential ? { Authorization: `Bearer ${credential}` } : {}),
          },
          signal: AbortSignal.timeout(15_000),
        });
        httpStatus = response.status;
        const data = await response.json().catch(() => ({}));
        const models = Array.isArray(data) ? data : (data.models || data.data || []);
        reachable = response.ok && Array.isArray(models);
        modelCount = Array.isArray(models) ? models.length : null;
        sampleModels = Array.isArray(models) ? models.slice(0, 20).map((model) => model.id || model.name || String(model)) : [];
        modelDetails = Array.isArray(models) ? models.slice(0, 50).map((model) => ({
          id: model.id, name: model.name, outputTypes: model.outputTypes || [], inputs: model.inputs || [],
          priceCredits: model.priceCredits ?? null,
        })) : [];
        if (!response.ok) note = `供应商返回 HTTP ${response.status}`;
        else if (!Array.isArray(models)) note = '响应中没有模型数组';
      }
    } catch (e) { note = String(e.message || e); }
    const ok = reachable && (!p.credential_ref || Boolean(credential));
    await audit(req.user.id, 'admin.provider.test', p.id, { ok, httpStatus, modelCount, note });
    send(res, 200, {
      ok, reachable, hasCredential: Boolean(credential), httpStatus, modelCount, sampleModels,
      modelDetails,
      note,
      checkedAt: new Date().toISOString(),
    });
  });

  a.get('/model-catalog', async (req, res) => {
    const providerId = String(req.query.providerId || '');
    const p = (await q('SELECT * FROM providers WHERE id = $1', [providerId])).rows[0];
    if (!p) return err(res, 404, '未找到该渠道');
    const credential = p.credential_ref ? process.env[p.credential_ref] : '';
    if (p.credential_ref && !credential) {
      return send(res, 200, { provider: { id: p.id, name: p.name }, reachable: false, note: `未配置密钥环境变量 ${p.credential_ref}`, models: [] });
    }
    let models = [];
    let note = '';
    try {
      const response = await upstreamFetch(`${p.base_url.replace(/\/$/, '')}/models`, {
        headers: {
          accept: 'application/json',
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/155.0.0.0 Safari/537.36',
          ...(credential ? { Authorization: `Bearer ${credential}` } : {}),
        },
        signal: AbortSignal.timeout(20_000),
      });
      const data = await response.json().catch(() => ({}));
      const list = Array.isArray(data) ? data : (data.models || data.data || []);
      models = Array.isArray(list) ? list : [];
      if (!response.ok) note = `供应商返回 HTTP ${response.status}`;
    } catch (e) {
      note = String(e.message || e);
    }
    const pricing = (await q('SELECT * FROM model_pricing WHERE provider_id = $1', [p.id])).rows;
    const byUpstream = new Map(pricing.map((row) => [row.upstream_model, row]));
    send(res, 200, {
      provider: { id: p.id, name: p.name },
      reachable: Boolean(models.length),
      note,
      models: models.map((m) => {
        const id = String(m.id || m.name || '');
        const row = byUpstream.get(id) || null;
        return {
          upstreamModel: id,
          name: m.name || id,
          outputTypes: m.outputTypes || [],
          upstreamPriceCredits: m.priceCredits ?? null,
          pricing: row ? { id: row.id, alias: row.alias, unit: row.unit, costPrice: row.cost_price, sellPrice: row.sell_price, status: row.status } : null,
        };
      }),
    });
  });

  a.post('/model-catalog/publish', async (req, res) => {
    const { providerId, upstreamModel, alias, costPrice, sellPrice, unit } = req.body || {};
    if (!providerId || !upstreamModel || !alias) return err(res, 400, 'providerId / upstreamModel / alias 必填');
    const p = (await q('SELECT id FROM providers WHERE id = $1', [providerId])).rows[0];
    if (!p) return err(res, 404, '未找到该渠道');
    const exists = (await q('SELECT id FROM model_pricing WHERE alias = $1', [String(alias)])).rows[0];
    if (exists) return err(res, 409, `别名 ${alias} 已被占用`);
    const allowedUnits = ['1k_tokens', 'image', 'second'];
    const unitValue = allowedUnits.includes(String(unit)) ? String(unit) : 'image';
    const id = `mp_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    await q(
      `INSERT INTO model_pricing(id, alias, provider_id, upstream_model, unit, cost_price, sell_price, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'active',$8,$8)`,
      [id, String(alias), providerId, String(upstreamModel), unitValue,
        Number(costPrice ?? 0), Number(sellPrice ?? 0), now],
    );
    await audit(req.user.id, 'admin.model_pricing.publish', id, { providerId, upstreamModel, alias });
    send(res, 201, { pricing: { id, alias, providerId, upstreamModel, unit: unitValue, costPrice: Number(costPrice ?? 0), sellPrice: Number(sellPrice ?? 0), status: 'active' } });
  });

  a.patch('/providers/:id', async (req, res) => {
    const p = (await q('SELECT * FROM providers WHERE id = $1', [req.params.id])).rows[0];
    if (!p) return err(res, 404, '未找到');
    const b = req.body || {}; const sets = []; const params = [p.id];
    const push = (c, v) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (b.status !== undefined) {
      if (!['active', 'disabled'].includes(String(b.status))) return err(res, 400, '状态不合法');
      push('status', String(b.status));
    }
    if (b.baseUrl !== undefined) push('base_url', String(b.baseUrl));
    if (b.credentialRef !== undefined) push('credential_ref', b.credentialRef ? String(b.credentialRef) : null);
    if (!sets.length) return err(res, 400, '没有可更新的字段');
    await q(`UPDATE providers SET ${sets.join(', ')} WHERE id = $1`, params);
    await audit(req.user.id, 'admin.provider.update', p.id, { fields: Object.keys(b) });
    send(res, 200, { ok: true });
  });

  // ================================================================ 多站点
  a.get('/sites', async (req, res) => {
    const rows = (await q('SELECT * FROM sites ORDER BY created_at')).rows;
    const sites = [];
    for (const s of rows) {
      const n = (await q('SELECT count(*) AS n FROM users WHERE site_id = $1', [s.id])).rows[0].n;
      sites.push({
        id: s.id, slug: s.slug, name: s.name, domain: s.domain, status: s.status,
        createdAt: s.created_at, users: Number(n || 0),
      });
    }
    send(res, 200, { sites });
  });

  a.post('/sites', async (req, res) => {
    const { slug, name, domain } = req.body || {};
    if (!slug || !name) return err(res, 400, '缺少参数');
    const exists = await q('SELECT 1 FROM sites WHERE slug = $1', [String(slug)]);
    if (exists.rowCount) return err(res, 400, 'slug 已存在');
    const id = cuid();
    await q(`INSERT INTO sites(id,slug,name,domain,status) VALUES ($1,$2,$3,$4,'active')`,
      [id, String(slug), String(name), domain ? String(domain) : null]);
    await audit(req.user.id, 'admin.site.create', id, { slug });
    send(res, 201, { site: { id, slug, name, domain: domain ?? null, status: 'active' } });
  });

  a.patch('/sites/:id', async (req, res) => {
    const s = (await q('SELECT * FROM sites WHERE id = $1', [req.params.id])).rows[0];
    if (!s) return err(res, 404, '未找到');
    const b = req.body || {}; const sets = []; const params = [s.id];
    const push = (c, v) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (b.name !== undefined) push('name', String(b.name));
    if (b.domain !== undefined) push('domain', b.domain ? String(b.domain) : null);
    if (b.status !== undefined) {
      if (!['active', 'disabled'].includes(String(b.status))) return err(res, 400, '状态不合法');
      push('status', String(b.status));
    }
    if (!sets.length) return err(res, 400, '没有可更新的字段');
    await q(`UPDATE sites SET ${sets.join(', ')} WHERE id = $1`, params);
    await audit(req.user.id, 'admin.site.update', s.id, { fields: Object.keys(b) });
    send(res, 200, { ok: true });
  });

  // ================================================================ 客服
  a.get('/support', async (req, res) => {
    const { page, limit, offset } = pageOf(req);
    const conds = []; const params = [];
    if (req.query.status) { params.push(String(req.query.status)); conds.push(`c.status = $${params.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = (await q(
      `SELECT c.*, u.email, u.name AS user_name,
              (SELECT count(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
       FROM conversations c JOIN users u ON u.id = c.user_id ${where}
       ORDER BY COALESCE(c.last_message_at, c.created_at) DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    )).rows;
    const total = (await q(`SELECT count(*) AS n FROM conversations c ${where}`, params)).rows[0].n;
    send(res, 200, {
      conversations: rows.map((c) => ({
        id: c.id, status: c.status, userUnreadCount: c.user_unread_count,
        lastMessageAt: c.last_message_at, closedAt: c.closed_at, createdAt: c.created_at,
        messageCount: Number(c.message_count || 0),
        user: { id: c.user_id, email: c.email, name: c.user_name },
      })),
      total: Number(total), page, limit,
    });
  });

  a.get('/support/:id', async (req, res) => {
    const c = (await q('SELECT * FROM conversations WHERE id = $1', [req.params.id])).rows[0];
    if (!c) return err(res, 404, '未找到');
    const u = (await q('SELECT id,email,name FROM users WHERE id = $1', [c.user_id])).rows[0];
    const msgs = (await q(
      `SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at LIMIT 500`, [c.id]
    )).rows;
    send(res, 200, {
      conversation: {
        id: c.id, status: c.status, userUnreadCount: c.user_unread_count,
        lastMessageAt: c.last_message_at, closedAt: c.closed_at, createdAt: c.created_at,
        user: u ? { id: u.id, email: u.email, name: u.name } : null,
      },
      messages: msgs.map((m) => ({
        id: m.id, senderType: m.sender_type, senderId: m.sender_id, body: m.body, createdAt: m.created_at,
      })),
    });
  });

  a.post('/support/:id/reply', async (req, res) => {
    const c = (await q('SELECT * FROM conversations WHERE id = $1', [req.params.id])).rows[0];
    if (!c) return err(res, 404, '未找到');
    const body = req.body?.message;
    if (typeof body !== 'string' || !body.trim()) return err(res, 400, '消息必须是文本');
    const id = cuid();
    const at = new Date().toISOString();
    await q(
      `INSERT INTO messages(id,conversation_id,sender_type,sender_id,body,created_at)
       VALUES ($1,$2,'admin',$3,$4,$5)`, [id, c.id, req.user.id, body.trim(), at]
    );
    await q(
      `UPDATE conversations SET last_message_at = $2, user_unread_count = user_unread_count + 1,
              updated_at = $2 WHERE id = $1`, [c.id, at]
    );
    emitToUser(c.user_id, 'history-changed');
    await audit(req.user.id, 'admin.support.reply', c.id, {});
    send(res, 201, { message: { id, senderType: 'admin', body: body.trim(), createdAt: at } });
  });

  a.post('/support/:id/close', async (req, res) => {
    const c = (await q('SELECT * FROM conversations WHERE id = $1', [req.params.id])).rows[0];
    if (!c) return err(res, 404, '未找到');
    await q(`UPDATE conversations SET status = 'closed', closed_at = $2, updated_at = $2 WHERE id = $1`,
      [c.id, new Date().toISOString()]);
    await audit(req.user.id, 'admin.support.close', c.id, {});
    send(res, 200, { ok: true });
  });

  // ================================================================ 意见反馈
  a.get('/feedback', async (req, res) => {
    const { page, limit, offset } = pageOf(req);
    const conds = []; const params = [];
    if (req.query.status) { params.push(String(req.query.status)); conds.push(`f.status = $${params.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = (await q(
      `SELECT f.*, u.email, u.name AS user_name FROM feedbacks f
       LEFT JOIN users u ON u.id = f.user_id ${where}
       ORDER BY f.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    )).rows;
    const total = (await q(`SELECT count(*) AS n FROM feedbacks f ${where}`, params)).rows[0].n;
    send(res, 200, {
      feedbacks: rows.map((f) => ({
        id: f.id, subject: f.subject, body: f.body, status: f.status,
        contact: f.contact, attachments: f.attachments ? JSON.parse(f.attachments) : [],
        user: f.user_id ? { id: f.user_id, email: f.email, name: f.user_name } : null,
        createdAt: f.created_at, updatedAt: f.updated_at,
      })),
      total: Number(total), page, limit,
    });
  });

  a.patch('/feedback/:id', async (req, res) => {
    const f = (await q('SELECT * FROM feedbacks WHERE id = $1', [req.params.id])).rows[0];
    if (!f) return err(res, 404, '未找到');
    const status = String(req.body?.status || '');
    if (!['open', 'in_progress', 'resolved', 'closed'].includes(status)) return err(res, 400, '状态不合法');
    await q('UPDATE feedbacks SET status = $2, updated_at = $3 WHERE id = $1',
      [f.id, status, new Date().toISOString()]);
    await audit(req.user.id, 'admin.feedback.update', f.id, { status });
    send(res, 200, { ok: true, status });
  });

  // ================================================================ API Key
  a.get('/api-keys', async (req, res) => {
    const { page, limit, offset } = pageOf(req);
    const rows = (await q(
      `SELECT k.*, u.email,
              (SELECT d.calls FROM api_usage_daily d WHERE d.key_id = k.id AND d.day = CURRENT_DATE) AS calls_today
       FROM api_keys k LEFT JOIN users u ON u.id = k.user_id
       ORDER BY k.created_at DESC LIMIT $1 OFFSET $2`, [limit, offset]
    )).rows;
    const total = (await q('SELECT count(*) AS n FROM api_keys')).rows[0].n;
    send(res, 200, {
      keys: rows.map((k) => ({
        id: k.id, name: k.name, prefix: k.prefix + '…',      // 只回显前缀，永不回显完整 key
        scopes: JSON.parse(k.scopes || '[]'),
        dailyCap: k.daily_cap, callsToday: Number(k.calls_today || 0), revokedAt: k.revoked_at, createdAt: k.created_at,
        owner: { id: k.user_id, email: k.email },
      })),
      total: Number(total), page, limit,
    });
  });

  a.post('/api-keys', async (req, res) => {
    const { userId, name, scopes, dailyCap } = req.body || {};
    const user = (await q('SELECT id FROM users WHERE id = $1', [userId])).rows[0];
    if (!user) return err(res, 404, '未找到');
    const secret = crypto.randomBytes(32).toString('base64url').slice(0, 43);
    const key = `wp_live_${secret}`;
    const hash = crypto.createHash('sha256').update(key).digest('hex');
    const id = cuid();
    const scopeList = Array.isArray(scopes) && scopes.length
      ? scopes : ['models', 'generations', 'uploads', 'account', 'usage'];
    await q(
      `INSERT INTO api_keys(id,user_id,name,key_hash,prefix,scopes,daily_cap,site_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, user.id, name ? String(name) : null, hash, key.slice(0, 12),
       JSON.stringify(scopeList), dailyCap ? Number(dailyCap) : null, user.site_id ?? null]
    );
    await audit(req.user.id, 'admin.apikey.create', id, { userId: user.id, scopes: scopeList });
    // 明文 key 只在这一刻返回一次
    send(res, 201, { key: { id, name: name ?? null, scopes: scopeList, dailyCap: dailyCap ?? null, secret: key } });
  });

  a.patch('/api-keys/:id', async (req, res) => {
    const k = (await q('SELECT * FROM api_keys WHERE id = $1', [req.params.id])).rows[0];
    if (!k) return err(res, 404, '未找到');
    const b = req.body || {}; const sets = []; const params = [k.id];
    const push = (c, v) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (Array.isArray(b.scopes)) {
      const allowed = ['models', 'generations', 'uploads', 'account', 'usage', 'credits'];
      const bad = b.scopes.filter((s) => !allowed.includes(s));
      if (bad.length) return err(res, 400, `未知 scope: ${bad.join(',')}`);
      push('scopes', JSON.stringify(b.scopes));
    }
    if (b.dailyCap !== undefined) push('daily_cap', b.dailyCap === null ? null : Number(b.dailyCap));
    if (b.name !== undefined) push('name', String(b.name));
    if (!sets.length) return err(res, 400, '没有可更新的字段');
    await q(`UPDATE api_keys SET ${sets.join(', ')} WHERE id = $1`, params);
    await audit(req.user.id, 'admin.apikey.update', k.id, { fields: Object.keys(b) });
    const after = (await q('SELECT * FROM api_keys WHERE id = $1', [k.id])).rows[0];
    send(res, 200, {
      key: { id: after.id, scopes: JSON.parse(after.scopes || '[]'), dailyCap: after.daily_cap, revokedAt: after.revoked_at },
    });
  });

  a.post('/api-keys/:id/revoke', async (req, res) => {
    const k = (await q('SELECT * FROM api_keys WHERE id = $1', [req.params.id])).rows[0];
    if (!k) return err(res, 404, '未找到');
    const at = new Date().toISOString();
    await q('UPDATE api_keys SET revoked_at = $2 WHERE id = $1', [k.id, at]);
    await audit(req.user.id, 'admin.apikey.revoke', k.id, {});
    send(res, 200, { ok: true, revokedAt: at });
  });

  // 彻底删除：只允许删已撤销的密钥，避免误删仍在使用的 Key
  a.delete('/api-keys/:id', async (req, res) => {
    const k = (await q('SELECT * FROM api_keys WHERE id = $1', [req.params.id])).rows[0];
    if (!k) return err(res, 404, '未找到');
    if (!k.revoked_at) return err(res, 409, '这把密钥还没撤销，请先撤销再删除');
    await q('DELETE FROM api_keys WHERE id = $1', [k.id]);
    await audit(req.user.id, 'admin.apikey.delete', k.id, { prefix: k.prefix, userId: k.user_id });
    send(res, 200, { ok: true });
  });

  // 批量清理：把所有已撤销的密钥记录一次删干净
  a.post('/api-keys/purge-revoked', async (req, res) => {
    const list = (await q('SELECT id FROM api_keys WHERE revoked_at IS NOT NULL')).rows;
    if (!list.length) return send(res, 200, { ok: true, deleted: 0 });
    await q('DELETE FROM api_keys WHERE revoked_at IS NOT NULL');
    await audit(req.user.id, 'admin.apikey.purge_revoked', null, { deleted: list.length });
    send(res, 200, { ok: true, deleted: list.length });
  });

  // ---------------------------------------------------------------- 自有 API 模型别名定价
  a.get('/model-pricing', async (req, res) => {
    const rows = (await q(
      `SELECT mp.*, p.name AS provider_name
         FROM model_pricing mp LEFT JOIN providers p ON p.id = mp.provider_id
        ORDER BY mp.alias`
    )).rows;
    const pricing = rows.map((r) => {
      const cost = Number(r.cost_price || 0);
      const sell = Number(r.sell_price || 0);
      return {
        id: r.id,
        alias: r.alias,
        providerId: r.provider_id,
        providerName: r.provider_name ?? null,
        upstreamModel: r.upstream_model,
        unit: r.unit,
        costPrice: cost,
        sellPrice: sell,
        margin: sell > 0 ? Math.round(((sell - cost) / sell) * 1000) / 10 : null,
        status: r.status,
        updatedAt: r.updated_at,
      };
    });
    send(res, 200, { pricing });
  });

  a.patch('/model-pricing/:id', async (req, res) => {
    const row = (await q('SELECT * FROM model_pricing WHERE id = $1', [req.params.id])).rows[0];
    if (!row) return err(res, 404, '未找到');
    const sets = [];
    const args = [];
    const push = (col, val) => { args.push(val); sets.push(`${col} = $${args.length}`); };
    const b = req.body || {};
    if (b.costPrice !== undefined) {
      const v = Number(b.costPrice);
      if (!Number.isFinite(v) || v < 0) return err(res, 400, '成本价不合法');
      push('cost_price', v);
    }
    if (b.sellPrice !== undefined) {
      const v = Number(b.sellPrice);
      if (!Number.isFinite(v) || v < 0) return err(res, 400, '售价不合法');
      push('sell_price', v);
    }
    if (b.status !== undefined) {
      if (!['active', 'disabled'].includes(b.status)) return err(res, 400, '状态不合法');
      push('status', b.status);
    }
    if (!sets.length) return err(res, 400, '没有要改的字段');
    push('updated_at', new Date().toISOString());
    args.push(row.id);
    await q(`UPDATE model_pricing SET ${sets.join(', ')} WHERE id = $${args.length}`, args);
    await audit(req.user.id, 'admin.model_pricing.update', row.id, { alias: row.alias, ...b });
    send(res, 200, { ok: true });
  });

  // ---------------------------------------------------------------- 成本毛利（网页端按模型）
  const modelNames = () => {
    try {
      const raw = fs.readFileSync(path.join(process.cwd(), 'data', 'models.json'), 'utf8');
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : parsed.models ?? [];
      return new Map(arr.map((m) => [
        String(m.id),
        String(m.name || m.id).replace(/\s*[（(]\s*[a-z0-9][a-z0-9._-]{1,40}\s*[)）]\s*$/i, ''),
      ]));
    } catch {
      return new Map();
    }
  };

  a.get('/margin', async (req, res) => {
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
    const since = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
    await seedModelCost();
    const costs = await listCosts();
    const names = modelNames();
    const { rows } = await q(
      /* 原来写 `substr(created_at, 1, 10)` —— 那是 SQLite 的写法（日期存成文本）。
         Postgres 里 created_at 是 TIMESTAMPTZ，substr() 只接受 text，
         直接抛「function substr(timestamp with time zone, integer, integer) does not exist」，
         于是 /api/admin/margin 一调就 500。
         `CAST(... AS DATE)` 在 SQLite 与 Postgres 上都合法，GROUP BY 结果等价。 */
      `SELECT model, type, CAST(created_at AS DATE) AS day,
              count(*) AS calls, sum(cost_credits) AS credits,
              sum(COALESCE(CAST(NULLIF(duration, '') AS REAL), 0)) AS secs
         FROM generations
        WHERE status = 'done' AND created_at >= $1
        GROUP BY model, type, CAST(created_at AS DATE)`,
      [since]
    );

    const byModel = new Map();
    const byDay = new Map();
    for (const r of rows) {
      const id = String(r.model || 'unknown');
      const type = String(r.type || 'image');
      const calls = Number(r.calls || 0);
      const credits = Number(r.credits || 0);
      const secs = Number(r.secs || 0);
      const unit = type === 'video' || type === 'audio' ? 'second' : 'image';
      const units = unit === 'second' ? secs : calls;
      const revenue = credits / 10;
      const cost = costs.get(id);
      const hasCost = cost && cost.costPrice !== null && cost.costPrice !== undefined;
      const costValue = hasCost ? units * cost.costPrice : null;

      const cur = byModel.get(id) ?? {
        id, name: names.get(id) ?? id, type, unit,
        calls: 0, units: 0, revenue: 0, cost: 0, known: true,
        costPrice: hasCost ? cost.costPrice : null,
        costUpdatedAt: cost?.updatedAt ?? null,
      };
      cur.calls += calls;
      cur.units += units;
      cur.revenue += revenue;
      if (hasCost) cur.cost += costValue; else cur.known = false;
      byModel.set(id, cur);

      /* CAST(... AS DATE) 在 Postgres 下回来的是 Date 对象，直接 String() 会得到
         "Wed Nov 18 2026 00:00:00 GMT+0800 (…)" 这种不可读字符串（还会因时区错位）。
         这里按本地时间取 YYYY-MM-DD；SQLite 下本来就是字符串，原样用。 */
      const rawDay = r.day;
      const day = rawDay instanceof Date
        ? `${rawDay.getFullYear()}-${String(rawDay.getMonth() + 1).padStart(2, '0')}-${String(rawDay.getDate()).padStart(2, '0')}`
        : String(rawDay || '');
      const d = byDay.get(day) ?? { day, calls: 0, revenue: 0, cost: 0 };
      d.calls += calls;
      d.revenue += revenue;
      if (hasCost) d.cost += costValue;
      byDay.set(day, d);
    }

    const models = [...byModel.values()].map((m) => {
      const margin = m.known ? m.revenue - m.cost : null;
      return {
        ...m,
        cost: m.known ? Number(m.cost.toFixed(2)) : null,
        revenue: Number(m.revenue.toFixed(2)),
        margin: margin === null ? null : Number(margin.toFixed(2)),
        rate: margin === null || m.revenue <= 0 ? null : Number((margin / m.revenue).toFixed(4)),
      };
    }).sort((a, b) => {
      if (a.margin === null && b.margin === null) return b.revenue - a.revenue;
      if (a.margin === null) return 1;
      if (b.margin === null) return -1;
      return a.margin - b.margin;
    });

    const daily = [...byDay.values()]
      .map((d) => ({
        day: d.day,
        calls: d.calls,
        revenue: Number(d.revenue.toFixed(2)),
        cost: Number(d.cost.toFixed(2)),
        margin: Number((d.revenue - d.cost).toFixed(2)),
      }))
      .sort((a, b) => a.day.localeCompare(b.day));

    const totals = models.reduce((acc, m) => {
      acc.revenue += m.revenue;
      acc.calls += m.calls;
      if (m.cost !== null) {
        acc.cost += m.cost;
        acc.revenueKnown += m.revenue;
      } else {
        acc.unknown += 1;
      }
      if (m.margin !== null && m.margin < 0) acc.lossCount += 1;
      return acc;
    }, { revenue: 0, cost: 0, revenueKnown: 0, calls: 0, unknown: 0, lossCount: 0 });
    const marginKnown = totals.revenueKnown - totals.cost;

    await q(
      `CREATE TABLE IF NOT EXISTS api_usage_model_daily(
         key_id TEXT NOT NULL, day TEXT NOT NULL, alias TEXT NOT NULL,
         calls BIGINT NOT NULL DEFAULT 0, prompt_tokens BIGINT NOT NULL DEFAULT 0,
         completion_tokens BIGINT NOT NULL DEFAULT 0, credits BIGINT NOT NULL DEFAULT 0,
         PRIMARY KEY(key_id, day, alias))`
    ).catch(() => {});

    const aliases = (await q(
      `SELECT p.id, p.alias, p.unit, p.cost_price, p.sell_price, p.status,
              COALESCE(u.calls, 0) AS calls,
              COALESCE(u.credits, 0) AS usage_credits,
              COALESCE(u.prompt_tokens, 0) + COALESCE(u.completion_tokens, 0) AS tokens
         FROM model_pricing p
         LEFT JOIN (
           SELECT alias, sum(calls) AS calls, sum(credits) AS credits,
                  sum(prompt_tokens) AS prompt_tokens, sum(completion_tokens) AS completion_tokens
             FROM api_usage_model_daily WHERE day >= $1 GROUP BY alias
         ) u ON u.alias = p.alias
        ORDER BY p.alias`,
      [since]
    )).rows.map((r) => {
      const costP = Number(r.cost_price || 0);
      const sellP = Number(r.sell_price || 0);
      const usageCredits = Number(r.usage_credits || 0);
      return {
        id: r.id,
        alias: r.alias,
        unit: r.unit,
        costPrice: costP,
        sellPrice: sellP,
        rate: sellP <= 0 ? null : Number(((sellP - costP) / sellP).toFixed(4)),
        status: r.status,
        calls: Number(r.calls || 0),
        usageTokens: Number(r.tokens || 0),
        revenue: Number((usageCredits / 10).toFixed(2)),
      };
    });

    send(res, 200, {
      days,
      since,
      totals: {
        ...totals,
        revenueAll: Number(totals.revenue.toFixed(2)),
        revenue: Number(totals.revenueKnown.toFixed(2)),
        unknownRevenue: Number((totals.revenue - totals.revenueKnown).toFixed(2)),
        cost: Number(totals.cost.toFixed(2)),
        margin: Number(marginKnown.toFixed(2)),
        rate: totals.revenueKnown > 0 ? Number((marginKnown / totals.revenueKnown).toFixed(4)) : null,
      },
      models,
      daily,
      aliases,
    });
  });

  a.patch('/model-cost/:modelId', async (req, res) => {
    const modelId = String(req.params.modelId || '').trim();
    if (!modelId) return err(res, 400, '缺少模型 id');
    const raw = req.body?.costPrice;
    const costPrice = raw === '' || raw === null || raw === undefined ? null : Number(raw);
    if (costPrice !== null && (!Number.isFinite(costPrice) || costPrice < 0)) {
      return err(res, 400, '成本必须是非负数字');
    }
    const unit = ['image', 'second', '1k_tokens'].includes(req.body?.unit) ? req.body.unit : 'image';
    await ensureModelCost();
    await setCost(modelId, { unit, costPrice, note: req.body?.note ?? null });
    await audit(req.user.id, 'admin.model_cost.update', modelId, { costPrice, unit });
    send(res, 200, { ok: true });
  });

  // ---------------------------------------------------------------- 自有 API 用量（按日 + 按 Key 汇总）
  a.get('/api-usage', async (req, res) => {
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 7));
    // Compute the window in JS so the same SQL runs on SQLite and Postgres.
    const since = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
    const daily = (await q(
      `SELECT d.day, sum(d.calls) AS calls, sum(d.prompt_tokens) AS prompt_tokens,
              sum(d.completion_tokens) AS completion_tokens, sum(d.credits) AS credits
         FROM api_usage_daily d WHERE d.day >= $1
        GROUP BY d.day ORDER BY d.day`, [since]
    )).rows.map((r) => ({
      day: r.day,
      calls: Number(r.calls || 0),
      promptTokens: Number(r.prompt_tokens || 0),
      completionTokens: Number(r.completion_tokens || 0),
      credits: Number(r.credits || 0),
    }));
    const perKey = (await q(
      `SELECT k.id, k.name, k.prefix, u.email,
              sum(d.calls) AS calls, sum(d.credits) AS credits,
              sum(d.prompt_tokens) AS prompt_tokens, sum(d.completion_tokens) AS completion_tokens,
              max(d.day) AS last_day
         FROM api_usage_daily d
         JOIN api_keys k ON k.id = d.key_id
         LEFT JOIN users u ON u.id = k.user_id
        WHERE d.day >= $1
        GROUP BY k.id, u.email ORDER BY credits DESC`, [since]
    )).rows.map((r) => ({
      id: r.id,
      name: r.name,
      prefix: `${r.prefix}…`,
      owner: r.email ?? null,
      calls: Number(r.calls || 0),
      credits: Number(r.credits || 0),
      promptTokens: Number(r.prompt_tokens || 0),
      completionTokens: Number(r.completion_tokens || 0),
      lastDay: r.last_day,
    }));
    const totals = daily.reduce((acc, d) => ({
      calls: acc.calls + d.calls,
      credits: acc.credits + d.credits,
      promptTokens: acc.promptTokens + d.promptTokens,
      completionTokens: acc.completionTokens + d.completionTokens,
    }), { calls: 0, credits: 0, promptTokens: 0, completionTokens: 0 });
    send(res, 200, { days, daily, perKey, totals });
  });

  // ---------------------------------------------------------------- 扫码充值：人工确认到账
  a.get('/payment-orders', async (req, res) => {
    const status = String(req.query.status || 'claimed');
    const { page, limit, offset } = pageOf(req);
    const where = status === 'all' ? '' : 'WHERE o.status = $1';
    const params = status === 'all' ? [] : [status];
    const rows = (await q(
      `SELECT o.*, u.email AS user_email, u.name AS user_name
         FROM payment_orders o LEFT JOIN users u ON u.id = o.user_id
         ${where}
        ORDER BY o.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    )).rows;
    const total = Number((await q(
      `SELECT count(*) AS n FROM payment_orders o ${where}`, params
    )).rows[0].n || 0);
    send(res, 200, {
      orders: rows.map((o) => ({
        id: o.id, userId: o.user_id, user: o.user_email || o.user_name || o.user_id,
        price: Number(o.price), coins: Number(o.coins), credits: Number(o.credits),
        method: o.method, status: o.status, paidAt: o.paid_at ?? null, createdAt: o.created_at,
      })),
      total, page, limit,
    });
  });

  a.post('/payment-orders/:id/confirm', async (req, res) => {
    const result = await tx(async (c) => {
      const upd = await c.query(
        `UPDATE payment_orders SET status='paid', paid_at=now()
          WHERE id=$1 AND status IN ('pending','claimed') RETURNING *`, [req.params.id]
      );
      if (!upd.rowCount) return { missing: true };
      const o = upd.rows[0];
      const u = (await c.query('SELECT credits FROM users WHERE id=$1', [o.user_id])).rows[0];
      const balance = Number(u?.credits || 0) + Number(o.credits);
      await c.query('UPDATE users SET credits=$2, updated_at=now() WHERE id=$1', [o.user_id, balance]);
      await c.query(
        `INSERT INTO credit_logs(id, user_id, delta, balance, kind, ref_id, meta, created_at)
         VALUES ($1,$2,$3,$4,'recharge',$5,$6,now())`,
        [cuid(), o.user_id, Number(o.credits), balance, o.id,
         JSON.stringify({ via: 'manual-qr', price: Number(o.price), method: o.method, by: req.user.id })]
      );
      return { order: o, balance };
    });
    if (result.missing) return err(res, 404, '未找到待确认订单');
    await audit(req.user.id, 'admin.payment.confirm', req.params.id, {
      price: Number(result.order.price), credits: Number(result.order.credits), balance: result.balance,
    });
    send(res, 200, { ok: true, id: req.params.id, balance: result.balance });
  });

  a.post('/payment-orders/:id/reject', async (req, res) => {
    const upd = await q(
      `UPDATE payment_orders SET status='cancelled'
        WHERE id=$1 AND status IN ('pending','claimed') RETURNING id`, [req.params.id]
    );
    if (!upd.rowCount) return err(res, 404, '未找到待确认订单');
    await audit(req.user.id, 'admin.payment.reject', req.params.id, {
      reason: String(req.body?.reason || '').slice(0, 200),
    });
    send(res, 200, { ok: true, id: req.params.id });
  });

  a.get('/payment-qr', async (_req, res) => {
    const keys = ['pay_wechat_qr', 'pay_alipay_qr', 'pay_note', 'pay_wechat_name', 'pay_alipay_name'];
    const rows = (await q(
      `SELECT key, value FROM site_settings WHERE key IN ($1,$2,$3,$4,$5)`, keys
    )).rows;
    send(res, 200, { settings: Object.fromEntries(rows.map((x) => [x.key, x.value])) });
  });

  a.post('/payment-qr', async (req, res) => {
    const allowed = new Set(['pay_wechat_qr', 'pay_alipay_qr', 'pay_note', 'pay_wechat_name', 'pay_alipay_name']);
    const entries = Object.entries(req.body || {}).filter(([k, v]) => allowed.has(k) && typeof v === 'string');
    if (!entries.length) return err(res, 400, '没有可保存的字段');
    for (const [k, v] of entries) {
      await q(
        `INSERT INTO site_settings(key,value,updated_at) VALUES ($1,$2,now())
         ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
        [k, v.slice(0, 1000)]
      );
    }
    await audit(req.user.id, 'admin.payment.qr.update', null, { keys: entries.map(([k]) => k) });
    send(res, 200, { ok: true, saved: entries.length });
  });

  // 邮件通道自检：管理员在「概览 → 运行时」点一下就能知道 SMTP 到底通不通
  a.post('/mail-test', async (req, res) => {
    const to = String(req.body?.to || req.user.email || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return err(res, 400, '收件邮箱格式不正确');
    const check = await verifyMailer();
    if (!check.ok) {
      const reason = check.reason === 'not-configured' ? '未配置 SMTP（SMTP_HOST / SMTP_USER / SMTP_PASS）' : check.message || check.reason;
      return err(res, 502, `邮件通道不可用：${reason}`);
    }
    const sent = await sendMail({
      to,
      subject: 'SanHe AI 邮件通道测试',
      text: `这是一封来自 SanHe AI 的测试邮件。\n时间：${new Date().toISOString()}\n收到即说明 SMTP 配置可用。`,
    });
    if (!sent.ok) return err(res, 502, `发送失败：${sent.message || sent.reason}`);
    await audit(req.user.id, 'admin.mail.test', null, { to, host: check.host });
    send(res, 200, { ok: true, to, host: check.host, port: check.port, secure: check.secure });
  });

  // 巡检与告警：读 scripts/monitor.mjs 落盘的 JSONL（只读，不触发巡检）
  a.get('/monitor', async (req, res) => {
    const candidates = [
      process.env.MONITOR_LOG_DIR,
      path.resolve(process.cwd(), '..', '..', 'var', 'logs'),
      path.resolve(process.cwd(), '..', 'var', 'logs'),
      path.resolve(process.cwd(), 'var', 'logs'),
    ].filter(Boolean);
    const dir = candidates.find((p) => fs.existsSync(p)) || null;
    const readJsonl = (file, limit) => {
      if (!dir) return [];
      const full = path.join(dir, file);
      if (!fs.existsSync(full)) return [];
      const text = fs.readFileSync(full, 'utf8').trim();
      if (!text) return [];
      const lines = text.split(/\r?\n/);
      return lines.slice(-limit).flatMap((line) => {
        try { return [JSON.parse(line)]; } catch { return []; }
      });
    };
    const history = readJsonl('monitor-history.jsonl', 60);
    const alerts = readJsonl('monitor-alerts.jsonl', 60);
    const last = history[history.length - 1] || null;
    const dayAgo = Date.now() - 86400000;
    const alerts24h = alerts.filter((x) => Date.parse(x.ts || '') > dayAgo).length;
    const fails = alerts.filter((x) => Date.parse(x.ts || '') > Date.now() - 3600000).length;
    send(res, 200, {
      ok: true,
      dir,
      last,
      history: history.slice(-24).reverse(),
      alerts: alerts.slice(-20).reverse(),
      stats: { alerts24h, alerts1h: fails, samples: history.length },
    });
  });

  /* ---------- 电商内置提示词（管理员可查看 / 修改） ---------- */
  a.get('/ecommerce/presets', async (_req, res) => {
    try {
      await ensurePromptPresets(q);
      const { rows } = await q(
        `SELECT id, module, label, prompt, sort_order, enabled, updated_at
         FROM ecommerce_prompt_presets ORDER BY module, sort_order, label`,
      );
      send(res, 200, { ok: true, presets: rows || [] });
    } catch (e) { err(res, 500, '读取内置提示词失败'); }
  });

  a.post('/ecommerce/presets', async (req, res) => {
    const module = String(req.body?.module || '').trim();
    const label = String(req.body?.label || '').trim();
    const prompt = String(req.body?.prompt || '').trim();
    if (!module || !label || !prompt) return err(res, 400, '模块、名称、提示词都不能为空');
    try {
      await ensurePromptPresets(q);
      const id = `pr-${module}-${crypto.randomBytes(4).toString('hex')}`;
      const { rows } = await q(
        `INSERT INTO ecommerce_prompt_presets(id, module, label, prompt, sort_order, enabled, updated_by, updated_at)
         VALUES ($1,$2,$3,$4,$5,true,$6,now()) RETURNING *`,
        [id, module, label, prompt, Number(req.body?.sort_order) || 100, req.user?.id || null],
      );
      await audit(req.user?.id, 'ecommerce.preset.create', id, { module, label });
      send(res, 200, { ok: true, preset: rows[0] });
    } catch (e) { err(res, 500, '新增内置提示词失败'); }
  });

  a.patch('/ecommerce/presets/:id', async (req, res) => {
    const id = String(req.params.id || '');
    try {
      const fields = [];
      const args = [];
      const push = (col, val) => { args.push(val); fields.push(`${col} = $${args.length}`); };
      if (typeof req.body?.label === 'string') push('label', req.body.label.trim());
      if (typeof req.body?.prompt === 'string') push('prompt', req.body.prompt.trim());
      if (typeof req.body?.module === 'string') push('module', req.body.module.trim());
      if (req.body?.sort_order != null) push('sort_order', Number(req.body.sort_order) || 0);
      if (typeof req.body?.enabled === 'boolean') push('enabled', req.body.enabled);
      if (!fields.length) return err(res, 400, '没有要修改的字段');
      args.push(req.user?.id || null);
      fields.push(`updated_by = $${args.length}`);
      fields.push('updated_at = now()');
      args.push(id);
      const { rows } = await q(
        `UPDATE ecommerce_prompt_presets SET ${fields.join(', ')} WHERE id = $${args.length} RETURNING *`,
        args,
      );
      if (!rows[0]) return err(res, 404, '提示词不存在');
      await audit(req.user?.id, 'ecommerce.preset.update', id, req.body);
      send(res, 200, { ok: true, preset: rows[0] });
    } catch (e) { err(res, 500, '保存内置提示词失败：' + (e?.message || e)); }
  });

  a.delete('/ecommerce/presets/:id', async (req, res) => {
    const id = String(req.params.id || '');
    try {
      await q('DELETE FROM ecommerce_prompt_presets WHERE id = $1', [id]);
      await audit(req.user?.id, 'ecommerce.preset.delete', id, null);
      send(res, 200, { ok: true });
    } catch (e) { err(res, 500, '删除内置提示词失败'); }
  });

  a.use(createAdminGenFeedbackRouter({ q, send, err, audit }));

  return a;
}
