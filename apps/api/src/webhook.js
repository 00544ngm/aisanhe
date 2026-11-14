/**
 * v1 Webhook 投递器（官方文档 §7）
 *
 *   - 任务进入终态时 POST 到 callbackUrl
 *   - 请求头：X-Sanhe-Event / X-Sanhe-Delivery / X-Sanhe-Timestamp / X-Sanhe-Signature
 *     （同时保留旧的 X-Wangpai-* 头，便于已接入方平滑过渡）
 *   - 签名：sha256=<HMAC-SHA256(`${timestamp}.${rawBody}`, webhookSecret)>
 *   - 2xx 视为成功；否则按 2/4/8/16/32/64/128 秒退避重试，最多 8 次
 *   - 投递前做 SSRF 校验；命中私网判定为"永久失败"，不再重试
 *   - webhookSecret 由服务端生成，通过 GET /api/v1/account 可读
 */
import crypto from 'node:crypto';
import { assertPublicUrl } from './v1-media.js';

const RETRY_DELAYS_MS = [0, 2_000, 4_000, 8_000, 16_000, 32_000, 64_000, 128_000];
const MAX_ATTEMPTS = 8;
const ALLOW_LOCAL = process.env.WEBHOOK_ALLOW_LOCAL === '1';   // 本地验收用，允许 http://127.0.0.1

