import { Router } from 'express';
import crypto from 'node:crypto';

/**
 * 充值订单 + 邀请登机牌（含平台管理员审核）。
 *
 * 挂载方式：`app.use('/api', createPaymentsRouter(ctx))`。
 * 注意必须先于 `app.use('/api/admin', createAdminRouter(...))` 注册，
 * 否则 `/api/admin/referral-passes` 会被 admin 路由的兜底 404 吃掉。
 *
 * 这一域从 server.js 拆出来的理由：两处都是**只依赖 q/事务/响应工具**的自洽业务，
 * 与其他域无交叉调用，是 1786 行巨石里最容易安全剥离的部分。
 */
export function createPaymentsRouter({
  requireAuth,
  requireAdmin,
  q,
  dbTx,
  send,
  err,
  cuid,
  now,
  COINS_PER_YUAN,
  BALANCE_UNIT,
}) {

  // 生产默认关：见 /payments/orders/:id/pay 的说明
  const SIMULATED_CHECKOUT =
    process.env.ALLOW_SIMULATED_CHECKOUT === '1' ||
    (process.env.NODE_ENV !== 'production' && process.env.ALLOW_SIMULATED_CHECKOUT !== '0');
  const r = Router();

  // 字段与顺序保持与拆分前一致（前端按此契约渲染订单列表）
  const orderView = (o) => ({
    id: o.id, price: Number(o.price), coins: Number(o.coins), credits: Number(o.credits),
    method: o.method, status: o.status, paidAt: o.paid_at ?? null, createdAt: o.created_at,
  });

  // ---------------------------------------------------------------- 充值订单

  r.get('/payments/orders', requireAuth, async (req, res) => {
    const rows = (await q(
      'SELECT * FROM payment_orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100', [req.user.id]
    )).rows;
    const paid = rows.filter((x) => x.status === 'paid');
    send(res, 200, {
      orders: rows.map(orderView),
      summary: {
        count: rows.length,
        paidCount: paid.length,
        paidAmount: Math.round(paid.reduce((s, x) => s + Number(x.price), 0) * 100) / 100,
        coinsBought: Math.round(paid.reduce((s, x) => s + Number(x.coins), 0) * 100) / 100,
      },
    });
  });

  r.post('/payments/orders', requireAuth, async (req, res) => {
    const price = Number(req.body?.price);
    const method = ['wechat', 'alipay'].includes(String(req.body?.method)) ? String(req.body.method) : null;
    if (!Number.isFinite(price) || price < 10 || price > 5000) return err(res, 400, '充值金额需在 ¥10 – ¥5,000 之间');
    // 到账元宝由服务端按汇率推导，**绝不采用客户端传入的 coins**：
    // 否则 {price: 10, coins: 1e9} 就能用 10 元换十亿元宝。
    const coins = Math.round(price * COINS_PER_YUAN);
    const credits = Math.round(coins * BALANCE_UNIT);
    const id = cuid();
    await q(
      `INSERT INTO payment_orders(id, user_id, price, coins, credits, method, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'pending',$7)`,
      [id, req.user.id, price, coins, credits, method, now()]
    );
    const row = (await q('SELECT * FROM payment_orders WHERE id = $1', [id])).rows[0];
    send(res, 201, {
      order: orderView(row),
      // 真实环境这里会返回微信/支付宝的收银台地址；复刻版用一个本地占位
      checkoutUrl: `wangpai://checkout/${id}`,
    });
  });

  r.post('/payments/orders/:id/pay', requireAuth, async (req, res) => {
    // 模拟收银台开关。
    // 本项目没有接真实支付网关：这个接口是「客户端宣布已付款、服务端照单入账」，
    // 在复刻站里是合理的取舍（官方站收银台本身也是外部支付页），但在真实部署里
    // 等于任何人调一次就能给自己加积分。所以生产默认关闭，非生产默认开启但可显式关。
    if (!SIMULATED_CHECKOUT)
      return err(res, 501, '自助入账已关闭：本部署需接入真实支付回调。非生产环境可设 ALLOW_SIMULATED_CHECKOUT=1 恢复模拟收银台');
    // 幂等闸门 + 事务：status='pending' 是唯一入口，并发请求里只有一条能推进状态，
    // 剩下的 rowCount=0 直接拒绝，避免同一订单被重复入账。
    const result = await dbTx(async (client) => {
      const upd = await client.query(
        `UPDATE payment_orders SET status = 'paid', paid_at = $3
          WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
        [req.params.id, req.user.id, now()]
      );
      if (!upd.rowCount) return { conflicted: true };

      const o = (await client.query('SELECT * FROM payment_orders WHERE id = $1', [req.params.id])).rows[0];
      const u = (await client.query('SELECT credits FROM users WHERE id = $1', [req.user.id])).rows[0];
      const balance = Number(u?.credits || 0) + Number(o.credits);
      await client.query('UPDATE users SET credits = $2, updated_at = $3 WHERE id = $1', [req.user.id, balance, now()]);
      await client.query(
        `INSERT INTO credit_logs(id, user_id, delta, balance, kind, ref_id, meta, created_at)
         VALUES ($1,$2,$3,$4,'recharge',$5,$6,$7)`,
        [cuid(), req.user.id, Number(o.credits), balance, o.id,
         JSON.stringify({ via: 'checkout-sim', price: Number(o.price), method: o.method }), now()]
      );
      return { order: o, balance };
    });

    if (result.conflicted) {
      const exists = (await q('SELECT status FROM payment_orders WHERE id = $1 AND user_id = $2',
        [req.params.id, req.user.id])).rows[0];
      if (!exists) return err(res, 404, '未找到');
      return err(res, 400, exists.status === 'paid' ? '订单已支付' : '订单已取消');
    }

    send(res, 200, {
      order: orderView(result.order),
      balance: result.balance,
      balanceCoins: Math.round((result.balance / 10) * 10) / 10,
    });
  });

  r.post('/payments/orders/:id/cancel', requireAuth, async (req, res) => {
    const upd = await q(
      `UPDATE payment_orders SET status = 'cancelled' WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
      [req.params.id, req.user.id]
    );
    if (!upd.rowCount) return err(res, 404, '未找到可取消的订单');
    send(res, 200, { ok: true, id: req.params.id });
  });

  // ---------------------------------------------------------------- 扫码充值（人工确认到账）
  // 部署没有商户号：后台放微信/支付宝收款码，用户扫码转账后点「我已付款」，
  // 订单进入 claimed，管理员在后台核对账单后点「确认到账」才加元宝。
  const PAY_KEYS = ['pay_wechat_qr', 'pay_alipay_qr', 'pay_note', 'pay_wechat_name', 'pay_alipay_name'];
  async function payConfig() {
    const rows = (await q(
      `SELECT key, value FROM site_settings
        WHERE key IN ($1,$2,$3,$4,$5)`, PAY_KEYS
    )).rows;
    const m = Object.fromEntries(rows.map((x) => [x.key, x.value]));
    return {
      wechat: { qrUrl: m.pay_wechat_qr || null, name: m.pay_wechat_name || '微信收款码' },
      alipay: { qrUrl: m.pay_alipay_qr || null, name: m.pay_alipay_name || '支付宝收款码' },
      note: m.pay_note || '扫码付款后点击「我已完成付款」，管理员核对到账后自动加元宝。',
    };
  }

  r.get('/payments/methods', requireAuth, async (_req, res) => {
    send(res, 200, await payConfig());
  });

  r.get('/payments/orders/:id', requireAuth, async (req, res) => {
    const row = (await q(
      'SELECT * FROM payment_orders WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]
    )).rows[0];
    if (!row) return err(res, 404, '未找到');
    send(res, 200, { order: orderView(row) });
  });

  r.post('/payments/orders/:id/claim', requireAuth, async (req, res) => {
    const note = String(req.body?.note || '').slice(0, 200);
    const upd = await q(
      `UPDATE payment_orders SET status = 'claimed'
        WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
      [req.params.id, req.user.id]
    );
    if (!upd.rowCount) {
      const exists = (await q('SELECT status FROM payment_orders WHERE id = $1 AND user_id = $2',
        [req.params.id, req.user.id])).rows[0];
      if (!exists) return err(res, 404, '未找到');
      return err(res, 400, exists.status === 'claimed' ? '已提交，等待管理员确认' : '该订单状态不可提交');
    }
    await q(
      `INSERT INTO audit_logs(id, actor_id, action, target, detail) VALUES ($1,$2,'payment.claim',$3,$4)`,
      [cuid(), req.user.id, req.params.id, JSON.stringify({ note })]
    );
    send(res, 200, { ok: true, id: req.params.id, status: 'claimed' });
  });

  // ---------------------------------------------------------------- 邀请登机牌
  // 线上这一域的响应不可观测（未申请的账号只能看到"提交申请"表单），故按等价业务逻辑实现：
  //   申请 → pending；管理员审核通过 → approved 并签发专属链接/二维码；好友消耗元宝按 2% 返利

  const referralLinkOf = (code) => `https://sanhe.example/register?ref=${code}`;

  async function referralSnapshot(userId) {
    const row = (await q(
      'SELECT * FROM referral_passes WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1', [userId]
    )).rows[0];
    const paid = Number((await q(
      `SELECT COALESCE(SUM(delta), 0) AS s FROM credit_logs WHERE user_id = $1 AND kind = 'referral'`, [userId]
    )).rows[0].s || 0);
    if (!row) {
      return { status: 'none', invitedCount: 0, rebateRate: 2, pendingRebate: 0,
               paidRebate: Math.round(paid * 100) / 100, link: null, code: null, style: 'a' };
    }
    return {
      id: row.id, status: row.status, code: row.code,
      link: row.status === 'approved' ? referralLinkOf(row.code) : null,
      shareIntent: row.share_intent ?? null, style: row.style ?? 'a',
      invitedCount: Number(row.invited_count || 0),
      rebateRate: Number(row.rebate_rate || 2),
      pendingRebate: Math.round(Number(row.pending_rebate || 0) * 100) / 100,
      paidRebate: Math.round((Number(row.paid_rebate || 0) + paid) * 100) / 100,
      appliedAt: row.applied_at ?? null, reviewedAt: row.reviewed_at ?? null,
    };
  }

  r.get('/referral', requireAuth, async (req, res) => {
    send(res, 200, { pass: await referralSnapshot(req.user.id) });
  });

  r.post('/referral/apply', requireAuth, async (req, res) => {
    const agree = req.body?.agree === true;
    if (!agree) return err(res, 400, '请先阅读并同意返利规则');
    const existing = (await q(
      'SELECT * FROM referral_passes WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1', [req.user.id]
    )).rows[0];
    if (existing && existing.status === 'approved') return err(res, 400, '你已经签发过登机牌');
    if (existing && existing.status === 'pending') return err(res, 400, '申请已提交，请等待审核');
    const code = crypto.randomBytes(5).toString('hex');
    const id = cuid();
    await q(
      `INSERT INTO referral_passes(id, user_id, code, status, share_intent, style, applied_at)
       VALUES ($1,$2,$3,'pending',$4,'a',$5)`,
      [id, req.user.id, code,
       req.body?.shareIntent ? String(req.body.shareIntent).slice(0, 200) : null, now()]
    );
    send(res, 201, { pass: await referralSnapshot(req.user.id) });
  });

  r.post('/referral/style', requireAuth, async (req, res) => {
    const styles = ['a', 'b', 'c'];
    const style = styles.includes(String(req.body?.style)) ? String(req.body.style) : 'a';
    const row = (await q('SELECT 1 FROM referral_passes WHERE user_id = $1', [req.user.id])).rows[0];
    if (!row) return err(res, 404, '还没有登机牌');
    await q('UPDATE referral_passes SET style = $2 WHERE user_id = $1', [req.user.id, style]);
    send(res, 200, { pass: await referralSnapshot(req.user.id) });
  });

  // 平台管理员审核登机牌
  r.get('/admin/referral-passes', requireAuth, requireAdmin, async (req, res) => {
    const status = req.query.status ? String(req.query.status) : null;
    const params = [];
    let where = '';
    if (status) { params.push(status); where = `WHERE rp.status = $${params.length}`; }
    const rows = (await q(
      `SELECT rp.*, u.email, u.name FROM referral_passes rp JOIN users u ON u.id = rp.user_id
       ${where} ORDER BY rp.created_at DESC LIMIT 100`, params
    )).rows;
    send(res, 200, {
      passes: rows.map((x) => ({
        id: x.id, code: x.code, status: x.status, shareIntent: x.share_intent,
        appliedAt: x.applied_at, reviewedAt: x.reviewed_at,
        user: { id: x.user_id, name: x.name, email: x.email },
      })),
    });
  });

  r.post('/admin/referral-passes/:id', requireAuth, requireAdmin, async (req, res) => {
    const action = String(req.body?.action || '');
    if (!['approve', 'reject'].includes(action)) return err(res, 400, 'Invalid action');
    const row = (await q('SELECT * FROM referral_passes WHERE id = $1', [req.params.id])).rows[0];
    if (!row) return err(res, 404, '未找到');
    await q(
      `UPDATE referral_passes SET status = $2, reviewed_at = $3, reviewed_by = $4 WHERE id = $1`,
      [row.id, action === 'approve' ? 'approved' : 'rejected', now(), req.user.id]
    );
    send(res, 200, { pass: await referralSnapshot(row.user_id) });
  });

  return r;
}
