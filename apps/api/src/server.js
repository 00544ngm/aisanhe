/**
 * wangpaiai.com 后端行为复刻骨架（Express + Postgres）
 *
 * 契约来源：docs/01-api-reference.md（实测）、docs/03-business-rules.md（业务规则）
 * 目标：行为对齐，不是源码还原。所有中文错误文案、状态码、字段名均照抄实测值。
 *
 * 覆盖：认证 / 用户 / 生成（含计费·幂等·状态机）/ 项目 / 空间 / 上传 / 通知 / 客服 / 兑换 / SSE
 * 未覆盖：团队组织、管理端、开放 API v1（见 README 的 TODO）
 */
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query as dbQuery, tx as dbTx, initSchema, driver as dbDriver, dbFile } from './db.js';
import v1Router, { docsRouter, resumeWebhooks } from './v1.js';
import { createChatGatewayRouter } from './v1-chat.js';
import { createTeamRouter, createAdminTeamRouter } from './team.js';
import { createAdminRouter } from './admin.js';
import { createAdminContentRouter, ensureContentTables } from './admin-content.js';
import { applyOverride, refreshModelOverrides } from './lib/model-price.js';
import { registerCatalogReload } from './lib/catalog-runtime.js';
import { createExtraRouter } from './extra.js';
import { createPaymentsRouter } from './routes/payments.js';
import { createContentRouter } from './routes/content.js';
import { createAuthRouter } from './routes/auth.js';
import { createGenerateRouter } from './routes/generate.js';
import { createEcommRouter } from './routes/ecomm.js';
import { createFeishuRouter } from './routes/feishu.js';
import { createWorkspaceRouter } from './routes/workspace.js';
import { createStorageRouter } from './routes/storage.js';
import { createNotifyRouter } from './routes/notify.js';
import { createUserRouter } from './routes/user.js';
import { mailerConfigured } from './lib/mailer.js';
import { createAdminCmsRouter, createPublicCmsRouter } from './routes/cms.js';
import { genOf as genOfShared } from './lib/view.js';
import { adminPermissionFor, adminPermissionsOf, adminRoleOf, hasAdminPermission } from './lib/admin-permissions.js';
import { createMediaGuard } from './lib/media-access.js';
import { sharedRateLimit, sharedRateLimitStatus, checkSharedRateLimit } from './lib/shared-rate-limit.js';
import { startPipeline, enqueue, failAndRefund, pipelineStats } from './pipeline.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

import { log, installCrashHandlers, runWithRequestContext } from './log.js';
import { sellForSync, markupForSync, warmCosts } from './lib/pricing.js';

const PORT = Number(process.env.PORT || 3200);
// AUTH_SECRET 必须显式提供：曾经有 'dev-only-change-me' 兜底，等于把 JWT 签名密钥
// 写进仓库，任何人都能伪造任意用户的会话。现在缺失就不启动。
//
// 光判「有没有」还不够：.env.example 里的示例值一旦被原样搬到生产，同样等于公开
// 密钥（第六轮审核 #7）。所以生产环境还要判「是不是示例值 / 是不是够长」。
const WEAK_AUTH_SECRETS = new Set([
  'local-dev-secret', 'dev-only-change-me', 'change-me', 'changeme',
  'secret', 'test', 'test-only-secret', 'wangpai',
]);
const AUTH_SECRET_RAW = process.env.AUTH_SECRET || '';
if (process.env.NODE_ENV === 'production') {
  if (!AUTH_SECRET_RAW) throw new Error('AUTH_SECRET is required in production');
  if (WEAK_AUTH_SECRETS.has(AUTH_SECRET_RAW.toLowerCase()) || AUTH_SECRET_RAW.length < 32) {
    throw new Error(
      'AUTH_SECRET 过于简单（示例值或短于 32 字符）。生产环境请生成随机串：'
      + ' node -e "console.log(require(\'node:crypto\').randomBytes(32).toString(\'hex\'))"',
    );
  }
}
const JWT_SECRET = AUTH_SECRET_RAW || (() => {
  const generated = crypto.randomBytes(32).toString('hex');
  log.warn('[auth] AUTH_SECRET 未设置，本次进程使用随机密钥（重启后所有会话失效）。生产环境必须显式配置。');
  return generated;
})();
process.env.AUTH_SECRET = JWT_SECRET;
// DATABASE_URL 只在 pg 驱动下才需要（由 db.js 直接读取环境变量），
// 这里不再保留硬编码兜底，避免明文口令进入仓库。
const COOKIE = 'wangpai_token';
// 会话有效期（天）。实测线上 exp - iat = 604800s = 7d，这里默认对齐 7，可用 AUTH_TOKEN_TTL 覆盖
// （支持 "7d" / "12h" / 纯数字天数三种写法）。
const TOKEN_TTL_DAYS = (() => {
  const raw = String(process.env.AUTH_TOKEN_TTL || '').trim();
  if (!raw) return 7;
  const m = /^(\d+(?:\.\d+)?)\s*([dh])?$/i.exec(raw);
  if (!m) return 7;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return 7;
  return m[2]?.toLowerCase() === 'h' ? n / 24 : n;
})();
                       // 实测：mediaExpiresAt = completedAt + 5d
const BALANCE_UNIT = 10;                        // 实测：网页端 80 积分 ↔ 开放 API 8（元）= 积分/10
const COINS_PER_YUAN = 10;                      // 实测：1 元 = 10 币（充值档位 aria-label 与前端一致）
const EXPORT_COOLDOWN_MS = 11_000;              // 实测：二次导出 → 请等待 11 秒后再导出数据
const REDEEM_WINDOW_MS = 60_000;                // 实测：25 连击 → 24×429
const LOGIN_WINDOW_MS = 5 * 60_000;             // 登录限速窗口：5 分钟
const REGISTER_WINDOW_MS = 60 * 60_000;          // 注册限速窗口：1 小时（批量注册的成本要够高）

// 运行期数据目录：uploads / media-cache / 日志都在这下面。
// 以前这个路径在 server.js 和 extra.js 里各拼了一遍（import.meta.dirname + '..','..','var'），
// 任何一处改动都会悄悄分叉成两个目录，这里收敛成单一常量。
const VAR_DIR = path.join(import.meta.dirname, '..', '..', 'var');

const q = (text, params = []) => dbQuery(text, params);

// ---------------------------------------------------------------- 工具
const cuid = () =>
  'c' + Date.now().toString(36) + crypto.randomBytes(9).toString('hex').slice(0, 16);

const MODELS = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, '..', 'data', 'models.json'), 'utf8')
).models;
// 管理台导入模型后原地替换数组内容（引用不变，路由与闭包立刻看到新目录）
registerCatalogReload(() => {
  const next = JSON.parse(
    fs.readFileSync(path.join(import.meta.dirname, '..', 'data', 'models.json'), 'utf8')
  ).models;
  MODELS.splice(0, MODELS.length, ...next);
  return MODELS.length;
});


// Generation / 用户资料的对外投影已抽到 lib/view.js（user 与 generate 两域共用）。
const genOf = genOfShared;

