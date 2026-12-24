import express from 'express';
import { applyNegativeConstraint } from '../lib/negative.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { completeChat, resolveChatProviders } from '../lib/chat-upstream.js';
import { modelCatalog } from '../lib/model-price.js';
import { signMediaUrl } from '../lib/media-access.js';
import { filterAliveGenerations, localMediaExists } from '../lib/media-filter.js';
import { fetchPublic } from '../v1-media.js';

/* 和其它模块对齐，但注意本文件在 **routes/ 子目录**里：
 *   import.meta.dirname = apps/api/src/routes
 *   所以要到 apps/var 必须跳三层（routes → src → api → apps），
 *   而 src/ 根目录下的文件（server.js / extra.js / pipeline.js）只需两层。
 *
 * 之前这里写的是 `'..','..','var'` —— 少跳一层，算出 apps/api/var。
 * 后果：电商上传的参考图写到 apps/api/var/uploads，
 * 而 static 与 pipeline 都去 apps/var/uploads 找 —— 文件永远找不到，
 * 火山那边拿到签名 URL 也是 404，于是报
 * 「InvalidParameter: The parameter image ... Error while downloading」，
 * 用户看到的就是「参考素材或参数不符合要求」。
 */
const VAR_DIR = path.join(import.meta.dirname, '..', '..', '..', 'var');

/**
 * 前端上传的参考图是 dataURL；上游只认公网 URL，
 * 这里落盘成 /uploads 下的文件，再由 pipeline 的 publicRef() 签名成绝对地址。
 */
function persistDataUrl(dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || ''));
  if (!m) return '';
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buf.length || buf.length > 12 * 1024 * 1024) return '';
  const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
  const dir = path.join(VAR_DIR, 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${crypto.randomBytes(8).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(dir, name), buf);
  return `/uploads/${name}`;
}

/** 局部修改的成品图：直接落到 media-cache，作为这条生成记录的最终产物 */
function persistEditDataUrl(dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || ''));
  if (!m) return '';
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buf.length || buf.length > 16 * 1024 * 1024) return '';
  const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
  const dir = path.join(VAR_DIR, 'media-cache');
  fs.mkdirSync(dir, { recursive: true });
  const name = `edit-${crypto.randomBytes(16).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(dir, name), buf);
  return `/media-cache/${name}`;
}

/** 原图对比用的参考图：按内容 sha256 去重落盘到 media-cache，随作品保留 7 天 */
function persistCompareRef(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^data:image\/(png|jpe?g|webp);base64,/i.test(s)) {
    const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(s);
    if (!m) return '';
    const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
    if (!buf.length || buf.length > 12 * 1024 * 1024) return '';
    const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32);
    const dir = path.join(VAR_DIR, 'media-cache');
    fs.mkdirSync(dir, { recursive: true });
    const name = `cmp-${hash}.${ext}`;
    const target = path.join(dir, name);
    if (!fs.existsSync(target)) fs.writeFileSync(target, buf);
    return `/media-cache/${name}`;
  }
  const clean = s.replace(/^https?:\/\/[^/]+/i, '').split('#')[0].split('?')[0];
  if (clean.startsWith('/media-cache/') || clean.startsWith('/uploads/')) return clean;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

function normalizeMediaKey(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.replace(/^https?:\/\/[^/]+/i, '').split('#')[0].split('?')[0];
}

/**
 * 电商模块（vendor 形状）兼容层。
 * 前端来自原 sanhe-aigc 项目，接口形状与本站不同：
 *  - 它要 /api/models、/api/history、/api/cross-border/templates
 *  - 它的 /api/generate 传 { module, model, prompt, imageRatio, ... }，并同步等一张图
 * 这里把它们翻译成本站的 submitGeneration + generations 表，不另写生成逻辑。
 */
const IMAGE_FALLBACK_RATIO = '1:1';

const CROSS_BORDER_TEMPLATE = {
  id: 'default-cross-border',
  name: '默认跨境方案',
  prompt_template: '{product} 的跨境主图，干净背景，专业布光，突出材质与细节',
  negative_prompt: '低清晰度, 变形, 文字水印, 杂乱背景',
  default_image_count: 1,
  default_image_ratio: '1:1',
  default_image_size: '1024x1024',
  sort_order: 10,
};

/** 对外的模型名：去掉尾部的内部 id（wp_xxx / image-3 之类） */
function displayName(model) {
  const raw = String(model.name || model.id || '');
  const clean = raw.replace(/\s*[（(]\s*[A-Za-z0-9][A-Za-z0-9._-]{1,40}\s*[)）]\s*$/, '').trim();
  return clean || String(model.id);
}

function resolveModel(models, wanted) {
  const key = String(wanted || '').trim();
  if (!key) return null;
  return models.find((m) => m.id === key)
    || models.find((m) => displayName(m) === key)
    || models.find((m) => String(m.name || '').trim() === key)
    || null;
}

/** 把前端选项对齐到模型声明过的枚举；对不上就返回 undefined（不传，用模型默认值） */
function pickOption(field, wanted) {
  if (!field || !wanted) return undefined;
  const opts = Array.isArray(field.options) ? field.options : [];
  if (!opts.length) return wanted;
  if (opts.includes(wanted)) return wanted;
  const hit = opts.find((o) => String(o).toLowerCase() === String(wanted).toLowerCase());
  return hit;
}

/** 前端只认 http(s)/dataURL，相对路径要补成绝对地址 */
function absUrl(req, url) {
  if (!url || /^(https?:|data:)/i.test(url)) return url;
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${host}${url.startsWith('/') ? '' : '/'}${url}`;
}

/**
 * 站内素材必须签名后再给前端。
 *
 * `/uploads` 与 `/media-cache` 都挂了 media guard：没有 `?expires=&signature=`
 * 一律 401。电商这边的历史记录/生成结果原先只做 `absUrl()` 拼域名，
 * 于是前端拿到的 `/media-cache/xxx.jpg` 直接 401 —— 画布上的卡片图片加载不出来，
 * 浏览器只好把 `<img alt>` 显示出来，用户看到的就是一张"写着提示词的卡片"。
 *
 * 生成页那边一直是对的：`view.js` 的 genOf() 走 `signMediaUrl()`。
 * 这里补齐同样处理：先签名，再拼绝对地址。
 */
function signedUrl(req, url) {
  if (!url) return url;
  if (/^(https?:|data:)/i.test(url)) return url;   // 上游外链不需要签
  return absUrl(req, signMediaUrl(url));
}

