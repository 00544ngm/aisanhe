/**
 * 任务管线 —— 把"生成"从占位实现变成真实队列
 *
 *   enqueue(generationId)  → jobs 表落一条待处理
 *   worker（setInterval）  → 原子领取 → 执行 → 结算
 *   执行：
 *     ① 有可用上游（providers 表里 status=active 且 models 覆盖该模型，且 env 里配了密钥）→ 真调用
 *     ② 没有 → 本地渲染器产出真文件（PNG / 结构合法 MP4）
 *   结算：
 *     成功 → result_url / thumb_url / completed_at / media_expires_at(+5 天) + 通知订阅者
 *     失败 → 重试最多 max_attempts 次；最终失败则**全额退款**并置 status=failed
 *
 * 单例（ESM 模块缓存），server.js 与 v1.js 共享同一个 worker。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { unlink as unlinkFile } from 'node:fs/promises';
import path from 'node:path';
import { query, tx } from './db.js';
import { renderLocal, writeMedia } from './render.js';
import { localVideoProcess, localProcessKind } from './local-media.js';
import { classifyUpstream, isRetryable, userTextOf, ERR } from './lib/upstream-errors.js';
import { ffmpegAvailable, extractFrame } from './upscale.js';
import { log } from './log.js';
import { assertPublicUrl } from './v1-media.js';
import { upstreamFetch } from './lib/upstream-fetch.js';
import { signMediaUrl } from './lib/media-access.js';
import { dispatchProvider } from './providers/index.js';
import { ARK_SIZE } from './providers/volcengine.js';

const VAR_DIR = path.join(import.meta.dirname, '..', '..', 'var');
const cuid = () => 'c' + Date.now().toString(36) + crypto.randomBytes(9).toString('hex').slice(0, 16);
const nowIso = () => new Date().toISOString();

/** 作品保留天数：默认 7 天，可用 MEDIA_RETENTION_DAYS 调整（1–90） */
function retentionDays() {
  const n = Number(process.env.MEDIA_RETENTION_DAYS);
  if (!Number.isFinite(n) || n <= 0) return 7;
  return Math.min(90, Math.max(1, Math.floor(n)));
}

const settledHooks = [];
/** 注册"任务已结算"回调（v1 用它触发 webhook 投递） */
export function onGenerationSettled(fn) { settledHooks.push(fn); }

