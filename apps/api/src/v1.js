/**
 * 开放 API `/api/v1/*` —— 按官方规格（recon/api_v1_docs/docs.md）+ 实测对账报告实现
 *
 * 与网页端刻意不同的三处（都是实测/文档确认的）：
 *   1) 鉴权      ：Authorization: Bearer wp_live_…（不接受网页 cookie）
 *   2) 错误约定  ：{"error":"…","code":"…"}（网页端只有中文 error）
 *   3) 单位      ：cost / account.credits 是「元宝」= 网页端积分 ÷ 10
 *
 * 已实现端点：
 *   GET  /api/v1/models                 模型目录（= key 可用模型）
 *   POST /api/v1/uploads                JSON{url,model} 换取站内地址（含 SSRF 逐跳校验）
 *   POST /api/v1/generations            提交（202 + Idempotency-Key 幂等 + 扣费）
 *   GET  /api/v1/generations            分页列表（limit≤100、cursor、status 过滤）
 *   GET  /api/v1/generations/:id        单任务（15 字段投影，含 bucketKey）
 *   GET  /api/v1/account                余额 / 当日额度 / webhookSecret
 *   GET  /api/v1/credits                默认 403（需 key 授予 credits scope）
 *   GET  /api/v1/usage?month=YYYY-MM    逐日用量
 *   GET  /api/v1/docs · /docs.md        文档（公开，无需鉴权）
 */
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { query, tx } from './db.js';
import {
  sniffMedia, validateReferenceVideo, chargeUploadBudget,
  MAX_UPLOAD_BYTES,
  // SSRF 守卫只留一份实现（v1-media.js）。这里原来有一份自己的
  // isForbiddenIp/assertPublicUrl/fetchPublic，IPv6 分支没展开
  // ::ffff:127.0.0.1 这类映射地址，于是 http://[::ffff:127.0.0.1]:3296/
  // 能打到本机内部服务上 —— 与 webhook 那条路径同型，修一处漏一处。
  assertPublicUrl, fetchPublic,
} from './v1-media.js';
import { createWebhookDispatcher } from './webhook.js';
import { enqueue, onGenerationSettled } from './pipeline.js';
import { intParam } from './lib/query.js';
import { signMediaUrl } from './lib/media-access.js';
import { sharedRateLimit } from './lib/shared-rate-limit.js';

const MODELS = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, '..', 'data', 'models.json'), 'utf8')
).models;

const UNIT = 10;               // 网页端积分 = 元宝 × 10（实测）
const RATE = { submit: 100, query: 120, upload: 100 };   // 次/分钟（文档 §1）

// ---------------------------------------------------------------- 工具
const nowIso = () => new Date().toISOString();
const cuid = () => 'c' + Date.now().toString(36) + crypto.randomBytes(9).toString('hex').slice(0, 16);
const v1err = (res, status, code, message, extra = {}) => res.status(status).json({ error: message, code, ...extra });
const hashKey = (k) => crypto.createHash('sha256').update(k).digest('hex');

const buckets = new Map();
async function rateLimited(bucketKey, limit, windowMs = 60_000) {
  return !(await sharedRateLimit(
    { bucket: 'v1', key: bucketKey, max: limit, windowMs },
    () => {
      const t = Date.now();
      const arr = (buckets.get(bucketKey) || []).filter((ts) => t - ts < windowMs);
      arr.push(t);
      buckets.set(bucketKey, arr);
      return arr.length <= limit;
    },
  ));
}

// 真实字节嗅探（文档 §5：格式以文件真实字节为准，不支持 SVG/GIF/BMP/HEIC/AVIF/TIFF）
// 实现在 v1-media.js 的 sniffMedia()；此处原有一份重复的 SNIFF 表，无人引用，已删。