const FAIL = {
  unauthorized: '未登录',
  forbidden: '无权访问',
  badRequest: '请求参数不合法',
  notFound: '未找到',
  server: '服务器错误',
  rateLimited: '请求过于频繁，请稍后再试',
  captcha: '人机验证失败，请重试',
  required: '用户名、邮箱和密码为必填项',
  badEmail: '邮箱格式不正确',
  badPassword: '密码格式不正确',
  needCurrent: '请输入当前密码',
  needCode: '请输入兑换码',
  badCode: '兑换码无效',
  needText: '消息必须是文本',
  badOutput: '模型不支持该输出类型',
  insufficient: '可用币不足',
  workGone: '这个作品已经找不到了，换一个试试',
};

const now = () => new Date();


// 内存限速（真多实例部署必须换 Redis，见下方边界说明）
const rateBuckets = new Map();
let rateLimitCalls = 0;

/**
 * 限流计数落盘（重启不清零）。
 *
 * 为什么需要：纯内存时进程一重启计数就归零 —— 攻击者只要等一次部署或崩溃，
 * 前面撞出来的失败次数就全部白送。登录/注册/兑换这几条正是「慢慢撞」就能过的，
 * 所以至少要做到「同一个 var 目录内重启后计数还在」。
 *
 * 边界（不做假的多实例支持）：
 *   · 单机单进程语义。多实例共享同一台机器的同一个 var 目录会互相覆盖，
 *     真要多实例请在前面挂 Redis/网关限流，不要指望这个文件；
 *   · 只在「距上次刷盘超过 RATE_PERSIST_MS 且确有变化」时异步写，不阻塞请求；
 *   · 恢复时丢掉超过 24 小时的陈旧时间戳，避免文件无限膨胀。
 */
const RATE_FILE = path.join(VAR_DIR, 'rate-buckets.json');
const RATE_PERSIST_MS = 15_000;
let rateDirty = false;
let ratePersistTimer = null;

