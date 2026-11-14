/**
 * 管理台：模型管理 + 前端内容管理（**等价实现**）
 *
 * 背景：`admin.js` 里有 31 条路由（用户/兑换码/组织/供应商/站点/客服/反馈/密钥/审计），
 * 但**没有**「换模型」和「改前端展示内容」的能力，而后台管理者最常要动的就是这两块：
 *   - 某个模型太贵/不可用 → 想禁用或改价
 *   - 首页 banner / 落地页视频 / 全站公告 → 想换素材
 *
 * 本文件补上：
 *   GET    /api/admin/models                     模型目录 + 现场覆盖（价格/开关/显示名）
 *   PATCH  /api/admin/models/:id                 改单个模型的覆盖项（upsert）
 *   DELETE /api/admin/models/:id/override        清除覆盖（回到目录原值）
 *   GET    /api/admin/content                    前端内容总览（落地页视频 / 公告 / 站点设置）
 *   PATCH  /api/admin/content/landing-videos/:id 改落地页视频
 *   POST   /api/admin/content/landing-videos     新增落地页视频
 *   PATCH  /api/admin/content/announcements/:id  改公告（标题/正文/站点/置顶）
 *   POST   /api/admin/content/announcements      新增公告
 *   DELETE /api/admin/content/announcements/:id  删除公告
 *   GET    /api/admin/content/site-settings      站点级键值（主题色/标题/logo 等）
 *   PUT    /api/admin/content/site-settings      批量写站点级键值
 *
 * 所有写操作都落审计日志（与 admin.js 一致）。
 */
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { query } from './db.js';
import { refreshModelOverrides } from './lib/model-price.js';
import { requestCatalogReload } from './lib/catalog-runtime.js';

const nowIso = () => new Date().toISOString();
const cuid = () => 'c' + Date.now().toString(36) + crypto.randomBytes(9).toString('hex').slice(0, 16);

const send = (res, code, body) => res.status(code).json(body);
const err = (res, code, message) => res.status(code).json({ error: message });

/* ------------------------------------------------------------------ 表初始化 */
export async function ensureContentTables() {
  await query(`CREATE TABLE IF NOT EXISTS model_overrides (
    model_id TEXT PRIMARY KEY,
    price_credits REAL,
    enabled INTEGER NOT NULL DEFAULT 1,
    display_name TEXT,
    note TEXT,
    updated_at TEXT,
    updated_by TEXT
  )`);
  // 展示位置：由运营手动决定模型出现在前端的哪个下拉里（空 = 跟随默认能力推断）
  try {
    await query('ALTER TABLE model_overrides ADD COLUMN category TEXT');
  } catch { /* 已存在 */ }
  await query(`CREATE TABLE IF NOT EXISTS site_settings (
    site_id TEXT NOT NULL DEFAULT '__global__',
    key TEXT NOT NULL,
    value TEXT,
    updated_at TEXT,
    updated_by TEXT,
    PRIMARY KEY (site_id, key)
  )`);
  await query(`CREATE TABLE IF NOT EXISTS content_blocks (
    id TEXT PRIMARY KEY,
    site_id TEXT,
    slot TEXT NOT NULL,
    title TEXT,
    body TEXT,
    media_url TEXT,
    link_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT,
    updated_by TEXT
  )`);
  await query(`CREATE TABLE IF NOT EXISTS cms_entries (
    id TEXT PRIMARY KEY,
    site_id TEXT NOT NULL DEFAULT '__global__',
    page_key TEXT NOT NULL,
    slot_key TEXT NOT NULL,
    locale TEXT NOT NULL DEFAULT 'zh-CN',
    status TEXT NOT NULL DEFAULT 'draft',
    draft TEXT NOT NULL,
    published TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    published_revision INTEGER,
    change_note TEXT,
    created_at TEXT,
    updated_at TEXT,
    published_at TEXT,
    created_by TEXT,
    updated_by TEXT,
    published_by TEXT
  )`);
  await query(`CREATE UNIQUE INDEX IF NOT EXISTS cms_entries_location
    ON cms_entries(site_id,page_key,slot_key,locale)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_cms_public
    ON cms_entries(page_key,locale,status,site_id)`);
  await query(`CREATE TABLE IF NOT EXISTS cms_revisions (
    id TEXT PRIMARY KEY,
    entry_id TEXT NOT NULL REFERENCES cms_entries(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    status TEXT NOT NULL,
    content TEXT NOT NULL,
    actor_id TEXT,
    note TEXT,
    created_at TEXT,
    UNIQUE(entry_id,revision)
  )`);
}