// ---------------------------------------------------------------- 鉴权
async function requireApiKey(req, res, next) {
  const auth = String(req.headers.authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return v1err(res, 401, 'unauthorized', 'key 缺失 / 无效 / 已作废 / 已停用');
  const { rows } = await query(
    `SELECT * FROM api_keys WHERE key_hash = $1 AND revoked_at IS NULL`, [hashKey(m[1].trim())]
  );
  const key = rows[0];
  if (!key) return v1err(res, 401, 'unauthorized', 'key 缺失 / 无效 / 已作废 / 已停用');
  if (key.expires_at && new Date(key.expires_at) < new Date())
    return v1err(res, 401, 'unauthorized', 'key 已过期');
  req.apiKey = {
    id: key.id,
    userId: key.user_id,
    siteId: key.site_id ?? null,
    scopes: String(key.scopes || '[]').replace(/^\[|\]$/g, '').split(',').map((s) => s.replace(/["\s]/g, '')).filter(Boolean),
    dailyCap: key.daily_cap,
    minuteCap: key.minute_cap,
    webhookSecret: key.webhook_secret,
  };
  next();
}

const requireScope = (scope) => (req, res, next) =>
  req.apiKey.scopes.includes(scope)
    ? next()
    : v1err(res, 403, 'forbidden', 'key 有效但没有该接口需要的能力');

// ---------------------------------------------------------------- 投影 / 计价
const flightCoin = (webCredits) => Math.round((Number(webCredits) / UNIT) * 100) / 100;

/** v1 的 Generation 投影：15 字段（比网页端少 type/projectId/completedAt…，多 bucketKey） */
export function v1Gen(g) {
  const base = (process.env.PUBLIC_BASE_URL || 'http://127.0.0.1:3201').replace(/\/$/, '');
  const abs = (u) => (u && u.startsWith('/') ? base + u : u);
  return {
    id: g.id,
    status: g.status,
    progress: g.progress,
    model: g.model,
    prompt: g.prompt,
    duration: g.duration,
    ratio: g.ratio,
    quality: g.quality,
    outputType: g.output_type,
    cost: flightCoin(g.cost_credits),          // 元宝（= 网页积分 / 10）
    createdAt: g.created_at,
    resultUrl: abs(signMediaUrl(g.result_url)),
    thumbUrl: abs(signMediaUrl(g.thumb_url)),
    mediaExpiresAt: g.media_expires_at,
    bucketKey: g.bucket_key ?? null,
    ...(g.status === 'failed' ? { error: g.error, errorMessage: g.error } : {}),
  };
}

// Webhook 投递器（用 v1 的投影作为载荷）
const webhooks = createWebhookDispatcher({ q: query, cuid, project: v1Gen });
export const resumeWebhooks = () => webhooks.resumePending();
// 任务结算（成功或失败）后投递 webhook
onGenerationSettled((generationId) => webhooks.schedule(generationId));



/** 参考素材归一：images[] 数组 / 逐槽键名 · 显式字段优先 · @N 稠密编号校验 */
function normalizeReferenceInputs(model, input) {
  const fields = model.inputs || [];
  const slotsOf = (type) => fields.filter((f) => f.type === type);
  const imgSlots = slotsOf('imageUrl');
  const vidSlots = slotsOf('videoUrl');
  const audSlots = slotsOf('audioUrl');
  const out = { ...input };

  if (input.images !== undefined) {
    if (!Array.isArray(input.images) || input.images.length === 0)
      return { error: 'images 必须是非空数组' };
    if (!imgSlots.length) return { error: '该模型没有参考图槽位' };
    if (input.images.length > imgSlots.length)
      return { error: `images 长度超过该模型的参考图槽位数（${imgSlots.length}）` };
    for (const u of input.images) {
      if (typeof u !== 'string' || !u.trim()) return { error: 'images 的元素必须是非空字符串' };
    }
    input.images.forEach((u, i) => {
      const slot = imgSlots[i];
      if (out[slot.id] === undefined || out[slot.id] === null || out[slot.id] === '') out[slot.id] = u;  // 显式字段优先
    });
    delete out.images;
  }

  // 参考素材键必须落在该模型声明的槽位内（如 9 槽模型传 image_url_10 → 400）
  const refIds = new Set([...imgSlots, ...vidSlots, ...audSlots].map((f) => f.id));
  for (const k of Object.keys(out)) {
    if (/^(image|video|audio)_?url(_\d+)?$/i.test(k) && !refIds.has(k))
      return { error: `参考素材键 ${k} 超出该模型声明的槽位` };
  }

  // 逐槽显式值校验
  for (const k of Object.keys(out)) {
    if (!refIds.has(k)) continue;
    const v = out[k];
    if (v === null || v === undefined || v === '') continue;
    if (typeof v !== 'string') return { error: `参考素材 ${k} 必须是字符串 URL` };
  }

  // @N 稠密编号：图 → 视频 → 音频
  const ordered = [
    ...imgSlots.map((f) => out[f.id]).filter(Boolean),
    ...vidSlots.map((f) => out[f.id]).filter(Boolean),
    ...audSlots.map((f) => out[f.id]).filter(Boolean),
  ];
  const usedImg = imgSlots.filter((f) => out[f.id]).length;
  const usedVid = vidSlots.filter((f) => out[f.id]).length;
  const usedAud = audSlots.filter((f) => out[f.id]).length;
  const prompt = String(out.prompt || '');
  for (const m of prompt.matchAll(/@(\d+)/g)) {
    const idx = Number(m[1]);
    if (!Number.isInteger(idx) || idx < 1 || idx > ordered.length)
      return { error: `提示词引用了不存在的参考素材 @${idx}（本次提交共 ${ordered.length} 个）` };
  }
  return {
    inputs: out,
    refs: { total: ordered.length, images: usedImg, videos: usedVid, audios: usedAud,
            slots: { images: imgSlots.length, videos: vidSlots.length, audios: audSlots.length } },
    videoKeys: vidSlots.filter((f) => out[f.id]).map((f) => ({ id: f.id, url: out[f.id], min: f.minSec ?? null, max: f.maxSec ?? null })),
  };
}

/** 模型是否支持人脸开关（目录里没有该维度时，按 inputs 是否声明 facePreset 判断） */
function supportsFaceMode(model) {
  return (model.inputs || []).some((f) => /face/i.test(f.id))
      || (model.capabilities || []).some((c) => /face/i.test(c));
}

/** multipart/form-data 最小解析器（只取第一个 file 部分） */
function parseMultipart(buf, boundary) {
  const delim = Buffer.from('--' + boundary);
  const parts = [];
  let idx = buf.indexOf(delim);
  while (idx !== -1) {
    const next = buf.indexOf(delim, idx + delim.length);
    if (next === -1) break;
    const seg = buf.subarray(idx + delim.length, next);
    const he = seg.indexOf('\r\n\r\n');
    if (he > 0) {
      const headers = seg.subarray(0, he).toString('utf8');
      let body = seg.subarray(he + 4);
      if (body.length >= 2 && body[body.length - 2] === 0x0d && body[body.length - 1] === 0x0a)
        body = body.subarray(0, body.length - 2);
      parts.push({
        name: /name="([^"]+)"/.exec(headers)?.[1] ?? null,
        filename: /filename="([^"]*)"/.exec(headers)?.[1] ?? null,
        contentType: /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1] ?? null,
        data: body,
      });
    }
    idx = next;
  }
  return parts;
}

