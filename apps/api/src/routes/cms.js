import express from 'express';
import crypto from 'node:crypto';
import { log } from '../log.js';
import { assertCmsLocation, CmsError, cmsEntryOf, cmsJson, CMS_PAGES, validateCmsContent } from '../lib/cms.js';

const nowIso = () => new Date().toISOString();
const GLOBAL_SITE = '__global__';

function routeOf(res, fn) {
  return Promise.resolve().then(fn).catch((error) => {
    const status = error instanceof CmsError ? error.status : 500;
    if (status === 500) log.error('cms.request.failed', { message: error?.message });
    res.status(status).json({ error: status === 500 ? '服务器错误' : error.message });
  });
}

async function entryById(q, id) {
  return (await q('SELECT * FROM cms_entries WHERE id=$1', [id])).rows[0];
}

async function revisionOf(c, id) {
  const row = await entryById(c.query, id);
  if (!row) throw new CmsError(404, '内容不存在');
  return row;
}

async function addRevision(c, entry, content, status, actorId, note) {
  const at = nowIso();
  const nextRevision = Number(entry.revision) + 1;
  const serialized = validateCmsContent(content);
  const published = status === 'published';
  const result = await c.query(
    `UPDATE cms_entries SET draft=$2, published=CASE WHEN $3 THEN $2 ELSE published END,
       status=CASE WHEN $3 THEN 'published' ELSE status END,
       revision=$4, published_revision=CASE WHEN $3 THEN $4 ELSE published_revision END,
       change_note=$5, updated_at=$6, updated_by=$7,
       published_at=CASE WHEN $3 THEN $6 ELSE published_at END,
       published_by=CASE WHEN $3 THEN $7 ELSE published_by END
     WHERE id=$1 AND revision=$8`,
    [entry.id, serialized, published, nextRevision, note || null, at, actorId, entry.revision],
  );
  if (!result.rowCount) throw new CmsError(409, '内容已被其他人修改，请刷新后重试');
  await c.query(
    `INSERT INTO cms_revisions(id,entry_id,revision,status,content,actor_id,note,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [entry.id + ':' + nextRevision, entry.id, nextRevision, status, serialized, actorId, note || null, at],
  );
  return { revision: nextRevision, at };
}

async function audit(c, actorId, action, target, detail) {
  await c.query(
    'INSERT INTO audit_logs(id,actor_id,action,target,detail,created_at) VALUES ($1,$2,$3,$4,$5,$6)',
    [crypto.randomUUID(), actorId, action, target, JSON.stringify(detail), nowIso()],
  );
}

export function createPublicCmsRouter({ q, resolveSite }) {
  const router = express.Router();
  router.get('/:pageKey', (req, res) => routeOf(res, async () => {
    const pageKey = String(req.params.pageKey);
    if (!Object.hasOwn(CMS_PAGES, pageKey)) throw new CmsError(404, '页面不存在');
    const locale = typeof req.query.locale === 'string' ? req.query.locale : 'zh-CN';
    if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(locale)) throw new CmsError(400, '语言代码不合法');
    const site = await resolveSite(req);
    const siteId = site?.id || GLOBAL_SITE;
    const rows = (await q(
      `SELECT * FROM cms_entries WHERE page_key=$1 AND locale=$2 AND status='published'
       AND site_id IN ($3,$4) ORDER BY site_id,slot_key`,
      [pageKey, locale, GLOBAL_SITE, siteId],
    )).rows;
    const entries = {};
    const revisions = {};
    for (const row of rows) {
      entries[row.slot_key] = cmsJson(row.published, {});
      revisions[row.slot_key] = Number(row.published_revision);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ pageKey, locale, entries, revisions });
  }));
  return router;
}

export function createAdminCmsRouter({ requireAuth, requireAdmin, q, tx, cuid }) {
  const router = express.Router();
  router.use(requireAuth, requireAdmin);

  router.get('/registry', (_req, res) => res.json({ pages: CMS_PAGES }));
  router.get('/entries', (req, res) => routeOf(res, async () => {
    const conditions = [];
    const params = [];
    if (req.query.pageKey) {
      params.push(String(req.query.pageKey));
      conditions.push(`page_key=$${params.length}`);
    }
    if (req.query.status) {
      const status = String(req.query.status);
      if (!['draft', 'published', 'archived'].includes(status)) throw new CmsError(400, '状态不合法');
      params.push(status);
      conditions.push(`status=$${params.length}`);
    }
    const rows = (await q(
      `SELECT * FROM cms_entries ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}
       ORDER BY page_key,slot_key,site_id,locale LIMIT 500`,
      params,
    )).rows;
    res.json({ entries: rows.map(cmsEntryOf) });
  }));

  router.post('/entries', (req, res) => routeOf(res, async () => {
    const { pageKey, slotKey, locale = 'zh-CN', siteId = GLOBAL_SITE, content, changeNote } = req.body || {};
    assertCmsLocation(String(pageKey), String(slotKey), String(locale));
    if (!/^(?:__global__|[a-zA-Z0-9_-]{1,80})$/.test(String(siteId))) throw new CmsError(400, '站点 ID 不合法');
    const serialized = validateCmsContent(content);
    const duplicate = await q(
      'SELECT id FROM cms_entries WHERE site_id=$1 AND page_key=$2 AND slot_key=$3 AND locale=$4',
      [siteId, pageKey, slotKey, locale],
    );
    if (duplicate.rowCount) throw new CmsError(409, '该页面槽位已存在，请直接编辑');
    const id = cuid();
    const at = nowIso();
    await tx(async (c) => {
      await c.query(
        `INSERT INTO cms_entries(id,site_id,page_key,slot_key,locale,status,draft,revision,change_note,
          created_at,updated_at,created_by,updated_by)
         VALUES ($1,$2,$3,$4,$5,'draft',$6,1,$7,$8,$8,$9,$9)`,
        [id, siteId, pageKey, slotKey, locale, serialized, changeNote || '创建草稿', at, req.user.id],
      );
      await c.query(
        `INSERT INTO cms_revisions(id,entry_id,revision,status,content,actor_id,note,created_at)
         VALUES ($1,$2,1,'draft',$3,$4,$5,$6)`,
        [id + ':1', id, serialized, req.user.id, changeNote || '创建草稿', at],
      );
      await audit(c, req.user.id, 'admin.cms.create', id, { pageKey, slotKey, locale, siteId });
    });
    const entry = await entryById(q, id);
    res.status(201).json({ entry: cmsEntryOf(entry) });
  }));

  router.patch('/entries/:id', (req, res) => routeOf(res, async () => {
    const content = req.body?.content;
    validateCmsContent(content);
    await tx(async (c) => {
      const entry = await revisionOf(c, req.params.id);
      const saved = await addRevision(c, entry, content, 'draft', req.user.id, String(req.body?.changeNote || '保存草稿').slice(0, 200));
      await audit(c, req.user.id, 'admin.cms.draft', entry.id, { revision: saved.revision });
    });
    res.json({ entry: cmsEntryOf(await entryById(q, req.params.id)) });
  }));

  router.post('/entries/:id/publish', (req, res) => routeOf(res, async () => {
    await tx(async (c) => {
      const entry = await revisionOf(c, req.params.id);
      const saved = await addRevision(c, entry, cmsJson(entry.draft, {}), 'published', req.user.id, String(req.body?.changeNote || '发布').slice(0, 200));
      await audit(c, req.user.id, 'admin.cms.publish', entry.id, { revision: saved.revision });
    });
    res.json({ entry: cmsEntryOf(await entryById(q, req.params.id)) });
  }));

  router.post('/entries/:id/unpublish', (req, res) => routeOf(res, async () => {
    await tx(async (c) => {
      const entry = await revisionOf(c, req.params.id);
      const result = await c.query(
        `UPDATE cms_entries SET status='archived',published=NULL,published_revision=NULL,published_at=NULL,
           published_by=NULL,updated_at=$2,updated_by=$3 WHERE id=$1`,
        [entry.id, nowIso(), req.user.id],
      );
      if (!result.rowCount) throw new CmsError(404, '内容不存在');
      await audit(c, req.user.id, 'admin.cms.unpublish', entry.id, { previousRevision: entry.published_revision });
    });
    res.json({ entry: cmsEntryOf(await entryById(q, req.params.id)) });
  }));

  router.get('/entries/:id/revisions', (req, res) => routeOf(res, async () => {
    const entry = await entryById(q, req.params.id);
    if (!entry) throw new CmsError(404, '内容不存在');
    const rows = (await q(
      'SELECT * FROM cms_revisions WHERE entry_id=$1 ORDER BY revision DESC LIMIT 100',
      [entry.id],
    )).rows;
    res.json({ revisions: rows.map((row) => ({
      revision: Number(row.revision), status: row.status, content: cmsJson(row.content, {}),
      actorId: row.actor_id, note: row.note, createdAt: row.created_at,
    })) });
  }));

  router.post('/entries/:id/revisions/:revision/restore', (req, res) => routeOf(res, async () => {
    await tx(async (c) => {
      const entry = await revisionOf(c, req.params.id);
      const revision = Number(req.params.revision);
      if (!Number.isInteger(revision) || revision < 1) throw new CmsError(400, '版本号不合法');
      const previous = (await c.query(
        'SELECT * FROM cms_revisions WHERE entry_id=$1 AND revision=$2',
        [entry.id, revision],
      )).rows[0];
      if (!previous) throw new CmsError(404, '历史版本不存在');
      const saved = await addRevision(c, entry, cmsJson(previous.content, {}), 'draft', req.user.id, `从版本 ${revision} 恢复为草稿`);
      await audit(c, req.user.id, 'admin.cms.restore', entry.id, { from: revision, revision: saved.revision });
    });
    res.json({ entry: cmsEntryOf(await entryById(q, req.params.id)) });
  }));

  return router;
}