function loadRateBuckets() {
  try {
    if (!fs.existsSync(RATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(RATE_FILE, 'utf8'));
    const now = Date.now();
    let kept = 0;
    for (const [k, stamps] of Object.entries(raw || {})) {
      if (!Array.isArray(stamps)) continue;
      const alive = stamps.filter((ts) => Number.isFinite(ts) && now - ts < 24 * 3600_000);
      if (alive.length) {
        rateBuckets.set(k, alive);
        kept += 1;
      }
    }
    if (kept) log.info('ratelimit.restored', { keys: kept, file: RATE_FILE });
  } catch (e) {
    // 文件损坏不能让服务起不来：当作冷启动即可
    log.warn('ratelimit.restore.failed', { err: e });
  }
}

function persistRateBuckets(sync = false) {
  if (!rateDirty) return;
  rateDirty = false;
  let payload;
  try {
    payload = JSON.stringify(Object.fromEntries(rateBuckets));
  } catch {
    return;
  }
  if (sync) {
    try {
      fs.writeFileSync(RATE_FILE, payload);
    } catch {
      /* 退出路径上写不了也无法补救 */
    }
    return;
  }
  fs.promises.writeFile(RATE_FILE, payload).catch(() => {
    /* 写不了就退回纯内存，不影响业务 */
  });
}

function scheduleRatePersist() {
  rateDirty = true;
  if (ratePersistTimer) return;
  ratePersistTimer = setTimeout(() => {
    ratePersistTimer = null;
    persistRateBuckets(false);
  }, RATE_PERSIST_MS);
  ratePersistTimer.unref?.();
}

function localRateLimit(bucket, key, max, windowMs) {
  // 桶 key 做哈希再落 Map：这个 Map 会写进 var/rate-buckets.json，
  // 而 key 里常有明文邮箱（login:email:xxx@yyy）。不哈希就等于在磁盘上
  // 摊开一份「谁在反复登录失败」的邮箱清单，与日志脱敏的初衷自相矛盾。
  // 哈希不削弱限流语义 —— 只需要「同一账号落到同一个桶」，不需要能反查。
  const k = `${bucket}:${crypto.createHash('sha256').update(String(key)).digest('hex').slice(0, 16)}`;
  const t = Date.now();
  const arr = (rateBuckets.get(k) || []).filter((ts) => t - ts < windowMs);
  arr.push(t);
  rateBuckets.set(k, arr);
  scheduleRatePersist();

  // 惰性回收：进程内 Map 的 key 数量会随「不同 IP / 不同邮箱」单调增长，
  // 长时间运行等于慢性内存泄漏。每 1000 次调用扫一遍，把过期 key 整体删掉。
  if (++rateLimitCalls % 1000 === 0) {
    const floor = t - Math.max(windowMs, 5 * 60_000);
    for (const [mk, stamps] of rateBuckets) {
      const alive = stamps.filter((ts) => ts >= floor);
      if (alive.length === 0) rateBuckets.delete(mk);
      else if (alive.length !== stamps.length) rateBuckets.set(mk, alive);
    }
    rateDirty = true;
  }

  return arr.length <= max;
}

async function rateLimit(bucket, key, max, windowMs) {
  return sharedRateLimit(
    { bucket, key, max, windowMs },
    () => localRateLimit(bucket, key, max, windowMs),
  );
}

// ---------------------------------------------------------------- 计费
/** 目录驱动计价：优先匹配 priceTiers 的 inputs 组合，否则退回 priceCredits */
function priceCreditsOf(model, inputs = {}) {
  // 管理台改价写在 model_overrides：先套用有效价，再按档位/基础价计算
  const eff = applyOverride(model);
  /* 定价引擎：成本价 / 已定售价（见 lib/pricing.js）。
     两个坑必须避开：
       1) 有些模型是**分档定价**（h3-1 按 duration × quality 出 48 个档位，
          4 秒 480p=3.2、15 秒 2k=45）。这种模型绝不能被单一引擎价覆盖，
          否则分档全废、贵档按便宜档收钱。
       2) 引擎算出来的价可能是 1.44 币这种，× 10 = 14.4 credits 塞不进 integer 列。
          统一四舍五入到整 credits。
     用局部变量而不是往 eff 上赋值：applyOverride 在没有 override 时直接返回
     原 model 对象，往它身上写属性可能静默失败（之前引擎算出 1.44、扣费还是 0.8）。 */
  const engineSell = sellForSync(model?.id ?? eff.id);
  const engineMarkup = markupForSync(model?.id ?? eff.id);
  const tiers = eff.priceTiers || [];
  const hasRealTiers = tiers.some((t) => t && t.inputs && Object.keys(t.inputs).length > 0);
  /* 分档模型：不能用单一价覆盖（会毁掉 48 个档位），但要按倍率整体抬起来，
     保住「4 秒便宜、15 秒 2k 贵」的相对结构。 */
  const tierScale = hasRealTiers && engineMarkup ? engineMarkup : 1;
  const pricedBase = !hasRealTiers && engineSell !== null && Number.isFinite(engineSell) ? engineSell : null;
  // 实测口径：目录里的 priceCredits 是「币」，网页端积分 = priceCredits × 10
  // （线上样例：priceCredits 8 → 网页端 Generation.cost = 80）
  const base = (() => {
    for (const tier of tiers) {
      const spec = tier.inputs || {};
      const ok = Object.entries(spec).every(([k, v]) => String(inputs[k] ?? '') === String(v));
      if (ok && Object.keys(spec).length) {
        const raw = pricedBase ?? tier.priceCredits ?? eff.priceCredits ?? 0;
        return tierScale === 1 ? raw : raw * tierScale;
      }
    }
    const raw = pricedBase ?? eff.priceCredits ?? 0;
    return hasRealTiers ? raw : raw;
  })();
  /* 按秒计费：单价 × 时长。
     不能只算单价 —— 前端展示时会乘 duration（GenerateFlow 里 base *= duration），
     两边口径必须一致，否则用户看到 16 币、实际只扣 3 币，按秒的模型全是倒贴。 */
  const secs = eff.perSecondBilling ? Math.max(1, Number(inputs.duration) || 1) : 1;
  // credits 是整数列，14.4 这种必须收成 14，否则下单直接 500
  return Math.round(base * secs * BALANCE_UNIT);
}

/** 余额扣减 + 流水（事务内调用） */
async function charge(client, userId, delta, kind, refId, meta) {
  const { rows } = await client.query(
    'UPDATE users SET credits = credits - $2, updated_at = now() WHERE id = $1 AND credits >= $2 RETURNING credits',
    [userId, delta]
  );
  if (!rows[0]) {
    const e = new Error(FAIL.insufficient);
    e.code = 'INSUFFICIENT_CREDITS';
    throw e;
  }
  const balance = rows[0].credits;
  await client.query(
    `INSERT INTO credit_logs(id, user_id, delta, balance, kind, ref_id, meta)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [cuid(), userId, -delta, balance, kind, refId, meta ? JSON.stringify(meta) : null]
  );
  return balance;
}

// ---------------------------------------------------------------- 事件总线（SSE）
const bus = new EventEmitter();
const emitToUser = (userId, type, data = {}) => bus.emit(`u:${userId}`, { type, data });

// ---------------------------------------------------------------- 应用

// ---------------------------------------------------------------- 健壮性兜底
// Express 4 不会捕获 async 路由里的 rejection；未捕获时请求会**一直挂着**（客户端超时），
// 而不是返回 500。这里在路由注册层统一包装，覆盖 app 自身与所有子 Router。
// 兜底处理器统一由 log.js 提供：写结构化日志（含 stack 前几帧），
// 且不因未捕获异常直接杀进程 —— 便于运维看到完整现场。
installCrashHandlers();

let __wrappedCount = 0;
const __wrapHandler = (h) => {
  if (typeof h !== 'function') return h;
  if (h.length >= 4) return h;                    // 错误中间件（err,req,res,next）保持原样
  if (h.stack && h.handle) return h;              // Express Router 实例，别当成 handler 包
  __wrappedCount++;
  return async (req, res, next) => {
    try {
      return await h(req, res, next);
    } catch (error) {
      return next(error);
    }
  };
};
const __patchMethods = (obj) => {
  for (const m of ['get', 'post', 'put', 'patch', 'delete', 'all', 'use']) {
    const orig = obj[m];
    if (typeof orig !== 'function' || orig.__patched) continue;
    const fn = function (...args) {
      const mapped = args.map((a, i) => {
        if (i === 0 && typeof a === 'string') return a;
        if (Array.isArray(a)) return a.map(__wrapHandler);
        return __wrapHandler(a);
      });
      return orig.apply(this, mapped);
    };
    fn.__patched = true;
    obj[m] = fn;
  }
  return obj;
};
const __origRouterFactory = express.Router;
express.Router = function (...args) { return __patchMethods(__origRouterFactory.apply(express, args)); };

const app = express();
__patchMethods(app);     // app 自身的路由也要包

app.disable('x-powered-by');
app.use((req, res, next) => {
  const supplied = String(req.headers['x-request-id'] || '');
  const requestId = /^[a-zA-Z0-9_-]{8,80}$/.test(supplied) ? supplied : crypto.randomUUID();
  const startedAt = Date.now();
  const instanceId = process.env.INSTANCE_ID || `api-${process.pid}`;
  res.setHeader('X-Request-Id', requestId);
  runWithRequestContext({ requestId, instanceId }, () => {
    res.on('finish', () => {
      if (req.path === '/api/health' || req.path === '/api/ready' || req.path === '/api/build-meta') return;
      const fields = { method: req.method, path: req.path, status: res.statusCode, durationMs: Date.now() - startedAt, userId: req.user?.id };
      if (res.statusCode >= 500) log.error('http.request', fields);
      else log.info('http.request', fields);
    });
    next();
  });
});
// ---------------------------------------------------------------- Webhook 本地接收端（本地验收用）
// 必须挂在 express.json() 之前，才能拿到原始字节用于验签
//
// 与 /api/dev/* 同一套门禁：DEV_LOGIN=1 + 非生产 + 仅回环。
// 这两个端点会把 webhook 的 signature 头原样吐回来，裸奔等于泄露签名材料。
const __webhookLog = [];

function isLoopbackRequest(req) {
  const ip = req.ip || req.socket?.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

const DEV_ENDPOINTS_ENABLED =
  process.env.DEV_LOGIN === '1' && process.env.NODE_ENV !== 'production';

if (DEV_ENDPOINTS_ENABLED) {
  app.post('/__webhook-sink',
    express.raw({ type: () => true, limit: '1mb' }),
    (req, res) => {
      if (!isLoopbackRequest(req)) return res.status(403).json({ error: '仅限本机' });
      const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body ?? '');
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch { /* 保留 raw */ }
      __webhookLog.push({
        at: new Date().toISOString(),
        headers: {
          event: req.get('X-Sanhe-Event') || req.get('X-Wangpai-Event'),
          delivery: req.get('X-Sanhe-Delivery') || req.get('X-Wangpai-Delivery'),
          timestamp: req.get('X-Sanhe-Timestamp') || req.get('X-Wangpai-Timestamp'),
          signature: req.get('X-Sanhe-Signature') || req.get('X-Wangpai-Signature'),
          legacy: req.get('X-Wangpai-Event') ? 'X-Wangpai-*' : null,
        },
        raw, body: parsed, bytes: Buffer.byteLength(raw),
      });
      if (__webhookLog.length > 30) __webhookLog.shift();
      res.json({ ok: true });
    });
  app.get('/__webhook-log', (req, res) => {
    if (!isLoopbackRequest(req)) return res.status(403).json({ error: '仅限本机' });
    res.json({ count: __webhookLog.length, items: __webhookLog });
  });
}

// 电商模块会上传多张参考图（dataURL），单张压缩后约 300–500KB，多图叠加会超过 2MB：
// 这几条路径单独放宽到 12MB，其余接口仍是 2MB。
app.use(['/api/generate', '/api/reverse', '/api/ecomm/analyze-set', '/api/ecomm/analyze-combo', '/api/ecomm/feedback'], express.json({ limit: '12mb' }));
/* 局部修改的成品是**前端 canvas 合成出来的整图 PNG**（最长边 1600），
   base64 后常有 4~11MB，远超全局 2MB。之前没把这条列进来，
   请求直接 413，前端 catch 掉之后静默回退成"裁剪块"，
   于是用户永远看不到「带局部修改的原图」——以为局部修改没生效。
   persistEditDataUrl 允许到 16MB 二进制（≈21.3MB base64），这里给 24mb 留余量。 */
app.use('/api/ecomm/finalize-edit', express.json({ limit: '24mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

/**
 * 安全响应头（计划 §9 未覆盖，但缺了等于把浏览器侧的最后一道防线也交出去）。
 *
 * 不引 helmet：它带一整套默认 CSP/dns-prefetch 策略，而本项目同时服务
 * 「http://127.0.0.1 本地开发」与「生产域名 + 独立前端」两种形态，
 * helmet 的默认值会在本地把 Next 的 HMR websocket 和静态资源全挡掉。
 * 这里只设确实无害且明确有用的几个，逐条说明理由：
 *
 *   X-Content-Type-Options: nosniff
 *     禁止浏览器嗅探 MIME。上传目录 /uploads 会回用户上传的文件，
 *     没有这条时老 IE/部分浏览器会把伪装成 png 的 html 当页面执行。
 *   X-Frame-Options: DENY
 *     本项目没有任何被 iframe 嵌入的正当场景（画布是同源页面，不是嵌的）。
 *     缺这条则第三方站点可以套一层 iframe 做点击劫持，诱导用户点「删除项目」。
 *   Referrer-Policy: no-referrer
 *     分享链接、邀请码在 URL query 里（/api/referral/style?code=...），
 *     默认策略会把完整 URL 带到第三方（图床、字体 CDN）。
 *   Permissions-Policy
 *     关闭摄像头/麦克风/地理位置。以后要加语音输入再按需打开，默认关闭。
 *   Strict-Transport-Security
 *     只生产环境加：本地是 http，加了会让浏览器把 127.0.0.1 也强制跳 https 打不开。
 *   Content-Security-Policy
 *     只给 /api 路径设 default-src 'none'（API 返回 JSON，不需要加载任何资源）。
 *     页面由 Next 渲染，CSP 必须容忍它的内联 bootstrap 脚本，配错会白屏，
 *     这块交给前端 app 层按 build 产物再定，不在这里一把梭。
 */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  // /api/v1/docs/playground 返回的是一个自带内联 <style>/<script> 的 HTML 页面，
  // 给它设 default-src 'none' 会把脚本全禁掉、页面白屏 —— 必须排除。
  const isHtmlDocs = req.path.startsWith('/api/v1/docs');
  if (req.path.startsWith('/api') && !isHtmlDocs) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  }
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
});

/**
 * CSRF 兜底：会话是 httpOnly cookie（同样板 sameSite=lax），lax 只挡住跨站的
 * 「表单 POST」，挡不住同站子域、以及旧浏览器/被降级为 none 的场景。
 *
 * 规则（只对写方法生效）：
 *   - 请求带了 Origin 或 Referer，就必须与本站同源，否则 403。
 *   - 两者都不带 → 放行。浏览器在跨站发 POST 时**一定**会带 Origin，
 *     不带的多是非浏览器客户端（curl、服务端脚本、webhook），它们本来就不走 cookie 会话。
 * 这样既不破坏 CLI/测试（无需伪造头），又能挡住真实浏览器里的跨站写操作。
 *
 * 允许的来源来自 PUBLIC_ORIGINS（逗号分隔）；未配置时按请求自身的 Host 推导，
 * 本机开发天然通过（127.0.0.1:3201 与 localhost:3201 都认）。
 */
const PUBLIC_ORIGINS = String(process.env.PUBLIC_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function originOf(value) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

app.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const declared = req.headers.origin || req.headers.referer;
  if (!declared) return next();

  const got = originOf(declared);
  if (!got) return next();

  const host = req.headers.host || '';
  const selfOrigins = new Set([`http://${host}`, `https://${host}`]);
  for (const o of PUBLIC_ORIGINS) selfOrigins.add(o);
  if (selfOrigins.has(got.origin)) return next();

  // 开发/反向代理场景：前端 :3201 与后端 :3200 是同主机不同端口，
  // 浏览器带的 Origin 是 :3201，而直连后端时 Host 是 :3200。生产环境必须走
  // PUBLIC_ORIGINS 显式声明（同一主机上跑多站点时，只靠主机名会放行错站）。
  // 本机 localhost / 127.0.0.1 / [::1] 视为同一主机，避免 Next 代理改写 Host 后误拒。
  const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
  if (process.env.NODE_ENV !== 'production' && LOOPBACK.has(got.hostname)) return next();
  const hostName = host.replace(/:\d+$/, '');
  const sameHost = got.hostname === hostName
    || (LOOPBACK.has(got.hostname) && LOOPBACK.has(hostName));
  if (process.env.NODE_ENV !== 'production' && sameHost) return next();

  log.warn('csrf.origin.rejected', { method: req.method, path: req.originalUrl, origin: got.origin, host });
  // 注意：这里不能调 err()，它 const 声明在本中间件之后（TDZ 会抛 ReferenceError）。
  return res.status(403).json({ error: '跨站请求被拒绝（Origin 与本站不一致）' });
});

const send = (res, code, body) => res.status(code).json(body);
const err = (res, code, message, extra = {}) => res.status(code).json({ error: message, ...extra });

/** 认证中间件：校验 JWT + tokenVersion，或开放 API Key（wp_live_...，供飞书边栏插件等使用） */
async function requireAuth(req, res, next) {
  const authHeader = String(req.headers.authorization || '');
  const bearer = /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1] || '';

  // 1) 若显式传入 wp_live_ / sk- 等开放 API Key，直接查 api_keys 表
  if (bearer && bearer.startsWith('wp_live_')) {
    try {
      const hash = crypto.createHash('sha256').update(bearer).digest('hex');
      const kRow = (await q('SELECT id, user_id, expires_at FROM api_keys WHERE key_hash = $1 AND revoked_at IS NULL', [hash])).rows[0];
      if (!kRow) return err(res, 401, 'API Key 无效或已吊销');
      if (kRow.expires_at && new Date(kRow.expires_at).getTime() < Date.now()) {
        return err(res, 401, 'API Key 已过期');
      }
      const user = (await q('SELECT * FROM users WHERE id = $1', [kRow.user_id])).rows[0];
      if (!user) return err(res, 401, FAIL.unauthorized);
      q('UPDATE api_keys SET last_used_at = $1 WHERE id = $2', [new Date().toISOString(), kRow.id]).catch(() => {});
      req.user = user;
      try {
        req.site = user.site_id
          ? (await q('SELECT * FROM sites WHERE id = $1', [user.site_id])).rows[0] ?? null
          : await resolveSite(req);
      } catch { req.site = null; }
      return next();
    } catch {
      return err(res, 401, FAIL.unauthorized);
    }
  }

  // 2) 常规 JWT 会话（Cookie 或 Bearer JWT）
  const token = bearer || req.cookies?.[COOKIE];
  if (!token) return err(res, 401, FAIL.unauthorized);
  let claims;
  try {
    claims = jwt.verify(token, JWT_SECRET, { issuer: 'wangpai-ai', audience: 'wangpai-ai' });
  } catch {
    return err(res, 401, FAIL.unauthorized);
  }
  const { rows } = await q('SELECT * FROM users WHERE id = $1', [claims.userId]);
  const user = rows[0];
  if (!user) return err(res, 401, FAIL.unauthorized);
  if ((claims.tokenVersion ?? 0) !== user.token_version) return err(res, 401, FAIL.unauthorized);
  req.user = user;
  // 多站点上下文：**已归属的用户以其归属为准**（否则 betauser 会被 Host 回落成默认站点），
  // 未归属才按 ?site= / Host / 默认站点解析。单站点部署下两种结果一致。
  try {
    if (user.site_id) {
      req.site = (await q('SELECT * FROM sites WHERE id = $1', [user.site_id])).rows[0] ?? null;
    } else {
      req.site = await resolveSite(req);
    }
  } catch { req.site = null; }
  next();
}

