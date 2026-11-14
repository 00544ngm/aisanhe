/**
 * 自有 OpenAI 兼容网关：`/v1/*`
 *
 * 与站内 `/api/v1/*`（生成类开放接口）分开：
 *   - 这里走的是「对话」线协议，路径与 OpenAI 完全一致，第三方 SDK 直接指过来就能用；
 *   - 鉴权同样用 `Authorization: Bearer`，key 仍存在 `api_keys`（wp_live_ / sk- 都认）；
 *   - 模型对外只暴露别名（model_pricing.alias），真实上游模型名不外泄；
 *   - 只做计量（api_usage_daily），扣费留在 P3，避免现在改钱包逻辑。
 *
 * 端点：
 *   GET  /v1/models
 *   POST /v1/chat/completions   （stream=true 走 SSE）
 */
import express from 'express';
import crypto from 'node:crypto';
import { query, tx } from './db.js';
import { enqueue } from './pipeline.js';
import { createWebhookDispatcher } from './webhook.js';
import { v1Gen } from './v1.js';
import { signMediaUrl } from './lib/media-access.js';
import { sharedRateLimit } from './lib/shared-rate-limit.js';
import {
  CHAT_MODELS,
  DEFAULT_CHAT_MODEL,
  resolveChatProviders,
  streamChat,
  completeChat,
} from './lib/chat-upstream.js';

const hashKey = (k) => crypto.createHash('sha256').update(k).digest('hex');
const nowIso = () => new Date().toISOString();
const day = () => nowIso().slice(0, 10);
const reqId = () => 'chatcmpl-' + crypto.randomBytes(12).toString('hex');

/** 默认别名表：别名 → 上游模型。管理台改价后以 model_pricing 为准。 */
const DEFAULT_ALIASES = [
  { alias: 'sanhe-chat-pro', upstream_model: 'claude-fable-5-1', unit: '1k_tokens', cost_price: 0.9, sell_price: 1.5 },
  { alias: 'sanhe-chat-flash', upstream_model: 'gemini-3.8-flash', unit: '1k_tokens', cost_price: 0.05, sell_price: 0.12 },
  { alias: 'sanhe-chat-reason', upstream_model: 'gpt-5.6', unit: '1k_tokens', cost_price: 1.2, sell_price: 2.0 },
  { alias: 'sanhe-image-2', upstream_model: 'image-2', unit: 'image', cost_price: 0.8, sell_price: 1.2 },
  { alias: 'sanhe-image-3', upstream_model: 'image-3', unit: 'image', cost_price: 0.8, sell_price: 1.2 },
  { alias: 'sanhe-video-h3', upstream_model: 'h3-1', unit: 'second', cost_price: 3, sell_price: 3.6 },
];

async function ensureSeed() {
  for (const a of DEFAULT_ALIASES) {
    await query(
      `INSERT INTO model_pricing(id, alias, provider_id, upstream_model, unit, cost_price, sell_price, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'active',$8,$8)
       ON CONFLICT(alias) DO NOTHING`,
      [`mp_${a.alias}`, a.alias, 'provider-newapi', a.upstream_model, a.unit, a.cost_price, a.sell_price, nowIso()],
    ).catch(() => {});
  }
}

let seedPromise = null;
/** 只播种一次；并发请求共用同一个 promise，进程内失败可重试 */
function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = ensureSeed().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

async function loadAliases() {
  const rows = (await query(`SELECT * FROM model_pricing WHERE status = 'active' ORDER BY alias`)).rows;
  const map = new Map();
  for (const r of rows) map.set(r.alias, r);
  return map;
}