export function createWebhookDispatcher({ q, cuid, project, log = console.log }) {
  const timers = new Map();

  function hmac(secret, text) {
    return crypto.createHmac('sha256', secret).update(text).digest('hex');
  }

  async function ensureSecret(apiKeyId) {
    if (!apiKeyId) return null;
    const k = (await q('SELECT webhook_secret FROM api_keys WHERE id = $1', [apiKeyId])).rows[0];
    if (!k) return null;
    if (k.webhook_secret) return k.webhook_secret;
    const secret = 'whsec_' + crypto.randomBytes(24).toString('base64url');
    await q('UPDATE api_keys SET webhook_secret = $2 WHERE id = $1', [apiKeyId, secret]);
    return secret;
  }

  /** 提交任务时登记一条待投递记录 */
  async function enqueue({ generationId, apiKeyId, callbackUrl, event = 'generation.done' }) {
    if (!callbackUrl) return null;
    const id = cuid();
    await q(
      `INSERT INTO webhook_deliveries(id, generation_id, api_key_id, callback_url, event, status, attempts, next_attempt_at)
       VALUES ($1,$2,$3,$4,$5,'pending',0,$6)`,
      [id, generationId, apiKeyId, callbackUrl, event, new Date().toISOString()]
    );
    return id;
  }

  function scheduleAt(id, delayMs) {
    if (timers.has(id)) clearTimeout(timers.get(id));
    const t = setTimeout(() => { timers.delete(id); run(id).catch((e) => log('[webhook] run error', e?.message)); }, delayMs);
    if (t.unref) t.unref();
    timers.set(id, t);
  }

  /** 立刻投递一次；按结果决定是否安排重试 */
  async function run(deliveryId) {
    // 原子认领：多个调度器（/api/v1 与 /v1 各注册一次）可能同时 schedule 同一行，
    // 只有把 pending 改成 sending 成功的那一次才真正投递，避免重复回调。
    const claim = await q(
      `UPDATE webhook_deliveries SET status='sending' WHERE id=$1 AND status='pending' RETURNING id`,
      [deliveryId]
    );
    if (!claim.rows.length) return { ok: false, reason: 'not-pending' };
    const row = (await q('SELECT * FROM webhook_deliveries WHERE id = $1', [deliveryId])).rows[0];
    if (!row || row.status === 'delivered' || row.status === 'dead') return { ok: false, reason: 'not-pending' };

    const gen = (await q('SELECT * FROM generations WHERE id = $1', [row.generation_id])).rows[0];
    if (!gen) {
      await q(`UPDATE webhook_deliveries SET status='dead', last_error='generation missing' WHERE id=$1`, [row.id]);
      return { ok: false, reason: 'generation-missing' };
    }

    // 地址校验（本地验收可放行 127.0.0.1）
    const isLocalAllowed = ALLOW_LOCAL && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(row.callback_url);
    if (!isLocalAllowed) {
      const chk = await assertPublicUrl(row.callback_url);
      if (!chk.ok) {
        await q(`UPDATE webhook_deliveries SET status='dead', attempts=$2, last_error=$3 WHERE id=$1`,
          [row.id, row.attempts + 1, `blocked: ${chk.why}`]);
        return { ok: false, reason: 'blocked', why: chk.why };
      }
    }

    const secret = await ensureSecret(row.api_key_id);
    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({
      event: row.event,
      deliveryId: row.id,
      generation: project ? project(gen) : { id: gen.id, status: gen.status },
      deliveredAt: new Date().toISOString(),
    });
    const signature = secret ? `sha256=${hmac(secret, `${timestamp}.${body}`)}` : null;

    const attempts = row.attempts + 1;
    let ok = false; let errText = null; let statusCode = null;
    try {
      const res = await fetch(row.callback_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sanhe-Event': row.event,
          'X-Sanhe-Delivery': row.id,
          'X-Sanhe-Timestamp': String(timestamp),
          ...(signature ? { 'X-Sanhe-Signature': signature } : {}),
          // 旧品牌头保持同时下发，避免已接入方的验签代码失效。
          'X-Wangpai-Event': row.event,
          'X-Wangpai-Delivery': row.id,
          'X-Wangpai-Timestamp': String(timestamp),
          ...(signature ? { 'X-Wangpai-Signature': signature } : {}),
        },
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000),
      });
      statusCode = res.status;
      ok = res.status >= 200 && res.status < 300;
      if (!ok) errText = `HTTP ${res.status}`;
    } catch (e) {
      errText = e?.name === 'TimeoutError' ? 'timeout' : String(e?.message || e);
    }

    if (ok) {
      await q(
        `UPDATE webhook_deliveries SET status='delivered', attempts=$2, delivered_at=$3, response_status=$4, last_error=NULL WHERE id=$1`,
        [row.id, attempts, new Date().toISOString(), statusCode]
      );
      return { ok: true, attempts, statusCode };
    }

    const dead = attempts >= MAX_ATTEMPTS;
    const delay = RETRY_DELAYS_MS[Math.min(attempts, RETRY_DELAYS_MS.length - 1)];
    await q(
      `UPDATE webhook_deliveries SET status=$2, attempts=$3, last_error=$4, response_status=$5, next_attempt_at=$6 WHERE id=$1`,
      [row.id, dead ? 'dead' : 'pending', attempts, errText, statusCode,
       dead ? null : new Date(Date.now() + delay).toISOString()]
    );
    if (!dead) scheduleAt(row.id, delay);
    return { ok: false, attempts, statusCode, error: errText, retryInMs: dead ? null : delay };
  }

  /** 任务终态后调用（不阻塞响应） */
  async function schedule(generationId) {
    const rows = (await q(
      `SELECT id FROM webhook_deliveries WHERE generation_id = $1 AND status = 'pending'`, [generationId]
    )).rows;
    rows.forEach((r) => scheduleAt(r.id, 0));
    return rows.length;
  }

  /** 启动时恢复未完成的重试 */
  async function resumePending() {
    // 上次进程被中断时可能停在 'sending'，启动阶段统一回收（单进程部署，不会误伤在途请求）
    await q(`UPDATE webhook_deliveries SET status = 'pending' WHERE status = 'sending'`);
    const rows = (await q(
      `SELECT id, next_attempt_at FROM webhook_deliveries WHERE status = 'pending'`
    )).rows;
    for (const r of rows) {
      const delay = r.next_attempt_at ? Math.max(0, new Date(r.next_attempt_at) - Date.now()) : 0;
      scheduleAt(r.id, delay);
    }
    return rows.length;
  }

  async function stats() {
    const rows = (await q(
      `SELECT status, count(*) AS n FROM webhook_deliveries GROUP BY status`
    )).rows;
    return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
  }

  return { enqueue, schedule, run, resumePending, stats, ensureSecret, hmac };
}