const requireAdmin = (req, res, next) => {
  if (!req.user?.is_admin) return err(res, 403, FAIL.forbidden);
  const permission = adminPermissionFor(req);
  if (!hasAdminPermission(req.user, permission)) return err(res, 403, FAIL.forbidden);
  req.adminPermission = permission;
  next();
};

/**
 * 多站点（白标租户）解析。
 *
 * 线上这一域没有可观测接口：我们账号的 `users.site_id` 全为空，JWT 里 `siteSlug` 恒为 null，
 * 只能看到 `sites` 表存在且有默认站点。因此按等价业务逻辑实现：
 *   1) `?site=<slug>` 显式指定；
 *   2) 否则用请求 Host 匹配 `sites.domain`；
 *   3) 都没有 → 用最早的 active 站点。
 * 解析结果用于：注册时写入 `users.site_id`、签发/读取会话时带上 siteId/siteSlug（旧用户惰性回填）。
 */
async function resolveSite(req) {
  try {
    // 多租户按域名分流（线上口径）。
    //
    // `?site=<slug>` 这个入口只保留给本地调试：localhost 上没法靠 Host 头区分站点。
    // 生产必须关（默认关）—— 它让**任意已登录用户**在请求里改租户上下文，
    // 等于拿到别的站点的公告、提示词、Key 归属，是实打实的跨站越权读。
    const allowQuerySite = process.env.ALLOW_SITE_QUERY === '1';
    const slug =
      allowQuerySite && typeof req?.query?.site === 'string' ? req.query.site : null;
    if (slug) {
      const s = (await q('SELECT * FROM sites WHERE slug = $1 AND status = $2', [slug, 'active'])).rows[0];
      if (s) return s;
    }
    const host = String(req?.headers?.host || '').split(':')[0].toLowerCase();
    if (host) {
      const s = (await q('SELECT * FROM sites WHERE lower(domain) = $1 AND status = $2', [host, 'active'])).rows[0];
      if (s) return s;
    }
    return (await q("SELECT * FROM sites WHERE status = 'active' ORDER BY created_at LIMIT 1")).rows[0] ?? null;
  } catch {
    return null;
  }
}

