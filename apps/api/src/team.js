/**
 * 团队 / 组织模块 —— /api/team/*（16 条）+ /api/admin/team-applications 与 pending-applications
 *
 * 说明：这一域线上**观测不到响应体**（实测全部 403/401，没有组织权限），
 * 因此按合理业务逻辑**等价实现**，字段与命名对齐已观测到的碎片（orgId/orgRole/orgCredits/
 * isManagedMember/applications/targetOrgId/review…），并在 docs 中标注为"等价重写"。
 *
 * 权限模型（三层）
 *   requireOrg      ：必须是组织成员（否则 403 无权访问）
 *   requireOrgAdmin ：owner / admin 才能管理成员、审核、开邀请
 *   平台管理员       ：/api/admin/team-applications 需 is_admin
 */
import express from 'express';
import crypto from 'node:crypto';
import { intParam } from './lib/query.js';

export function createTeamRouter({ requireAuth, q, cuid, send, err, emitToUser }) {
  const r = express.Router();
  r.use(requireAuth);

  // ---------------------------------------------------------------- 权限
  async function membership(userId) {
    const { rows } = await q('SELECT * FROM team_members WHERE user_id = $1', [userId]);
    if (!rows[0]) return null;
    const org = (await q('SELECT * FROM organizations WHERE id = $1', [rows[0].org_id])).rows[0];
    if (!org) return null;
    return { orgId: rows[0].org_id, role: rows[0].role, creditLimit: rows[0].credit_limit, org };
  }
  async function requireOrg(req, res, next) {
    const m = await membership(req.user.id);
    if (!m) return err(res, 403, '无权访问');
    req.org = m;
    next();
  }
  async function requireOrgAdmin(req, res, next) {
    const m = await membership(req.user.id);
    if (!m) return err(res, 403, '无权访问');
    if (m.role !== 'owner' && m.role !== 'admin') return err(res, 403, '无权访问');
    req.org = m;
    next();
  }

  const userBrief = (u) => ({
    id: u.id, name: u.name, email: u.email, avatar: u.avatar,
    isManagedMember: !!u.is_managed_member, plan: u.plan,
  });

  async function audit(actorId, action, target, detail) {
    await q(
      `INSERT INTO audit_logs(id, actor_id, action, target, detail) VALUES ($1,$2,$3,$4,$5)`,
      [cuid(), actorId, action, target, detail ? JSON.stringify(detail) : null]
    );
  }

  // ---------------------------------------------------------------- 概览 / 成员
  r.get('/overview', requireOrg, async (req, res) => {
    const { orgId, role, creditLimit, org } = req.org;
    const members = (await q(
      `SELECT tm.user_id, tm.role, tm.credit_limit, u.name, u.email, u.avatar, u.is_managed_member, u.credits
       FROM team_members tm JOIN users u ON u.id = tm.user_id
       WHERE tm.org_id = $1 ORDER BY CASE tm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.created_at`,
      [orgId]
    )).rows;
    const usage = (await q(
      `SELECT count(*) AS total, sum(cost_credits) AS spent FROM generations WHERE user_id = $1`,
      [req.user.id]
    )).rows[0];
    const orgUsage = (await q(
      `SELECT count(*) AS total, sum(g.cost_credits) AS spent
       FROM generations g JOIN team_members tm ON tm.user_id = g.user_id WHERE tm.org_id = $1`,
      [orgId]
    )).rows[0];
    const pending = (await q(
      `SELECT count(*) AS n FROM team_applications WHERE org_id = $1 AND status = 'pending'`, [orgId]
    )).rows[0].n;
    send(res, 200, {
      org: { id: org.id, name: org.name, credits: org.credits, status: org.status, createdAt: org.created_at },
      viewer: { role, creditLimit: creditLimit ?? null, isOrgAdmin: role === 'owner' || role === 'admin' },
      memberCount: members.length,
      members: members.map((m) => ({
        ...userBrief({ ...m, id: m.user_id }),
        role: m.role, creditLimit: m.credit_limit ?? null,
      })),
      pendingApplications: Number(pending),
      usage: {
        mine: { generations: Number(usage.total || 0), creditsSpent: Number(usage.spent || 0) },
        org: { generations: Number(orgUsage.total || 0), creditsSpent: Number(orgUsage.spent || 0) },
      },
    });
  });

  r.get('/members', requireOrg, async (req, res) => {
    const rows = (await q(
      `SELECT tm.user_id, tm.role, tm.credit_limit, tm.created_at AS joined_at,
              u.name, u.email, u.avatar, u.credits, u.is_managed_member, u.plan
       FROM team_members tm JOIN users u ON u.id = tm.user_id
       WHERE tm.org_id = $1 ORDER BY tm.created_at`, [req.org.orgId]
    )).rows;
    send(res, 200, {
      members: rows.map((m) => ({
        user: userBrief({ ...m, id: m.user_id }),
        role: m.role,
        creditLimit: m.credit_limit ?? null,
        joinedAt: m.joined_at,
        credits: m.credits,
      })),
    });
  });

  r.patch('/members/:id', requireOrgAdmin, async (req, res) => {
    const target = (await q(
      'SELECT * FROM team_members WHERE org_id = $1 AND user_id = $2', [req.org.orgId, req.params.id]
    )).rows[0];
    if (!target) return err(res, 404, '未找到');
    if (target.role === 'owner') return err(res, 403, '无权访问');
    const role = req.body?.role;
    if (role && !['admin', 'member'].includes(role)) return err(res, 400, '角色不合法');
    if (role) {
      await q('UPDATE team_members SET role = $3 WHERE org_id = $1 AND user_id = $2',
        [req.org.orgId, req.params.id, role]);
      await q('UPDATE users SET org_role = $2 WHERE id = $1', [req.params.id, role]);
    }
    if (req.body?.creditLimit !== undefined) {
      const lim = req.body.creditLimit === null ? null : Number(req.body.creditLimit);
      if (lim !== null && (!Number.isFinite(lim) || lim < 0)) return err(res, 400, '额度不合法');
      await q('UPDATE team_members SET credit_limit = $3 WHERE org_id = $1 AND user_id = $2',
        [req.org.orgId, req.params.id, lim]);
    }
    await audit(req.user.id, 'team.member.update', req.params.id, { role, creditLimit: req.body?.creditLimit });
    send(res, 200, { ok: true });
  });

  r.post('/members/:id/credit-limit', requireOrgAdmin, async (req, res) => {
    const lim = req.body?.creditLimit === null || req.body?.creditLimit === undefined
      ? null : Number(req.body.creditLimit);
    if (lim !== null && (!Number.isFinite(lim) || lim < 0)) return err(res, 400, '额度不合法');
    const { rowCount } = await q(
      'UPDATE team_members SET credit_limit = $3 WHERE org_id = $1 AND user_id = $2',
      [req.org.orgId, req.params.id, lim]
    );
    if (!rowCount) return err(res, 404, '未找到');
    await audit(req.user.id, 'team.member.credit-limit', req.params.id, { creditLimit: lim });
    send(res, 200, { ok: true, creditLimit: lim });
  });

  r.post('/members/:id/password', requireOrgAdmin, async (req, res) => {
    const password = String(req.body?.password || '');
    if (password.length < 8) return err(res, 400, '密码格式不正确');
    const target = (await q(
      'SELECT * FROM team_members WHERE org_id = $1 AND user_id = $2', [req.org.orgId, req.params.id]
    )).rows[0];
    if (!target) return err(res, 404, '未找到');
    const bcrypt = (await import('bcryptjs')).default;
    await q(
      'UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1',
      [req.params.id, await bcrypt.hash(password, 10)]
    );
    await audit(req.user.id, 'team.member.reset-password', req.params.id, {});
    emitToUser(req.params.id, 'history-changed');
    send(res, 200, { ok: true });
  });

  r.delete('/members/:id', requireOrgAdmin, async (req, res) => {
    const target = (await q(
      'SELECT * FROM team_members WHERE org_id = $1 AND user_id = $2', [req.org.orgId, req.params.id]
    )).rows[0];
    if (!target) return err(res, 404, '未找到');
    if (target.role === 'owner') return err(res, 403, '无权访问');
    await q('DELETE FROM team_members WHERE org_id = $1 AND user_id = $2', [req.org.orgId, req.params.id]);
    await q('UPDATE users SET org_id = NULL, org_role = NULL WHERE id = $1', [req.params.id]);
    await audit(req.user.id, 'team.member.remove', req.params.id, {});
    send(res, 200, { ok: true });
  });

  // ---------------------------------------------------------------- 受管成员（管理员代建账号）
  r.post('/managed-members', requireOrgAdmin, async (req, res) => {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) return err(res, 400, '用户名、邮箱和密码为必填项');
    if (String(password).length < 8) return err(res, 400, '密码格式不正确');
    const dup = await q('SELECT 1 FROM users WHERE lower(email) = lower($1)', [email]);
    if (dup.rowCount) return err(res, 400, '该邮箱已被注册');
    const bcrypt = (await import('bcryptjs')).default;
    const id = cuid();
    await q(
      `INSERT INTO users(id, email, name, password_hash, credits, avatar, org_id, org_role, is_managed_member, plan)
       VALUES ($1,$2,$3,$4,0,'/avatars/defaults/3.png',$5,'member',1,'free')`,
      [id, String(email).toLowerCase(), String(name), await bcrypt.hash(String(password), 10), req.org.orgId]
    );
    await q(`INSERT INTO team_members(org_id, user_id, role) VALUES ($1,$2,'member')`, [req.org.orgId, id]);
    await q(`INSERT INTO projects(id,user_id,name,kind,site_id) VALUES ($1,$2,'Personal','personal',$3)`, [cuid(), id, req.site?.id ?? null]);
    await audit(req.user.id, 'team.managed-member.create', id, { email });
    send(res, 201, { member: { user: { id, name, email, isManagedMember: true }, role: 'member' } });
  });

  r.patch('/managed-members/:id', requireOrgAdmin, async (req, res) => {
    const tm = (await q(
      'SELECT * FROM team_members WHERE org_id = $1 AND user_id = $2', [req.org.orgId, req.params.id]
    )).rows[0];
    if (!tm) return err(res, 404, '未找到');
    if (req.body?.name) await q('UPDATE users SET name = $2 WHERE id = $1', [req.params.id, String(req.body.name)]);
    if (req.body?.password) {
      if (String(req.body.password).length < 8) return err(res, 400, '密码格式不正确');
      const bcrypt = (await import('bcryptjs')).default;
      await q('UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1',
        [req.params.id, await bcrypt.hash(String(req.body.password), 10)]);
    }
    await audit(req.user.id, 'team.managed-member.update', req.params.id, {});
    send(res, 200, { ok: true });
  });

  r.post('/managed-members/:id/:action', requireOrgAdmin, async (req, res) => {
    const { id, action } = req.params;
    const tm = (await q(
      'SELECT * FROM team_members WHERE org_id = $1 AND user_id = $2', [req.org.orgId, id]
    )).rows[0];
    if (!tm) return err(res, 404, '未找到');
    const bcrypt = (await import('bcryptjs')).default;
    switch (action) {
      case 'reset-password': {
        const pw = String(req.body?.password || crypto.randomBytes(6).toString('base64url'));
        await q('UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1',
          [id, await bcrypt.hash(pw, 10)]);
        await audit(req.user.id, 'team.managed-member.reset-password', id, {});
        return send(res, 200, { ok: true, password: req.body?.password ? undefined : pw });
      }
      case 'disable':
        await q('UPDATE users SET token_version = token_version + 1, plan = $2 WHERE id = $1', [id, 'disabled']);
        await audit(req.user.id, 'team.managed-member.disable', id, {});
        return send(res, 200, { ok: true });
      case 'enable':
        await q('UPDATE users SET plan = $2 WHERE id = $1', [id, 'free']);
        await audit(req.user.id, 'team.managed-member.enable', id, {});
        return send(res, 200, { ok: true });
      default:
        return err(res, 400, 'Invalid action');
    }
  });

  r.delete('/managed-members/:id', requireOrgAdmin, async (req, res) => {
    const tm = (await q(
      'SELECT * FROM team_members WHERE org_id = $1 AND user_id = $2', [req.org.orgId, req.params.id]
    )).rows[0];
    if (!tm) return err(res, 404, '未找到');
    await q('DELETE FROM team_members WHERE org_id = $1 AND user_id = $2', [req.org.orgId, req.params.id]);
    /* is_managed_member 是 boolean 列，`= 0` 会抛 operator does not exist: boolean = integer */
    await q('UPDATE users SET org_id = NULL, org_role = NULL, is_managed_member = false WHERE id = $1', [req.params.id]);
    await audit(req.user.id, 'team.managed-member.delete', req.params.id, {});
    send(res, 200, { ok: true });
  });

  // ---------------------------------------------------------------- 邀请
  r.get('/invites', requireOrgAdmin, async (req, res) => {
    const rows = (await q(
      `SELECT * FROM team_invites WHERE org_id = $1 ORDER BY created_at DESC LIMIT 200`, [req.org.orgId]
    )).rows;
    send(res, 200, {
      invites: rows.map((i) => ({
        id: i.id, code: i.code, role: i.role, email: i.email,
        maxUses: i.max_uses, usedCount: i.used_count,
        expiresAt: i.expires_at, revokedAt: i.revoked_at, createdAt: i.created_at,
        url: `https://sanhe.example/team/join?code=${i.code}`,
      })),
    });
  });

  r.post('/invites', requireOrgAdmin, async (req, res) => {
    const role = req.body?.role === 'admin' ? 'admin' : 'member';
    const email = req.body?.email ? String(req.body.email).toLowerCase() : null;
    const maxUses = req.body?.maxUses ? Math.max(1, Number(req.body.maxUses)) : 1;
    const days = req.body?.expiresInDays ? Math.max(1, Number(req.body.expiresInDays)) : 7;
    const code = crypto.randomBytes(9).toString('base64url');
    const id = cuid();
    const expiresAt = new Date(Date.now() + days * 86400000).toISOString();
    await q(
      `INSERT INTO team_invites(id, org_id, code, role, email, max_uses, used_count, expires_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8)`,
      [id, req.org.orgId, code, role, email, maxUses, expiresAt, req.user.id]
    );
    await audit(req.user.id, 'team.invite.create', id, { role, email, maxUses });
    send(res, 201, {
      invite: { id, code, role, email, maxUses, usedCount: 0, expiresAt,
                url: `https://sanhe.example/team/join?code=${code}` },
    });
  });

  r.delete('/invites/:id', requireOrgAdmin, async (req, res) => {
    const { rowCount } = await q(
      'UPDATE team_invites SET revoked_at = $3 WHERE id = $1 AND org_id = $2',
      [req.params.id, req.org.orgId, new Date().toISOString()]
    );
    if (!rowCount) return err(res, 404, '未找到');
    await audit(req.user.id, 'team.invite.revoke', req.params.id, {});
    send(res, 200, { ok: true });
  });

  // ---------------------------------------------------------------- 申请加入
  r.get('/applications', async (req, res) => {
    const rows = (await q(
      `SELECT a.*, o.name AS org_name, o.status AS org_status FROM team_applications a
       JOIN organizations o ON o.id = a.org_id
       WHERE a.user_id = $1 ORDER BY a.created_at DESC LIMIT 100`, [req.user.id]
    )).rows;
    send(res, 200, {
      applications: rows.map((a) => ({
        id: a.id, orgId: a.org_id, orgName: a.org_name, status: a.status,
        kind: a.org_status === 'pending' ? 'open' : 'join',
        reason: a.reason, reviewedAt: a.reviewed_at, createdAt: a.created_at,
      })),
    });
  });

  r.get('/applications/target', async (req, res) => {
    const orgId = String(req.query.orgId || '');
    const org = (await q('SELECT id, name, status FROM organizations WHERE id = $1', [orgId])).rows[0];
    if (!org) return err(res, 404, '未找到');
    const count = (await q('SELECT count(*) AS n FROM team_members WHERE org_id = $1', [orgId])).rows[0].n;
    send(res, 200, { org: { id: org.id, name: org.name, status: org.status, memberCount: Number(count) } });
  });

  r.post('/applications', async (req, res) => {
    let orgId = req.body?.orgId ? String(req.body.orgId) : null;
    const code = req.body?.code ? String(req.body.code) : null;
    if (code) {
      const inv = (await q(
        `SELECT * FROM team_invites WHERE code = $1 AND revoked_at IS NULL`, [code]
      )).rows[0];
      if (!inv) return err(res, 400, '邀请码无效');
      if (inv.expires_at && new Date(inv.expires_at) < new Date()) return err(res, 400, '邀请码已过期');
      orgId = inv.org_id;
    }
    // 申请「开通」一个新团队：前端只给团队名称，这里建一个 status=pending 的组织等平台审核
    const teamName = req.body?.teamName ? String(req.body.teamName).trim().slice(0, 80) : null;
    if (!orgId && teamName) {
      const owned = await q('SELECT 1 FROM organizations WHERE owner_id = $1', [req.user.id]);
      if (owned.rowCount) return err(res, 400, '你已经是某个团队的所有者');
      const pendingOpen = await q(
        `SELECT 1 FROM team_applications a JOIN organizations o ON o.id = a.org_id
         WHERE a.user_id = $1 AND a.status = 'pending' AND o.status = 'pending'`, [req.user.id]
      );
      if (pendingOpen.rowCount) return err(res, 400, '已提交开通申请，请等待审核');
      const newOrgId = cuid();
      await q(
        `INSERT INTO organizations(id, name, owner_id, credits, status) VALUES ($1,$2,$3,0,'pending')`,
        [newOrgId, teamName, req.user.id]
      );
      const aid = cuid();
      await q(
        `INSERT INTO team_applications(id, org_id, user_id, status, reason) VALUES ($1,$2,$3,'pending',$4)`,
        [aid, newOrgId, req.user.id, req.body?.reason ? String(req.body.reason).slice(0, 500) : null]
      );
      return send(res, 201, {
        application: { id: aid, orgId: newOrgId, orgName: teamName, status: 'pending', kind: 'open' },
      });
    }
    if (!orgId) return err(res, 400, '缺少组织');
    const org = (await q('SELECT * FROM organizations WHERE id = $1', [orgId])).rows[0];
    if (!org) return err(res, 404, '未找到');
    const already = await q('SELECT 1 FROM team_members WHERE org_id = $1 AND user_id = $2', [orgId, req.user.id]);
    if (already.rowCount) return err(res, 400, '你已经是该组织成员');
    const dup = await q(
      `SELECT 1 FROM team_applications WHERE org_id = $1 AND user_id = $2 AND status = 'pending'`,
      [orgId, req.user.id]
    );
    if (dup.rowCount) return err(res, 400, '已提交申请，请等待审核');
    const id = cuid();
    await q(
      `INSERT INTO team_applications(id, org_id, user_id, status, reason) VALUES ($1,$2,$3,'pending',$4)`,
      [id, orgId, req.user.id, req.body?.reason ? String(req.body.reason).slice(0, 500) : null]
    );
    send(res, 201, { application: { id, orgId, status: 'pending' } });
  });

  r.delete('/applications/:id', async (req, res) => {
    const { rowCount } = await q(
      `DELETE FROM team_applications WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
      [req.params.id, req.user.id]
    );
    if (!rowCount) return err(res, 404, '未找到');
    send(res, 200, { ok: true });
  });

  // 审核列表（组织管理员）
  r.get('/applications/review', requireOrgAdmin, async (req, res) => {
    const status = String(req.query.status || 'pending');
    const page = intParam(req.query.page, { fallback: 1, min: 1 });
    const limit = intParam(req.query.limit, { fallback: 20, min: 1, max: 100 });
    const kw = String(req.query.q || '').trim();
    const conds = ['a.org_id = $1'];
    const params = [req.org.orgId];
    if (['pending', 'approved', 'rejected'].includes(status)) { params.push(status); conds.push(`a.status = $${params.length}`); }
    if (kw) { params.push(`%${kw.toLowerCase()}%`); conds.push(`(lower(u.email) LIKE $${params.length} OR lower(u.name) LIKE $${params.length})`); }
    const rows = (await q(
      `SELECT a.*, u.name, u.email, u.avatar, u.created_at AS user_created_at
       FROM team_applications a JOIN users u ON u.id = a.user_id
       WHERE ${conds.join(' AND ')}
       ORDER BY a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit]
    )).rows;
    const total = (await q(
      `SELECT count(*) AS n FROM team_applications a JOIN users u ON u.id = a.user_id WHERE ${conds.join(' AND ')}`,
      params
    )).rows[0].n;
    send(res, 200, {
      applications: rows.map((a) => ({
        id: a.id, status: a.status, reason: a.reason, createdAt: a.created_at, reviewedAt: a.reviewed_at,
        user: { id: a.user_id, name: a.name, email: a.email, avatar: a.avatar },
      })),
      total: Number(total), page, limit,
    });
  });

  async function decideOne(orgId, actorId, id, action) {
    const app = (await q(
      'SELECT * FROM team_applications WHERE id = $1 AND org_id = $2', [id, orgId]
    )).rows[0];
    if (!app) return { ok: false, code: 404, error: '未找到' };
    if (app.status !== 'pending') return { ok: false, code: 400, error: '该申请已处理' };
    if (!['approve', 'reject'].includes(action)) return { ok: false, code: 400, error: 'Invalid action' };
    const at = new Date().toISOString();
    await q(
      'UPDATE team_applications SET status = $3, reviewed_by = $4, reviewed_at = $5 WHERE id = $1 AND org_id = $2',
      [id, orgId, action === 'approve' ? 'approved' : 'rejected', actorId, at]
    );
    if (action === 'approve') {
      const exists = await q('SELECT 1 FROM team_members WHERE org_id = $1 AND user_id = $2', [orgId, app.user_id]);
      if (!exists.rowCount) {
        await q(`INSERT INTO team_members(org_id, user_id, role) VALUES ($1,$2,'member')`, [orgId, app.user_id]);
        await q('UPDATE users SET org_id = $2, org_role = $3 WHERE id = $1', [app.user_id, orgId, 'member']);
      }
      emitToUser(app.user_id, 'history-changed');
    }
    await audit(actorId, `team.application.${action}`, id, { userId: app.user_id });
    return { ok: true, status: action === 'approve' ? 'approved' : 'rejected' };
  }

  r.post('/applications/:id/review', requireOrgAdmin, async (req, res) => {
    const out = await decideOne(req.org.orgId, req.user.id, req.params.id, String(req.body?.action || ''));
    if (!out.ok) return err(res, out.code, out.error);
    send(res, 200, { ok: true, status: out.status });
  });


  r.post('/applications/review', requireOrgAdmin, async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids
      : req.body?.applicationId ? [req.body.applicationId] : [];
    const action = String(req.body?.action || '');
    if (!ids.length) return err(res, 400, '缺少申请 id');
    const results = [];
    for (const id of ids) {
      const out = await decideOne(req.org.orgId, req.user.id, id, action);
      results.push({ id, ok: out.ok, status: out.status ?? null, error: out.error ?? null });
    }
    send(res, 200, { ok: true, results });
  });

  // ---------------------------------------------------------------- 组织兑换
  r.post('/redeem', requireOrgAdmin, async (req, res) => {
    const code = String(req.body?.code || '').trim();
    const targetOrgId = String(req.body?.targetOrgId || req.org.orgId);
    if (!code) return err(res, 400, '请输入兑换码');
    if (targetOrgId !== req.org.orgId) return err(res, 403, '无权访问');
    const rc = (await q('SELECT * FROM redeem_codes WHERE code = $1', [code])).rows[0];
    const used = await q('SELECT 1 FROM redemptions WHERE user_id = $1 AND code = $2', [req.user.id, code]);
    if (!rc || used.rowCount || rc.used_count >= rc.max_uses || (rc.expires_at && new Date(rc.expires_at) < new Date()))
      return err(res, 400, '兑换码无效');
    await q('UPDATE organizations SET credits = credits + $2 WHERE id = $1', [req.org.orgId, rc.amount]);
    await q(`INSERT INTO redemptions(id,user_id,code,amount,target_org_id) VALUES ($1,$2,$3,$4,$5)`,
      [cuid(), req.user.id, code, rc.amount, req.org.orgId]);
    await q('UPDATE redeem_codes SET used_count = used_count + 1 WHERE code = $1', [code]);
    await audit(req.user.id, 'team.redeem', req.org.orgId, { code, amount: rc.amount });
    const org = (await q('SELECT credits FROM organizations WHERE id = $1', [req.org.orgId])).rows[0];
    send(res, 200, { amount: rc.amount, orgCredits: Number(org.credits) });
  });

  return r;
}

