import { Router } from 'express';

/**
 * 通知 / 客服 / 兑换 / 站点 / 事件域（9 条）。
 *
 * `GET /api/events` 是 SSE：按用户私有频道 `u:<userId>` 推送，15 秒心跳，
 * 连接关闭时必须 `clearInterval` + `bus.off` —— 漏一个就是永不释放的定时器和监听器
 * （这条在验收里被专门验过一次）。
 */
export function createNotifyRouter(ctx) {
    const { requireAuth, q, send, err, cuid, now, FAIL, rateLimit, REDEEM_WINDOW_MS, tx, charge, bus, log } = ctx;

  const r = Router();

  // ---------------------------------------------------------------- 通知
  r.get('/notifications', requireAuth, async (req, res) => {
    const tab = String(req.query.tab || 'whatsNew');
    /* `published` 在 Postgres 里是 boolean，写成 `published = 1` 会抛
       「operator does not exist: boolean = integer」。
       更要命的是：旧版 Express 不接 async 抛错，这个异常变成 unhandledRejection，
       请求永远不返回 —— 前端表现为这个接口挂死到超时。
       布尔列一律用 true/false 比较。 */
    const { rows } = await q(
      `SELECT * FROM notifications WHERE published = true AND tab=$1
         AND (site_id IS NULL OR site_id = $2) ORDER BY created_at DESC LIMIT 50`,
      [tab, req.site?.id ?? null]);
    const reads = await q('SELECT notification_id FROM notification_reads WHERE user_id=$1', [req.user.id]);
    const readKeys = reads.rows.map((x) => x.notification_id);
    const unread = rows.filter((x) => !readKeys.includes(x.id)).length;
    // 注：早期版本这里写成 `tab === 'inbox' ? unread : unread`（两侧同值，是无效分支）。
    // 线上各 tab 的未读数口径都是「当前 tab 内未读」，保持一致即可。
    send(res, 200, { notifications: rows, unreadCount: unread, readKeys });
  });

  r.post('/notifications/read', requireAuth, async (req, res) => {
    const keys = Array.isArray(req.body?.readKeys) ? req.body.readKeys : [];   // 实测字段名 readKeys
    const known = (await q('SELECT id FROM notifications WHERE id = ANY($1)', [keys])).rows.map((x) => x.id);
    const unknown = keys.filter((k) => !known.includes(k));
    let recorded = 0;
    for (const id of known) {
      const ins = await q(
        `INSERT INTO notification_reads(user_id, notification_id) VALUES ($1,$2)
         ON CONFLICT DO NOTHING`, [req.user.id, id]);
      recorded += ins.rowCount;
    }
    send(res, 200, { ok: true, recorded, unknown });
  });

  // ---------------------------------------------------------------- 客服
  r.get('/support', requireAuth, async (req, res) => {
    const { rows } = await q('SELECT * FROM conversations WHERE user_id=$1', [req.user.id]);
    const conv = rows[0] || null;
    let messages = [];
    if (conv) {
      messages = (await q(
        'SELECT * FROM messages WHERE conversation_id=$1 ORDER BY created_at ASC LIMIT 200', [conv.id]
      )).rows.map((m) => ({
        id: m.id, senderType: m.sender_type, body: m.body, createdAt: m.created_at,
      }));
    }
    send(res, 200, {
      conversation: conv ? {
        id: conv.id, status: conv.status, userUnreadCount: conv.user_unread_count,
        lastMessageAt: conv.last_message_at, closedAt: conv.closed_at, createdAt: conv.created_at,
      } : null,
      messages,
    });
  });

  r.post('/support/messages', requireAuth, async (req, res) => {
    const body = req.body?.message;               // 实测字段名 message
    if (typeof body !== 'string' || !body.trim()) return err(res, 400, FAIL.needText);
    let conv = (await q('SELECT * FROM conversations WHERE user_id=$1', [req.user.id])).rows[0];
    if (!conv) {
      conv = (await q(
        `INSERT INTO conversations(id,user_id,status,last_message_at) VALUES ($1,$2,'open',now()) RETURNING *`,
        [cuid(), req.user.id])).rows[0];
    }
    const msg = (await q(
      `INSERT INTO messages(id,conversation_id,sender_type,sender_id,body)
       VALUES ($1,$2,'user',$3,$4) RETURNING *`,
      [cuid(), conv.id, req.user.id, body.trim()])).rows[0];
    await q('UPDATE conversations SET last_message_at=now(), updated_at=now() WHERE id=$1', [conv.id]);
    send(res, 201, {
      conversation: { id: conv.id, status: conv.status, userUnreadCount: conv.user_unread_count,
                      lastMessageAt: msg.created_at, closedAt: conv.closed_at,
                      createdAt: conv.created_at, updatedAt: msg.created_at },
      message: { id: msg.id, senderType: msg.sender_type, body: msg.body, createdAt: msg.created_at },
    });
  });

  // ---------------------------------------------------------------- 兑换码
  r.post('/redeem', requireAuth, async (req, res) => {
    const code = String(req.body?.code || '').trim();
    if (!code) return err(res, 400, FAIL.needCode);
    if (!(await rateLimit('redeem', req.user.id, 1, REDEEM_WINDOW_MS))) return err(res, 429, FAIL.rateLimited);
    const rc = (await q('SELECT * FROM redeem_codes WHERE code=$1', [code])).rows[0];
    const used = await q('SELECT 1 FROM redemptions WHERE user_id=$1 AND code=$2', [req.user.id, code]);
    // 这里只做「便宜的前置拒绝」：码不存在 / 本用户已用过 / 已过期。
    // 「剩余次数」不在这里判 —— 它必须放进事务里原子占位，见下面的注释。
    if (!rc || used.rowCount || (rc.expires_at && rc.expires_at < now()))
      return err(res, 400, FAIL.badCode);
    // 用 tx() 而不是 pool.connect() + 手写 BEGIN/COMMIT（原因见 routes/generate.js 提交路径的注释：
    // SQLite 单连接下会话式事务会绕过 db.js 的串行队列，并发时会互相提交对方的事务）。
    // 兑换是「加币 + 记一笔 + 计数 +1」三步，任何一步失败都必须整体回滚，否则同一码可重复兑换。
    let balance;
    try {
      balance = await tx(async (c) => {
        // 剩余次数必须在这里原子占位，不能在前置检查里读一下就算数：
        // max_uses=1 的码被 A、B 两个用户同时兑换时，两边的前置检查都会看到
        // used_count=0 而放行，最后 used_count 变成 2、码超发一次。
        // 单条条件 UPDATE + rowCount 才是原子的：抢不到名额就整体回滚。
        const slot = await c.query(
          `UPDATE redeem_codes SET used_count = used_count + 1
            WHERE code = $1 AND used_count < max_uses RETURNING used_count`, [code]);
        if (!slot.rowCount) {
          const e = new Error('兑换码已用尽');
          e.status = 400;
          throw e;
        }
        // 注意：charge 传负数 = 加币。redeem 的 amount 是正数，所以这里取负。
        const b = await charge(c, req.user.id, -rc.amount, 'redeem', rc.code, null);
        await c.query(
          `INSERT INTO redemptions(id,user_id,code,amount) VALUES ($1,$2,$3,$4)`,
          [cuid(), req.user.id, code, rc.amount]);
        return b;
      });
    } catch (e) {
      if (e?.status === 400) return err(res, 400, FAIL.badCode);   // 名额没抢到，与"码无效"同文案
      log.error('redeem.failed', { userId: req.user.id, code, err: e });
      return err(res, 500, FAIL.server);
    }
    send(res, 200, { amount: rc.amount, balance });
  });

  r.get('/redeem/history', requireAuth, async (req, res) => {
    const { rows } = await q(
      'SELECT * FROM redemptions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100', [req.user.id]);
    send(res, 200, { items: rows });
  });

  // ---------------------------------------------------------------- 站点 / 事件
  // 统一返回对象，而不是数据库里的原始字符串。
  // value 列在 PG 是 JSONB（node-pg 直接给对象）、SQLite 是 TEXT（给字符串），
  // 同一个接口两种形态。前端 AdminContactDock 按对象写 `settings.wechat.qrUrl`，
  // 拿到字符串时 TS 类型照样通过，运行到那里就 TypeError（整块悬浮窗崩掉）。
  r.get('/contact-settings', async (req, res) => {
    const { rows } = await q(`SELECT value FROM site_settings WHERE key='contact'`);
    const raw = rows[0]?.value;
    let settings = {};
    if (raw && typeof raw === 'object') {
      settings = raw;
    } else if (typeof raw === 'string' && raw) {
      try {
        settings = JSON.parse(raw);
      } catch {
        settings = {};
      }
    }
    send(res, 200, { settings });
  });

  r.post('/site/complaints', requireAuth, (req, res) => err(res, 404, FAIL.notFound));

  r.get('/events', requireAuth, (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write('event: connected\ndata: {}\n\n');
    const handler = ({ type, data }) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    bus.on(`u:${req.user.id}`, handler);                    // 实测：事件按用户私有
    const ping = setInterval(() => res.write(': ping\n\n'), 15_000);
    req.on('close', () => { clearInterval(ping); bus.off(`u:${req.user.id}`, handler); });
  });

  return r;
}