export const DEFAULT_PROMPT_PRESETS = [
  { module: 'image', label: '白底主图', prompt: '电商主图：纯白背景，产品居中，占画面 80%，柔和棚拍光，细节清晰，不要文字' },
  { module: 'image', label: '场景图', prompt: '产品放在真实使用场景中，生活化布光，浅景深，突出产品质感' },
  { module: 'whitebg', label: '白底主图 · 保留文字', prompt: '保持商品主体结构、颜色、材质、logo、包装上的全部文字与字体排版完全不变，只把背景换成纯白 #FFFFFF，商品居中，保留自然接触阴影，边缘干净' },
  { module: 'whitebg', label: '纯白电商主图', prompt: '纯白 #FFFFFF 背景，商品正面居中，柔和棚拍光，去除环境投影与倒影，保留接触阴影，细节清晰' },
  { module: 'whitebg', label: '浅灰底主图', prompt: '浅灰 #F5F5F5 背景，商品居中偏上，轻微接触阴影，画面干净，无文字水印' },
  { module: 'optimize', label: '去杂乱', prompt: '清理背景杂物，保留商品本体结构，白色背景，边缘干净' },
  { module: 'optimize', label: '提质感', prompt: '增强材质与细节，商业棚拍光，避免过曝，构图居中' },
  { module: 'imitate', label: '同款套图', prompt: '保持参考图构图与风格，替换为当前商品，输出同系列多角度' },
  { module: 'marketing', label: '卖点海报', prompt: '营销主视觉：产品居中，突出核心卖点，浅色渐变背景，留标题空间' },
  { module: 'combo', label: '桌面场景', prompt: '产品置于木质桌面，暖光，背景虚化，商业摄影' },
  { module: 'crossBorder', label: '欧美白底', prompt: '欧美合规白底商品图：纯白背景，正面微侧，无文字、无水印、无边框' },
];

export async function ensureGenFeedbackTable(q) {
  await q(`CREATE TABLE IF NOT EXISTS generation_feedbacks (
    id text PRIMARY KEY,
    generation_id text,
    user_id text NOT NULL,
    user_email text,
    rating text NOT NULL,
    tags text,
    note text,
    screenshots text,
    model text,
    model_name text,
    provider text,
    upstream_task_id text,
    prompt text,
    params text,
    reference_urls text,
    result_url text,
    status text NOT NULL DEFAULT 'open',
    created_at text NOT NULL
  )`);
}

