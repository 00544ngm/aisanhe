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

async function callWangpaiV1(provider, gen) {
  const key = process.env[provider.credential_ref] || '';
  const base = String(provider.base_url || 'https://wangpaiai.com/api/v1').replace(/\/$/, '');
  const origin = new URL(base).origin;
  // 上游返回的 resultUrl 可能是绝对地址（https://wangpaiai.com/media-cache/xxx），
  // 直接下载会被 Cloudflare 的 TLS 指纹拦掉；统一改写成 origin（本地代理）下的路径。
  const toLocal = (u) => {
    const s = String(u || '');
    if (!s) return s;
    if (/^https?:/i.test(s)) {
      try {
        const uu = new URL(s);
        if (/(^|\.)wangpaiai\.com$/i.test(uu.hostname)) return origin + uu.pathname + uu.search;
      } catch { /* 保持原样 */ }
      return s;
    }
    return origin + s;
  };
  const auth = { Authorization: `Bearer ${key}` };

  // 把 generations 行里的参数还原成线上 inputs（prompt 必填，其余按存在的补）
  const isImage = /image/i.test(String(gen.output_type || ''));
  const inputs = { prompt: String(gen.prompt || '') };
  if (gen.duration != null) inputs.duration = String(gen.duration);
  if (isImage) {
    /* 图片：wangpai 用 quality 这个键表示**分辨率**（1k/2k/4k），和视频的画质档不是一回事。
       我们的分辨率在 generations.resolution，大小写照上游声明（有的模型 1k 小写、有的 1K 大写）。 */
    const res = String(gen.resolution || '').trim();
    if (res) inputs.quality = res;
  } else if (gen.quality) {
    inputs.quality = String(gen.quality);
  }
  if (gen.ratio) inputs.aspect_ratio = String(gen.ratio);

  /* 参考图：库里的 image_url / image_url_2 / … ，值是 /uploads 路径或 dataURL。
     ⚠ 王牌只接受**公网 URL**：实测传 dataURL 会 422
         {"code":"IMAGE_REFERENCE_METADATA_UNREADABLE",
          "error":"无法读取参考图片尺寸，请重新上传或更换图片后重试。"}
       它要先下载图读尺寸，base64 内联它解析不了。
     所以这里只放行 http(s) 开头的；dataURL（本地文件内联的结果）只能跳过，
     否则整单直接 422，连纯文生都出不来。
     本地开发环境没有公网可访问的图床（aisanhe.com/media-cache 是 401），
     等配了 PUBLIC_BASE_URL 指向真正可达的地址后，refsOf 自然会给出 http URL。 */
  const refs = refsOf(gen).filter((u) => /^https?:\/\//i.test(String(u || '')));
  if (refs.length) {
    refs.slice(0, 16).forEach((url, i) => {
      inputs[i === 0 ? 'image_url' : `image_url_${i + 1}`] = url;
    });
  } else if (refsOf(gen).length) {
    log.warn(`[pipeline] wangpai 参考图全是 dataURL，上游读不出尺寸，本单按纯文生处理（gen=${gen.id}）`);
  }

  const sub = await upstreamFetch(`${base}/generations`, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/json', ...auth, 'idempotency-key': `replica-${gen.id}` },
    /* modelId 必须是上游的短 id（gpt-2 / banana-2 …），不是我们库里的 wp_xxx。
       老视频模型的 id 恰好和上游一致，所以历史上直接透传没问题；
       新接的图片模型对不上，必须查映射表。 */
    body: JSON.stringify({ modelId: OPENAI_MODEL_MAP[gen.model] || gen.model, outputType: gen.output_type, inputs }),
    signal: AbortSignal.timeout(60_000),
  });
  const subText = await sub.text();
  // 202 = 异步受理；200 = 同步返回；两者都算成功
  if (!sub.ok && sub.status !== 202) {
    /* 对外错误不能出现渠道名和上游原始报文（会暴露「我们是从哪家进货的」）。
       原文只进本地日志，落库和界面只用中性描述。 */
    log.error(`[pipeline] upstream ${provider.name} HTTP ${sub.status}:`, subText.slice(0, 500));
    throw new Error(`上游服务返回 HTTP ${sub.status}`);
  }
  let created = {};
  try { created = JSON.parse(subText); } catch { /* ignore */ }
  const gid = created?.generation?.id;
  if (!gid) throw new Error('上游服务未返回任务号');

  // 轮询（最长 10 分钟，每 5 秒一次）
  const isVideo = /video/i.test(String(gen.output_type || ''));
  for (let i = 0; i < 120; i += 1) {
    await sleep(5000);
    const r = await upstreamFetch(`${base}/generations/${gid}`, {
      headers: auth,
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) continue;
    const body = await r.json().catch(() => ({}));
    const g = body?.generation || {};
    if (g.status === 'done' && g.resultUrl) {
      const abs = toLocal(g.resultUrl);
      const resultUrl = await cacheRemote(abs, gen, isVideo ? 'video' : 'image', provider);
      let thumbUrl = null;
      if (g.thumbUrl) {
        const ta = toLocal(g.thumbUrl);
        thumbUrl = await cacheRemote(ta.replace(/(\.\w+)$/, '-thumb$1'), gen, 'thumb').catch(() => null);
      }
      return { resultUrl, thumbUrl, raw: g, upstreamId: gid };
    }
    if (g.status === 'failed') {
      throw new Error('上游任务失败');
    }
  }
  throw new Error('上游任务超时');
}

// ---------------------------------------------------------------- 火山方舟（Volcengine Ark）
// 图像：POST {base}/images/generations（同步返回 URL）
// 视频：POST {base}/contents/generations/tasks → 轮询 GET .../tasks/{id}（异步）
// 火山返回的是**有时效的 URL**，必须下载落盘到 media-cache 再入库，否则几天后全 404。
const ARK_BASE = 'https://ark.cn-beijing.volces.com/api/v3';
/* 火山实际提供的图像模型只有 Seedream 这一条产品线（实测 /api/v3/models 共 7 个：
   5-5 / 5-0-pro / 5-0 / 5-0-flash / 4-5 / 4-0-250828 / 4-0-20260415）。
   **没有** GPT Image、没有 Nano Banana —— 目录里那些名字是从王牌渠道抄过来的，
   王牌被封后这些模型全落到火山，于是不管用户选哪个，出图都是同一个 Seedream。

   原先 T2I 和 I2I 还都硬编码成 `5-0-flash`（最弱的一档），
   实测后果：白底图场景「保持商品主体不变、只换背景」它根本不遵守，
   直接按提示词凭空编了一个商品（电钻）出来 —— 参考图等于白传。

   现在按「模型等级 + 是否带参考图」挑真正合适的变体：
     · 带参考图 → 5-5（当前最强，对“保持主体”的遵循明显好于 flash）
     · pro / max / ultra → 5-5
     · lite / fast / mini → 5-0-flash
     · 其余 → 5-0（标准档）
   只使用 /api/v3/models 里明确声明 `images/generations: true` 的模型，
   避免挑到未开通的变体后 404。 */
const ARK_IMG = {
  best: 'doubao-seedream-5-5-261028',      // images/generations ✓
  std: 'doubao-seedream-5-0-pro-260628',   // 5-0-260128 端点已关闭，改用 5-0-pro ✓
  lite: 'doubao-seedream-5-0-flash-260915',// images/generations ✓
};
// 兼容旧引用
const ARK_IMG_T2I = ARK_IMG.std;
const ARK_IMG_I2I = ARK_IMG.best;
// 视频沿用 Seedance 1.0 Pro
const ARK_VID_T2V = 'doubao-seedance-1-0-pro-250528';
const ARK_VID_I2V = 'doubao-seedance-1-0-pro-250528';   // Pro 同一模型用 content 里的 image_url 区分 t2v/i2v
// 火山 Seedream 5.x 要求面积 >= 921,600 像素（768x1024=786432 与 1280x548=701440 会直接 400）
const ARK_SIZE = {
  '16:9': '1280x720', '9:16': '720x1280', '1:1': '1024x1024',
  '4:3': '1280x960', '3:4': '960x1280', '21:9': '1512x648',
  '2:3': '832x1248', '3:2': '1248x832',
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

/** 依据输出类型与是否有参考图选火山模型 */
function arkPlan(gen) {
  const isVideo = /video/i.test(String(gen.output_type || ''));
  const refs = refsOf(gen);
  if (isVideo) {
    return { isVideo, model: refs.length ? ARK_VID_I2V : ARK_VID_T2V, refs };
  }
  /* 图像档位选择（见 ARK_IMG 注释）：
     带参考图一律用最强的 best —— flash 对“保持商品主体不变、只换背景”几乎不遵守。 */
  const key = String(gen.model || '').toLowerCase();
  let model;
  if (refs.length) model = ARK_IMG.best;
  else if (/pro|max|ultra|hd|5-5/.test(key)) model = ARK_IMG.best;
  else if (/lite|fast|mini|flash/.test(key)) model = ARK_IMG.lite;
  else model = ARK_IMG.std;
  return { isVideo, model, refs };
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

async function callVolcengine(provider, gen) {
  const key = process.env[provider.credential_ref] || '';
  const base = String(provider.base_url || ARK_BASE).replace(/\/$/, '');
  const { isVideo, model, refs } = arkPlan(gen);

  if (!isVideo) {
    const res = await upstreamFetch(`${base}/images/generations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        prompt: String(gen.prompt || ''),
        size: ARK_SIZE[String(gen.ratio || '')] || '1024x1024',
        response_format: 'url',
        /* 参考图：从只传第一张改成传数组。
           实测 confirm 过两件事：
             · Ark 的 `image` 字段接受数组（多图参考），传 2 张 base64 返回 200；
             · refsOf 对本地文件会经 inlineRefIfLocal 内联成 base64 dataURL，
               所以不依赖公网可达（早前「Ark 下载 aisanhe.com 超时」只发生在手填 URL 的场景）。
           原来只取 refs[0]，导致电商「商品主图 + 辅助图 + 模仿图」这类多参考需求
           传上去只有第一张，模型看不到其它角度 —— 模仿/合成效果自然差。
           上限 10 张（Seedream 组图模式的上限）。 */
        ...(refs.length ? { image: refs.length === 1 ? refs[0] : refs.slice(0, 10) } : {}),
      }),
      signal: AbortSignal.timeout(180_000),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Ark 图像 HTTP ${res.status} ${txt.slice(0, 200)}`);
    }
    const data = await res.json().catch(() => ({}));
    const url = data?.data?.[0]?.url;
    if (!url) throw new Error('Ark 图像未返回 URL');
    return { resultUrl: await cacheRemote(url, gen, 'image', provider), thumbUrl: null, raw: data, arkModel: model };
  }

  // 视频：提交异步任务
  const content = [{ type: 'text', text: String(gen.prompt || '') }];
  if (refs.length) content.push({ type: 'image_url', image_url: { url: refs[0] } });
  const cre = await upstreamFetch(`${base}/contents/generations/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, content, ...(gen.duration ? { duration: Number(gen.duration) } : {}) }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!cre.ok) {
    const txt = await cre.text().catch(() => '');
    throw new Error(`Ark 视频提交 HTTP ${cre.status} ${txt.slice(0, 200)}`);
  }
  const task = await cre.json().catch(() => ({}));
  const taskId = task?.id;
  if (!taskId) throw new Error('Ark 视频未返回任务 ID');

  for (let i = 0; i < 120; i += 1) {           // 最长等 10 分钟
    await sleep(5000);
    const r = await upstreamFetch(`${base}/contents/generations/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) continue;
    const t = await r.json().catch(() => ({}));
    const status = String(t?.status || '');
    if (status === 'succeeded') {
      const url = t?.content?.video_url || t?.content?.url;
      if (!url) throw new Error('Ark 视频成功但无 URL');
      return { resultUrl: await cacheRemote(url, gen, 'video', provider), thumbUrl: null, raw: t, arkModel: model };
    }
    if (status === 'failed') throw new Error(`Ark 视频失败：${t?.error?.message || status}`);
  }
  throw new Error('Ark 视频任务超时（10 分钟）');
}

const OPENAI_MODEL_MAP = {
  'image-2': 'gpt-image-2',
  'image-3': 'gpt-image-2',
  'image-4': 'gpt-image-2',
  'image-8': 'gpt-image-2',
  wp_06f6c8c2171a: 'gpt-image-2',
  wp_071802523a79: 'gpt-image-2.5-flare',
  wp_11a9e2a7c7fd: 'gpt-image-2.5-sunburst',
  /* 路线七 ArtArt / CatsAPI：他们的模型 id 是驼峰别名 */
  wp_cats_gptImage25: 'gptImage25',
  wp_cats_gptImage2: 'gptImage2',
  wp_cats_nanoBananaPro: 'nanoBananaPro',
  wp_cats_seedream5Pro: 'seedream5Pro',
  wp_cats_flux2Pro: 'flux2Pro',
  /* ArtArt 视频 9 个（cost-preview 实测默认时长报价） */
    cats_seedance20: 'seedance20',
    cats_seedance20mini: 'seedance20Mini',
    cats_minimaxh3: 'minimaxH3',
    cats_grokimaginevideo: 'grokImagineVideo',
    cats_grokimaginevideo15: 'grokImagineVideo15',
    cats_klingaiv3: 'klingAiV3',
    cats_klingaiv26: 'klingAiV26',
    cats_wan25: 'wan25',
    cats_wan27: 'wan27',
  /* 路线四 wangpai 的图片模型：上游 modelId 就是文档里的短 id */
  wp_wpai_gpt2: 'gpt-2',
  wp_wpai_gpt25: 'gpt-2-5',
  wp_wpai_gpt26: 'gpt-2-6',
  wp_wpai_banana2: 'banana-2',
  wp_wpai_bananaPro: 'banana-pro',
  /* 路线六 灵境：31 个视频模型，id 是 lj_xxx，上游是原 model_name */
    lj_gz_sd2_0_fast_933_480p: '官转GZ-SD2.0-Fast-933-480p',
    lj_jl_minimax_video_h3_768p: 'JL-minimax-video-h3-768p',
    lj_seedance_2_5_flash_720p_c5: 'seedance-2.5-flash-720p-c5',
    lj_seedance_2_5_flash_480p_c5: 'seedance-2.5-flash-480p-c5',
    lj_sd_2_0_mini720p: 'SD-2.0-mini720p',
    lj_gw_seedance_2_0_fast_480p: '官网GW-seedance-2.0-fast-480p',
    lj_gz_sd2_0_fast_933_720p: '官转GZ-SD2.0-Fast-933-720p',
    lj_gz_seedance2_5_720p: '官转GZ-Seedance2.5-720P',
    lj_gw_seedance_2_5_480p: '官网GW-seedance-2.5-480p',
    lj_sd_2_5_480p: '【满血】SD-2.5-480p',
    lj_hw_sd2_5_480p: 'HW-SD2.5-480P',
    lj_seedance_2_5_slow: 'seedance-2.5-slow',
    lj_gz_sd2_0_mini_720p: '官转GZ-SD2.0-Mini-720p',
    lj_gw_seedance_2_0_480p: '官网GW-seedance-2.0-480p',
    lj_gw_seedance_2_5_720p: '官网GW-seedance-2.5-720p',
    lj_db_sd_2_0_fast: 'DB-SD-2.0-Fast',
    lj_hw_sd2_5_720p: 'HW-SD2.5-720P',
    lj_gw_seedance_2_0_720p: '官网GW-seedance-2.0-720p',
    lj_seedance_2_0_fast: 'seedance-2.0-fast竖屏',
    lj_gz_sd2_0_mini_480p: '官转GZ-SD2.0-Mini-480p',
    lj_gz_sd2_0_933_480p: '官转GZ-SD2.0-933-480p',
    lj_gz_sd2_5_flash_720p: '官转GZ-SD2.5-Flash-720p',
    lj_gz_sd2_5_flash_480p: '官转GZ-SD2.5-Flash-480p',
    lj_gz_seedance2_5_480p: '官转GZ-Seedance2.5-480P',
    lj_jl_minimax_video_h3_2k: 'JL-minimax-video-h3-2k',
    lj_wan_3_0_pro: 'wan-3.0-pro',
    lj_sd_2_0_916_mini_l: 'SD-2.0-916-Mini-L',
    lj_seedance_2_5_flash: 'seedance-2.5-flash',
    lj_gw_seedance_2_0_fast_720p: '官网GW-seedance-2.0-fast-720p',
    /* 路线八 Dragon 视频（特价系列 13 个） */
    dragon_seedance_1_0_fast: 'seedance-1.0-fast-特价',
    dragon_seedance_1_5_pro: 'seedance-1.5-pro-特价',
    dragon_seedance_2_0_fast_per_call_wide: 'seedance-2.0-fast-per-call-wide-特价',
    dragon_seedance_2_0_fast_per_call: 'seedance-2.0-fast-per-call-特价',
    dragon_seedance_2_0_fast: 'seedance-2.0-fast-特价',
    dragon_seedance_2_0_mini: 'seedance-2.0-mini-特价',
    dragon_seedance_2_0_per_call_max: 'seedance-2.0-per-call-max-特价',
    dragon_seedance_2_0_per_call: 'seedance-2.0-per-call-特价',
    dragon_seedance_2_0: 'seedance-2.0-特价',
    dragon_seedance_2_5_draft: 'seedance-2.5-draft-特价',
    dragon_seedance_2_5_per_call_full: 'seedance-2.5-per-call-full-特价',
    dragon_seedance_2_5_per_call: 'seedance-2.5-per-call-特价',
    dragon_seedance_2_5: 'seedance-2.5-特价',
    lj_seedance_2_0_mini: 'seedance-2.0-mini竖屏',
    lj_gz_sd2_0_933_720p: '官转GZ-SD2.0-933-720p',
    /* 路线九 ToAPIs (toapis.cn)：异步生图 + 公网 URL 多图参考 */
    toapis_seedream_55: 'doubao-seedream-5-5',
    toapis_gpt_26_sunburst: 'gpt-image-2.6-sunburst',
    toapis_gpt_25_sunburst: 'gpt-image-2.5-sunburst',
    toapis_nano_banana_21: 'gemini-nano-banana-2.1',
    toapis_qwen_30_pro: 'qwen-image-3.0-pro',
    toapis_flux_kontext_pro: 'flux-kontext-pro',
};

/** 真调用上游（两种契约风格；密钥只从环境变量读，绝不落库） */
// ---------------------------------------------------------------- 灵境（OpenAI 兼容 + 独立视频接口）
// 图片走 /v1/images/generations（与 openai 风格一致），
// 视频走 /v1/videos：POST 创建 → GET /videos/{id} 轮询 → completed 后取 metadata.url 下载。
// 注意：灵境拉参考图只认公网直链（422 会提示"换公网直链"），base64 与 127.0.0.1 都不行，
// 所以本地开发时不带参考图，纯文生视频可用；线上有公网域名时自动带上。
async function callLingjingVideo(provider, gen) {
  const key = process.env[provider.credential_ref] || '';
  const base = String(provider.base_url || '').replace(/\/$/, '');
  const refs = refsOf(gen).filter((u) => /^https?:\/\//i.test(u) && !/127\.0\.0\.1|localhost|0\.0\.0\.0/i.test(u));

  const body = {
    /* model 必须是上游的 model_name（官转GZ-Seedance2.5-720P / seedance-2.0-720p-c2 …），
       不是我们库里的 id。老模型恰好同名所以没暴过问题，新接的必须查映射表。 */
    model: OPENAI_MODEL_MAP[gen.model] || gen.model,
    prompt: String(gen.prompt || ''),
    seconds: Math.max(4, Math.min(30, Number(gen.duration) || 5)),
  };
  /* Dragon（路线八）的 resolution / aspect_ratio 合法值列表拿不到：
     /v1/models 不给参数详情、站点 /docs 是 404。传错值直接 400 unsupported。
     所以这一路只发已确认的 seconds，让上游用默认分辨率/比例。
     灵境有完整文档，照常传。 */
  const isDragon = String(provider.id || '') === 'provider-dragon-video';
  if (!isDragon) {
    body.aspect_ratio = String(gen.ratio || '16:9');
  }
  /* resolution 决定单价档位，**必须显式传**。
     文档 9.1 明确：不传或无法识别时按高档计费（避免歧义），
     也就是同样一条 480p 需求会被收成 720p 的钱。 */
  const res = String(gen.resolution || '').trim();
  if (res) body.resolution = res;
  if (refs.length) body.images = refs.slice(0, 3);

  const sub = await upstreamFetch(`${base}/videos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  if (!sub.ok) {
    const txt = await sub.text().catch(() => '');
    log.error(`[pipeline] upstream ${provider.name} HTTP ${sub.status}:`, txt.slice(0, 500));
    throw new Error(`上游服务返回 HTTP ${sub.status}`);
  }
  const task = await sub.json().catch(() => ({}));
  const taskId = task?.id;
  if (!taskId) throw new Error('上游服务未返回任务号');

  for (let i = 0; i < 160; i += 1) {            // 最长等 13 分钟
    await sleep(5000);
    const r = await upstreamFetch(`${base}/videos/${taskId}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) continue;
    const t = await r.json().catch(() => ({}));
    const status = String(t?.status || '');
    if (status === 'completed') {
      const url = t?.metadata?.url || t?.video_url || t?.url || t?.data?.[0]?.url;
      if (!url) throw new Error('上游任务完成但无 URL');
      return { resultUrl: await cacheRemote(String(url), gen, 'video', provider), thumbUrl: null, raw: t };
    }
    if (status === 'failed') {
      // 把上游给的原因带出来（如「当前没有可用账号，请稍后重试」），否则只剩一句"任务失败"没法排查
      const detail = String(t?.error?.message || t?.message || '').slice(0, 160);
      log.error(`[pipeline] lingjing task failed:`, JSON.stringify(t).slice(0, 600));
      throw new Error(detail ? `上游任务失败：${detail}` : '上游任务失败');
    }
  }
  throw new Error('上游任务超时');
}


/**
 * ArtArt / CatsAPI 适配器。
 *
 * 它和别家不一样：**异步任务制**
 *   POST {base}/api/tasks        → { id, status:'pending', cost }
 *   GET  {base}/api/tasks/{id}   → { status:'completed', result_images:[url] }
 * 所以这里提交完要在同一个请求里轮询，拿不到就一直等到超时。
 *
 * params 的口径：
 *   aspect_ratio  我们的 1:1 / 16:9 直接透传（他们也用这套写法）
 *   resolution    1k / 2k / 4k，来自模型 inputs 的 resolution（小写）
 *   quality       我们的 hd/standard/fast 映射成他们的 high/medium/low
 *
 * 失败一律 throw，交给上层 failAndRefund 全额退款 —— 他们已经承诺失败不收费，
 * 我们这边也必须退给客户，不能出现"上游退了、客户没退"。
 */

/**
 * CatsAPI 的 params **按模型分化**（直连实测确认，2026-11-18）：
 *
 *   gptImage2 / gptImage25 / nanoBananaPro 这一族吃：
 *     size        比例字符串 '1:1'（不是像素；传 '2048x2048' 被视为非法值 → 占位图）
 *     resolution  '1k' / '2k'（实测：1k → 1254×1254，2k → 2560×2340，都是真图）
 *
 *   flux2Pro 这一族**不吃** size/resolution，它认 aspectRatio：
 *     回显参数里能看到 {"size":"1:1","resolution":"1k","aspectRatio":"square"}
 *     只传 size/resolution 时 aspectRatio 缺失 → 上游按默认 square 出 512×512 占位图。
 *     这就是「FLUX.2 Pro 老是返回 512×512、被占位图校验拦住」的真正原因，
 *     跟 ArtCat 服务端无关 —— 是我们没给它认识的字段。
 *
 * quality / variant / background 一律不传（传 quality:'high' 也会触发占位图）。
 */
function catsParams(gen, isVideo = false, provider = null) {
  if (isVideo) {
    /* 视频：官方节点的参数是 resolution + duration + aspect_ratio。
       Gemini Omni Flash 没有 resolution，少传一个上游会用默认值，不影响。 */
    const p = {};
    const res = String(gen.resolution || '').trim();
    if (res) p.resolution = res;
    const dur = String(gen.duration || '').trim();
    if (dur) p.duration = dur;
    p.aspect_ratio = String(gen.ratio || '16:9');
    return p;
  }

  const ratio = String(gen.ratio || '1:1');
  const wanted = String(gen.resolution || '').toLowerCase();

  /* 比例字段按模型分化（2026-11-24 直连实测，别再凭感觉改）：
   *
   *   nanoBananaPro 只认 aspectRatio（驼峰），值直接用 '3:4' 这种比例串
   *       { aspectRatio:'3:4' }            → 896×1200   ✅
   *       { size:'3:4' } / { aspect_ratio } → 1024×1024  ❌ 被忽略
   *
   *   gptImage25 / gptImage2 只认 size
   *       { size:'3:4' }       → 1086×1448  ✅
   *       { aspectRatio:'3:4' } → 1254×1254  ❌ 被忽略
   *
   *   flux 系列认 aspectRatio，但值是 square / portrait / landscape
   *
   * 判断用「模型 id + 上游模型名」两个来源，避免只改了一处就漏掉。 */
  const upstream = String(OPENAI_MODEL_MAP[gen.model] || gen.model || '').toLowerCase();
  const key = `${String(gen.model || '').toLowerCase()} ${upstream}`;
  if (/flux/.test(key)) {
    const ASPECT = {
      '1:1': 'square',
      '3:4': 'portrait', '9:16': 'portrait', '2:3': 'portrait',
      '4:3': 'landscape', '16:9': 'landscape', '3:2': 'landscape',
    };
    return { aspectRatio: ASPECT[ratio] || 'square' };
  }

  /* Nano Banana 一族：必须用 aspectRatio，且值就是比例串本身 */
  if (/nanobanana/.test(key)) {
    const VERIFIED_NB = new Set(['1k', '2k']);
    const nbRes = VERIFIED_NB.has(wanted) ? wanted : '1k';
    return { aspectRatio: ratio, resolution: nbRes };
  }

  /* 其余图片模型（gptImage2 / gptImage25 / seedream5Pro …）：size 传比例字符串 */
  const VERIFIED = new Set(['1k', '2k']);
  const resolution = VERIFIED.has(wanted) ? wanted : '1k';
  return { size: ratio, resolution };
}
/**
 * 把一张参考图转成 ArtArt 要的 { base64, name }。
 *
 * 上游明确拒绝 URL 形态（422 原文见调用处的注释），必须自己编码。
 * 优先吃 dataURL（refsOf 已经把本机文件内联过了），
 * 剩下的公网 URL 现下载现编码。
 */
async function catsImagePayload(ref, index, provider) {
  const raw = String(ref || '').trim();
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(raw);
  if (m) {
    const subtype = m[1].toLowerCase().split('/')[1].replace('jpeg', 'jpg');
    return { base64: m[2].replace(/\s+/g, ''), name: `ref${index + 1}.${subtype}` };
  }
  // 公网 URL：下载后编码
  const res = await fetchMediaWithRetry(raw, provider, 'image', 2);
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = String(res.headers.get('content-type') || 'image/png').toLowerCase();
  const ext = ct.includes('jpeg') ? 'jpg' : ct.includes('webp') ? 'webp' : ct.includes('gif') ? 'gif' : 'png';
  return { base64: buf.toString('base64'), name: `ref${index + 1}.${ext}` };
}

async function callCatsApi(provider, gen) {
  const key = provider.credential_ref ? process.env[provider.credential_ref] : '';
  if (!key) throw new Error(`未配置 ${provider.credential_ref}`);
  const base = String(provider.base_url || 'https://artart.icu').replace(/\/$/, '');
  const isVideo = /video/i.test(String(gen.output_type || ''));
  const upstreamModel = OPENAI_MODEL_MAP[gen.model] || gen.model;

  const params = catsParams(gen, isVideo, provider);
  const refs = refsOf(gen);

  /* 不能用 BROWSER_HEADERS：它带着 origin/referer = wangpaiai.com。
     拿 wangpai 的身份去调 artart.icu，上游会判定请求异常，秒回一张
     768x768 占位图（2 秒"完成"、17KB），肉眼很像成功。
     实测：同样的 body，干净 headers 出 1254x1254 真图，带 wangpai referer 出占位图。 */
  const auth = {
    'user-agent': BROWSER_HEADERS['user-agent'],
    'accept': 'application/json',
    'accept-language': BROWSER_HEADERS['accept-language'],
    'content-type': 'application/json',
    authorization: `Bearer ${key}`,
  };
  const sub = await upstreamFetch(`${base}/api/tasks`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      model: upstreamModel,
      prompt: String(gen.prompt || ''),
      task_type: isVideo ? 'video' : 'image',
      params,
      num_images: 1,
      /* 参考图格式：上游要 [{ base64, name }]，不是 [{ url }]。
         传 url 会直接 422：
           "图片必须包含非空 base64 字段。正确格式: {"base64": "...", "name": "filename.png"}。
            如需以 URL 作为参考图，请客户端先下载并自行 base64 编码后再提交"
         所以这里自己把 dataURL 拆开，或者把公网 URL 下载下来再编码。 */
      ...(refs.length ? { images: await Promise.all(refs.slice(0, 4).map((r, i) => catsImagePayload(r, i, provider))) } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!sub.ok) {
    const text = await sub.text().catch(() => '');
    throw new Error(`上游 HTTP ${sub.status} ${text.slice(0, 200)}`);
  }
  const created = await sub.json().catch(() => ({}));
  const taskId = created?.id || created?.task_id;
  if (!taskId) throw new Error('上游没有返回任务号');

  /* 立刻把上游任务号落库。
     这是「稳健性」的地基：只要任务号在，就算这个 worker 后来崩了、
     下载失败了、超时了，事后都能用任务号回上游查真实状态和结果图，
     而不是只能给用户退款了事（ArtArt 那边任务列表里图一直都在，
     我们却因为没记 task_id 而永远拿不回来）。 */
  try {
    await query(
      `UPDATE generations SET upstream_provider=$2, upstream_task_id=$3, upstream_status='submitted', updated_at=now() WHERE id=$1`,
      [gen.id, provider.id, String(taskId)],
    );
  } catch (e) {
    log.warn('[pipeline] 记录上游任务号失败（不中断生成）', { genId: gen.id, err: String(e?.message).slice(0, 120) });
  }

  /* 轮询：他们图片一般 20~40 秒，视频更久。给 10 分钟上限。 */
  const deadline = Date.now() + 10 * 60 * 1000;
  let last = null;
  while (Date.now() < deadline) {
    await sleep(4000);
    const r = await upstreamFetch(`${base}/api/tasks/${encodeURIComponent(taskId)}`, {
      headers: { 'user-agent': BROWSER_HEADERS['user-agent'], accept: 'application/json', authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) continue;
    const d = await r.json().catch(() => ({}));
    last = d;
    if (d.status === 'completed' || d.status === 'succeeded' || d.status === 'success') {
      const url = (d.result_images || [])[0] || d.result_video || d.result_url;
      if (!url) throw new Error('上游完成但没有结果地址');
      const cached = await cacheRemote(new URL(url, base).toString(), gen, isVideo ? 'video' : 'image', provider);
      return { resultUrl: cached, thumbUrl: null, raw: d };
    }
    if (d.status === 'failed' || d.status === 'error') {
      throw new Error(`上游任务失败：${String(d.error_message || d.failure || '未知').slice(0, 200)}`);
    }
  }
  throw new Error(`上游任务超时（task ${taskId}，最后状态 ${last?.status || 'unknown'}）`);
}
/**
 * ToAPIs (toapis.cn/v1) 适配器：
 *   提交  POST {base}/images/generations   body: { model, prompt, size: '3:4', n: 1, image_urls?: [https://...] }
 *   轮询  GET  {base}/images/generations/{id}  -> status: 'completed', result.data[0].url, billing.cost_usd
 *   注意：image_urls 只接受公网直链，不支持 base64。
 */
async function callToapis(provider, gen) {
  const key = provider.credential_ref ? process.env[provider.credential_ref] : '';
  if (!key) throw new Error(`未配置 ${provider.credential_ref}`);
  const base = String(provider.base_url || 'https://toapis.cn/v1').replace(/\/$/, '');
  const upstreamModel = OPENAI_MODEL_MAP[gen.model] || gen.model;

  // 提取公网可达参考图 URL（跳过 dataURL，因为 ToAPIs 不接受 base64）
  let rawRefs = [];
  try {
    rawRefs = Array.isArray(gen.reference_urls)
      ? gen.reference_urls
      : typeof gen.reference_urls === 'string'
        ? JSON.parse(gen.reference_urls || '[]')
        : [];
  } catch { rawRefs = []; }
  const publicUrls = (Array.isArray(rawRefs) ? rawRefs : [])
    .filter(Boolean)
    .map((u) => publicRef(u))
    .filter((u) => /^https?:\/\//i.test(u) && !/127\.0\.0\.1|localhost/i.test(u))
    .slice(0, 6);

  const ratio = String(gen.ratio || '1:1');
  const size = /^grok-image/i.test(upstreamModel) ? '1k' : ratio;
  const payload = {
    model: upstreamModel,
    prompt: String(gen.prompt || ''),
    size,
    n: 1,
    ...(publicUrls.length ? { image_urls: publicUrls } : {}),
  };

  const sub = await upstreamFetch(`${base}/images/generations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60_000),
  });
  const subText = await sub.text();
  if (!sub.ok) throw new Error(`ToAPIs HTTP ${sub.status} ${subText.slice(0, 200)}`);
  const created = JSON.parse(subText || '{}');
  const taskId = created?.id;
  if (!taskId) throw new Error('ToAPIs 未返回任务号');

  try {
    await query(
      `UPDATE generations SET upstream_provider=$2, upstream_task_id=$3, upstream_status='submitted', updated_at=now() WHERE id=$1`,
      [gen.id, provider.id, String(taskId)],
    );
  } catch { /* ignore */ }

  const deadline = Date.now() + 5 * 60 * 1000;
  let last = null;
  while (Date.now() < deadline) {
    await sleep(3000);
    const r = await upstreamFetch(`${base}/images/generations/${encodeURIComponent(taskId)}`, {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) continue;
    const d = await r.json().catch(() => ({}));
    last = d;
    if (d.status === 'completed' || d.status === 'succeeded') {
      const url = d?.result?.data?.[0]?.url || d?.data?.[0]?.url;
      if (!url) throw new Error('ToAPIs 完成但无结果地址');
      const costUsd = Number(d?.billing?.cost_usd);
      if (Number.isFinite(costUsd) && costUsd > 0) {
        await query(`UPDATE generations SET upstream_cost=$2, upstream_status='completed' WHERE id=$1`, [gen.id, costUsd]).catch(() => {});
      }
      const cached = await cacheRemote(String(url), gen, 'image', provider);
      return { resultUrl: cached, thumbUrl: null, raw: d };
    }
    if (d.status === 'failed' || d.status === 'error') {
      throw new Error(`ToAPIs 任务失败：${String(d?.error?.message || d?.message || '未知').slice(0, 200)}`);
    }
  }
  throw new Error(`ToAPIs 任务超时（task ${taskId}，最后状态 ${last?.status || 'unknown'}）`);
}

async function callProvider(provider, gen) {
  const style0 = String(provider.style || 'wangpai');
  if (style0 === 'wangpai-v1') return callWangpaiV1(provider, gen);
  if (style0 === 'volcengine') return callVolcengine(provider, gen);
  if (style0 === 'catsapi') return callCatsApi(provider, gen);
  if (style0 === 'toapis') return callToapis(provider, gen);
  // 灵境的视频是独立接口（/v1/videos），图片仍走下面的 openai 兼容分支
  if (style0 === 'lingjing' && /video/i.test(String(gen.output_type || ''))) return callLingjingVideo(provider, gen);
  const key = provider.credential_ref ? process.env[provider.credential_ref] : null;
  const style = String(provider.style || 'wangpai');
  /* 灵境的图片接口与 OpenAI 兼容（/v1/images/generations），视频才走独立的 /v1/videos。
     所以这里不能只认 style==='openai' —— 否则 lingjing 会打到 /v1/generations，直接 404。 */
  const openaiCompatible = style === 'openai' || style === 'lingjing';
  const url = openaiCompatible
    ? `${provider.base_url.replace(/\/$/, '')}/images/generations`
    : `${provider.base_url.replace(/\/$/, '')}/generations`;
  const refs = refsOf(gen);

  /* 这一支只打 /images/generations —— 按 OpenAI 规范它**不接受图片输入**
     （图生图是 /images/edits，要 multipart 上传文件）。
     之前这里往 body 里塞一个 `image` 字段，实际被上游直接忽略，
     结果用户带着参考图提交、拿回来一张毫不相干的纯文生图，还以为图生效了。
     实测：image-3 的 prompt 明写「保持参考图中的产品主体完全不变」，
     火山失败回落到 Dragon 后，输出是一张圣诞商品图，跟参考的 logo 毫无关系。

     所以带参考图时**直接跳过**这一支，让 pickProviders 去试下一个渠道
     （支持图生图的是 volcengine / catsapi / wangpai-v1）。
     宁可整单失败退款，也不能给用户一张假装用了图的结果。 */
  if (openaiCompatible && refs.length) {
    throw new Error(`${provider.name || provider.id} 不支持参考图（/images/generations 无图输入），跳过`);
  }

  const body = style === 'lingjing'
    ? {
      model: OPENAI_MODEL_MAP[gen.model] || gen.model,
      prompt: gen.prompt,
      n: 1,
      aspect_ratio: String(gen.ratio || '1:1'),
      resolution: String(gen.resolution || '1K').toUpperCase(),
      response_format: 'url',
    }
    : openaiCompatible
      ? {
        model: OPENAI_MODEL_MAP[gen.model] || gen.model,
        prompt: gen.prompt,
        n: 1,
        size: ARK_SIZE[String(gen.ratio || '')] || '1024x1024',
        response_format: 'url',
      }
      : {
        model: gen.model, prompt: gen.prompt, outputType: gen.output_type,
        ratio: gen.ratio, quality: gen.quality, duration: gen.duration,
      };

  const res = await upstreamFetch(url, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`上游 HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  const data = await res.json().catch(() => ({}));
  const resultUrl = data.resultUrl || data.url || data.output?.[0] || data.data?.[0]?.url;
  const outputType = /video/i.test(String(gen.output_type || '')) ? 'video' : 'image';
  let cachedResult = null;
  if (resultUrl) {
    cachedResult = await cacheRemote(new URL(resultUrl, provider.base_url).toString(), gen, outputType, provider);
  } else if (data.data?.[0]?.b64_json) {
    const buffer = Buffer.from(data.data[0].b64_json, 'base64');
    if (!buffer.length || buffer.length > 50 * 1024 * 1024) throw new Error('上游 base64 产物大小不合法');
    cachedResult = writeMedia({ varDir: VAR_DIR, generationId: gen.id, kind: outputType, buffer, ext: outputType === 'video' ? 'mp4' : 'png' }).url;
  }
  if (!cachedResult) throw new Error('上游未返回结果');
  const thumb = data.thumbUrl || data.thumbnail || data.data?.[0]?.thumb_url;
  return {
    resultUrl: cachedResult,
    thumbUrl: thumb ? await cacheRemote(new URL(thumb, provider.base_url).toString(), gen, 'thumb', provider).catch(() => null) : null,
    bucketKey: data.bucketKey || data.bucket_key || null,
    raw: data,
  };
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