function priceOf(model, inputs = {}) {
  const tiers = model.priceTiers || [];
  for (const tier of tiers) {
    const spec = tier.inputs || {};
    const ok = Object.entries(spec).every(([k, v]) => String(inputs[k] ?? '') === String(v));
    if (ok && Object.keys(spec).length) return tier.priceCredits ?? model.priceCredits ?? 0;
  }
  return model.priceCredits ?? 0;
}

// ---------------------------------------------------------------- 路由
const v1 = express.Router();

v1.use(requireApiKey);

v1.use('/generations', async (req, res, next) => {
  const limit = req.method === 'POST' ? (req.apiKey.minuteCap ?? RATE.submit) : RATE.query;
  if (await rateLimited(`${req.apiKey?.id || 'anon'}:gen`, limit))
    return res.status(429).json({ error: '触发限频', code: 'rate_limited', retryAfter: 60 });
  next();
});
v1.use('/credits', async (req, res, next) => {
  if (await rateLimited(`${req.apiKey?.id || 'anon'}:credits`, 30))
    return res.status(429).json({ error: '触发限频', code: 'rate_limited', retryAfter: 60 });
  next();
});

v1.use('/uploads', async (req, res, next) => {
  if (await rateLimited(`${req.apiKey?.id || 'anon'}:up`, RATE.upload))
    return res.status(429).json({ error: '触发限频', code: 'rate_limited', retryAfter: 60 });
  next();
});

// ——— GET /models
v1.get('/models', (req, res) => res.json({ models: MODELS.map((m) => ({
  id: m.id,
  name: m.name,
  outputTypes: m.outputTypes,
  capabilities: m.capabilities,
  priceCredits: m.priceCredits,
  priceByTier: m.priceByTier ?? null,
  proratesByDuration: m.proratesByDuration ?? false,
  perSecondBilling: m.perSecondBilling ?? false,
  priceTiers: m.priceTiers ?? [],
  inputs: m.inputs ?? [],
})) }));

// ——— GET /account
v1.get('/account', async (req, res) => {
  const u = (await query('SELECT credits FROM users WHERE id = $1', [req.apiKey.userId])).rows[0];
  const { rows } = await query(
    `SELECT count(*) AS n FROM generations WHERE api_key_id = $1 AND substr(CAST(created_at AS TEXT),1,10) = substr($2,1,10)`,
    [req.apiKey.id, nowIso()]
  );
  const used = Number(rows[0]?.n || 0);
  res.json({
    account: {
      credits: flightCoin(u?.credits ?? 0),
      dailyCap: req.apiKey.dailyCap ?? null,
      usedToday: used,
      remainingToday: req.apiKey.dailyCap ? Math.max(req.apiKey.dailyCap - used, 0) : null,
      webhookSecret: req.apiKey.webhookSecret ?? null,
    },
  });
});

// ——— GET /credits（默认关闭）
v1.get('/credits', requireScope('credits'), async (req, res) => {
  const u = (await query('SELECT credits FROM users WHERE id = $1', [req.apiKey.userId])).rows[0];
  res.json({ account: { credits: flightCoin(u?.credits ?? 0) } });
});