function issueToken(user, site = null) {
  return jwt.sign(
    {
      userId: user.id, email: user.email, name: user.name,
      siteId: site?.id ?? user.site_id ?? null, siteSlug: site?.slug ?? null, tokenVersion: user.token_version,
    },
    JWT_SECRET,
    { expiresIn: `${TOKEN_TTL_DAYS}d`, issuer: 'wangpai-ai', audience: 'wangpai-ai' }
  );
}

const setSessionCookie = (res, user, site = null) => {
  // secure 必须跟随实际协议：本地 http 下若硬编码 true，浏览器会**丢弃**该 cookie，
  // 表现为「登录接口 200，但紧接着所有鉴权接口都返回 未登录」。
  const req = res.req;
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  const secure = Boolean(req?.secure || proto === 'https');
  return res.cookie(COOKIE, issueToken(user, site), {
    httpOnly: true, secure, sameSite: 'lax', path: '/',
    maxAge: TOKEN_TTL_DAYS * 86_400_000,
  });
};



const sessionUser = (u, site = null) => ({
  id: u.id, name: u.name, email: u.email, avatar: u.avatar, credits: u.credits,
  orgCredits: u.org_credits ?? null, plan: u.plan, isAdmin: u.is_admin,
  adminRole: adminRoleOf(u), adminPermissions: adminPermissionsOf(u),
  createdAt: u.created_at, orgId: u.org_id, orgRole: u.org_role, orgName: u.org_name ?? null,
  orgStatus: u.org_status ?? null, isManagedMember: u.is_managed_member,
  referralEnabled: u.referral_enabled,
  siteId: site?.id ?? u.site_id ?? null, siteSlug: site?.slug ?? null, siteName: site?.name ?? null,
});

const clientIp = (req) =>
  (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '')
    .toString().split(',')[0].trim();

// ================================================================ 认证
// 已拆至 src/routes/auth.js（会话/登录/注册/登出/验证码/魔法链接 7 条 + 本地开发辅助 2 条）。
// 该模块需要两个前缀（/api/auth 与 /api/dev），因此返回两个 Router。
{
  const { auth, dev } = createAuthRouter({
    jwt, JWT_SECRET, q, send, err, resolveSite, sessionUser, FAIL, rateLimit,
    LOGIN_WINDOW_MS, REGISTER_WINDOW_MS, REDEEM_WINDOW_MS, bcrypt, log, setSessionCookie, issueToken,
    COOKIE, clientIp, cuid, requireAuth, DEV_ENDPOINTS_ENABLED, isLoopbackRequest,
  });
  app.use('/api/auth', auth);
  if (DEV_ENDPOINTS_ENABLED) app.use('/api/dev', dev);
}

// ================================================================ 用户
// 已拆至 src/routes/user.js（资料/改密/注销/统计/历史/收藏/导出 = 11 条路由）。
app.use('/api/user', createUserRouter({
  requireAuth, q, send, err, now, bcrypt, rateLimit, rateBuckets, COOKIE, FAIL,
  EXPORT_COOLDOWN_MS, emitToUser,
}));

// ================================================================ 生成
// 已拆至 src/routes/generate.js（模型目录/历史/提交/状态/回收站/提示词优化 9 条）。
const generateRouter = createGenerateRouter({
  requireAuth, q, send, err, MODELS, FAIL, genOf, priceCreditsOf,
  tx: dbTx, cuid, charge, emitToUser, enqueue, failAndRefund, log, rateLimit,
});
// 电商模块兼容层必须在 generateRouter 之前挂载：它提供 /api/models、/api/history、
// /api/cross-border/templates 与「同步出图」版本的 /api/generate；本站请求会 next() 掉。
app.use('/api', createEcommRouter({
  requireAuth, q, send, err, MODELS, submitGeneration: generateRouter.submitGeneration, rateLimit,
}));
app.use('/api', createFeishuRouter({ requireAuth, send, err, VAR_DIR }));
app.use('/api', generateRouter);