/* ------------------------------------------------------------------ 工具 */
async function audit(actorId, action, target, meta) {
  try {
    await query(
      `INSERT INTO audit_logs(id, actor_id, action, target, detail) VALUES ($1,$2,$3,$4,$5)`,
      [cuid(), actorId, action, target ?? null, meta ? JSON.stringify(meta) : null]
    );
  } catch {
    /* 审计失败不影响主流程 */
  }
}

function loadCatalog() {
  const p = path.join(import.meta.dirname, '..', 'data', 'models.json');
  try {
    const d = JSON.parse(fs.readFileSync(p, 'utf8'));
    return Array.isArray(d.models) ? d.models : [];
  } catch {
    return [];
  }
}

function toBool(v) {
  return v === true || v === 1 || v === '1' || v === 'true';
}

/* ------------------------------------------------------------------ 路由 */
export function createAdminContentRouter({ requireAuth, requireAdmin }) {
  const r = express.Router();
  r.use(requireAuth, requireAdmin);

  /* ------------------------------------------------ 模型管理 */
  r.get('/models', async (req, res) => {
    const catalog = loadCatalog();
    const overrides = (await query('SELECT * FROM model_overrides')).rows;
    const byId = new Map(overrides.map((o) => [o.model_id, o]));

    const models = catalog.map((m) => {
      const id = String(m.id);
      const ov = byId.get(id);
      const effectivePrice = ov?.price_credits ?? m.priceCredits ?? null;
      return {
        id,
        name: ov?.display_name || m.name || id,
        catalogName: m.name || id,
        outputTypes: m.outputTypes || [],
        capabilities: m.capabilities || [],
        catalogPrice: m.priceCredits ?? null,
        priceCredits: effectivePrice,
        enabled: ov ? toBool(ov.enabled) : true,
        overridden: !!ov,
        category: ov?.category ?? null,
        note: ov?.note ?? null,
        updatedAt: ov?.updated_at ?? null,
      };
    });

    // 目录里没有、但 override 表里存在的（历史遗留）也列出来，便于清理
    const catalogIds = new Set(models.map((m) => m.id));
    const orphans = overrides
      .filter((o) => !catalogIds.has(o.model_id))
      .map((o) => ({ id: o.model_id, orphan: true, priceCredits: o.price_credits, enabled: toBool(o.enabled) }));

    send(res, 200, {
      models,
      orphans,
      summary: {
        total: models.length,
        enabled: models.filter((m) => m.enabled).length,
        disabled: models.filter((m) => !m.enabled).length,
        overridden: models.filter((m) => m.overridden).length,
      },
    });
  });

  r.patch('/models/:id', async (req, res) => {
    const id = String(req.params.id);
    const catalog = loadCatalog();
    if (!catalog.some((m) => String(m.id) === id) && !req.body?.force) {
      return err(res, 404, '模型不在目录中（确实要写覆盖项请带 force=true）');
    }

    const hasPrice = req.body && Object.prototype.hasOwnProperty.call(req.body, 'priceCredits');
    const hasEnabled = req.body && Object.prototype.hasOwnProperty.call(req.body, 'enabled');
    const hasName = req.body && Object.prototype.hasOwnProperty.call(req.body, 'displayName');
    const hasNote = req.body && Object.prototype.hasOwnProperty.call(req.body, 'note');
    const hasCategory = req.body && Object.prototype.hasOwnProperty.call(req.body, 'category');
    if (!hasPrice && !hasEnabled && !hasName && !hasNote && !hasCategory) {
      return err(res, 400, '没有可更新的字段');
    }
    const CATEGORIES = ['image', 'video', 'audio', 'assistant', 'hidden'];
    if (hasCategory && req.body.category !== null && req.body.category !== '' && !CATEGORIES.includes(String(req.body.category))) {
      return err(res, 400, '展示位置只能是 image / video / audio / assistant / hidden');
    }

    if (hasPrice) {
      const p = Number(req.body.priceCredits);
      if (!Number.isFinite(p) || p < 0 || p > 100000) return err(res, 400, '价格需为 0–100000 的数字');
    }

    const cur = (await query('SELECT * FROM model_overrides WHERE model_id=$1', [id])).rows[0];
    const next = {
      price_credits: hasPrice ? Number(req.body.priceCredits) : cur?.price_credits ?? null,
      enabled: hasEnabled ? (toBool(req.body.enabled) ? 1 : 0) : cur?.enabled ?? 1,
      display_name: hasName ? (req.body.displayName ? String(req.body.displayName).slice(0, 120) : null) : cur?.display_name ?? null,
      note: hasNote ? (req.body.note ? String(req.body.note).slice(0, 300) : null) : cur?.note ?? null,
      category: hasCategory ? (req.body.category ? String(req.body.category) : null) : cur?.category ?? null,
    };

    await query(
      `INSERT INTO model_overrides(model_id,price_credits,enabled,display_name,note,category,updated_at,updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT(model_id) DO UPDATE SET
         price_credits=excluded.price_credits,
         enabled=excluded.enabled,
         display_name=excluded.display_name,
         note=excluded.note,
         category=excluded.category,
         updated_at=excluded.updated_at,
         updated_by=excluded.updated_by`,
      [id, next.price_credits, next.enabled, next.display_name, next.note, next.category, nowIso(), req.user.id]
    );
    await refreshModelOverrides().catch(() => {});

    await audit(req.user.id, 'admin.model.override', id, next);
    send(res, 200, { ok: true, modelId: id, override: next });
  });

  r.delete('/models/:id/override', async (req, res) => {
    const id = String(req.params.id);
    const n = (await query('DELETE FROM model_overrides WHERE model_id=$1', [id])).rowCount;
    await refreshModelOverrides().catch(() => {});
    if (!n) return err(res, 404, '没有该模型的覆盖项');
    await audit(req.user.id, 'admin.model.override.clear', id, {});
    send(res, 200, { ok: true, modelId: id });
  });

  /* ------------------------------------------------ 前端内容总览 */
  // 注意：landing_videos / announcements / site_settings 是从线上库结构直接搬过来的，
  // 列名与直觉不同（见下方注释），这里严格按实际列读写。
  //   landing_videos : slug(主键) / title / video_url / poster_url / duration_sec / updated_at
  //   announcements  : id / title / body / image / active / created_at
  //   site_settings  : key(主键) / value / updated_at
  r.get('/content', async (req, res) => {
    const landingVideos = (await query('SELECT * FROM landing_videos ORDER BY updated_at DESC LIMIT 100')).rows;
    const announcements = (await query('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 100')).rows;
    const blocks = (await query('SELECT * FROM content_blocks ORDER BY slot, sort_order LIMIT 200')).rows;
    const siteSettings = (await query('SELECT * FROM site_settings ORDER BY key LIMIT 200')).rows;
    send(res, 200, { landingVideos, announcements, blocks, siteSettings });
  });

  /* ------------------------------------------------ 落地页视频 */
  r.post('/content/landing-videos', async (req, res) => {
    const slug = String(req.body?.slug || '').trim();
    const videoUrl = String(req.body?.videoUrl || req.body?.url || '').trim();
    if (!slug || !videoUrl) return err(res, 400, 'slug 和 videoUrl 必填');
    const exists = (await query('SELECT 1 FROM landing_videos WHERE slug=$1', [slug])).rowCount;
    if (exists) return err(res, 400, '该 slug 已存在');
    await query(
      `INSERT INTO landing_videos(slug,title,video_url,poster_url,duration_sec,updated_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [slug, req.body?.title ?? null, videoUrl, req.body?.posterUrl ?? null,
       req.body?.durationSec != null ? Number(req.body.durationSec) : null, nowIso()]
    );
    await audit(req.user.id, 'admin.content.landing.create', slug, { slug, videoUrl });
    send(res, 201, { ok: true, slug });
  });

  r.patch('/content/landing-videos/:slug', async (req, res) => {
    const slug = String(req.params.slug);
    const cur = (await query('SELECT * FROM landing_videos WHERE slug=$1', [slug])).rows[0];
    if (!cur) return err(res, 404, '未找到');
    const map = { title: 'title', videoUrl: 'video_url', posterUrl: 'poster_url', durationSec: 'duration_sec' };
    const sets = [];
    const params = [slug];
    for (const [k, col] of Object.entries(map)) {
      if (req.body && Object.prototype.hasOwnProperty.call(req.body, k)) {
        const v = k === 'durationSec'
          ? (req.body[k] == null ? null : Number(req.body[k]))
          : (req.body[k] == null ? null : String(req.body[k]));
        params.push(v);
        sets.push(`${col} = $${params.length}`);
      }
    }
    if (!sets.length) return err(res, 400, '没有可更新的字段');
    params.push(nowIso());
    sets.push(`updated_at = $${params.length}`);
    await query(`UPDATE landing_videos SET ${sets.join(', ')} WHERE slug=$1`, params);
    await audit(req.user.id, 'admin.content.landing.update', slug, req.body);
    send(res, 200, { ok: true });
  });

  r.delete('/content/landing-videos/:slug', async (req, res) => {
    const n = (await query('DELETE FROM landing_videos WHERE slug=$1', [req.params.slug])).rowCount;
    if (!n) return err(res, 404, '未找到');
    await audit(req.user.id, 'admin.content.landing.delete', req.params.slug, {});
    send(res, 200, { ok: true });
  });

  /* ------------------------------------------------ 公告 */
  r.post('/content/announcements', async (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) return err(res, 400, '标题必填');
    const id = cuid();
    await query(
      `INSERT INTO announcements(id,title,body,image,active,created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, title, req.body?.body ?? null, req.body?.image ?? null,
       req.body?.active === false ? 0 : 1, nowIso()]
    );
    await audit(req.user.id, 'admin.content.announcement.create', id, { title });
    send(res, 201, { ok: true, id });
  });

  r.patch('/content/announcements/:id', async (req, res) => {
    const id = String(req.params.id);
    const cur = (await query('SELECT * FROM announcements WHERE id=$1', [id])).rows[0];
    if (!cur) return err(res, 404, '未找到');
    const sets = [];
    const params = [id];
    for (const k of ['title', 'body', 'image']) {
      if (req.body && Object.prototype.hasOwnProperty.call(req.body, k)) {
        params.push(req.body[k] == null ? null : String(req.body[k]));
        sets.push(`${k} = $${params.length}`);
      }
    }
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'active')) {
      params.push(req.body.active ? 1 : 0);
      sets.push(`active = $${params.length}`);
    }
    if (!sets.length) return err(res, 400, '没有可更新的字段');
    await query(`UPDATE announcements SET ${sets.join(', ')} WHERE id=$1`, params);
    await audit(req.user.id, 'admin.content.announcement.update', id, req.body);
    send(res, 200, { ok: true });
  });

  r.delete('/content/announcements/:id', async (req, res) => {
    const n = (await query('DELETE FROM announcements WHERE id=$1', [req.params.id])).rowCount;
    if (!n) return err(res, 404, '未找到');
    await audit(req.user.id, 'admin.content.announcement.delete', req.params.id, {});
    send(res, 200, { ok: true });
  });

  /* ------------------------------------------------ 站点设置（key/value 全局） */
  r.get('/content/site-settings', async (req, res) => {
    const rows = (await query('SELECT * FROM site_settings ORDER BY key')).rows;
    send(res, 200, { settings: rows });
  });

  r.put('/content/site-settings', async (req, res) => {
    const entries = Object.entries(req.body?.settings || {});
    if (!entries.length) return err(res, 400, 'settings 不能为空');
    for (const [k, v] of entries) {
      await query(
        `INSERT INTO site_settings(key,value,updated_at) VALUES ($1,$2,$3)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
        // value 是 NOT NULL：null 会直接撞约束。而且这一列在 PG 里是 JSONB、
        // 在 SQLite 里是 TEXT —— 只有对象过 JSON.stringify、标量直接 String(v)
        // 的话，PG 那条路会收到裸字符串 'abc'，JSONB 列直接抛
        // invalid input syntax for type json。统一 JSON 化，读数时反向 parse。
        [String(k).slice(0, 80), v === undefined ? 'null' : JSON.stringify(v), nowIso()]
      );
    }
    await audit(req.user.id, 'admin.content.settings.update', null, { keys: entries.map(([k]) => k) });
    send(res, 200, { ok: true, count: entries.length });
  });

  /* ------------------------------------------------ 通用内容块（banner / 推荐位） */
  r.post('/content/blocks', async (req, res) => {
    const slot = String(req.body?.slot || '').trim();
    if (!slot) return err(res, 400, 'slot 必填（如 hero-banner / pricing-banner）');
    const id = cuid();
    await query(
      `INSERT INTO content_blocks(id,site_id,slot,title,body,media_url,link_url,sort_order,enabled,updated_at,updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, req.body?.siteId ?? null, slot, req.body?.title ?? null, req.body?.body ?? null,
       req.body?.mediaUrl ?? null, req.body?.linkUrl ?? null, Number(req.body?.sortOrder ?? 0),
       req.body?.enabled === false ? 0 : 1, nowIso(), req.user.id]
    );
    await audit(req.user.id, 'admin.content.block.create', id, { slot });
    send(res, 201, { ok: true, id });
  });

  r.patch('/content/blocks/:id', async (req, res) => {
    const id = String(req.params.id);
    const cur = (await query('SELECT * FROM content_blocks WHERE id=$1', [id])).rows[0];
    if (!cur) return err(res, 404, '未找到');
    const map = { title: 'title', body: 'body', mediaUrl: 'media_url', linkUrl: 'link_url', sortOrder: 'sort_order', slot: 'slot' };
    const sets = [];
    const params = [id];
    for (const [k, col] of Object.entries(map)) {
      if (req.body && Object.prototype.hasOwnProperty.call(req.body, k)) {
        const v = k === 'sortOrder' ? Number(req.body[k]) : req.body[k] == null ? null : String(req.body[k]);
        params.push(v);
        sets.push(`${col} = $${params.length}`);
      }
    }
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'enabled')) {
      params.push(req.body.enabled ? 1 : 0);
      sets.push(`enabled = $${params.length}`);
    }
    if (!sets.length) return err(res, 400, '没有可更新的字段');
    params.push(nowIso(), req.user.id);
    sets.push(`updated_at = $${params.length - 1}`, `updated_by = $${params.length}`);
    await query(`UPDATE content_blocks SET ${sets.join(', ')} WHERE id=$1`, params);
    await audit(req.user.id, 'admin.content.block.update', id, req.body);
    send(res, 200, { ok: true });
  });

  r.delete('/content/blocks/:id', async (req, res) => {
    const n = (await query('DELETE FROM content_blocks WHERE id=$1', [req.params.id])).rowCount;
    if (!n) return err(res, 404, '未找到');
    await audit(req.user.id, 'admin.content.block.delete', req.params.id, {});
    send(res, 200, { ok: true });
  });

  r.get('/prompts', async (_req, res) => {
    const rows = (await query('SELECT * FROM prompts ORDER BY created_at DESC LIMIT 500')).rows;
    send(res, 200, {
      prompts: rows.map((p) => ({
        id: p.id, title: p.title, body: p.body,
        tags: (() => { try { return JSON.parse(p.tags || '[]'); } catch { return []; } })(),
        mediaType: p.media_type, likes: Number(p.likes || 0), uses: Number(p.uses || 0),
        official: !p.user_id, createdAt: p.created_at,
      })),
    });
  });

  r.post('/prompts', async (req, res) => {
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    const mediaType = String(req.body?.mediaType || 'video');
    if (!title || !body) return err(res, 400, '标题与提示词正文必填');
    if (!['video', 'image'].includes(mediaType)) return err(res, 400, '媒体类型不合法');
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 10) : [];
    const id = cuid();
    await query(
      `INSERT INTO prompts(id,user_id,title,body,tags,media_type,likes,uses,created_at)
       VALUES ($1,NULL,$2,$3,$4,$5,0,0,$6)`,
      [id, title.slice(0, 120), body.slice(0, 10000), JSON.stringify(tags), mediaType, nowIso()]
    );
    await audit(req.user.id, 'admin.prompt.create', id, { title, mediaType });
    send(res, 201, { ok: true, id });
  });

  r.patch('/prompts/:id', async (req, res) => {
    const current = (await query('SELECT * FROM prompts WHERE id=$1', [req.params.id])).rows[0];
    if (!current) return err(res, 404, '未找到');
    const title = req.body?.title === undefined ? current.title : String(req.body.title).trim();
    const body = req.body?.body === undefined ? current.body : String(req.body.body).trim();
    const mediaType = req.body?.mediaType === undefined ? current.media_type : String(req.body.mediaType);
    if (!title || !body) return err(res, 400, '标题与提示词正文必填');
    if (!['video', 'image'].includes(mediaType)) return err(res, 400, '媒体类型不合法');
    const tags = req.body?.tags === undefined ? current.tags
      : JSON.stringify((Array.isArray(req.body.tags) ? req.body.tags : []).map((tag) => String(tag).trim()).filter(Boolean).slice(0, 10));
    await query('UPDATE prompts SET title=$2,body=$3,tags=$4,media_type=$5 WHERE id=$1',
      [current.id, title.slice(0, 120), body.slice(0, 10000), tags, mediaType]);
    await audit(req.user.id, 'admin.prompt.update', current.id, { title, mediaType });
    send(res, 200, { ok: true });
  });

  r.delete('/prompts/:id', async (req, res) => {
    const current = (await query('SELECT * FROM prompts WHERE id=$1', [req.params.id])).rows[0];
    if (!current) return err(res, 404, '未找到');
    await query('DELETE FROM prompt_likes WHERE prompt_id=$1', [current.id]);
    await query('DELETE FROM prompts WHERE id=$1', [current.id]);
    await audit(req.user.id, 'admin.prompt.delete', current.id, { title: current.title });
    send(res, 200, { ok: true });
  });

  /**
   * POST /api/admin/model-catalog/import
   * 把上游模型导入站内目录（models.json），并按运营选的位置直接展示。
   * body: { upstreamModel, name?, category, priceCredits?, capabilities? }
   */
  r.post('/model-catalog/import', async (req, res) => {
    const upstreamModel = String(req.body?.upstreamModel || '').trim();
    if (!upstreamModel) return err(res, 400, '缺少 upstreamModel');
    const category = String(req.body?.category || '');
    if (!['image', 'video', 'audio', 'assistant', 'hidden'].includes(category)) {
      return err(res, 400, '展示位置只能是 image / video / audio / assistant / hidden');
    }
    const catalog = loadCatalog();
    const id = upstreamModel;
    if (catalog.some((m) => String(m.id) === id)) return err(res, 409, '目录里已有这个模型');

    const output = { image: 'imageUrl', video: 'videoUrl', audio: 'audioUrl', assistant: 'text' }[category];
    const template =
      catalog.find((m) => (m.outputTypes || []).includes(output)) ||
      catalog.find((m) => (m.outputTypes || []).includes('imageUrl')) ||
      catalog[0];
    if (!template) return err(res, 500, '目录为空，无法推断模型参数');

    const price = Number(req.body?.priceCredits);
    const priceCredits = Number.isFinite(price) && price >= 0 ? price : template.priceCredits ?? 0.8;
    const model = JSON.parse(JSON.stringify(template));
    model.id = id;
    model.name = String(req.body?.name || id).slice(0, 120);
    model.priceCredits = priceCredits;
    model.priceTiers = [{ inputs: {}, priceCredits }];
    model.outputTypes = category === 'assistant' ? template.outputTypes : [output];
    if (Array.isArray(req.body?.capabilities) && req.body.capabilities.length) {
      model.capabilities = req.body.capabilities.map(String).slice(0, 8);
    }

    catalog.push(model);
    const file = path.join(import.meta.dirname, '..', 'data', 'models.json');
    fs.writeFileSync(file, JSON.stringify({ models: catalog }, null, 2));
    requestCatalogReload();

    // 展示位置存在 model_overrides.category；顺手写价格，保持目录一致
    await query(
      `INSERT INTO model_overrides(model_id,price_credits,enabled,display_name,note,category,updated_at,updated_by)
       VALUES ($1,$2,1,NULL,$3,$4,$5,$6)
       ON CONFLICT(model_id) DO UPDATE SET category=excluded.category, updated_at=excluded.updated_at`,
      [id, priceCredits, `imported from ${req.body?.providerId || 'provider'}`, category, nowIso(), req.user.id]
    ).catch(() => {});
    await refreshModelOverrides().catch(() => {});
    await audit(req.user.id, 'admin.model.import', id, { category, priceCredits });

    send(res, 200, { ok: true, model: { id, name: model.name, priceCredits, category } });
  });

  /**
   * POST /api/admin/model-catalog/import-batch
   * body: { providerId?, category, priceCredits, models: [upstreamModel, ...] }
   * 逐个加入站内目录，已存在的跳过；返回 imported / skipped 明细。
   */
  r.post('/model-catalog/import-batch', async (req, res) => {
    const category = String(req.body?.category || '');
    if (!['image', 'video', 'audio', 'assistant', 'hidden'].includes(category)) {
      return err(res, 400, '展示位置只能是 image / video / audio / assistant / hidden');
    }
    const ids = Array.isArray(req.body?.models) ? req.body.models.map(String).slice(0, 200) : [];
    if (!ids.length) return err(res, 400, '没有选择模型');
    const price = Number(req.body?.priceCredits);
    if (!Number.isFinite(price) || price < 0) return err(res, 400, '价格需为非负数字');

    const catalog = loadCatalog();
    const existing = new Set(catalog.map((m) => String(m.id)));
    const output = { image: 'imageUrl', video: 'videoUrl', audio: 'audioUrl', assistant: 'text' }[category];
    const template =
      catalog.find((m) => (m.outputTypes || []).includes(output)) ||
      catalog.find((m) => (m.outputTypes || []).includes('imageUrl')) ||
      catalog[0];
    if (!template) return err(res, 500, '目录为空');

    const imported = [];
    const skipped = [];
    const prefix = String(req.body?.namePrefix || '').trim().slice(0, 40);
    const pretty = (raw) => raw.split(/[-_.\s]+/).filter(Boolean)
      .map((w) => (w.length <= 3 && /^[a-z0-9]+$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
      .join(' ');
    for (const id of ids) {
      if (!id || existing.has(id)) { skipped.push(id); continue; }
      const model = JSON.parse(JSON.stringify(template));
      model.id = id;
      model.name = prefix ? `${prefix} ${id}` : String(req.body?.prettyNames ? pretty(id) : id).slice(0, 120);
      model.priceCredits = price;
      model.priceTiers = [{ inputs: {}, priceCredits: price }];
      model.outputTypes = category === 'assistant' ? template.outputTypes : [output];
      catalog.push(model);
      existing.add(id);
      imported.push(id);
      await query(
        `INSERT INTO model_overrides(model_id,price_credits,enabled,display_name,note,category,updated_at,updated_by)
         VALUES ($1,$2,1,NULL,$3,$4,$5,$6)
         ON CONFLICT(model_id) DO UPDATE SET category=excluded.category, updated_at=excluded.updated_at`,
        [id, price, `batch import from ${req.body?.providerId || 'provider'}`, category, nowIso(), req.user.id]
      ).catch(() => {});
    }

    if (imported.length) {
      const file = path.join(import.meta.dirname, '..', 'data', 'models.json');
      fs.writeFileSync(file, JSON.stringify({ models: catalog }, null, 2));
      requestCatalogReload();
      await refreshModelOverrides().catch(() => {});
      await audit(req.user.id, 'admin.model.import_batch', null, { category, price, count: imported.length });
    }
    send(res, 200, { ok: true, imported: imported.length, skipped: skipped.length, ids: imported });
  });

  return r;
}