// ——— POST /credits（需 credits scope；delta 与 targetCredits 二选一；idempotencyKey 必填）
v1.post('/credits', requireScope('credits'), async (req, res) => {
  const { delta, targetCredits, idempotencyKey, reason } = req.body || {};
  if (!idempotencyKey) return v1err(res, 400, 'invalid_request', 'idempotencyKey 必填');
  const hasDelta = delta !== undefined;
  const hasTarget = targetCredits !== undefined;
  if (hasDelta === hasTarget) return v1err(res, 400, 'invalid_request', 'delta 与 targetCredits 必须二选一');

  const u = (await query('SELECT credits FROM users WHERE id = $1', [req.apiKey.userId])).rows[0];
  if (!u) return v1err(res, 404, 'not_found', '账号不存在');
  const refKey = `${req.apiKey.id}:${idempotencyKey}`;

  // 幂等重放：不再写入，返回 applied:false
  const dup = (await query(
    `SELECT id FROM credit_logs WHERE kind = 'api-credits' AND ref_id = $1 LIMIT 1`, [refKey]
  )).rows[0];
  if (dup) {
    return res.json({ applied: false, delta: 0, creditLogId: null, account: { credits: flightCoin(u.credits) } });
  }

  const targetWeb = hasTarget ? Number(targetCredits) * UNIT : u.credits + Number(delta) * UNIT;
  if (!Number.isFinite(targetWeb) || Math.abs(targetWeb) > 1e12)
    return v1err(res, 400, 'invalid_request', '金额不合法');
  if (targetWeb < 0) return v1err(res, 402, 'insufficient_credits', '余额不足（不会扣成负数）');
  const changeWeb = Math.round((targetWeb - u.credits) * 100) / 100;
  const newBalance = u.credits + changeWeb;

  const logId = cuid();
  await tx(async (c) => {
    await c.query('UPDATE users SET credits = $2, updated_at = $3 WHERE id = $1',
      [req.apiKey.userId, newBalance, nowIso()]);
    await c.query(
      `INSERT INTO credit_logs(id,user_id,delta,balance,kind,ref_id,meta)
       VALUES ($1,$2,$3,$4,'api-credits',$5,$6)`,
      [logId, req.apiKey.userId, changeWeb, newBalance, refKey,
       JSON.stringify({ via: 'api/v1/credits', keyId: req.apiKey.id, reason: reason ?? null })]
    );
  });
  res.json({
    applied: true,
    delta: flightCoin(changeWeb),
    creditLogId: logId,
    account: { credits: flightCoin(newBalance) },
  });
});

// ——— GET /usage
v1.get('/usage', async (req, res) => {
  const month = String(req.query.month || nowIso().slice(0, 7));
  if (!/^\d{4}-\d{2}$/.test(month))
    return v1err(res, 400, 'invalid_request', 'month 格式应为 YYYY-MM');
  const { rows } = await query(
    `SELECT substr(CAST(created_at AS TEXT),1,10) AS date, status, count(*) AS n, sum(cost_credits) AS spent,
            duration, quality
     FROM generations
     WHERE user_id = $1 AND substr(CAST(created_at AS TEXT),1,7) = $2
     GROUP BY 1,2,5,6 ORDER BY 1`, [req.apiKey.userId, month]
  );
  const days = new Map();
  for (const r of rows) {
    const d = days.get(r.date) || { date: r.date, total: 0, done: 0, failed: 0, processing: 0,
                                    byDuration: {}, byTier: {}, creditsSpent: 0 };
    d.total += Number(r.n);
    if (r.status === 'done' || r.status === 'failed' || r.status === 'processing') d[r.status] += Number(r.n);
    const durKey = r.duration ? String(r.duration) : 'unknown';
    const tierKey = `${durKey}/${r.quality || 'hd'}`;
    d.byDuration[durKey] = (d.byDuration[durKey] || 0) + Number(r.n);
    d.byTier[tierKey] = (d.byTier[tierKey] || 0) + Number(r.n);
    if (r.status !== 'failed') d.creditsSpent += flightCoin(r.spent || 0);
    days.set(r.date, d);
  }
  res.json({ usage: { month, days: [...days.values()] } });
});