// ================================================================ 项目 / 空间
// 已拆至 src/routes/workspace.js（项目 CRUD 5 条 + 空间 CRUD/快照/运行全图/复制 6 条）。
app.use('/api', createWorkspaceRouter({
  requireAuth, q, send, err, now, cuid, FAIL, MODELS, submitGeneration: generateRouter.submitGeneration,
}));

// ================================================================ 上传
// 已拆至 src/routes/storage.js（上传素材 / 从作品派生 2 条）。
app.use('/api', createStorageRouter({ requireAuth, q, tx: dbTx, send, err, cuid, log, VAR_DIR, FAIL }));

// ================================================================ 通知 / 客服 / 兑换 / 站点 / 事件
// 已拆至 src/routes/notify.js（通知 2 条 + 客服 2 条 + 兑换 2 条 + 站点 2 条 + SSE 1 条）。
app.use('/api', createNotifyRouter({
  requireAuth, q, send, err, cuid, now, FAIL, rateLimit, REDEEM_WINDOW_MS, tx: dbTx, charge, bus, log,
}));

// ================================================================ 提示词库（/explore/prompts）
// 线上这一页在无内容时是空态；官方提示词内容不可观测，因此按等价业务逻辑建库并写入
// 一批**真实可用**的提示词模板（可直接复制到生成页使用），支持排序 / 类型筛选 / 收藏 / 使用计数。
const PROMPT_SEED = [
  ['电影感产品特写', 'Product close-up on a matte surface, slow dolly-in, shallow depth of field, soft key light from the left, subtle rim light, 35mm lens, cinematic color grade, no text', ['产品', '运镜', '特写'], 'video'],
  ['自然风光延时', 'Time-lapse of drifting clouds over a mountain ridge at golden hour, camera locked on a tripod, long exposure feel, rich warm tones, high dynamic range', ['风光', '延时', '黄金时刻'], 'video'],
  ['人物面部特写', 'Close-up portrait of a person turning slowly toward camera, natural window light, catchlight in the eyes, shallow focus, skin texture preserved, 85mm lens', ['人像', '特写', '自然光'], 'video'],
  ['城市夜景横移', 'Slow lateral tracking shot along a rainy city street at night, neon reflections on wet asphalt, bokeh traffic lights, anamorphic flare, cinematic', ['城市', '夜景', '横移'], 'video'],
  ['食物升格慢镜', 'Overhead shot of sauce being poured over a plated dish, high-speed slow motion, steam rising, warm practical lighting, appetizing color', ['美食', '慢镜', '顶视'], 'video'],
  ['极简空间环绕', 'Slow 180-degree orbit around a minimal concrete interior, single large window casting long shadows, dust motes in the light beam, architectural photography style', ['建筑', '环绕', '极简'], 'video'],
  ['手部动作细节', 'Macro shot of hands assembling a mechanical watch, precise movements, focused task lighting, shallow depth of field, industrial mood', ['细节', '微距', '手部'], 'video'],
  ['森林晨雾推进', 'Forward dolly through a misty pine forest at dawn, volumetric god rays, cool blue-green palette, handheld natural movement', ['自然', '晨雾', '推进'], 'video'],
  ['抽象流体变形', 'Abstract fluid simulation morphing between shapes, iridescent metallic surface, studio black background, macro lens, seamless loop feel', ['抽象', '流体', '循环'], 'video'],
  ['复古胶片质感', 'Nostalgic 16mm film look of a summer road trip, slight gate weave, warm halation, dust and scratches, handheld camera, natural grain', ['复古', '胶片', '旅行'], 'video'],
  ['电商主图白底', 'Clean e-commerce product shot on pure white background, soft even lighting, subtle contact shadow, centered composition, high resolution, no props', ['电商', '白底', '主图'], 'image'],
  ['产品场景图', 'Product placed on a textured stone pedestal with dried botanicals, soft directional daylight, muted earth tones, editorial lifestyle photography', ['产品', '场景', '软光'], 'image'],
  ['扁平插画贴图', 'Flat vector illustration of abstract geometric shapes, bold limited palette of coral and deep teal, clean edges, poster composition', ['插画', '扁平', '海报'], 'image'],
  ['电影海报构图', 'Cinematic movie poster composition, lone figure silhouetted against a vast gradient sky, negative space at top for title, dramatic scale contrast', ['海报', '构图', '留白'], 'image'],
  ['水彩质感风景', 'Loose watercolor landscape of rolling hills, wet-on-wet bleeding edges, visible paper grain, soft muted palette, generous white space', ['水彩', '风景', '手绘'], 'image'],
  ['三维材质球', '3D render of a chrome material sphere on a seamless gradient backdrop, sharp studio reflections, physically based shading, subtle floor bounce', ['3D', '材质', '渲染'], 'image'],
  ['国风工笔花鸟', 'Traditional Chinese gongbi brush painting of a bird on a flowering branch, fine ink outlines, mineral pigment colors, aged silk texture background', ['国风', '工笔', '花鸟'], 'image'],
  ['未来感界面', 'Futuristic HUD interface concept, translucent glass panels, thin cyan accent lines, dark background, isometric perspective, no readable text', ['UI', '未来感', '概念'], 'image'],
  ['人像棚拍布光', 'Studio portrait with butterfly lighting, seamless dark grey backdrop, sharp eyes, soft skin retouching, medium format detail', ['人像', '棚拍', '布光'], 'image'],
  ['等距场景插画', 'Isometric illustration of a cozy reading corner, warm lamp glow, bookshelves, plants, pastel palette, clean vector shapes, 45-degree view', ['等距', '场景', '插画'], 'image'],
];

/** 可选鉴权：带 cookie 就解析用户（收藏筛选需要），没有也放行 */
async function optionalAuth(req, res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return next();
  try {
    const claims = jwt.verify(token, JWT_SECRET, { issuer: 'wangpai-ai', audience: 'wangpai-ai' });
    const u = (await q('SELECT * FROM users WHERE id = $1', [claims.userId])).rows[0];
    if (u && (claims.tokenVersion ?? 0) === u.token_version) req.user = u;
  } catch { /* 匿名访问 */ }
  next();
}

/** 幂等种子：只在提示词库为空时写入官方模板 */
async function seedPrompts() {
  try {
    const n = Number((await q('SELECT count(*) AS n FROM prompts')).rows[0].n || 0);
    if (n > 0) return;
    let i = 0;
    for (const [title, body, tags, mediaType] of PROMPT_SEED) {
      i += 1;
      await q(
        `INSERT INTO prompts(id,user_id,title,body,tags,media_type,likes,uses,created_at)
         VALUES($1,NULL,$2,$3,$4,$5,$6,0,$7)`,
        [`prompt-seed-${String(i).padStart(2, '0')}`, title, body, JSON.stringify(tags), mediaType,
         Math.max(2, 48 - i * 2), now()]
      );
    }
    log.info(`[prompts] seeded ${i} official prompts`);
  } catch (e) {
    log.error('[prompts] seed failed:', e?.message || e);
  }
}