export async function ensurePromptPresets(q) {
  await q(`CREATE TABLE IF NOT EXISTS ecommerce_prompt_presets (
    id text PRIMARY KEY,
    module text NOT NULL,
    label text NOT NULL,
    prompt text NOT NULL,
    sort_order integer NOT NULL DEFAULT 0,
    enabled boolean NOT NULL DEFAULT true,
    updated_by text,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  const { rows } = await q('SELECT count(*)::int AS n FROM ecommerce_prompt_presets');
  if (rows?.[0]?.n > 0) return;
  let i = 0;
  for (const preset of DEFAULT_PROMPT_PRESETS) {
    i += 1;
    await q(
      'INSERT INTO ecommerce_prompt_presets(id, module, label, prompt, sort_order) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING',
      [`pr-${preset.module}-${i}`, preset.module, preset.label, preset.prompt, i],
    );
  }
}

export async function listPromptPresets(q, module) {
  const args = [];
  let where = '';
  if (module) { args.push(module); where = 'WHERE module = $1 AND enabled = true'; }
  const { rows } = await q(
    `SELECT id, module, label, prompt, sort_order, enabled, updated_at
     FROM ecommerce_prompt_presets ${where} ORDER BY module, sort_order, label`,
    args,
  );
  return rows || [];
}

export function createEcommRouter({ requireAuth, q, send, err, MODELS, submitGeneration, rateLimit }) {
  const r = express.Router();
  const modelDisplayName = (id) => {
    const found = MODELS.find((m) => m.id === id);
    return found ? displayName(found) : id;
  };
  ensurePromptPresets(q).catch(() => undefined);

  /* 模型清单统一走 modelCatalog：全站只有 model-price.js 那一处过滤 enabled */
  /* 统一走 modelCatalog（model-price.js），全站只有这一处过滤 enabled */
  const imageModels = () => modelCatalog(MODELS, 'image');
  const videoModels = () => modelCatalog(MODELS, 'video');

  /** GET /api/ecommerce/presets —— 电商各模块的内置提示词（管理员可改） */
  r.get('/ecommerce/presets', async (req, res) => {
    try {
      const module = typeof req.query.module === 'string' ? req.query.module : '';
      const rows = await listPromptPresets(q, module || undefined);
      const grouped = {};
      for (const row of rows) {
        if (!row.enabled && !module) continue;
        (grouped[row.module] ||= []).push({ id: row.id, label: row.label, prompt: row.prompt, sort: row.sort_order });
      }
      send(res, 200, { ok: true, presets: grouped });
    } catch (e) { err(res, 500, '读取内置提示词失败'); }
  });

  /** GET /api/models —— 原项目用它填充「模型 / 供应商」下拉 */
  r.get('/models', async (_req, res) => {
    const imgs = await imageModels();
    const vids = await videoModels();
    const imageIds = imgs.map(displayName);
    const videoIds = vids.map(displayName);
    const first = imageIds[0] || '';
    const firstVideo = videoIds[0] || '';
    send(res, 200, {
      ok: true,
      imageModels: imageIds,
      videoModels: videoIds,
      defaultVideoModel: videoIds[0] || '',
      visionModels: imageIds.slice(0, 3),
      defaultImageModel: first,
      defaultVisionModel: imageIds[0] || '',
      providers: [{ id: 'sanhe', label: 'SanHe AI', models: imageIds, defaultModel: first, style: 'sanhe' }],
      visionProviders: [{ id: 'sanhe-vision', label: 'SanHe 识图', models: imageIds.slice(0, 3), defaultModel: imageIds[0] || '' }],
      videoProviders: firstVideo ? [{ id: 'sanhe-video', label: 'SanHe 视频', models: videoIds, defaultModel: firstVideo }] : [],
      keySource: 'server',
      apiGroupName: 'SanHe AI',
    });
  });

  /** 确保原图对比元数据表存在（按 url_path 关联，自动保留 7 天，SQLite / Postgres 通用） */
  let compareTableReady = null;
  const ensureCompareTable = () => {
    if (!compareTableReady) {
      compareTableReady = q(
        `CREATE TABLE IF NOT EXISTS generation_compare_meta (
           url_path TEXT PRIMARY KEY,
           user_id TEXT NOT NULL,
           refs_json TEXT NOT NULL,
           mode_label TEXT,
           expires_at TEXT NOT NULL,
           created_at TEXT NOT NULL
         )`,
      ).catch(() => {});
    }
    return compareTableReady;
  };

  /** POST /api/ecomm/compare-meta —— 保存作品的「原图对比 + 模式标签」，服务端保留 7 天 */
  r.post('/ecomm/compare-meta', requireAuth, async (req, res) => {
    await ensureCompareTable();
    const urlPath = normalizeMediaKey(req.body?.resultUrl || req.body?.url);
    if (!urlPath) return err(res, 400, '缺少 resultUrl');
    const rawRefs = Array.isArray(req.body?.refs) ? req.body.refs : [];
    const savedRefs = Array.from(new Set(rawRefs.map(persistCompareRef).filter(Boolean))).slice(0, 6);
    const modeLabel = String(req.body?.modeLabel || '').trim().slice(0, 40) || null;
    if (!savedRefs.length && !modeLabel) return send(res, 200, { ok: true, refs: [], modeLabel: null });

    const now = new Date();
    const nowIso = now.toISOString();
    const retentionDays = Math.max(1, Number(process.env.MEDIA_RETENTION_DAYS || 7));
    const expiresIso = new Date(now.getTime() + retentionDays * 86400_000).toISOString();

    const existing = (
      await q('SELECT refs_json, mode_label FROM generation_compare_meta WHERE url_path = $1 AND user_id = $2', [
        urlPath,
        req.user.id,
      ])
    ).rows[0];
    let mergedRefs = savedRefs;
    if (!mergedRefs.length && existing?.refs_json) {
      try {
        const prev = JSON.parse(existing.refs_json);
        if (Array.isArray(prev)) mergedRefs = prev;
      } catch {}
    }
    const mergedLabel = modeLabel || existing?.mode_label || null;

    await q(
      `INSERT INTO generation_compare_meta (url_path, user_id, refs_json, mode_label, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT(url_path) DO UPDATE SET
         refs_json = EXCLUDED.refs_json,
         mode_label = EXCLUDED.mode_label,
         expires_at = EXCLUDED.expires_at`,
      [urlPath, req.user.id, JSON.stringify(mergedRefs), mergedLabel, expiresIso, nowIso],
    );
    // 顺手清理过期记录
    q('DELETE FROM generation_compare_meta WHERE expires_at < $1', [nowIso]).catch(() => {});

    const signedRefs = mergedRefs.map((u) => (u.startsWith('/media-cache/') ? signedUrl(req, u) : u));
    send(res, 200, { ok: true, refs: signedRefs, modeLabel: mergedLabel });
  });

  /** GET /api/history —— 把本站 generations 映射成原项目的历史记录形状 */
  r.get('/history', requireAuth, async (req, res) => {
    await ensureCompareTable();
    /* 这里要**连失败记录一起返回**。
       以前只查 status='done'，于是：用户点一次生成 → 上游失败（如 ArtCat 返回占位图）
       → 画布上的失败卡片在刷新后就没了，历史里也查不到，看起来像「凭空消失」，
       用户根本不知道发生过什么。现在 done + failed 都返回，
       failed 的 item 带 status/error，前端可以把它们放进「到期 / 失败」分组继续显示。 */
    const nowIso = new Date().toISOString();
    const { rows } = await q(
      `SELECT id, type, model, prompt, result_url, result_urls, cost_credits, status, error, created_at
         FROM generations
        WHERE user_id = $1 AND status IN ('done', 'failed')
          AND media_deleted_at IS NULL AND deleted_at IS NULL
          AND (media_expires_at IS NULL OR media_expires_at > $2)
        ORDER BY created_at DESC
        LIMIT 60`,
      [req.user.id, nowIso]
    );
    const metaMap = new Map();
    try {
      const metaRows = (
        await q(
          `SELECT url_path, refs_json, mode_label
             FROM generation_compare_meta
            WHERE user_id = $1 AND expires_at > $2`,
          [req.user.id, nowIso],
        )
      ).rows;
      for (const mr of metaRows) {
        let refs = [];
        try {
          const parsed = JSON.parse(mr.refs_json || '[]');
          if (Array.isArray(parsed)) {
            refs = parsed
              .filter((u) => typeof u === 'string' && (!u.startsWith('/media-cache/') || localMediaExists(u, VAR_DIR)))
              .map((u) => (u.startsWith('/media-cache/') ? signedUrl(req, u) : u));
          }
        } catch {}
        metaMap.set(mr.url_path, { refs, modeLabel: mr.mode_label || undefined });
      }
    } catch {}
    const aliveRows = filterAliveGenerations(rows, { q, nowIso, varDir: VAR_DIR, onlyCheckDone: true });
    const toItem = (row) => {
      const urls = [];
      if (row.result_url && localMediaExists(row.result_url, VAR_DIR)) urls.push(row.result_url);
      try {
        const list = JSON.parse(row.result_urls || '[]');
        if (Array.isArray(list)) urls.push(...list.filter((u) => localMediaExists(u, VAR_DIR)));
      } catch {}
      const uniqUrls = [...new Set(urls)];
      const firstMeta = uniqUrls.map((u) => metaMap.get(normalizeMediaKey(u))).find(Boolean);
      return {
        id: row.id,
        created_at: row.created_at,
        username: req.user.email || null,
        action: row.type || 'image',
        model: modelDisplayName(row.model),
        image_count: uniqUrls.length,
        status: row.status,
        error: row.error || null,
        metadata: {
          images: uniqUrls.map((url) => signedUrl(req, url)),
          prompt: row.prompt || '',
          summary: row.prompt || '',
          sourceRefs: firstMeta?.refs?.length ? firstMeta.refs : undefined,
          modeLabel: firstMeta?.modeLabel || undefined,
        },
      };
    };
    const items = aliveRows.map(toItem);
    send(res, 200, {
      ok: true,
      promptHistory: items.filter((item) => item.action !== 'video' && item.metadata.prompt).slice(0, 40),
      /* imageHistory 只放有图的（done）；失败的单列 failedHistory，
         前端可以把它们显示成「失败」卡片，而不是刷新后凭空消失。 */
      imageHistory: items.filter((item) => item.action !== 'video' && item.metadata.images.length).slice(0, 40),
      failedHistory: items.filter((item) => item.status === 'failed').slice(0, 20),
      retentionHours: Math.max(1, Number(process.env.MEDIA_RETENTION_DAYS || 7)) * 24,
    });
  });

  /** POST /api/reverse —— 识图反推：把图交给对话上游的视觉模型，返回一段可用的生图提示词
   *
   * 两种调用方式，对应两条用途完全不同的链路：
   *
   * 【A】单图 + 自动追加收尾（原来的行为，留给「视觉解析」tab）
   *     body: { imageBase64, instructionTemplate }
   *     → system 与 template 拼成一段 user 文本，末尾追加「不要解释、不要编号…」
   *
   * 【B】多图 + 调用方自带 systemPrompt（模仿套图用，照搬线上原版的结构）
   *     body: { images: [...], instructionTemplate, systemPrompt }
   *     → systemPrompt 原样作为 system 消息；多张图逐张作为 image_url part 挂在 user 消息上；
   *       **不追加任何收尾指令** —— 九段式提示词要求「以序号.标题开头输出 7 段」，
   *       追加「不要编号」会直接把它毁掉（这是原版能出九段式、我们出不来的根本原因）。
   *
   * 注：原来只收单张 imageBase64，导致「前 N 张产品图 + 最后 1 张竞品图」这种多图分析做不了，
   * 反推时模型看不到产品长什么样，只能凭空猜。
   */
  r.post('/reverse', requireAuth, async (req, res) => {
    const revMax = Math.max(1, Number(process.env.REVERSE_RATE_MAX || 60));
    const revWindowMs = Math.max(1000, Number(process.env.REVERSE_RATE_WINDOW_MS || 5 * 60_000));
    if (rateLimit && !(await rateLimit('reverse:user', req.user.id, revMax, revWindowMs))) {
      return err(res, 429, `识图请求太频繁，请稍后再试（每 ${Math.round(revWindowMs / 60000)} 分钟最多 ${revMax} 次）`);
    }
    /* ---- 1. 收集图片：数组优先，兼容旧的单张字段 ---- */
    const toDataUrl = (v) => {
      const s = String(v || '').trim();
      if (!s) return '';
      return /^data:image\/[a-z0-9.+-]+;base64,/i.test(s)
        ? s
        : `data:image/jpeg;base64,${s.replace(/^data:[^,]*,/, '')}`;
    };
    const list = Array.isArray(req.body?.images) ? req.body.images : [];
    const single = String(req.body?.imageBase64 || req.body?.image || '');
    const images = (list.length ? list : single ? [single] : [])
      .map(toDataUrl)
      .filter(Boolean)
      .slice(0, 10);
    if (!images.length) return err(res, 400, '请先上传图片');
    const totalBytes = images.reduce((n, v) => n + v.length, 0);
    if (totalBytes > 10_000_000) return err(res, 413, '图片过大，请压缩后再试');

    const customSystem = String(req.body?.systemPrompt || '').trim().slice(0, 8000);
    const template = String(req.body?.instructionTemplate || '').trim().slice(0, 8000);
    const rawLabels = Array.isArray(req.body?.imageLabels) ? req.body.imageLabels : [];
    const useStructured = Boolean(customSystem);

    /* 为每张图按需附加显式文字标签（防止多图平铺时视觉模型数错或把商品辅助图误认成竞品图） */
    const imageParts = [];
    images.forEach((url, idx) => {
      const lbl = typeof rawLabels[idx] === 'string' ? rawLabels[idx].trim().slice(0, 200) : '';
      if (lbl) imageParts.push({ type: 'text', text: lbl });
      imageParts.push({ type: 'image_url', image_url: { url } });
    });

    /* ---- 2. 组织消息：结构化模式下 system 原样送，不加工 ---- */
    let messages;
    if (useStructured) {
      messages = [
        { role: 'system', content: customSystem },
        {
          role: 'user',
          content: [
            { type: 'text', text: template || '请按要求分析这些图片并输出生图提示词。' },
            ...imageParts,
          ],
        },
      ];
    } else {
      const ask = [
        customSystem,
        template,
        '请直接输出一段可直接用于图像生成的提示词正文：不要解释、不要编号、不要引号、不要 markdown。',
      ].filter(Boolean).join('\n\n');
      messages = [{
        role: 'user',
        content: [
          { type: 'text', text: ask },
          ...imageParts,
        ],
      }];
    }

    const providers = await resolveChatProviders(q);
    if (!providers.length) return err(res, 503, '对话上游未配置，暂时无法识图');

    /* ---- 3. 模型选择：调用方指定优先，其次环境变量，最后默认 ---- */
    const requested = String(req.body?.model || '').trim();
    const modelList = String(process.env.REVERSE_CHAT_MODELS || '')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);
    const models = requested
      ? [requested, ...modelList.filter((m) => m !== requested)]
      : modelList.length ? modelList : ['grok-4.7-build-fast'];

    const fastMode = Boolean(req.body?.fastMode);
    let lastError = null;
    for (const model of models) {
      const isDoubao = /^doubao-/i.test(model);
      // 豆包视觉模型优先直连火山 Ark，避免先打 Dragon NewAPI/CF 白白失败两次浪费耗时（零质量影响）；
      // 仅当用户主动勾选前端「极速构思（fastMode=true）」时才关闭豆包深度思考，默认保持原版深度构思。
      const orderedProviders = isDoubao
        ? [
            ...providers.filter((p) => /volces\.com/i.test(p.baseUrl)),
            ...providers.filter((p) => !/volces\.com/i.test(p.baseUrl)),
          ]
        : providers;
      const extra = isDoubao && fastMode
        ? { thinking: { type: 'disabled' } }
        : { reasoning_effort: 'low' };
      try {
        const out = await completeChat({ providers: orderedProviders, model, messages, extra });
        const prompt = String(out.text || '').trim().replace(/^```[a-z]*\n?|```$/g, '').trim();
        if (!prompt) throw new Error('上游返回空内容');
        return send(res, 200, { ok: true, prompt, model });
      } catch (error) {
        lastError = error;
      }
    }
    const rawMessage = String(lastError?.message || lastError).slice(0, 200);
    const noChatModel = /model_not_found|No available channel|does not exist|无可用/i.test(rawMessage);
    return err(
      res,
      502,
      noChatModel
        ? '识图模型暂不可用，请稍后再试（可在服务端设置 REVERSE_CHAT_MODELS 指定视觉模型）'
        : `识图失败：${rawMessage.slice(0, 160)}`
    );
  });

  /** POST /api/ecomm/analyze-set —— 分析一组图片（产品组或场景组），返回可写进提示词的描述 */
  r.post('/ecomm/analyze-set', requireAuth, async (req, res) => {
    const anMax = Math.max(1, Number(process.env.REVERSE_RATE_MAX || 20));
    const anWindowMs = Math.max(1000, Number(process.env.REVERSE_RATE_WINDOW_MS || 5 * 60_000));
    if (rateLimit && !(await rateLimit('analyze:user', req.user.id, anMax, anWindowMs))) {
      return err(res, 429, `图片分析请求太频繁，请稍后再试（每 ${Math.round(anWindowMs / 60000)} 分钟最多 ${anMax} 次）`);
    }
    const list = Array.isArray(req.body?.images) ? req.body.images : [];
    const images = list
      .map((v) => String(v || ''))
      .filter((v) => /^data:image\/[a-z0-9.+-]+;base64,/i.test(v))
      .slice(0, 6);
    if (!images.length) return err(res, 400, '请先上传图片');
    const total = images.reduce((n, v) => n + v.length, 0);
    if (total > 8_000_000) return err(res, 413, '图片总大小超出限制，请减少数量或压缩后再试');

    const purpose = req.body?.purpose === 'product' ? 'product' : 'scene';
    const ask = purpose === 'product'
      ? '分析这组产品图：逐张提炼产品主体（品类、外形、结构、比例、颜色、材质、工艺细节、logo/包装文字），以及可用的卖点线索。用一段中文描述，200 字以内；只输出描述本身，不要编号、不要解释。'
      : '分析这组场景/参考图：提炼场景类型、环境与道具、背景、光线方向与色温、整体色调、构图与机位、氛围风格。不要描述其中原有的产品本身。用一段中文描述，200 字以内；只输出描述本身，不要编号、不要解释。';

    const providers = await resolveChatProviders(q);
    if (!providers.length) return err(res, 503, '对话上游未配置，暂时无法分析图片');

    const messages = [{
      role: 'user',
      content: [
        { type: 'text', text: ask },
        ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
      ],
    }];

    try {
      const out = await completeChat({
        providers,
        model: String(process.env.ANALYZE_CHAT_MODEL || 'grok-4.7-build-fast'),
        messages,
        extra: { reasoning_effort: 'low' },
      });
      const text = String(out.text || '').replace(/^```[a-z]*\n?|```$/g, '').trim();
      if (!text) return err(res, 502, '图片分析没有返回内容，请重试');
      return send(res, 200, { ok: true, text: text.slice(0, 600), model: out.model });
    } catch (e) {
      const raw = String(e?.message || e).slice(0, 160);
      return err(res, 502, `图片分析失败：${raw}`);
    }
  });

  /**
   * POST /api/ecomm/analyze-combo —— 沃尔玛美国站 A+B 组合图前置视觉识别。
   * 一次多模态调用同时看图 1（主品 A）和图 2（辅品 B），提取：
   *  - A/B 各自精确的通用英文品类、外形结构、颜色材质（锁主体防变形/串色）
   *  - 画面中检测到的任何商标/品牌词/Logo（供生图阶段强制抹除）
   *  - 图 1 是否纯白主图、A/B 自然大小比例、最合适的美式生活场景
   */
  r.post('/ecomm/analyze-combo', requireAuth, async (req, res) => {
    const anMax = Math.max(1, Number(process.env.REVERSE_RATE_MAX || 30));
    const anWindowMs = Math.max(1000, Number(process.env.REVERSE_RATE_WINDOW_MS || 5 * 60_000));
    if (rateLimit && !(await rateLimit('analyze-combo:user', req.user.id, anMax, anWindowMs))) {
      return err(res, 429, `识别请求太频繁，请稍后再试`);
    }
    const imageA = String(req.body?.imageA || '').trim();
    const imageB = String(req.body?.imageB || '').trim();
    const isDataImg = (v) => /^data:image\/[a-z0-9.+-]+;base64,/i.test(v);
    if (!isDataImg(imageA) || !isDataImg(imageB)) {
      return err(res, 400, '请同时上传 A 主品图和 B 辅品图');
    }
    if (imageA.length + imageB.length > 10_000_000) {
      return err(res, 413, '图片体积过大，请压缩后再试');
    }

    const providers = await resolveChatProviders(q);
    if (!providers.length) return err(res, 503, '对话上游未配置，暂时无法识别图片');

    const ask = [
      'You are a Walmart.com (US) e-commerce product analyst. Inspect Image 1 (Product A, main hero) and Image 2 (Product B, add-on).',
      'Return ONLY a compact valid JSON object (no markdown fences, no commentary) with this exact schema:',
      '{',
      '  "productA": { "name": "generic English product type without any brand", "appearance": "exact shape, silhouette, color, material, key parts/count, 1-2 short sentences", "logosFound": ["list any brand name, logo, watermark or printed text visible on Product A or its packaging"] },',
      '  "productB": { "name": "generic English product type without any brand", "appearance": "exact shape, silhouette, color, material, key parts/count, 1-2 short sentences", "logosFound": ["list any brand name, logo, watermark or printed text visible on Product B or its packaging"] },',
      '  "image1Type": "white_bg" or "lifestyle_infographic",',
      '  "naturalScale": "brief realistic relative size between A and B in English, e.g. A is larger (~70%) and B is compact (~30%)",',
      '  "recommendedUsScene": "one authentic modern American home/lifestyle setting where A and B are naturally used together, in English, concise"',
      '}',
      'Be strictly factual to what is visible in Image 1 and Image 2. Do NOT invent brands or features.',
    ].join('\n');

    const messages = [{
      role: 'user',
      content: [
        { type: 'text', text: ask },
        { type: 'image_url', image_url: { url: imageA } },
        { type: 'image_url', image_url: { url: imageB } },
      ],
    }];

    try {
      const out = await completeChat({
        providers,
        model: String(process.env.ANALYZE_CHAT_MODEL || 'grok-4.7-build-fast'),
        messages,
        extra: { reasoning_effort: 'low' },
      });
      const rawText = String(out.text || '').replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
      const jsonMatch = /\{[\s\S]*\}/.exec(rawText);
      const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
      if (!parsed || !parsed.productA || !parsed.productB) {
        return err(res, 502, '未能解析出商品主体信息');
      }
      const cleanStr = (v, max = 320) => String(v || '').trim().slice(0, max);
      const cleanArr = (v) =>
        Array.isArray(v) ? v.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 12) : [];
      return send(res, 200, {
        ok: true,
        analysis: {
          productA: {
            name: cleanStr(parsed.productA?.name, 80),
            appearance: cleanStr(parsed.productA?.appearance, 320),
            logosFound: cleanArr(parsed.productA?.logosFound),
          },
          productB: {
            name: cleanStr(parsed.productB?.name, 80),
            appearance: cleanStr(parsed.productB?.appearance, 320),
            logosFound: cleanArr(parsed.productB?.logosFound),
          },
          image1Type: parsed.image1Type === 'white_bg' ? 'white_bg' : 'lifestyle_infographic',
          naturalScale: cleanStr(parsed.naturalScale, 160),
          recommendedUsScene: cleanStr(parsed.recommendedUsScene, 220),
        },
        model: out.model,
      });
    } catch (e) {
      const raw = String(e?.message || e).slice(0, 160);
      return err(res, 502, `主体识别失败：${raw}`);
    }
  });

  /** GET /api/cross-border/templates */
  r.get('/cross-border/templates', (_req, res) => {
    send(res, 200, { ok: true, templates: [CROSS_BORDER_TEMPLATE] });
  });

  /** GET /api/settings —— 前端只要几个开关，给默认值即可 */
  r.get('/settings', async (_req, res) => {
    send(res, 200, { ok: true, imageRetentionHours: 0, historyEnabled: false, videoEnabled: (await videoModels()).length > 0 });
  });

  /** POST /api/image-to-base64 —— 把远程图转 dataURL（前端标注/局部修改用） */
  r.post('/image-to-base64', requireAuth, async (req, res) => {
    const url = String(req.body?.url || '');
    if (!/^https?:\/\//i.test(url)) return err(res, 400, '图片地址不合法');
    try {
      // 本站生成的图存在 media-cache 里，直接读文件，避免无 cookie 抓取被 401 拦下
      const pathname = new URL(url).pathname;
      const local = /^\/media-cache\/([a-zA-Z0-9._-]+)$/.exec(pathname);
      if (local) {
        const file = path.join(VAR_DIR, 'media-cache', local[1]);
        if (fs.existsSync(file)) {
          const buf = fs.readFileSync(file);
          if (buf.length > 12 * 1024 * 1024) return err(res, 400, '图片过大');
          const ext = path.extname(file).toLowerCase();
          const type = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
          return send(res, 200, { ok: true, dataUrl: `data:${type};base64,${buf.toString('base64')}` });
        }
      }
      /* 只允许公网直链：fetchPublic 会解析 DNS、逐跳校验重定向、拦掉内网与云元数据地址
         （169.254.169.254 / 127.0.0.1 / [::ffff:127.0.0.1] 等都在 v1-media 的禁区内）。 */
      const got = await fetchPublic(url, 12 * 1024 * 1024);
      if (!got.ok) return err(res, 400, `读取图片失败：${got.why}`);
      const type = String(got.contentType || '').split(';')[0].trim().toLowerCase();
      if (!type.startsWith('image/')) return err(res, 400, '目标不是图片');
      const buf = got.buf;
      if (buf.length > 12 * 1024 * 1024) return err(res, 400, '图片过大');
      send(res, 200, { ok: true, dataUrl: `data:${type};base64,${buf.toString('base64')}` });
    } catch (e) {
      err(res, 400, `读取图片失败：${e.message}`);
    }
  });

  /**
   * POST /api/generate —— 原项目形状，同步等结果。
   * body: { module, mode, model, provider, prompt, negativePrompt, imageCount, imageRatio, imageSize, quality, references }
   */
  r.post('/generate', requireAuth, async (req, res, next) => {
    const body = req.body || {};
    // 本站自己的生成请求带 modelId/outputType，交给后面的 /api/generate
    if (body.modelId && !body.module) return next();
    const max = Math.max(1, Number(process.env.GENERATE_RATE_MAX || 60));
    const windowMs = Math.max(1000, Number(process.env.GENERATE_RATE_WINDOW_MS || 5 * 60_000));
    if (rateLimit && !(await rateLimit('generate:user', req.user.id, max, windowMs))) {
      return err(res, 429, `提交太快了，请稍后再试（每 ${Math.round(windowMs / 60000)} 分钟最多 ${max} 次）`);
    }
    const modelId = String(body.model || body.modelId || '');
    if (!modelId) return err(res, 400, '请选择模型');
    const model = resolveModel(await modelCatalog(MODELS), modelId);
    if (!model) return err(res, 400, `模型不存在：${modelId}`);

    // 批量定向：前端按图位逐张请求，prompt 放在 batchSlots[0] 里，body.prompt 为空
    if (!String(body.prompt || '').trim() && Array.isArray(body.batchSlots) && body.batchSlots.length) {
      const slot = body.batchSlots[0] || {};
      body.prompt = String(slot.prompt || '').replace(/^【[^】]*】\s*/, '').trim();
    }

    // 参考图：前端传 dataURL 数组；批量图位把 reference 放在 batchSlots[0] 里。
    // 上游（火山）要求公网可取的 URL，本地 dataURL 它取不到，硬传会回落到占位图；
    // 这里先用视觉模型把参考图读成文字描述并进提示词，再按文生图出图。
    let refs = [];
    if (Array.isArray(body.references)) {
      for (const item of body.references) if (typeof item === 'string' && item) refs.push(item);
    }
    if (!refs.length && Array.isArray(body.batchSlots) && body.batchSlots[0]?.reference) {
      refs.push(String(body.batchSlots[0].reference));
    }
    refs = refs.slice(0, 4);
    // dataURL 落盘成公网可取的 /uploads 地址，真正走图生图，而不是靠识图转文字。
    // 只收两种来源：data:image/ 与 http(s):// 公网直链。
    // 裸路径（例如别人作品的 /uploads/xxx.png）一律丢弃 —— 否则 inlineRefIfLocal 会读盘，
    // 等于把任意本地文件当参考图发给上游。
    const persisted = [];
    for (const u of refs) {
      if (/^data:image\//i.test(u)) {
        const url = persistDataUrl(u);
        if (url) persisted.push(url);
        continue;
      }
      if (/^https?:\/\//i.test(u)) persisted.push(u);
      // 其余（相对路径、file://、裸文件名）直接忽略
    }
    refs = persisted;

    /* 负向词不再拼成「避免：xxx」这种中文尾巴 —— 统一转成英文强约束，放在 prompt 最末尾 */
    const prompt = applyNegativeConstraint(
      String(body.prompt || '').trim(),
      body.negativePrompt || '',
    );
    if (!prompt) return err(res, 400, '请输入提示词');

    const inputIds = new Set((model.inputs || []).map((f) => f.id));
    const inputs = {};
    if (inputIds.has('prompt')) inputs.prompt = prompt;
    const ratio = String(body.imageRatio || body.ratio || IMAGE_FALLBACK_RATIO);
    /* 比例也要对齐模型声明过的枚举 —— 模型不支持 16:9 时直接拒单会让用户看不懂，
       这里和 quality 一样走 pickOption，对不上就不传、用模型默认值 */
    if (inputIds.has('aspect_ratio')) {
      const arPicked = pickOption((model.inputs || []).find((f) => f.id === 'aspect_ratio'), ratio);
      if (arPicked) inputs.aspect_ratio = arPicked;
    }
    if (inputIds.has('ratio')) {
      const rPicked = pickOption((model.inputs || []).find((f) => f.id === 'ratio'), ratio);
      if (rPicked) inputs.ratio = rPicked;
    }
    const qualityField = (model.inputs || []).find((f) => f.id === 'quality');
    const quality = pickOption(qualityField, body.quality);
    if (quality) inputs.quality = quality;
    if (inputIds.has('resolution') && body.imageSize) {
      /* 按「长边」归档：前端下拉里有 1440×1440 / 1280×720 / 720×1280，
         以前只认 1024/1536/2048/4096，这些尺寸被静默丢掉，等于清晰度没生效。 */
      const dims = String(body.imageSize).match(/(\d{3,5})\s*[x×*]\s*(\d{3,5})/i);
      let longEdge = 0;
      if (dims) {
        longEdge = Math.max(Number(dims[1]), Number(dims[2]));
      } else {
        const single = String(body.imageSize).match(/(\d{3,5})/);
        if (single) longEdge = Number(single[1]);
      }
      if (longEdge > 0) {
        const wanted = longEdge <= 1280 ? '1K' : longEdge <= 2560 ? '2K' : '4K';
        const resField = (model.inputs || []).find((f) => f.id === 'resolution');
        /* 模型不支持这一档时，往下退一档（4K → 2K → 1K），别让清晰度白填 */
        for (const tier of wanted === '4K' ? ['4K', '2K', '1K'] : wanted === '2K' ? ['2K', '1K'] : ['1K']) {
          const picked = pickOption(resField, tier);
          if (picked) { inputs.resolution = picked; break; }
        }
      }
    }
    const outputType = (model.outputTypes || [])[0];

    const result = await submitGeneration({
      user: req.user, site: req.site,
      body: { modelId: model.id, inputs, outputType, referenceNames: refs },
      idempotencyKey: undefined,
    });
    if (result.status !== 200) return send(res, result.status, result.body);

    const id = result.body.generation.id;
    // 不在这个请求里等图：生成要 30s 以上，Next 反代会先超时（502/500）。
    // 前端拿到 pending 后轮询 GET /api/generate/result 取结果。
    send(res, 202, { ok: true, pending: true, generationId: id });
  });

  /** GET /api/generate/result?id= —— 轮询一张图的最终结果 */
  r.get('/generate/result', requireAuth, async (req, res) => {
    const id = String(req.query.id || '');
    if (!id) return err(res, 400, '缺少 id');
    const row = (await q('SELECT id,status,result_url,result_urls,error FROM generations WHERE id=$1 AND user_id=$2', [id, req.user.id])).rows[0];
    if (!row) return err(res, 404, '生成记录不存在');
    if (row.status === 'failed') return send(res, 200, { ok: false, status: 'failed', error: row.error || '生成失败' });
    if (row.status !== 'done') return send(res, 200, { ok: true, status: row.status });
    let urls = [];
    try {
      urls = row.result_urls ? JSON.parse(row.result_urls) : [];
    } catch {
      urls = [];
    }
    if (!urls.length && row.result_url) urls = [row.result_url];
    if (!urls.length) return send(res, 200, { ok: false, status: 'failed', error: '上游未返回图片' });
    send(res, 200, { ok: true, status: 'done', generationId: id, data: urls.map((url) => ({ url: signedUrl(req, url) })) });
  });

  /** POST /api/ecomm/finalize-edit —— 局部修改：保存前端合成后的成品并替换生成记录产物 */
  r.post('/ecomm/finalize-edit', requireAuth, async (req, res) => {
    const id = String(req.body?.generationId || '');
    const url = persistEditDataUrl(req.body?.dataUrl);
    if (!id || !url) return err(res, 400, '参数不合法');
    const row = (await q('SELECT id, result_url FROM generations WHERE id=$1 AND user_id=$2', [id, req.user.id])).rows[0];
    if (!row) return err(res, 404, '生成记录不存在');
    await q(
      'UPDATE generations SET result_url=$2, result_urls=$3, thumb_url=NULL, updated_at=now() WHERE id=$1',
      [id, url, JSON.stringify([url])]
    );
    // 清理被替换的旧局部图文件，避免 media-cache 产生孤儿文件
    if (row.result_url && row.result_url !== url) {
      const m = /^\/media-cache\/([a-zA-Z0-9._-]+)$/.exec(String(row.result_url).split('?')[0]);
      if (m) fs.promises.unlink(path.join(VAR_DIR, 'media-cache', m[1])).catch(() => {});
    }
    send(res, 200, { ok: true, url: signedUrl(req, url) });
  });

  /**
   * POST /api/ecomm/feedback —— 画布作品 👍/👎 反馈（支持快捷标签、文字备注、最多 3 张 Ctrl+V 粘贴截图）
   * 自动从 generations + providers 表拉取完整溯源信息（厂商、模型、参数、提示词、原参考图、成品图、上游任务号）。
   */
  r.post('/ecomm/feedback', requireAuth, async (req, res) => {
    const b = req.body || {};
    const rating = b.rating === 'up' ? 'up' : b.rating === 'down' ? 'down' : '';
    if (!rating) return err(res, 400, '请选择好评或差评');

    const rawTags = Array.isArray(b.tags) ? b.tags : [];
    const tags = rawTags.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8);
    const note = String(b.note || '').trim().slice(0, 2000);

    // 落盘用户粘贴/上传的截图（最多 3 张）
    const rawShots = Array.isArray(b.screenshots) ? b.screenshots : [];
    const savedShots = [];
    for (const s of rawShots.slice(0, 3)) {
      if (typeof s === 'string' && /^data:image\//i.test(s)) {
        const saved = persistDataUrl(s);
        if (saved) savedShots.push(saved);
      }
    }

    try {
      await ensureGenFeedbackTable(q);

      // 查找对应的生成记录，补全厂商/模型/参数/提示词/原参考图/成品图
      const genId = String(b.generationId || '').trim();
      let genRow = null;
      if (genId && !genId.startsWith('pending-')) {
        genRow = (await q('SELECT * FROM generations WHERE id = $1 AND user_id = $2', [genId, req.user.id])).rows[0] || null;
      }
      if (!genRow && typeof b.resultUrl === 'string' && b.resultUrl) {
        const cleanPath = String(b.resultUrl).replace(/^https?:\/\/[^/]+/i, '').split('?')[0];
        if (cleanPath.startsWith('/media-cache/')) {
          genRow = (await q(
            'SELECT * FROM generations WHERE user_id = $1 AND result_url = $2 ORDER BY created_at DESC LIMIT 1',
            [req.user.id, cleanPath],
          )).rows[0] || null;
        }
      }

      // 解析上游厂商名称
      let providerLabel = genRow?.upstream_provider || '';
      if (providerLabel) {
        try {
          const pRow = (await q('SELECT name, route_label FROM providers WHERE id = $1', [providerLabel])).rows[0];
          if (pRow?.name) {
            providerLabel = pRow.route_label ? `${pRow.name} (${pRow.route_label})` : pRow.name;
          }
        } catch { /* ignore */ }
      }

      const modelId = genRow?.model || String(b.modelName || '').trim();
      const catalog = await modelCatalog(MODELS);
      const mObj = catalog.find((m) => m.id === modelId || displayName(m) === modelId);
      const modelLabel = mObj ? displayName(mObj) : (String(b.modelName || '').trim() || modelId);

      let refUrls = [];
      const rawRefs = genRow?.reference_urls;
      if (Array.isArray(rawRefs)) refUrls = rawRefs.filter(Boolean);
      else if (typeof rawRefs === 'string' && rawRefs.trim()) {
        try {
          const parsed = JSON.parse(rawRefs);
          if (Array.isArray(parsed)) refUrls = parsed.filter(Boolean);
        } catch { /* ignore */ }
      }

      const paramsObj = {
        ratio: genRow?.ratio || null,
        resolution: genRow?.resolution || null,
        quality: genRow?.quality || null,
        costCredits: genRow?.cost_credits ?? null,
        status: genRow?.status || null,
      };
      const resultUrl = genRow?.result_url || (typeof b.resultUrl === 'string' ? b.resultUrl.replace(/^https?:\/\/[^/]+/i, '').split('?')[0] : '');
      const promptText = genRow?.prompt || String(b.prompt || '').trim();
      const id = `gfb_${crypto.randomBytes(8).toString('hex')}`;
      const nowIso = new Date().toISOString();

      await q(
        `INSERT INTO generation_feedbacks
         (id, generation_id, user_id, user_email, rating, tags, note, screenshots, model, model_name, provider, upstream_task_id, prompt, params, reference_urls, result_url, status, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'open',$17)`,
        [
          id,
          genRow?.id || genId || null,
          req.user.id,
          req.user.email || null,
          rating,
          JSON.stringify(tags),
          note,
          JSON.stringify(savedShots),
          modelId || null,
          modelLabel || null,
          providerLabel || null,
          genRow?.upstream_task_id || null,
          promptText || null,
          JSON.stringify(paramsObj),
          JSON.stringify(refUrls),
          resultUrl || null,
          nowIso,
        ],
      );

      send(res, 200, {
        ok: true,
        feedback: { id, rating, tags, note, screenshotsCount: savedShots.length, createdAt: nowIso },
      });
    } catch (e) {
      err(res, 500, `保存反馈失败：${e?.message || e}`);
    }
  });

  /** POST /api/video/generate —— 原项目视频形状，转成本站生成任务 */
  r.post('/video/generate', requireAuth, async (req, res) => {
    const body = req.body || {};
    const model = resolveModel(await modelCatalog(MODELS), body.model);
    if (!model) return err(res, 400, `模型不存在：${body.model || ''}`);
    if (!(model.outputTypes || []).includes('videoUrl')) return err(res, 400, '该模型不支持视频');
    const prompt = applyNegativeConstraint(String(body.prompt || '').trim(), body.negativePrompt || '');
    if (!prompt) return err(res, 400, '请输入提示词');

    const allowed = new Set((model.inputs || []).map((f) => f.id));
    const inputs = {};
    if (allowed.has('prompt')) inputs.prompt = prompt;
    for (const [k, v] of Object.entries(body.options || {})) {
      if (allowed.has(k) && v !== undefined && v !== null && v !== '') inputs[k] = v;
    }

    /* 前端 submitVideo 把参考图放在 media 里（api.ts: media: input.references）。
       以前后端不读这个字段，图生视频静默退化成文生视频。
       这里和 /generate 用同一套规则：只收 data:image/ 与 http(s) 公网直链。 */
    const rawMedia = Array.isArray(body.media) ? body.media : [];
    const videoRefs = [];
    for (const u of rawMedia.slice(0, 4)) {
      if (typeof u !== 'string') continue;
      if (/^data:image\//i.test(u)) {
        const saved = persistDataUrl(u);
        if (saved) videoRefs.push(saved);
        continue;
      }
      if (/^https?:\/\//i.test(u)) videoRefs.push(u);
    }

    const result = await submitGeneration({
      user: req.user, site: req.site,
      body: {
        modelId: model.id, inputs, outputType: 'videoUrl',
        ...(videoRefs.length ? { referenceNames: videoRefs } : {}),
      },
    });
    if (result.status !== 200) return send(res, result.status, result.body);
    send(res, 200, {
      ok: true,
      task: {
        id: result.body.generation.id, status: 'processing', progress: 0,
        prompt, model: displayName(model), modelName: displayName(model),
        createdAt: new Date().toISOString(),
      },
    });
  });

  const taskOf = (row, req) => ({
    id: row.id,
    status: row.status,
    progress: Number(row.progress || 0),
    prompt: row.prompt,
    model: modelDisplayName(row.model),
    modelName: modelDisplayName(row.model),
    resultUrl: row.result_url ? signedUrl(req, row.result_url) : undefined,
    thumbUrl: row.thumb_url ? signedUrl(req, row.thumb_url) : undefined,
    cost: row.cost_credits,
    error: row.error || undefined,
    createdAt: row.created_at,
  });

  /** GET /api/video/tasks —— 最近视频任务 */
  r.get('/video/tasks', requireAuth, async (req, res) => {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const rows = (await q(
      `SELECT * FROM generations WHERE user_id=$1 AND type='video' ORDER BY created_at DESC LIMIT $2`,
      [req.user.id, limit],
    )).rows;
    send(res, 200, { ok: true, tasks: rows.map((row) => taskOf(row, req)) });
  });

  /** GET /api/video/tasks/:id */
  r.get('/video/tasks/:id', requireAuth, async (req, res) => {
    const row = (await q('SELECT * FROM generations WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id])).rows[0];
    if (!row) return err(res, 404, '任务不存在');
    send(res, 200, { ok: true, task: taskOf(row, req) });
  });

  /** GET /api/video/models —— 原项目用它渲染视频模型下拉 */
  r.get('/video/models', async (_req, res) => {
    const vids = await videoModels();
    const models = vids.map((m) => ({
      id: displayName(m), name: displayName(m), inputs: m.inputs || [],
      priceCredits: m.priceCredits, priceByTier: m.priceByTier || null,
      priceTiers: m.priceTiers || [], proratesByDuration: !!m.proratesByDuration,
      outputTypes: m.outputTypes,
    }));
    send(res, 200, { ok: true, models, selectedModel: models[0]?.id || '' });
  });

  /** POST /api/video/upload —— 前端发 multipart，这里取文件转 dataURL（本站生成不依赖落盘） */
  r.post('/video/upload', requireAuth, express.raw({ type: '*/*', limit: '12mb' }), async (req, res) => {
    const ctype = String(req.headers['content-type'] || '');
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(ctype);
    if (!m || !buf.length) return err(res, 400, '没有收到文件');
    const boundary = Buffer.from(`--${m[1] || m[2]}`);
    const start = buf.indexOf(boundary);
    const headerEnd = buf.indexOf('\r\n\r\n', start);
    if (start < 0 || headerEnd < 0) return err(res, 400, '上传内容无法解析');
    const nextBoundary = buf.indexOf(boundary, headerEnd);
    const body = buf.subarray(headerEnd + 4, nextBoundary > 0 ? nextBoundary - 2 : buf.length);
    const head = buf.subarray(start, headerEnd).toString('latin1');
    const type = /content-type:\s*([^\r\n]+)/i.exec(head)?.[1]?.trim() || 'image/png';
    if (!/^image\/|^video\/|^audio\//i.test(type)) return err(res, 415, '只支持图片/视频/音频');
    send(res, 200, { ok: true, url: `data:${type};base64,${body.toString('base64')}` });
  });

  return r;
}