// ——— POST /uploads（JSON{url} · multipart/form-data · 裸二进制）
// 注意：app 级已挂 express.json()，这里绝不能再包一层 parser，
// 否则会在已被消费的流上等待 → 请求永久挂起（踩过）。
v1.post('/uploads', async (req, res) => {
  const ct = String(req.headers['content-type'] || '');
  
  let buf = null; let declaredMime = ct.split(';')[0]; let sourceUrl = null;

  const bodyIsObject = req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)
    && Object.keys(req.body).length > 0;

  if (ct.includes('application/json') || bodyIsObject) {
    const body = bodyIsObject ? req.body : {};
    if (!body.url) return v1err(res, 400, 'invalid_request', 'url is required (a public http(s) direct link)');
    const checked = await assertPublicUrl(body.url);
    if (!checked.ok) return v1err(res, 400, 'invalid_request', `could not fetch url: ${checked.why}`);
    const got = await fetchPublic(body.url);
    if (!got.ok) return v1err(res, got.tooLarge ? 413 : 400, 'invalid_request', got.why);
    buf = got.buf; sourceUrl = body.url;

  } else if (ct.startsWith('multipart/form-data')) {
    const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(ct);
    const boundary = m?.[1] || m?.[2];
    if (!boundary) return v1err(res, 400, 'invalid_request', '缺少 multipart boundary');
    // 手动读流（app 级 json parser 对 multipart 不生效，流仍然可读）
    const chunks = []; let total = 0;
    for await (const c of req) {
      total += c.length;
      if (total > MAX_UPLOAD_BYTES) return v1err(res, 413, 'invalid_request', '上传文件超过 50 MB');
      chunks.push(c);
    }
    const parts = parseMultipart(Buffer.concat(chunks), boundary);
    const file = parts.find((x) => x.filename)
              || parts.find((x) => x.name === 'file');
    if (!file || !file.data?.length) return v1err(res, 400, 'invalid_request', 'multipart 里没有 file 字段');
    buf = file.data;
    declaredMime = file.contentType || declaredMime;

  } else {
    const chunks = []; let total = 0;
    for await (const c of req) {
      total += c.length;
      if (total > MAX_UPLOAD_BYTES) return v1err(res, 413, 'invalid_request', '上传文件超过 50 MB');
      chunks.push(c);
    }
    buf = Buffer.concat(chunks);
  }

  if (!buf?.length) return v1err(res, 400, 'invalid_request', '文件为空');
  if (buf.length > MAX_UPLOAD_BYTES) return v1err(res, 413, 'invalid_request', '上传文件超过 50 MB');

  const charged = chargeUploadBudget(req.apiKey.id, buf.length);
  if (!charged.ok)
    return res.status(429).json({ error: '上传额度已用尽（512 MiB/小时）', code: 'rate_limited',
      retryAfter: 3600, budget: { used: charged.used, limit: charged.limit } });

  const kind = sniffMedia(buf);
  if (!kind || kind.unsupported)
    return v1err(res, 415, 'invalid_request',
      kind?.unsupported ? `不支持的文件类型（${kind.name}），支持 PNG/JPG/WebP/MP4/MOV/MP3/WAV/OGG`
                        : '上传文件真实内容不是支持的格式');

  const name = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
  const dir = path.join(import.meta.dirname, '..', '..', 'var', 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.${kind.ext}`), buf);
  res.json({
    url: `${(process.env.PUBLIC_BASE_URL || 'http://127.0.0.1:3201').replace(/\/$/, '')}/uploads/${name}.${kind.ext}`,
    bytes: buf.length, contentType: kind.mime, kind: kind.type, sourceUrl, declaredMime,
    budget: { used: charged.used, limit: charged.limit, remaining: charged.limit - charged.used },
  });
});

// ——— POST /generations
v1.post('/generations', async (req, res) => {
  const { modelId, inputs, callbackUrl } = req.body || {};
  if (!modelId) return v1err(res, 400, 'invalid_request', 'modelId 必填');
  const model = MODELS.find((m) => m.id === modelId);
  if (!model) return v1err(res, 400, 'model_unavailable', '模型不存在 / 不在你 key 的可用范围 / 拼写错');
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs))
    return v1err(res, 400, 'invalid_request', 'inputs 必填且为对象');

  // 枚举越界 → invalid_request
  // ① 参考素材归一（images[] / 逐槽键名 / @N 稠密编号）
  const norm = normalizeReferenceInputs(model, inputs);
  if (norm.error) return v1err(res, 400, 'invalid_request', norm.error);
  const finalInputs = norm.inputs;

  // ② 人脸开关：仅支持的模型可传 true（不支持时传 false / 不传都行）
  if (finalInputs.faceModeEnabled === true && !supportsFaceMode(model))
    return v1err(res, 400, 'invalid_request', '该模型不支持人脸处理开关');
  if (finalInputs.facePreset !== undefined && !supportsFaceMode(model))
    return v1err(res, 400, 'invalid_request', '该模型不支持人脸预设');

  for (const f of model.inputs || []) {
    if (f.type === 'enum' && finalInputs[f.id] !== undefined && Array.isArray(f.options) && f.options.length) {
      const hit = f.options.find((o) => String(o).toLowerCase() === String(finalInputs[f.id]).toLowerCase());
      if (!hit) return v1err(res, 400, 'invalid_request', `参数 ${f.id} 的选项无效`);
      finalInputs[f.id] = hit;                            // 大小写归一
    }
    if (f.required && (finalInputs[f.id] === undefined || finalInputs[f.id] === ''))
      return v1err(res, 400, 'invalid_request', `缺少必填参数 ${f.id}`);
  }
  if (callbackUrl) {
    const isLocalCb = process.env.WEBHOOK_ALLOW_LOCAL === '1'
      && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(String(callbackUrl));
    const chk = await assertPublicUrl(callbackUrl);
    if (!isLocalCb && (!chk.ok || !String(callbackUrl).startsWith('https://')))
      return v1err(res, 400, 'invalid_request', 'callbackUrl 必须是公网 https 地址');
    if (callbackUrl.length > 2000) return v1err(res, 400, 'invalid_request', 'callbackUrl 过长');
  }

  const idem = req.get('Idempotency-Key');
  if (idem) {
    const hit = await query(
      `SELECT generation_id FROM idempotency_keys WHERE user_id = $1 AND scope = 'v1' AND key = $2`,
      [req.apiKey.userId, idem]
    );
    if (hit.rows[0]?.generation_id) {
      const g = (await query('SELECT * FROM generations WHERE id = $1', [hit.rows[0].generation_id])).rows[0];
      if (g) {
        const u = (await query('SELECT credits FROM users WHERE id = $1', [req.apiKey.userId])).rows[0];
        return res.status(202).json({ generation: v1Gen(g), account: { credits: flightCoin(u?.credits ?? 0) } });
      }
    }
  }

  // ④ 每日条数上限（按 key；文档：daily_cap_exceeded 不带 Retry-After）
  if (req.apiKey.dailyCap !== null && req.apiKey.dailyCap !== undefined) {
    const usedToday = Number((await query(
      `SELECT count(*) AS n FROM generations
       WHERE api_key_id = $1 AND substr(CAST(created_at AS TEXT),1,10) = substr($2,1,10)`,
      [req.apiKey.id, nowIso()]
    )).rows[0].n || 0);
    if (usedToday >= req.apiKey.dailyCap)
      return res.status(429).json({ error: '当日条数上限用完', code: 'daily_cap_exceeded' });
  }

  // ⑤ 参考素材抓取 + 校验（文档：公网素材在扣费前抓取、校验并转存，失败不计费）
  let videoTotal = 0;
  const storedRefs = {};
  for (const vk of norm.videoKeys || []) {
    // 站内素材（先 POST /uploads 拿到的 URL）直接读本地，不再回源抓取
    let vbuf;
    if (vk.url.startsWith('/uploads/') || /^https?:\/\/[^/]+\/uploads\//.test(vk.url)) {
      const relV = vk.url.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '');
      const vfile = path.join(import.meta.dirname, '..', '..', 'var', relV);
      if (!fs.existsSync(vfile) || !vfile.startsWith(path.join(import.meta.dirname, '..', '..', 'var')))
        return v1err(res, 400, 'invalid_request', `参考素材 ${vk.id} 不存在`);
      vbuf = fs.readFileSync(vfile);
    } else {
      const got = await fetchPublic(vk.url);
      if (!got.ok) return v1err(res, 400, 'invalid_request', `参考素材 ${vk.id} 抓取失败：${got.why}`);
      vbuf = got.buf;
    }
    const chk = validateReferenceVideo(vbuf, {
      minSec: vk.min, maxSec: vk.max, totalSec: 15, usedSec: videoTotal,
    });
    if (!chk.ok) return v1err(res, 422, chk.code, chk.message);
    videoTotal += chk.durationSec;
    storedRefs[vk.id] = vk.url;
  }
  for (const f of model.inputs || []) {
    if (f.type !== 'imageUrl') continue;
    const val = finalInputs[f.id];
    if (!val || typeof val !== 'string') continue;
        let ibuf;
    if (val.startsWith('/uploads/') || /^https?:\/\/[^/]+\/uploads\//.test(val)) {
      const rel = val.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '');
      const file = path.join(import.meta.dirname, '..', '..', 'var', rel);
      if (!fs.existsSync(file)) return v1err(res, 400, 'invalid_request', `参考素材 ${f.id} 不存在`);
      ibuf = fs.readFileSync(file);
    } else {
      const got = await fetchPublic(val);
      if (!got.ok) return v1err(res, 400, 'invalid_request', `参考素材 ${f.id} 抓取失败：${got.why}`);
      ibuf = got.buf;
    }
    const kind = sniffMedia(ibuf);
    if (!kind || kind.unsupported || kind.type !== 'image')
      return v1err(res, 415, 'invalid_request', `参考素材 ${f.id} 不是受支持的图片格式`);
  }

  const coin = priceOf(model, finalInputs);     // 元宝
  const webCost = Math.round(coin * UNIT * 100) / 100;
  const u = (await query('SELECT credits FROM users WHERE id = $1', [req.apiKey.userId])).rows[0];
  if ((u?.credits ?? 0) < webCost)
    return v1err(res, 402, 'insufficient_credits', '余额不足');

  const kindOf = (model.capabilities || []).some((c) => c.includes('video')) ? 'video' : 'image';
  const id = cuid();
  let after = 0;
  await tx(async (c) => {
    await c.query(
      `INSERT INTO generations(id,user_id,api_key_id,type,model,prompt,status,progress,
                               output_type,ratio,quality,duration,cost_credits,site_id)
       VALUES ($1,$2,$3,$4,$5,$6,'processing',0,$7,$8,$9,$10,$11,$12)`,
      [id, req.apiKey.userId, req.apiKey.id, kindOf, model.id, String(finalInputs.prompt || ''),
       model.outputTypes?.[0] || 'imageUrl', finalInputs.aspect_ratio || finalInputs.ratio || 'auto',
       finalInputs.quality || finalInputs.resolution || 'hd', finalInputs.duration || null, webCost,
       req.apiKey.siteId ?? null]
    );
    const r = await c.query(
      `UPDATE users SET credits = credits - $2 WHERE id = $1 RETURNING credits`,
      [req.apiKey.userId, webCost]
    );
    after = r.rows[0].credits;
    await c.query(
      `INSERT INTO credit_logs(id,user_id,delta,balance,kind,ref_id,meta)
       VALUES ($1,$2,$3,$4,'generate',$5,$6)`,
      [cuid(), req.apiKey.userId, -webCost, after, id, JSON.stringify({ via: 'api/v1', keyId: req.apiKey.id })]
    );
    if (idem)
      await c.query(
        `INSERT INTO idempotency_keys(user_id,scope,key,generation_id) VALUES ($1,'v1',$2,$3)`,
        [req.apiKey.userId, idem, id]
      );
  });

  if (callbackUrl) {
    await webhooks.enqueue({ generationId: id, apiKeyId: req.apiKey.id, callbackUrl });
  }

  const g = (await query('SELECT * FROM generations WHERE id = $1', [id])).rows[0];
  await enqueue(id);
  res.status(202).json({ generation: v1Gen(g), account: { credits: flightCoin(after) } });
});

/** 异步收尾（真实实现应投递上游队列；这里落占位媒体） */

// ——— GET /generations（列表：按 key 所属**账号**过滤，复刻现网行为）
v1.get('/generations', async (req, res) => {
  const limit = intParam(req.query.limit, { fallback: 20, min: 1, max: 100 });
  const status = req.query.status ? String(req.query.status) : null;
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  if (status && !['pending', 'processing', 'done', 'failed'].includes(status))
    return v1err(res, 400, 'invalid_request', 'status 取值非法');

  let sql = `SELECT * FROM generations WHERE user_id = $1`;
  const params = [req.apiKey.userId];
  if (status) { sql += ` AND status = $${params.length + 1}`; params.push(status); }
  if (cursor) {
    const c = (await query('SELECT created_at FROM generations WHERE id = $1', [cursor])).rows[0];
    if (!c) return v1err(res, 400, 'invalid_request', 'cursor 无效或不属于你这把 Key');
    sql += ` AND created_at < $${params.length + 1}`; params.push(c.created_at);
  }
  sql += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`;
  params.push(limit + 1);
  const rows = (await query(sql, params)).rows;
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  res.json({
    generations: page.map(v1Gen),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  });
});