async function requireKey(req, res, next) {
  const auth = String(req.headers.authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return res.status(401).json({ error: { message: '缺少 API key', type: 'invalid_request_error', code: 'unauthorized' } });
  const { rows } = await query(`SELECT * FROM api_keys WHERE key_hash = $1 AND revoked_at IS NULL`, [hashKey(m[1].trim())]);
  const key = rows[0];
  if (!key) return res.status(401).json({ error: { message: 'key 无效或已撤销', type: 'invalid_request_error', code: 'unauthorized' } });
  if (key.expires_at && new Date(key.expires_at) < new Date())
    return res.status(401).json({ error: { message: 'key 已过期', type: 'invalid_request_error', code: 'unauthorized' } });
  req.apiKey = { id: key.id, userId: key.user_id, dailyCap: key.daily_cap };
  // 每分钟每 Key 限流：日上限挡总量，这里挡瞬时打满
  const max = Math.max(1, Number(process.env.V1_RATE_MAX || 60));
  if (!(await sharedRateLimit({ bucket: 'v1:key', key: key.id, max, windowMs: 60_000 }, () => true))) {
    return res.status(429).json({
      error: { message: `请求过于频繁（每分钟最多 ${max} 次）`, type: 'rate_limit_error', code: 'rate_limited' },
    });
  }
  next();
}

let modelUsageReady = null;
async function ensureModelUsageTable() {
  if (!modelUsageReady) {
    modelUsageReady = query(
      `CREATE TABLE IF NOT EXISTS api_usage_model_daily(
         key_id TEXT NOT NULL, day TEXT NOT NULL, alias TEXT NOT NULL,
         calls BIGINT NOT NULL DEFAULT 0, prompt_tokens BIGINT NOT NULL DEFAULT 0,
         completion_tokens BIGINT NOT NULL DEFAULT 0, credits BIGINT NOT NULL DEFAULT 0,
         PRIMARY KEY(key_id, day, alias))`,
    ).catch(() => { modelUsageReady = null; });
  }
  return modelUsageReady;
}

async function bumpModelUsage(keyId, alias, prompt, completion, credits) {
  await ensureModelUsageTable();
  await query(
    `INSERT INTO api_usage_model_daily(key_id, day, alias, calls, prompt_tokens, completion_tokens, credits)
     VALUES ($1,$2,$3,1,$4,$5,$6)
     ON CONFLICT(key_id, day, alias) DO UPDATE SET
       calls = api_usage_model_daily.calls + 1,
       prompt_tokens = api_usage_model_daily.prompt_tokens + $4,
       completion_tokens = api_usage_model_daily.completion_tokens + $5,
       credits = api_usage_model_daily.credits + $6`,
    [keyId, day(), alias, prompt, completion, credits],
  );
}

async function bumpUsage(keyId, usage, charged = 0, alias = '') {
  const prompt = Number(usage?.prompt_tokens || 0);
  const completion = Number(usage?.completion_tokens || 0);
  const credits = Number(charged || 0);
  if (alias) {
    await bumpModelUsage(keyId, alias, prompt, completion, credits).catch(() => {});
  }
  await query(
    `INSERT INTO api_usage_daily(key_id, day, calls, prompt_tokens, completion_tokens, credits)
     VALUES ($1,$2,1,$3,$4,$5)
     ON CONFLICT(key_id, day) DO UPDATE SET
       calls = calls + 1,
       prompt_tokens = prompt_tokens + $3,
       completion_tokens = completion_tokens + $4,
       credits = credits + $5`,
    [keyId, day(), prompt, completion, credits],
  ).catch(async () => {
    // pg 分支没有 RETURNING 冲突语法差异时退化为先查后写
    const cur = (await query(`SELECT * FROM api_usage_daily WHERE key_id = $1 AND day = $2`, [keyId, day()])).rows[0];
    if (cur) {
      await query(
        `UPDATE api_usage_daily SET calls = calls + 1, prompt_tokens = prompt_tokens + $3,
                completion_tokens = completion_tokens + $4, credits = credits + $5
         WHERE key_id = $1 AND day = $2`, [keyId, day(), prompt, completion, credits]);
    } else {
      await query(`INSERT INTO api_usage_daily(key_id, day, calls, prompt_tokens, completion_tokens, credits) VALUES ($1,$2,1,$3,$4,$5)`,
        [keyId, day(), prompt, completion, credits]);
    }
  });
}

async function usedToday(keyId) {
  const r = (await query(`SELECT calls FROM api_usage_daily WHERE key_id = $1 AND day = $2`, [keyId, day()])).rows[0];
  return Number(r?.calls || 0);
}

/**
 * 按售价扣元宝：sell_price 的单位是「元宝 / 1K tokens」，
 * 网页积分 = 元宝 × 10，因此 credits = round(tokens/1000 × sell × 10)，
 * 不足 1 积分按 1 积分计（避免小额调用完全不记账）。
 */
function chargeCredits(usage, sellPrice) {
  const tokens = Number(usage?.prompt_tokens || 0) + Number(usage?.completion_tokens || 0);
  if (!tokens) return 0;
  return Math.max(1, Math.ceil((tokens / 1000) * Number(sellPrice || 0) * 10));
}

async function chargeChat(key, usage, alias, sellPrice) {
  const amount = chargeCredits(usage, sellPrice);
  if (!amount) return { charged: 0, balance: null };
  const id = 'cl_' + crypto.randomBytes(9).toString('hex');
  let balance = null;
  await tx(async (c) => {
    const u = (await c.query('SELECT credits FROM users WHERE id = $1', [key.userId])).rows[0];
    const current = Number(u?.credits || 0);
    balance = Math.max(0, current - amount);
    await c.query('UPDATE users SET credits = $2 WHERE id = $1', [key.userId, balance]);
    await c.query(
      `INSERT INTO credit_logs(id,user_id,delta,balance,kind,ref_id,meta)
       VALUES ($1,$2,$3,$4,'api-chat',$5,$6)`,
      [id, key.userId, -amount, balance, key.id, JSON.stringify({ via: 'v1', keyId: key.id, alias })],
    );
    await c.query(
      `UPDATE api_usage_daily SET credits = credits + $3 WHERE key_id = $1 AND day = $2`,
      [key.id, day(), amount],
    );
  });
  return { charged: amount, balance };
}

function normalizeMessages(body) {
  const list = Array.isArray(body?.messages) ? body.messages : [];
  return list
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant' || m.role === 'system'))
    .slice(-40)
    .map((m) => ({
      role: m.role,
      content: typeof m.content === 'string'
        ? m.content.slice(0, 8000)
        : Array.isArray(m.content)
          ? m.content.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').slice(0, 8000)
          : '',
    }));
}

export function createChatGatewayRouter() {
  const r = express.Router();
  // 与 /api/v1 共用同一张 webhook_deliveries 表；投递调度由 v1.js 那个实例统一负责，
  // 这里只负责把新网关任务入队（重复注册 schedule 会导致同一行被并发投递两次）。
  const webhooks = createWebhookDispatcher({
    q: query,
    cuid: (prefix = '') => prefix + crypto.randomBytes(9).toString('hex'),
    project: v1Gen,
  });

  r.get('/models', requireKey, async (req, res) => {
    await ensureSeeded().catch(() => {});
    const aliases = await loadAliases();
    const data = [...aliases.values()].map((a) => ({
      id: a.alias,
      object: 'model',
      created: Math.floor(Date.parse(a.created_at || nowIso()) / 1000) || 0,
      owned_by: 'sanhe',
      pricing: { unit: a.unit, cost: Number(a.cost_price), sell: Number(a.sell_price) },
    }));
    res.json({ object: 'list', data });
  });

  r.post('/chat/completions', requireKey, async (req, res) => {
    await ensureSeeded().catch(() => {});
    const cap = req.apiKey.dailyCap;
    if (cap !== null && cap !== undefined && (await usedToday(req.apiKey.id)) >= Number(cap)) {
      return res.status(429).json({ error: { message: '当日调用上限已用完', type: 'rate_limit_error', code: 'daily_cap_exceeded' } });
    }

    const body = req.body || {};
    const aliases = await loadAliases();
    const wanted = String(body.model || '').trim();
    let upstream = null;
    let alias = wanted;
    if (aliases.has(wanted)) upstream = aliases.get(wanted).upstream_model;
    else if (CHAT_MODELS.has(wanted)) upstream = wanted;           // 允许直接写真实模型名（内部/调试）
    else return res.status(400).json({
      error: {
        message: `未知模型 ${wanted || '(空)'}，可用：${[...aliases.keys()].join(', ')}`,
        type: 'invalid_request_error',
        code: 'model_not_found',
      },
    });
    if (!aliases.has(alias)) alias = null;

    const messages = normalizeMessages(body);
    if (!messages.some((m) => m.role === 'user')) {
      return res.status(400).json({ error: { message: 'messages 里至少需要一条 user 内容', type: 'invalid_request_error', code: 'invalid_request' } });
    }

    const providers = await resolveChatProviders(query);
    if (!providers.length) {
      return res.status(503).json({ error: { message: '没有可用的上游渠道（检查 providers 与凭据环境变量）', type: 'server_error', code: 'no_provider' } });
    }

    const modelLabel = upstream || DEFAULT_CHAT_MODEL;
    const id = reqId();
    const created = Math.floor(Date.now() / 1000);
    const priceRow = alias ? aliases.get(alias) : null;
    const sellPrice = Number(priceRow?.sell_price || 0);

    const wallet = (await query('SELECT credits FROM users WHERE id = $1', [req.apiKey.userId])).rows[0];
    if (Number(wallet?.credits || 0) < 1) {
      return res.status(402).json({ error: { message: '元宝不足，请先充值', type: 'insufficient_quota', code: 'insufficient_credits' } });
    }

    if (body.stream === true) {
      res.status(200).set({
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      });
      const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
      send({ id, object: 'chat.completion.chunk', created, model: alias || modelLabel, choices: [{ index: 0, delta: { role: 'assistant' }, finish_reason: null }] });
      try {
        const out = await streamChat({
          providers,
          model: modelLabel,
          messages,
          onDelta: (delta) => send({ id, object: 'chat.completion.chunk', created, model: alias || modelLabel, choices: [{ index: 0, delta: { content: delta }, finish_reason: null }] }),
          signal: req.signal,
        });
        send({ id, object: 'chat.completion.chunk', created, model: alias || modelLabel, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: out.usage || null });
        res.write('data: [DONE]\n\n');
        res.end();
        await bumpUsage(req.apiKey.id, out.usage, 0, alias || modelLabel).catch(() => {});
        await chargeChat(req.apiKey, out.usage, alias || modelLabel, sellPrice).catch(() => {});
      } catch (error) {
        send({ id, object: 'chat.completion.chunk', created, model: alias || modelLabel, choices: [{ index: 0, delta: {}, finish_reason: 'error' }], error: { message: String(error?.message || error) } });
        res.write('data: [DONE]\n\n');
        res.end();
      }
      return;
    }

    try {
      const out = await completeChat({ providers, model: modelLabel, messages, signal: req.signal });
      await bumpUsage(req.apiKey.id, out.usage, 0, alias || modelLabel).catch(() => {});
      const billed = await chargeChat(req.apiKey, out.usage, alias || modelLabel, sellPrice).catch(() => ({ charged: 0, balance: null }));
      if (billed.charged) res.set('x-sanhe-charged', String(billed.charged));
      res.json({
        id,
        object: 'chat.completion',
        created,
        model: alias || modelLabel,
        choices: [{ index: 0, message: { role: 'assistant', content: out.text }, finish_reason: 'stop' }],
        usage: out.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        credits: billed.charged,
      });
    } catch (error) {
      res.status(502).json({ error: { message: `上游调用失败：${String(error?.message || error)}`, type: 'upstream_error', code: 'upstream_failed' } });
    }
  });

  // ---------------------------------------------------------------- 图像 / 视频（异步任务）
  const createTask = (kind) => async (req, res) => {
    await ensureSeeded().catch(() => {});
    const body = req.body || {};
    const wanted = String(body.model || '').trim();
    const aliases = await loadAliases();
    const row = aliases.get(wanted);
    if (!row || (kind === 'image' ? row.unit !== 'image' : row.unit !== 'second')) {
      const list = [...aliases.values()].filter((a) => (kind === 'image' ? a.unit === 'image' : a.unit === 'second')).map((a) => a.alias);
      return res.status(400).json({ error: { message: `未知模型 ${wanted || '(空)'}，可用：${list.join(', ') || '(无)'}`, type: 'invalid_request_error', code: 'model_not_found' } });
    }
    const prompt = String(body.prompt || '').trim();
    if (!prompt) return res.status(400).json({ error: { message: 'prompt 不能为空', type: 'invalid_request_error', code: 'invalid_request' } });

    const duration = kind === 'video' ? Math.max(1, Math.min(30, Number(body.duration || 5))) : null;
    const cb = String(body.callbackUrl || '').trim();
    if (cb) {
      const isLocalCb = process.env.WEBHOOK_ALLOW_LOCAL === '1'
        && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(cb);
      if (!isLocalCb && !/^https:\/\//.test(cb)) {
        return res.status(400).json({ error: { message: 'callbackUrl 必须是公网 https 地址', type: 'invalid_request_error', code: 'invalid_request' } });
      }
      if (cb.length > 2000) {
        return res.status(400).json({ error: { message: 'callbackUrl 过长', type: 'invalid_request_error', code: 'invalid_request' } });
      }
    }
    const sell = Number(row.sell_price || 0);
    const coins = kind === 'video' ? sell * duration : sell;
    const credits = Math.max(1, Math.round(coins * 10));

    const wallet = (await query('SELECT credits FROM users WHERE id = $1', [req.apiKey.userId])).rows[0];
    if (Number(wallet?.credits || 0) < credits) {
      return res.status(402).json({ error: { message: '元宝不足，请先充值', type: 'insufficient_quota', code: 'insufficient_credits' } });
    }

    const id = 'gen_' + crypto.randomBytes(12).toString('hex');
    await tx(async (c) => {
      await c.query(
        `INSERT INTO generations(id,user_id,api_key_id,type,model,prompt,status,progress,
                                 output_type,ratio,quality,duration,cost_credits,site_id)
         VALUES ($1,$2,$3,$4,$5,$6,'processing',0,$7,$8,$9,$10,$11,$12)`,
        [id, req.apiKey.userId, req.apiKey.id, kind, row.upstream_model, prompt,
          kind === 'video' ? 'videoUrl' : 'imageUrl', String(body.size || body.ratio || '1:1'),
          String(body.quality || 'hd'), duration, credits, req.apiKey.siteId ?? null],
      );
      const r = await c.query(`UPDATE users SET credits = credits - $2 WHERE id = $1 RETURNING credits`, [req.apiKey.userId, credits]);
      await c.query(
        `INSERT INTO credit_logs(id,user_id,delta,balance,kind,ref_id,meta)
         VALUES ($1,$2,$3,$4,'api-task',$5,$6)`,
        ['cl_' + crypto.randomBytes(9).toString('hex'), req.apiKey.userId, -credits, r.rows[0].credits, id,
          JSON.stringify({ via: 'v1', keyId: req.apiKey.id, alias: row.alias })],
      );
    });
    if (cb) await webhooks.enqueue({ generationId: id, apiKeyId: req.apiKey.id, callbackUrl: cb });
    await enqueue(id);
    await bumpUsage(req.apiKey.id, null, credits, row.alias).catch(() => {});
    res.status(202).json({ id, object: kind === 'image' ? 'image.generation' : 'video.generation', status: 'processing', model: row.alias, credits });
  };

  r.post('/images/generations', requireKey, createTask('image'));
  r.post('/videos/generations', requireKey, createTask('video'));

  const getTask = async (req, res) => {
    const g = (await query('SELECT * FROM generations WHERE id = $1 AND user_id = $2', [req.params.id, req.apiKey.userId])).rows[0];
    if (!g) return res.status(404).json({ error: { message: '任务不存在', type: 'invalid_request_error', code: 'not_found' } });
    res.json({
      id: g.id,
      object: g.type === 'video' ? 'video.generation' : 'image.generation',
      status: g.status,
      progress: g.progress,
      model: g.model,
      prompt: g.prompt,
      credits: g.cost_credits,
      url: g.result_url ? signMediaUrl(g.result_url) : null,
      thumbUrl: g.thumb_url ? signMediaUrl(g.thumb_url) : null,
      error: g.error || null,
      createdAt: g.created_at,
      completedAt: g.completed_at || null,
    });
  };
  r.get('/tasks/:id', requireKey, getTask);
  r.get('/images/generations/:id', requireKey, getTask);
  r.get('/videos/generations/:id', requireKey, getTask);

  return r;
}