// ---------------------------------------------------------------- 供应商适配
async function pickProviders(gen) {
  const rows = (await query(
    `SELECT * FROM providers WHERE status = 'active' ORDER BY created_at`
  )).rows;
  return rows.filter((p) => {
    let models = [];
    try {
      models = p.models ? JSON.parse(p.models) : [];
    } catch {
      /* 后台/历史数据里存过 `[wp_a,wp_b]` 这种没有引号的写法，JSON.parse 必然失败。
         以前这里兜底成 []，于是「渠道覆盖哪些模型」整条判断失效（恒为 true），
         路由退化成「按创建时间取第一个有 key 的渠道」—— 后台挂的模型等于白挂。
         这里按 CSV 兜底解析，让 models 字段真正生效。 */
      models = String(p.models || '')
        .replace(/[\[\]"]/g, '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (!Array.isArray(models)) models = [];
    const covers = !models.length || models.includes('*') || models.includes(gen.model);
    if (!covers) return false;
    return !p.credential_ref || Boolean(process.env[p.credential_ref]);
  });
}

// ---------------------------------------------------------------- 王牌线上 API（/api/v1）
// 用线上真实服务跑全部模型：POST /generations → 轮询 GET /generations/{id} → 下载 resultUrl 落盘。
// 线上返回的 resultUrl 是相对路径（/media-cache/xxx），下载时必须拼 origin；
// 上游不可用会返回 503 provider_unavailable，管线据此回落本地渲染，作品不会失败。
/**
 * 王牌线上 API 在 Cloudflare 后面，Browser Integrity Check 会拒掉没有浏览器指纹的请求：
 *   只带 authorization  → 403 error code: 1010
 *   带 accept           → 403（挑战页）
 *   带 UA/语言/referer  → 200 ✅
 * 所以所有出站请求都要伪装成浏览器。
 */
const BROWSER_HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36',
  'accept': 'application/json, text/plain, */*',
  'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
  'origin': 'https://wangpaiai.com',
  'referer': 'https://wangpaiai.com/',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function refsOf(gen) {
  try {
    /* reference_urls 是 JSONB 列，pg 驱动返回时**已经是数组**（不是字符串）。
       原来一律 JSON.parse()，遇到数组直接抛 "Unexpected token o" 被 catch 吞掉，
       于是 refs 永远是 []：ARK_VID_I2V 从没被选中过，带图的请求也全按文生视频跑。
       这里同时兼容 数组 / JSON 字符串 / null。 */
    const raw = gen.reference_urls;
    const list = Array.isArray(raw)
      ? raw
      : typeof raw === 'string'
        ? (() => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } })()
        : [];
    return list.filter(Boolean).map((r) => {
      const inlined = inlineRefIfLocal(r);
      return inlined !== r ? inlined : publicRef(r);
    });
  } catch { return []; }
}

/**
 * 本地媒体 → base64 data URI。
 *
 * 为什么需要：参考图给上游时统一拼成 PUBLIC_BASE_URL + 签名，但开发环境的文件只在
 * 本机 var/uploads 下，公网域名（默认 https://aisanhe.com）根本拿不到 —— 上游拉图失败后
 * 会**静默忽略参考图**，于是"传了图、生成的视频却完全不按图来"，还查不出错。
 * 这里对本地存在的图片直接内联成 data URI（火山的 image_url / OpenAI 的 image 都支持），
 * 彻底不依赖公网可达。仅内联图片且 < 8MB，视频/音频仍走 URL（体积太大）。
 */
const INLINE_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
function inlineRefIfLocal(url) {
  try {
    const raw = String(url || '').trim();
    /* 正则要允许 query：库里的 reference_urls 是 /media-cache/xxx.png?expires=…&signature=…，
       原版只认不带参数的纯路径，一律不匹配 → 内联兜底失效 → 退回 publicRef →
       拼成 https://aisanhe.com/media-cache/… 交给上游，上游抓到 401 就整单失败。
       （用户看到「带参考图必失败、纯文生有时能成」就是这个原因） */
    const m = /^\/(?:uploads|media-cache)\/[A-Za-z0-9._-]+(?:\?[^#]*)?$/.exec(raw);
    if (!m) return url;
    const bare = raw.split('?')[0];
    const file = path.join(VAR_DIR, bare);
    if (!fs.existsSync(file)) return url;
    const st = fs.statSync(file);
    if (!st.isFile() || st.size > 8 * 1024 * 1024) return url;
    const ext = path.extname(file).slice(1).toLowerCase();
    const mime = INLINE_MIME[ext];
    if (!mime) return url;
    return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  } catch {
    return url;
  }
}

/**
 * 参考图给上游时必须是一个「公网可匿名拉取」的绝对地址：
 * 站内 /uploads、/media-cache 默认要登录 cookie，上游拉不到，会报 invalid url。
 * 这里统一拼成 PUBLIC_BASE_URL + 短期签名。
 */
function publicRef(url) {
  const raw = String(url || '').trim();
  if (!raw) return raw;
  const base = (process.env.PUBLIC_BASE_URL || 'https://aisanhe.com').replace(/\/$/, '');
  let pathname = raw;
  let query = '';
  try {
    if (/^https?:\/\//i.test(raw)) {
      const u = new URL(raw);
      if (u.host && !/^(localhost|127\.0\.0\.1)$/i.test(u.hostname)) return signMediaUrl(raw, 3600);
      pathname = u.pathname;
    } else {
      const i = raw.indexOf('?');
      if (i >= 0) { pathname = raw.slice(0, i); query = raw.slice(i); }
    }
  } catch { return raw; }
  if (!pathname.startsWith('/')) return raw;
  const signed = signMediaUrl(pathname, 3600);
  return `${base}${signed}${signed.includes('?') ? '' : query}`;
}

/** 下载上游产物到 var/media-cache（扩展名跟随 content-type） */
/** 下载上游结果专用的请求头：accept 必须是图片/视频，不能是 application/json */
function mediaHeaders(provider) {
  let referer = 'https://wangpaiai.com/';
  try { if (provider?.base_url) referer = new URL(provider.base_url).origin + '/'; } catch {}
  return {
    'user-agent': BROWSER_HEADERS['user-agent'],
    'accept': 'image/avif,image/webp,image/apng,image/*,video/*,*/*;q=0.8',
    'accept-language': BROWSER_HEADERS['accept-language'],
    'referer': referer,
  };
}

/**
 * 下载上游结果，失败自动重试。
 *
 * 为什么需要：之前一次 fetch 失败就直接抛，任务标记失败、全额退款 ——
 * 但上游其实已经生成好了、钱也扣了，只是我们这一跳没打通（CDN 偶发 reset、
 * 防盗链查 referer、网络抖动）。用户看到的是「生成失败」，可上游账单上是成功的。
 *
 * 策略：最多 4 次尝试，间隔 1s / 2s / 4s 指数退避；
 * 每次都用正确的 accept（image/* / video/*）和按 provider 推导的 referer。
 * 4 次都失败才抛，让上层走退款流程。
 */
async function fetchMediaWithRetry(url, provider, kind, attempts = 4) {
  const headers = mediaHeaders(provider);
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
      log.warn('[pipeline] 下载重试', { attempt, url: String(url).slice(0, 120), err: lastError?.message });
    }
    try {
      let current = String(url);
      let res = null;
      for (let hop = 0; hop <= 3; hop += 1) {
        const checked = await assertPublicUrl(current);
        if (!checked.ok) throw new Error(`上游结果地址不安全：${checked.why}`);
        res = await upstreamFetch(current, {
          headers, redirect: 'manual', signal: AbortSignal.timeout(180_000),
        });
        if (![301, 302, 303, 307, 308].includes(res.status)) break;
        const location = res.headers.get('location');
        await res.body?.cancel();
        if (!location || hop === 3) throw new Error('上游结果重定向过多');
        current = new URL(location, current).toString();
      }
      if (!res?.ok) throw new Error(`下载上游结果失败 HTTP ${res?.status || 'unknown'}`);
      return res;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError || new Error('下载上游结果失败');
}
async function cacheRemote(url, gen, kind, provider = null) {
  /* 下载交给 fetchMediaWithRetry：正确 accept + provider referer + 4 次退避重试 */
  const res = await fetchMediaWithRetry(url, provider, kind);

  const maxBytes = (kind === 'video' ? 500 : 50) * 1024 * 1024;
  if (Number(res.headers.get('content-length') || 0) > maxBytes) {
    await res.body?.cancel();
    throw new Error('上游结果文件过大');
  }
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  const ext = kind === 'video' ? 'mp4' : (/jpe?g/.test(ct) ? 'jpg' : /webp/.test(ct) ? 'webp' : 'png');
  const sha = crypto.createHash('sha256').update(`${gen.id}:${kind}`).digest('hex');
  const name = `${sha}.${ext}`;
  const dir = path.join(VAR_DIR, 'media-cache');
  await fs.promises.mkdir(dir, { recursive: true });
  const file = path.join(dir, name);
  const tmp = `${file}.${crypto.randomUUID()}.part`;
  const stream = fs.createWriteStream(tmp);
  let total = 0;
  /* 边写边留前 64KB：落盘后要嗅探真实像素尺寸，判定上游给的是不是占位图。 */
  let head = Buffer.alloc(0);
  try {
    for await (const chunk of res.body) {
      total += chunk.length;
      if (total > maxBytes) throw new Error('上游结果文件过大');
      if (head.length < 65536) head = Buffer.concat([head, chunk.subarray(0, 65536 - head.length)]);
      if (!stream.write(chunk)) await new Promise((resolve, reject) => {
        stream.once('drain', resolve);
        stream.once('error', reject);
      });
    }
    await new Promise((resolve, reject) => {
      stream.end((error) => error ? reject(error) : resolve());
      stream.once('error', reject);
    });
    await fs.promises.rename(tmp, file);
  } catch (error) {
    stream.destroy();
    await fs.promises.rm(tmp, { force: true }).catch(() => {});
    throw error;
  }

  /* 占位图/降质图检测 —— 这是「用户拿到废图却算成功」的兜底。
   *
   * 实测（ArtArt / catsapi）：请求 1024×1024，上游回一张 512×512、29KB 的 WebP，
   * 2 秒就报完成。它看起来像"成功"，但和参考图比起来只是缩略图，
   * 用户会以为模型没干活（画面上就是原图糊了一下）。
   * 火山那边也有类似情况：参数不合法时直接给占位图，而不是报错。
   *
   * 判定：图片输出只要
   *   · 小于 20 KB，或
   *   · 短边小于请求短边的 60%
   * 就认定是占位图 —— 抛错让上层走「换下一个渠道 / 退款」，不给用户废图。 */
  if (kind === 'image') {
    const dim = imageSize(head);
    const expect = ARK_SIZE[String(gen.ratio || '')] || '1024x1024';
    const [ew, eh] = expect.split('x').map(Number);
    const wantMin = Math.min(ew || 1024, eh || 1024);
    /* 有尺寸就以尺寸为准（最可靠）；只有读不出尺寸时才退回体积判断。
       不能两个条件并联 —— 纯色/极简 logo 的 1024×1024 PNG 也可能只有十几 KB，
       并联会把它误判成占位图。 */
    const bad = dim
      ? Math.min(dim.w, dim.h) < wantMin * 0.6
      : total < 20 * 1024;
    if (bad) {
      await fs.promises.rm(file, { force: true }).catch(() => {});
      throw new Error(
        `上游返回疑似占位图（${dim ? dim.w + 'x' + dim.h : '尺寸未知'} / ${Math.round(total / 1024)}KB，`
        + `请求 ${expect}），已跳过该渠道`,
      );
    }
  }

  return `/media-cache/${name}`;
}

/** 从文件头读图片宽高（PNG / JPEG / WebP），读不出返回 null */
function imageSize(buf) {
  if (!buf || buf.length < 24) return null;
  // PNG: \x89PNG\r\n\x1a\n + IHDR
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  // WebP: RIFF....WEBP
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    const fmt = buf.toString('latin1', 12, 16);
    if (fmt === 'VP8X' && buf.length >= 30) {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { w, h };
    }
    if (fmt === 'VP8 ' && buf.length >= 30) {
      return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    }
    if (fmt === 'VP8L' && buf.length >= 25) {
      const b = buf.readUInt32LE(21);
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
    }
  }
  // JPEG: 扫 SOFn
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i += 1; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      }
      const len = buf.readUInt16BE(i + 2);
      if (len < 2) return null;
      i += 2 + len;
    }
  }
  return null;
}