// ================================================================ 内容域（提示词库 / AI 助手 / 社区）
// 已拆至 src/routes/content.js（提示词 4 条 + 对话 5 条 + 社区 2 条 = 11 条路由）。
app.use('/api', createContentRouter({
  requireAuth, optionalAuth, q, send, err, cuid, now, rateLimit, REDEEM_WINDOW_MS, FAIL, BALANCE_UNIT, log,
}));

// ================================================================ 充值 / 邀请登机牌
// 已拆至 src/routes/payments.js（充值订单 4 条 + 登机牌 5 条 + 管理员审核 2 条）。
// 必须注册在 /api/admin 之前：/api/admin/referral-passes 归本路由所有，
// 若让 admin 路由先接管，这两条会被它的兜底 404 吃掉。
app.use('/api', createPaymentsRouter({
  requireAuth, requireAdmin, q, dbTx, send, err, cuid, now, COINS_PER_YUAN, BALANCE_UNIT,
}));

// ================================================================ 团队 / 组织
app.use('/api/team', createTeamRouter({ requireAuth, q, cuid, send, err, emitToUser }));
app.use('/api/admin', createAdminTeamRouter({ requireAuth, requireAdmin, q, cuid, send, err }));
app.use('/api/admin', createAdminRouter({ requireAuth, requireAdmin, q, cuid, send, err, emitToUser }));
app.use('/api/admin', createAdminContentRouter({ requireAuth, requireAdmin }));
app.use('/api/admin/cms', createAdminCmsRouter({ requireAuth, requireAdmin, q, tx: dbTx, cuid }));
app.use('/api/cms', createPublicCmsRouter({ q, resolveSite }));

// ================================================================ 网页端补齐（media / templates / feedback / scene-video）

// ================================================================ 开放 API /api/v1
// 版本与升级维护态探针（全站 /api/* 由后端承接，必须挂在 requireAuth 之前）
app.get('/api/build-meta', (_req, res) => {
  let updating = false;
  let message = '';
  let buildId = 'live';
  try {
    if (fs.existsSync('/tmp/sanhe-updating')) {
      updating = true;
      message = String(fs.readFileSync('/tmp/sanhe-updating', 'utf8') || '').trim();
    }
  } catch { /* ignore */ }
  try {
    const webBuildId = path.resolve(__dirname, '../../web-main/.next-build/BUILD_ID');
    if (fs.existsSync(webBuildId)) {
      buildId = String(fs.readFileSync(webBuildId, 'utf8') || '').trim() || buildId;
    }
  } catch { /* ignore */ }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.status(200).json({
    ok: true,
    buildId,
    updating,
    message: message || (updating ? '系统正在升级优化中，预计 1 分钟内恢复' : ''),
  });
});

// 健康检查（P0 基础设施：up.ps1 / health.ps1 依赖）
// 必须挂在 createExtraRouter 之前 —— 后者的 requireAuth 会拦截所有 /api/*
app.get('/api/health', async (req, res) => {
  // 健康检查要真的摸一次数据库：只回 ok:true 的探针在库锁死 / 磁盘满时仍会绿，
  // 而那正是最需要它变红的时候。库不通时返回 503，让 up.ps1 / health.ps1 / 容器
  // 探针都跟着变红，而不是"进程还在所以算活着"。
  const startedAt = Date.now();
  let dbOk = false;
  let dbError = null;
  try {
    await dbQuery('SELECT 1');
    dbOk = true;
  } catch (error) {
    dbError = error?.message || String(error);
    log.error('health.db.failed', { err: error });
  }
  const mem = process.memoryUsage();
  res.status(dbOk ? 200 : 503).json({
    ok: dbOk,
    service: 'api',
    version: process.env.npm_package_version || '0.1.0',
    uptime: Math.round(process.uptime()),
    db: {
      driver: dbDriver,
      ok: dbOk,
      latencyMs: Date.now() - startedAt,
      ...(dbError ? { error: dbError } : {}),
    },
    mem: {
      rssMB: Math.round(mem.rss / 1048576),
      heapUsedMB: Math.round(mem.heapUsed / 1048576),
    },
    rateLimit: sharedRateLimitStatus(),
    ts: new Date().toISOString(),
  });
});

app.get('/api/ready', async (_req, res) => {
  let database = false;
  try {
    await dbQuery('SELECT 1');
    database = true;
  } catch { database = false; }
  const cache = await checkSharedRateLimit();
  const cacheReady = cache.configured ? cache.ready && !cache.error : process.env.NODE_ENV !== 'production';
  const queue = await pipelineStats().catch(() => null);
  // 支付掉单：用户已声明付款、管理员长时间未确认的订单
  const staleHours = Math.max(1, Number(process.env.PAYMENT_STALE_HOURS || 24));
  const paymentStale = await dbQuery(
    `SELECT COUNT(*)::int AS n FROM payment_orders
      WHERE status = 'claimed' AND created_at::timestamptz < now() - ($1::text || ' hours')::interval`,
    [String(staleHours)]
  ).then((r) => Number(r.rows[0]?.n || 0)).catch(() => null);
  const ready = database && cacheReady && Boolean(queue);
  res.status(ready ? 200 : 503).json({
    ok: ready,
    database,
    cache,
    queue: queue?.byStatus ?? null,
    payments: { claimedStale: paymentStale, staleHours },
    mail: { configured: mailerConfigured() },
    ts: new Date().toISOString(),
  });
});

// 公开文档必须挂在鉴权路由之前
app.use('/api/v1', docsRouter);
app.use('/api/v1', v1Router);

// 自有 OpenAI 兼容网关（模型别名 + 对话）
app.use('/v1', createChatGatewayRouter());

// 网页端补齐的路由必须挂在 v1 之后：它的 requireAuth 会拦住 /api/* 全部路径
app.use('/api', createExtraRouter({ requireAuth, q, tx: dbTx, cuid, send, err, emitToUser }));

// ================================================================ 静态媒体
const mediaHeaders = (res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
};

/* 用户上传的原始素材：保留签名守卫。
   这是用户的私有素材（人脸、商品原图），签名能挡住「拿到别人链接就能翻」的情况。 */
app.use('/uploads', optionalAuth, createMediaGuard({ q, kind: 'uploads' }), express.static(path.join(VAR_DIR, 'uploads'), {
  setHeaders: (res) => {
    mediaHeaders(res);
    res.setHeader('Cache-Control', 'private, max-age=60');
  },
  fallthrough: false,
}));

/* 生成结果（media-cache）：**公开固定链接，不签名**。
 *
 * 为什么去掉守卫：
 *   1) 文件名是内容的 sha256（64 位十六进制），不可枚举、不可猜测 ——
 *      「谁知道链接谁就能看」本来就是这类媒体文件的常规模型；
 *   2) 签名带 expires，1 小时后失效，而前端会把 URL 缓存下来
 *      （sessionStorage / 列表快照），过期后 manifest 为 401 → 图片裂成 alt 文字，
 *      用户看到的就是「一张写着提示词的卡片」；
 *   3) 这些是用户自己生成的作品，不是敏感数据；换成固定链接后浏览器能正常缓存，
 *      加载更快，也不会再出现「过一会儿自己坏掉」。
 *
 * 文件名本身就是内容哈希，等于天然的不可伪造标识，不需要额外签名。 */