// ——— GET /generations/:id（详情：按 **apiKeyId** 过滤，复刻现网不一致行为）
v1.get('/generations/:id', async (req, res) => {
  const g = (await query('SELECT * FROM generations WHERE id = $1', [req.params.id])).rows[0];
  if (!g || g.api_key_id !== req.apiKey.id)
    return v1err(res, 404, 'not_found', 'generation not found');
  res.json({ generation: v1Gen(g) });
});

// ---------------------------------------------------------------- 公开文档（无需鉴权）
const docsRouter = express.Router();
docsRouter.get('/docs.md', (req, res) => {
  res.type('text/markdown; charset=utf-8').send(DOC_MD);
});
docsRouter.get('/docs/playground', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="sanhe-api-playground.html"');
  res.send(PLAYGROUND_HTML);
});

docsRouter.get('/docs', (req, res) => {
  res.type('text/html; charset=utf-8').send(
    `<!doctype html><meta charset="utf-8"><title>SanHe AI 开放接口文档</title>
     <pre style="white-space:pre-wrap;font:14px/1.6 ui-monospace,monospace;padding:24px">${
       DOC_MD.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</pre>`
  );
});

const PLAYGROUND_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<title>SanHe AI 开放 API · 可视化测试台</title>
<style>
 body{font:14px/1.6 ui-sans-serif,system-ui,"Segoe UI",sans-serif;max-width:900px;margin:32px auto;padding:0 18px;color:#111}
 h1{font-size:20px;margin:0 0 6px} p{color:#555;margin:0 0 18px}
 .row{display:flex;gap:10px;align-items:center;margin:8px 0}
 label{width:88px;color:#333} input{flex:1;padding:7px 9px;border:1px solid #ccc;border-radius:6px;font:inherit}
 button{padding:9px 18px;border:0;border-radius:6px;background:#111;color:#fff;font:inherit;cursor:pointer;margin-top:10px}
 button:disabled{opacity:.5;cursor:default}
 pre{background:#0d1117;color:#c9d1d9;padding:14px;border-radius:8px;min-height:220px;white-space:pre-wrap;overflow:auto;margin-top:14px}
 .ok{color:#3fb950} .bad{color:#f85149}
</style></head><body>
<h1>SanHe AI 开放 API · 可视化测试台</h1>
<p>单文件离线工具。填 API Key 后点按钮，会在浏览器里跑通：拉模型 → 上传素材 → 提交生成 → 轮询出片 → 用量对账。</p>
<div class="row"><label>Base URL</label><input id="base"></div>
<div class="row"><label>API Key</label><input id="key" placeholder="wp_live_..."></div>
<div class="row"><label>提示词</label><input id="prompt" value="a red apple on a wooden table"></div>
<button id="run">跑通全流程</button>
<pre id="log"></pre>
<script>
var $ = function(id){ return document.getElementById(id); };
$('base').value = location.origin + '/api/v1';
function log(){
  var parts = [];
  for (var i=0;i<arguments.length;i++){ var a=arguments[i]; parts.push(typeof a==='string'?a:JSON.stringify(a,null,1)); }
  var l = $('log'); l.textContent += parts.join(' ') + '\n'; l.scrollTop = l.scrollHeight;
}
function api(method, path, body, raw, ctype){
  var h = { 'Authorization': 'Bearer ' + $('key').value.trim() };
  if (body) h['Content-Type'] = 'application/json';
  if (raw) h['Content-Type'] = ctype;
  return fetch($('base').value + path, { method: method, headers: h, body: raw || (body ? JSON.stringify(body) : undefined) })
    .then(function(r){ return r.text().then(function(t){ var j=null; try{ j=JSON.parse(t); }catch(e){} return { status:r.status, ok:r.ok, body:j||t }; }); });
}
var PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
function blobFromB64(b64, type){
  var bin = atob(b64), arr = new Uint8Array(bin.length);
  for (var i=0;i<bin.length;i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: type });
}
function pickModel(models){
  var cands = models.filter(function(m){ return m.priceTiers && m.priceTiers.length; });
  cands.sort(function(a,b){ return (a.priceCredits||999) - (b.priceCredits||999); });
  return cands[0] || models[0];
}
function buildInputs(model){
  var ins = { prompt: $('prompt').value };
  var tier = (model.priceTiers && model.priceTiers[0]) || { inputs: {} };
  (model.inputs||[]).forEach(function(f){
    if (ins[f.id] !== undefined) return;
    if (f.required) {
      if (f.type === 'enum' && f.options && f.options.length) ins[f.id] = f.options[0];
      else if (f.type === 'number' || f.type === 'integer') ins[f.id] = f.min || 1;
      else ins[f.id] = 'placeholder';
    }
  });
  Object.keys(tier.inputs || {}).forEach(function(k){ ins[k] = tier.inputs[k]; });
  return ins;
}
function poll(id, n){
  if (n > 30) return Promise.resolve(null);
  return new Promise(function(res){ setTimeout(res, 1200); })
    .then(function(){ return api('GET', '/generations/' + id); })
    .then(function(r){
      var g = (r.body && r.body.generation) || {};
      log('   [' + n + '] status=' + g.status + ' progress=' + g.progress);
      if (g.status === 'done' || g.status === 'failed') return g;
      return poll(id, n + 1);
    });
}
function run(){
  $('log').textContent = '';
  if (!$('key').value.trim()) { log('请先填 API Key'); return; }
  $('run').disabled = true;
  log('① 拉取模型目录');
  api('GET', '/models').then(function(m){
    if (!m.ok) throw new Error('models HTTP ' + m.status + ' ' + JSON.stringify(m.body));
    var models = m.body.models || [];
    log('   HTTP ' + m.status + ' | 模型数 ' + models.length);
    var model = pickModel(models);
    log('② 选定模型 ' + model.id + '（' + model.priceCredits + ' 元宝起）');
    log('③ 上传测试素材（内置 1x1 PNG）');
    return api('POST', '/uploads', null, blobFromB64(PNG_B64, 'image/png'), 'image/png')
      .then(function(u){
        log('   HTTP ' + u.status + (u.ok ? ' | ' + u.body.url : ' | ' + JSON.stringify(u.body)));
        if (!u.ok) throw new Error('upload 失败');
        log('④ 提交生成任务');
        return api('POST', '/generations', {
          modelId: model.id,
          inputs: buildInputs(model),
          outputType: (model.outputTypes || ['imageUrl'])[0]
        }).then(function(g){
          if (!g.ok) throw new Error('submit HTTP ' + g.status + ' ' + JSON.stringify(g.body));
          var gen = g.body.generation || {};
          log('   HTTP ' + g.status + ' | id=' + gen.id + ' cost=' + gen.cost + ' 余额=' + ((g.body.account||{}).credits));
          log('⑤ 轮询任务状态');
          return poll(gen.id, 1).then(function(done){
            if (!done) { log('   超时未出结果'); return; }
            log('⑥ 结果');
            log(JSON.stringify(done, null, 1));
            if (done.resultUrl) {
              log('   预览：' + done.resultUrl);
              var isVid = String(done.outputType||'').indexOf('video') >= 0 || /\\.(mp4|mov|webm)$/.test(done.resultUrl);
              var el = document.createElement(isVid ? 'video' : 'img');
              el.src = done.resultUrl; el.controls = isVid; el.style.maxWidth = '100%'; el.style.marginTop = '10px';
              $('log').appendChild(document.createElement('br'));
              $('log').appendChild(el);
            }
            log('⑦ 用量对账（当月）');
            return api('GET', '/usage?month=' + new Date().toISOString().slice(0,7)).then(function(u2){
              log('   HTTP ' + u2.status + ' | ' + JSON.stringify(u2.body).slice(0, 240));
              log('✔ 全流程跑通');
            });
          });
        });
      });
  }).catch(function(e){
    log('✗ 出错：' + e.message);
  }).then(function(){ $('run').disabled = false; });
}
$('run').onclick = run;
</script></body></html>`;

const DOC_MD = `# SanHe AI 开放接口

Base URL: \`https://sanhe.example/api/v1\`（本地对接为 \`http://127.0.0.1:3200/api/v1\`）
鉴权: \`Authorization: Bearer wp_live_…\`

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | /models | 模型目录 + 参数 schema + 报价 |
| POST | /uploads | 上传/转存参考素材 |
| POST | /generations | 提交生成任务（Idempotency-Key 幂等） |
| GET | /generations | 分页列表 |
| GET | /generations/{id} | 单任务状态/结果 |
| GET | /account | 余额 / 当日额度 |
| GET | /credits | 额度管理（默认 403） |
| GET | /usage?month=YYYY-MM | 用量对账 |

错误响应：\`{"error":"…","code":"unauthorized|invalid_request|model_unavailable|not_found|forbidden|insufficient_credits|rate_limited"}\`
计费：提交时同步扣费；失败自动全额退回；\`cost\` 单位为元宝（= 网页端积分 ÷ 10）。
`;

export default v1;
export { docsRouter };