/**
 * 分发调用各上游厂商适配器（各厂商独立文件在 ./providers/ 目录下）。
 * 新增厂商请见 ./providers/README.md，无需修改本文件。
 */
async function callProvider(provider, gen) {
  return dispatchProvider(provider, gen, {
    query,
    log,
    upstreamFetch,
    sleep,
    refsOf,
    publicRef,
    cacheRemote,
    fetchMediaWithRetry,
    writeMedia,
    VAR_DIR,
    BROWSER_HEADERS,
  });
}

// ---------------------------------------------------------------- 缩略图兜底
/**
 * 视频结果没有缩略图时用 ffmpeg 抽首帧补一张。
 * 适用于所有链路：provider 下载的视频、本地超分/白膜产物、以及旧数据。
 * 前端用 `<img src={thumbUrl || resultUrl}>`，对 mp4 会破图，所以这一步是必须的。
 */
async function ensureThumb(gen, out) {
  if (!out || out.thumbUrl) return out;
  const rel = String(out.resultUrl || '');
  if (!/\.(mp4|mov|webm)$/i.test(rel)) return out;
  if (!ffmpegAvailable()) return out;
  const src = path.join(VAR_DIR, rel.replace(/^\//, ''));
  if (!fs.existsSync(src)) return out;
  const tmp = path.join(VAR_DIR, 'tmp', `${gen.id}-thumb.png`);
  try {
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    await extractFrame({ input: src, output: tmp });
    if (fs.existsSync(tmp) && fs.statSync(tmp).size > 1024) {
      const buf = fs.readFileSync(tmp);
      const written = writeMedia({ varDir: VAR_DIR, generationId: `${gen.id}:thumb`, kind: 'image', buffer: buf });
      out.thumbUrl = written.url;
    }
  } catch (e) {
    log.error('[pipeline] thumb extract failed:', e?.message);
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
  }
  return out;
}

// ---------------------------------------------------------------- 结算
async function succeed(gen, out, provider, workerId = null) {
  const done = new Date();
  const result = await query(
    `UPDATE generations SET status='done', progress=100, result_url=$2, thumb_url=$3,
            completed_at=$4, media_expires_at=$5, updated_at=$4, bucket_key=$6, error=NULL
     WHERE id=$1 ${workerId ? `AND EXISTS (SELECT 1 FROM jobs WHERE generation_id=$1 AND status='running' AND worker_id=$7)` : ''}`,
    [gen.id, out.resultUrl, out.thumbUrl ?? null, done.toISOString(),
     new Date(done.getTime() + retentionDays() * 86400000).toISOString(), out.bucketKey ?? null, workerId]
  );
  if (workerId && !result.rowCount) {
    const error = new Error('任务租约已失效，放弃过期结果');
    error.code = 'JOB_LEASE_LOST';
    throw error;
  }
  await query(
    `UPDATE jobs SET status='succeeded', finished_at=$2, provider_id=$3, lease_expires_at=NULL
     WHERE generation_id=$1 ${workerId ? 'AND worker_id=$4' : ''}`,
    [gen.id, done.toISOString(), provider?.id ?? null, workerId]
  );
  await notifySettled(gen.id);
}

/** 最终失败：标记 + 全额退款（文档：失败自动全额退回） */
async function failAndRefund(gen, reason, workerId = null, kind = null) {
  const at = nowIso();
  let balance = null;
  let refunded = 0;
  let changed = false;
  await tx(async (c) => {
    /* 参数个数必须跟着 SQL 走：workerId 为空时语句里没有 $5，
       以前固定多传一个 → pg 报 "bind message supplies N parameters, but prepared statement requires M"。
       这条路径正是「对账 / 超时清扫」用的（不带 worker 上下文），
       一报错卡住的生成就永远清不掉，用户一直看到"生成中"。 */
    const updParams = workerId
      ? [gen.id, String(reason).slice(0, 500), at, kind, workerId]
      : [gen.id, String(reason).slice(0, 500), at, kind];
    const upd = await c.query(
      `UPDATE generations SET status='failed', error=$2, error_kind=$4, completed_at=$3, updated_at=$3
        WHERE id=$1 AND status NOT IN ('failed','cancelled','done')
        ${workerId ? `AND EXISTS (SELECT 1 FROM jobs WHERE generation_id=$1 AND status='running' AND worker_id=$5)` : ''}`,
      updParams
    );
    changed = upd.rowCount > 0;
    if (!changed) return;

    const cost = Number(gen.cost_credits || 0);
    if (cost > 0) {
      const r = await c.query(
        'UPDATE users SET credits = credits + $2, updated_at = $3 WHERE id = $1 RETURNING credits',
        [gen.user_id, cost, at]
      );
      balance = r.rows[0]?.credits ?? null;
      await c.query(
        `INSERT INTO credit_logs(id,user_id,delta,balance,kind,ref_id,meta)
         VALUES ($1,$2,$3,$4,'refund',$5,$6)`,
        [cuid(), gen.user_id, cost, balance, gen.id, JSON.stringify({ reason: String(reason).slice(0, 200) })]
      );
      refunded = cost;
    }
  });
  if (workerId && !changed) return { refunded: 0, balance: null };
  // 同上：job 的收尾也要按 workerId 是否存在来配参数
  const jobParams = workerId
    ? [gen.id, at, String(reason).slice(0, 500), workerId]
    : [gen.id, at, String(reason).slice(0, 500)];
  await query(
    `UPDATE jobs SET status='failed',finished_at=$2,error=$3,lease_expires_at=NULL
     WHERE generation_id=$1 ${workerId ? 'AND worker_id=$4' : ''}`,
    jobParams
  );
  await notifySettled(gen.id);
  return { refunded, balance };
}

async function notifySettled(generationId) {
  for (const hook of settledHooks) {
    try { await hook(generationId); } catch (e) { log.error('[pipeline] settled hook failed:', e?.message); }
  }
}

// ---------------------------------------------------------------- 执行
const WORKER_ID = crypto.randomUUID();
const LEASE_MS = 15 * 60 * 1000;
const leaseUntil = () => new Date(Date.now() + LEASE_MS).toISOString();

/**
 * 出图前先回上游捞一次。
 *
 * 为什么需要：ArtArt 这类异步任务，上游「受理 → 生成 → 完成」是它自己的事，
 * 我们这一跳（轮询 / 下载）挂掉时，上游其实已经把图做好、钱也扣了。
 * 以前没有 upstream_task_id，只能退款了事 —— 用户白等、我们白花钱、图还留在上游。
 * 现在提交时就落库任务号（见 callCatsApi），失败路径先来这里查一次：
 *   · 上游 completed 且给了图  → 直接下载回来当结果，任务算成功
 *   · 上游还在 processing      → 不重提，让它继续（重提=重复扣费）
 *   · 上游真 failed / 无图     → 返回 null，交给原来的退款流程
 */
async function tryRescueFromUpstream(gen) {
  if (!gen?.upstream_task_id || !gen?.upstream_provider) return null;
  const prov = (await query('SELECT * FROM providers WHERE id = $1', [gen.upstream_provider])).rows[0];
  if (!prov) return null;
  if (String(prov.style) !== 'catsapi') return null;   // 目前只给 ArtArt 做了这套

  const key = prov.credential_ref ? process.env[prov.credential_ref] : '';
  if (!key) return null;
  const base = String(prov.base_url || 'https://artart.icu').replace(/\/$/, '');

  try {
    const r = await upstreamFetch(`${base}/api/tasks/${encodeURIComponent(gen.upstream_task_id)}`, {
      headers: {
        'user-agent': BROWSER_HEADERS['user-agent'],
        accept: 'application/json',
        authorization: `Bearer ${key}`,
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) return null;
    const t = await r.json().catch(() => ({}));
    const status = String(t?.status || '');

    await query(
      `UPDATE generations SET upstream_status=$2, upstream_result=$3, updated_at=now() WHERE id=$1`,
      [gen.id, status, JSON.stringify(t).slice(0, 20_000)],
    ).catch(() => {});

    const imgs = Array.isArray(t?.result_images) ? t.result_images : [];
    if (status === 'completed' && imgs.length) {
      const url = await cacheRemote(String(imgs[0]), gen, 'image', prov);
      log.info(`[pipeline] rescued ${gen.id} from upstream (task ${gen.upstream_task_id}), cost=${t?.cost}`);
      return { resultUrl: url, thumbUrl: null, raw: t, rescuedFromUpstream: true };
    }
    if (status === 'processing' || status === 'queued') {
      log.warn(`[pipeline] upstream still ${status} for ${gen.id}, 不重提（重提会重复扣费）`);
    }
    return null;
  } catch (e) {
    log.warn(`[pipeline] rescue probe failed for ${gen.id}:`, String(e?.message || e).slice(0, 160));
    return null;
  }
}

async function runJob(job) {
  const gen = (await query('SELECT * FROM generations WHERE id = $1', [job.generation_id])).rows[0];
  if (!gen) {
    await query(`UPDATE jobs SET status='failed', error='generation missing', finished_at=$2 WHERE id=$1`,
      [job.id, nowIso()]);
    return;
  }
  if (gen.status !== 'processing') {
    await query(`UPDATE jobs SET status='cancelled', finished_at=$2 WHERE id=$1`, [job.id, nowIso()]);
    return;
  }

  // 原子领取（多 worker 也安全）
  const claimed = await query(
    `UPDATE jobs SET status='running',attempts=attempts+1,started_at=$2,worker_id=$3,lease_expires_at=$4
     WHERE id=$1 AND status='pending'`,
    [job.id, nowIso(), WORKER_ID, leaseUntil()]
  );
  if (!claimed.rowCount) return;

  const heartbeat = setInterval(() => {
    query(
      `UPDATE jobs SET lease_expires_at=$3 WHERE id=$1 AND status='running' AND worker_id=$2`,
      [job.id, WORKER_ID, leaseUntil()]
    ).catch((error) => log.warn('[pipeline] heartbeat failed:', error?.message));
  }, 60_000);
  heartbeat.unref?.();
  const attempts = job.attempts + 1;
  try {
    const providers = await pickProviders(gen);
    let out;
    let provider = null;
    let providerError = null;

    // ① 超分 / 白膜：对"已有视频做加工"，用本机 ffmpeg 真处理，不依赖生成上游
    if (localProcessKind(gen.model)) {
      try {
        const local = await localVideoProcess({ gen, varDir: VAR_DIR });
        if (local) {
          out = local;
          log.info(`[pipeline] local ${local.processed} done for ${gen.id}`,
            JSON.stringify(local.detail?.after ?? {}));
        }
      } catch (e) {
        log.error('[pipeline] local media process failed, falling back:', e?.message);
      }
    }

    for (const candidate of providers) {
      if (out) break;
      try {
        out = await callProvider(candidate, gen);
        provider = candidate;
      } catch (e) {
        providerError = e;
        log.error(`[pipeline] provider ${candidate.name} failed, trying next:`, { message: e?.message, stack: String(e?.stack || '').split('\n').slice(0, 5).join(' | '), code: e?.code });
      }
    }
    if (!out && providerError) throw providerError;
    if (!out && !providers.length && process.env.NODE_ENV === 'production') {
      throw new Error('没有可用的真实模型供应商');
    }
    if (!out) {
      out = renderLocal({
        varDir: VAR_DIR, generationId: gen.id, type: gen.type, outputType: gen.output_type,
        durationSec: gen.duration, ratio: gen.ratio, quality: gen.quality,
      });
      out.fellBackFrom = providerError ? 'all-providers' : null;
    }
    await ensureThumb(gen, out);
    await succeed(gen, out, provider, WORKER_ID);
  } catch (e) {
    if (e?.code === 'JOB_LEASE_LOST') return;
    const msg = String(e?.message || e);
    /* 退款之前先回上游捞一次：上游其实已经出图的情况很常见（我们只是没接到），
       能救回来就算成功，不用退款、用户也不用重试。 */
    try {
      const rescued = await tryRescueFromUpstream(gen);
      if (rescued) {
        await ensureThumb(gen, rescued);
        await succeed(gen, rescued, null, WORKER_ID);
        return;
      }
    } catch (rescueErr) {
      log.warn('[pipeline] rescue attempt threw:', String(rescueErr?.message || rescueErr).slice(0, 160));
    }
    /* 错误分类：4xx 类（欠费 / 鉴权 / 参数 / 内容不合规）重试也不会成功，
       直接失败退款，别让用户白等三轮；5xx、超时、排队满才值得再试。 */
    const kind = e?.kind ?? classifyUpstream({ status: e?.status, body: msg });
    const retryable = e?.retryable ?? isRetryable(kind);
    if (!retryable) {
      log.error(`[pipeline] generation ${gen.id} failed (${kind}), 不重试:`, msg.slice(0, 300));
      await failAndRefund(gen, userTextOf(kind), WORKER_ID, kind);
      return;
    }
    if (attempts < job.max_attempts) {
      await query(
        `UPDATE jobs SET status='pending',error=$2,worker_id=NULL,lease_expires_at=NULL
         WHERE id=$1 AND worker_id=$3`,
        [job.id, msg.slice(0, 500), WORKER_ID]
      );
    } else {
      log.error(`[pipeline] generation ${gen.id} failed after ${attempts} attempts (${kind}):`, msg);
      await failAndRefund(gen, userTextOf(kind), WORKER_ID, kind);
    }
  } finally {
    clearInterval(heartbeat);
  }
}

let ticking = false;
let timer = null;
let cleanupTimer = null;

// 并发生成：上游多为等待型 I/O，串行会让多人排队。默认 4 路，可用 PIPELINE_CONCURRENCY 调整。
const MAX_CONCURRENCY = Math.max(1, Math.min(16, Number(process.env.PIPELINE_CONCURRENCY) || 4));
const activeJobs = new Set();

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const free = MAX_CONCURRENCY - activeJobs.size;
    if (free > 0) {
      const jobs = (await query(
        `SELECT * FROM jobs WHERE status = 'pending' ORDER BY created_at LIMIT $1`,
        [free]
      )).rows;
      for (const job of jobs) {
        if (activeJobs.has(job.id)) continue;
        activeJobs.add(job.id);
        runJob(job)
          .catch((e) => log.error('[pipeline] job crashed:', e?.message))
          .finally(() => activeJobs.delete(job.id));
      }
    }

    /* 租约过期重新入队，但**排除已经提交到上游的任务**。
       这类任务重提等于让上游再扣一次费（ArtArt 一个 seedream5Pro 就是 20 猫币），
       而结果其实还躺在上游等我们去取。排除掉的由下面的 rescue 分支处理：只查，不重提。 */
    const expired = await query(
      `UPDATE jobs SET status='pending',worker_id=NULL,lease_expires_at=NULL,error=$2
       WHERE status='running'
         AND (lease_expires_at IS NULL OR lease_expires_at < $1)
         AND NOT EXISTS (
           SELECT 1 FROM generations g
           WHERE g.id = jobs.generation_id AND g.upstream_task_id IS NOT NULL
         )`,
      [nowIso(), '执行实例租约过期，已重新入队']
    );
    if (expired.rowCount) log.warn(`[pipeline] requeued ${expired.rowCount} expired jobs`);

    /* 已提交上游、但 worker 挂了的任务：不重提，直接回上游取结果。
       查得到 completed 就补图算成功；还在 processing 就等下一轮 tick 再看。 */
    const orphans = await query(
      `SELECT j.id AS job_id, g.id AS gen_id
       FROM jobs j JOIN generations g ON g.id = j.generation_id
       WHERE j.status='running'
         AND (j.lease_expires_at IS NULL OR j.lease_expires_at < $1)
         AND g.upstream_task_id IS NOT NULL
         AND g.status='processing'
       LIMIT 10`,
      [nowIso()],
    );
    for (const row of orphans.rows) {
      try {
        const g = (await query('SELECT * FROM generations WHERE id = $1', [row.gen_id])).rows[0];
        if (!g) continue;
        const rescued = await tryRescueFromUpstream(g);
        if (rescued) {
          await ensureThumb(g, rescued);
          await succeed(g, rescued, null, null);
          await query(`UPDATE jobs SET status='succeeded',finished_at=$2,lease_expires_at=NULL WHERE id=$1`, [row.job_id, nowIso()]);
          log.info(`[pipeline] orphan ${row.gen_id} rescued (job ${row.job_id})`);
        }
      } catch (e) {
        log.warn(`[pipeline] orphan rescue failed ${row.gen_id}:`, String(e?.message || e).slice(0, 140));
      }
    }
  } catch (e) {
    log.error('[pipeline] tick error:', e?.message);
  } finally {
    ticking = false;
  }
}

// ---------------------------------------------------------------- 到期清理
// 只删 media-cache 下由生成产出的文件；同一个文件仍被其它未过期作品引用时跳过物理删除，只标记本条。
const MEDIA_FILE = /^[a-zA-Z0-9._-]+$/;

function mediaPath(url) {
  if (!url) return null;
  const name = String(url).split('?')[0].split('/').pop();
  if (!name || !MEDIA_FILE.test(name) || name === '.' || name === '..') return null;
  return path.join(VAR_DIR, 'media-cache', name);
}

async function referencedElsewhere(url, generationId) {
  if (!url) return false;
  const row = (await query(
    `SELECT 1 FROM generations
      WHERE id <> $1 AND media_deleted_at IS NULL AND media_expires_at IS NOT NULL
        AND (result_url = $2 OR thumb_url = $2) LIMIT 1`,
    [generationId, url]
  )).rows[0];
  return Boolean(row);
}

async function unlinkQuiet(file) {
  if (!file) return;
  try {
    await unlinkFile(file);
  } catch (e) {
    if (e?.code !== 'ENOENT') throw e;
  }
}

/** 扫描到期作品并清理，返回 { scanned, deleted, marked, failed } */
export async function sweepExpiredMedia({ limit = 200 } = {}) {
  const rows = (await query(
    `SELECT id, result_url, thumb_url FROM generations
      WHERE media_expires_at IS NOT NULL AND media_expires_at < $1
        AND media_deleted_at IS NULL
      ORDER BY media_expires_at ASC LIMIT $2`,
    [nowIso(), Math.min(1000, Math.max(1, limit))]
  )).rows;

  let deleted = 0;
  let marked = 0;
  let failed = 0;
  for (const g of rows) {
    try {
      const sharedResult = await referencedElsewhere(g.result_url, g.id);
      const sharedThumb = await referencedElsewhere(g.thumb_url, g.id);
      if (!sharedResult) await unlinkQuiet(mediaPath(g.result_url));
      if (!sharedThumb) await unlinkQuiet(mediaPath(g.thumb_url));
      await query(`UPDATE generations SET media_deleted_at=$2 WHERE id=$1`, [g.id, nowIso()]);
      if (sharedResult || sharedThumb) marked += 1; else deleted += 1;
    } catch (e) {
      failed += 1;
      log.warn(`[cleanup] ${g.id} 清理失败: ${e?.message}`);
    }
  }
  if (rows.length) log.info(`[cleanup] scanned=${rows.length} deleted=${deleted} shared=${marked} failed=${failed}`);
  return { scanned: rows.length, deleted, marked, failed };
}

/** 清理过期的临时上传参考图（var/uploads 中超过保留天数且未在 uploads 表登记的文件） */
export async function sweepExpiredUploads({ limit = 200 } = {}) {
  const dir = path.join(VAR_DIR, 'uploads');
  let entries = [];
  try {
    entries = await fs.promises.readdir(dir);
  } catch {
    return { scanned: 0, deleted: 0 };
  }
  const cutoff = Date.now() - retentionDays() * 86400000;
  let scanned = 0;
  let deleted = 0;
  for (const name of entries) {
    if (scanned >= limit) break;
    if (!MEDIA_FILE.test(name)) continue;
    const full = path.join(dir, name);
    try {
      const st = await fs.promises.stat(full);
      if (!st.isFile() || st.mtimeMs >= cutoff) continue;
      scanned += 1;
      const url = `/uploads/${name}`;
      const kept = (await query('SELECT 1 FROM uploads WHERE url=$1 LIMIT 1', [url])).rows[0];
      if (kept) continue;
      await unlinkQuiet(full);
      deleted += 1;
    } catch { /* ignore */ }
  }
  if (deleted) log.info(`[cleanup] uploads scanned=${scanned} deleted=${deleted}`);
  return { scanned, deleted };
}

function startCleanup() {
  if (cleanupTimer) return;
  const every = Math.max(60_000, Number(process.env.MEDIA_CLEANUP_INTERVAL_MS) || 30 * 60_000);
  const run = async () => {
    await sweepExpiredMedia().catch((e) => log.warn(`[cleanup] ${e?.message}`));
    await sweepExpiredUploads().catch((e) => log.warn(`[cleanup] uploads ${e?.message}`));
  };
  cleanupTimer = setInterval(run, every);
  if (cleanupTimer.unref) cleanupTimer.unref();
  setTimeout(run, 30_000).unref?.();
}

// ---------------------------------------------------------------- 对外接口
export async function enqueue(generationId, { providerId = null } = {}) {
  const existing = (await query(
    `SELECT id FROM jobs WHERE generation_id = $1 AND status IN ('pending','running')`, [generationId]
  )).rows[0];
  if (existing) return existing.id;
  const id = cuid();
  await query(
    `INSERT INTO jobs(id, generation_id, provider_id, status, attempts) VALUES ($1,$2,$3,'pending',0)`,
    [id, generationId, providerId]
  );
  setTimeout(() => tick().catch(() => {}), 50);      // 尽快处理，不等下一个周期
  return id;
}

export function startPipeline(intervalMs = 1000) {
  if (timer) return { started: false };
  timer = setInterval(() => tick().catch(() => {}), intervalMs);
  if (timer.unref) timer.unref();
  startCleanup();
  /* 启动时的清理：把「上次进程没跑完」的 job 踢回队列。
     同样要排除已经提交到上游的 —— 那种任务上游可能已经出好图并扣了费，
     重提等于再花一次钱。它们交给 tick 里的 orphan rescue 分支回上游取结果。 */
  query(
    `UPDATE jobs SET status='pending',worker_id=NULL,lease_expires_at=NULL
     WHERE status='running'
       AND (lease_expires_at IS NULL OR lease_expires_at < $1)
       AND NOT EXISTS (
         SELECT 1 FROM generations g
         WHERE g.id = jobs.generation_id AND g.upstream_task_id IS NOT NULL
       )`,
    [nowIso()]
  )
    .then((r) => r.rowCount && log.info(`[pipeline] requeued ${r.rowCount} interrupted jobs`))
    .catch(() => {});
  tick().catch(() => {});
  return { started: true, intervalMs };
}

export function stopPipeline() {
  if (timer) { clearInterval(timer); timer = null; }
  if (cleanupTimer) { clearInterval(cleanupTimer); cleanupTimer = null; }
}

export async function pipelineStats() {
  const rows = (await query(`SELECT status, count(*) AS n FROM jobs GROUP BY status`)).rows;
  const byStatus = Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
  const last = (await query(
    `SELECT id, generation_id, status, attempts, error, finished_at FROM jobs ORDER BY created_at DESC LIMIT 5`
  )).rows;
  return { byStatus, recent: last };
}

/** 供测试/运维手工触发一次 */
export const runOnce = () => tick();
export { failAndRefund, succeed as __succeed };