app.use('/media-cache', express.static(path.join(VAR_DIR, 'media-cache'), {
  setHeaders: (res) => {
    mediaHeaders(res);
    // 内容哈希命名 → 文件永不变，可以长缓存
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  },
  fallthrough: false,
}));

// 诊断：验证 async 路由抛错会被接住（返回 500 而不是挂起）
// 仅开发端点开启时注册 —— 生产不该有任何「一请求就抛错」的路由可被外界触发。
if (DEV_ENDPOINTS_ENABLED) {
  app.get('/__diag/boom', async () => { throw new Error('intentional'); });
}

/* ============================================================
 * 给所有 async 路由补上错误通道
 * ------------------------------------------------------------
 * Express 4 只认同步 throw：`async (req,res) => { throw x }` 返回的是一个
 * rejected Promise，Express 不会 await 它 —— 于是：
 *   · 下面的错误中间件收不到（那个 4 参 handler 根本不会被调用）
 *   · 异常变成 process 级 unhandledRejection，被日志记一笔
 *   · **请求永远不返回**，前端一直等到超时
 *
 * 线上实测就踩到了：notifications 表里 published 是 boolean，SQL 写成
 * `published = 1` 抛「operator does not exist: boolean = integer」，
 * 结果 /api/notifications 挂死 30 秒无响应 —— 用户看到的是「接口坏了」，
 * 日志里却只有一条和请求对不上的 unhandledRejection。
 *
 * 这里遍历已挂载的所有 router，把 async handler 包一层 .catch(next)，
 * 让它落到下面那个错误中间件，正常返回 500/4xx 而不是悬挂。
 * 必须放在所有 app.use(...) 之后、404 兜底之前。
 * ============================================================ */
function patchAsyncHandlers(app) {
  const seen = new WeakSet();
  let patched = 0;

  const wrapHolder = (holder) => {
    const fn = holder && holder.handle;
    if (typeof fn !== 'function' || seen.has(fn)) return;
    if (fn.constructor?.name !== 'AsyncFunction') return;   // 只包 async
    if (fn.length >= 4) return;                              // 4 参是错误中间件，不能包
    seen.add(fn);
    holder.handle = function patchedAsync(req, res, next) {
      let out;
      try {
        out = fn.call(this, req, res, next);
      } catch (e) {
        return next(e);
      }
      if (out && typeof out.then === 'function') out.catch(next);
      return out;
    };
    patched += 1;
  };

  const walk = (stack) => {
    if (!Array.isArray(stack)) return;
    for (const layer of stack) {
      if (!layer) continue;
      if (layer.route && Array.isArray(layer.route.stack)) {
        for (const s of layer.route.stack) wrapHolder(s);
      } else if (layer.handle && Array.isArray(layer.handle.stack)) {
        walk(layer.handle.stack);       // 子 router（app.use('/api', router)）
      } else {
        wrapHolder(layer);              // 直接 app.use(async ...)
      }
    }
  };

  walk(app._router?.stack || app.router?.stack || []);
  return patched;
}

{
  const n = patchAsyncHandlers(app);
  log.info('async.handlers.patched', { count: n });
}

// 兜底
app.use((req, res) => err(res, 404, FAIL.notFound));
app.use((e, req, res, _next) => {
  // express.json() 解析失败会抛带 status/statusCode 的错误（400 空 body、413 过大、
  // 415 不支持的编码…）。早期实现无条件压成 500 —— 客户端收到「服务器错误」，
  // 既误导排障，也让「坏请求」看起来像「服务挂了」。
  // 这里透传 4xx：只有真正的服务端异常才 500，并且 4xx 不打 error 级别日志（不是我们的锅）。
  const status = Number(e?.status || e?.statusCode) || 0;
  if (status >= 400 && status < 500) {
    log.warn('request.rejected', { status, path: req.originalUrl, message: e?.message });
    return err(res, status, e?.type === 'entity.parse.failed' ? '请求体不是合法 JSON' : (e?.message || FAIL.badRequest));
  }
  log.error('[unhandled]', e?.message);
  err(res, 500, FAIL.server);
});

const SCHEMA_FILE = dbDriver === 'pg' ? 'schema.sql' : 'schema.sqlite.sql';
await initSchema(path.join(import.meta.dirname, '..', SCHEMA_FILE));


resumeWebhooks().then((n) => n && log.info(`[webhook] resumed ${n} pending deliveries`)).catch(() => {});

startPipeline(1000);

  await ensureContentTables();  // model_overrides / site_settings / content_blocks
  await refreshModelOverrides().catch(() => {});

app.listen(PORT, () => {
  log.prune(); // 启动时清一次过期归档
  loadRateBuckets(); // 恢复重启前仍在窗口内的限流计数（见 rateLimit 上方边界说明）
  // 重启对账：见 routes/generate.js 的 reconcileStuckGenerations —— 提交后靠
  /* 对账：把停在 processing 的生成收尾（超过 10 分钟 → 标失败并全额退款）。
     原来只在启动时跑一次 —— 于是运行期间卡住的任务要等到下次重启才有人管，
     用户就一直看着「生成中…」，积分也不退。改成每分钟跑一次。 */
  const reconcileTimer = setInterval(() => {
    generateRouter.reconcileStuckGenerations().catch((e) => log.error('generate.reconcile.tick', { err: e }));
  }, 60_000);
  if (reconcileTimer.unref) reconcileTimer.unref();
  /* 定价引擎的成本表预热：priceCreditsOf 是同步的（在扣费事务里算钱），
     所以启动时把 model_pricing 灌进内存，之后每 30 秒随缓存 TTL 自然刷新。
     灌不进去也不影响启动，只是买价退回目录价。 */
  warmCosts()
    .then((n) => log.info('pricing.warm', { modelsWithCost: n }))
    .catch((e) => log.error('pricing.warm.failed', { err: e?.message }));
  const priceTimer = setInterval(() => {
    warmCosts().catch((e) => log.error('pricing.warm.tick', { err: e?.message }));
  }, 30_000);
  if (priceTimer.unref) priceTimer.unref();
  // setTimeout 入队，进程在窗口内重启会让记录永久卡在 processing 且已扣费
  generateRouter.reconcileStuckGenerations().catch((e) => log.error('generate.reconcile.boot', { err: e }));
  log.info('server.listening', { port: PORT });
  log.info('models.loaded', { count: MODELS.length, balanceUnit: `credit = ¥ * ${BALANCE_UNIT}` });
  log.info('db.connected', {
    driver: dbDriver,
    file: dbDriver === 'sqlite' ? dbFile : undefined,
    schema: SCHEMA_FILE,
  });
  seedPrompts().catch(() => {});
});

// 正常退出（含 Ctrl+C 外的进程结束路径）把限流计数落盘，别让重启把攻击次数清零
process.once('exit', () => persistRateBuckets(true));