// ================================================================ 平台管理端（申请）
export function createAdminTeamRouter({ requireAuth, requireAdmin, q, send, err }) {
  const a = express.Router();
  a.use(requireAuth, requireAdmin);

  a.get('/pending-applications', async (req, res) => {
    const limit = intParam(req.query.limit, { fallback: 50, min: 1, max: 200 });
    const rows = (await q(
      `SELECT ap.*, u.name, u.email, o.name AS org_name
       FROM team_applications ap
       JOIN users u ON u.id = ap.user_id
       JOIN organizations o ON o.id = ap.org_id
       WHERE ap.status = 'pending' ORDER BY ap.created_at DESC LIMIT $1`, [limit]
    )).rows;
    send(res, 200, {
      applications: rows.map((x) => ({
        id: x.id, status: x.status, reason: x.reason, createdAt: x.created_at,
        org: { id: x.org_id, name: x.org_name },
        user: { id: x.user_id, name: x.name, email: x.email },
      })),
    });
  });

  a.get('/team-applications', async (req, res) => {
    const status = req.query.status ? String(req.query.status) : null;
    const page = intParam(req.query.page, { fallback: 1, min: 1 });
    const limit = intParam(req.query.limit, { fallback: 20, min: 1, max: 200 });
    const conds = []; const params = [];
    if (status) { params.push(status); conds.push(`ap.status = $${params.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = (await q(
      `SELECT ap.*, u.name, u.email, o.name AS org_name
       FROM team_applications ap
       JOIN users u ON u.id = ap.user_id
       JOIN organizations o ON o.id = ap.org_id
       ${where} ORDER BY ap.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit]
    )).rows;
    const total = (await q(`SELECT count(*) AS n FROM team_applications ap ${where}`, params)).rows[0].n;
    send(res, 200, {
      applications: rows.map((x) => ({
        id: x.id, status: x.status, reason: x.reason, createdAt: x.created_at, reviewedAt: x.reviewed_at,
        org: { id: x.org_id, name: x.org_name },
        user: { id: x.user_id, name: x.name, email: x.email },
      })),
      total: Number(total), page, limit,
    });
  });

  a.post('/team-applications/:id', async (req, res) => {
    const action = String(req.body?.action || '');
    if (!['approve', 'reject'].includes(action)) return err(res, 400, 'Invalid action');
    const app = (await q('SELECT * FROM team_applications WHERE id = $1', [req.params.id])).rows[0];
    if (!app) return err(res, 404, '未找到');
    await q(
      `UPDATE team_applications SET status = $2, reviewed_by = $3, reviewed_at = $4 WHERE id = $1`,
      [req.params.id, action === 'approve' ? 'approved' : 'rejected', req.user.id, new Date().toISOString()]
    );
    if (action === 'approve') {
      const exists = await q('SELECT 1 FROM team_members WHERE org_id = $1 AND user_id = $2', [app.org_id, app.user_id]);
      if (!exists.rowCount) {
        await q(`INSERT INTO team_members(org_id, user_id, role) VALUES ($1,$2,'member')`, [app.org_id, app.user_id]);
        await q('UPDATE users SET org_id = $2, org_role = $3 WHERE id = $1', [app.user_id, app.org_id, 'member']);
      }
    }
    send(res, 200, { ok: true });
  });

  return a;
}
