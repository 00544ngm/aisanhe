export const CMS_PAGES = Object.freeze({
  home: ['hero', 'faq', 'cta', 'originals', 'team'],
  about: ['main'],
  help: ['main', 'faq'],
  pricing: ['header', 'tiers', 'notes'],
  navigation: ['main'],
  explore: ['header'],
  tools: ['header'],
  global: ['footer', 'seo'],
  blog: ['main'],
  prompts: ['header'],
  'api-docs': ['header', 'quickstart'],
  referral: ['hero'],
});

export class CmsError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function assertCmsLocation(pageKey, slotKey, locale = 'zh-CN') {
  if (!Object.hasOwn(CMS_PAGES, pageKey)) throw new CmsError(400, '页面不在内容管理注册表中');
  if (!CMS_PAGES[pageKey].includes(slotKey)) throw new CmsError(400, '内容槽位不属于该页面');
  if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(locale)) throw new CmsError(400, '语言代码不合法');
}

export function validateCmsContent(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new CmsError(400, '内容必须是 JSON 对象');
  }
  const serialized = JSON.stringify(value);
  if (Buffer.byteLength(serialized, 'utf8') > 128 * 1024) {
    throw new CmsError(400, '单个内容块不能超过 128KB');
  }
  let nodes = 0;
  const visit = (node, depth) => {
    if (depth > 12 || ++nodes > 1000) throw new CmsError(400, '内容结构过深或字段过多');
    if (typeof node === 'string') {
      if (node.length > 50_000) throw new CmsError(400, '单个文本字段过长');
      return;
    }
    if (node === null || typeof node === 'number' || typeof node === 'boolean') {
      if (typeof node === 'number' && !Number.isFinite(node)) throw new CmsError(400, '数字字段不合法');
      return;
    }
    if (typeof node !== 'object') throw new CmsError(400, '内容含有不支持的字段');
    for (const [key, child] of Object.entries(node)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new CmsError(400, '内容含有保留字段');
      if (key.length > 100) throw new CmsError(400, '字段名过长');
      visit(child, depth + 1);
    }
  };
  visit(value, 0);
  return serialized;
}

export function cmsJson(value, fallback = null) {
  if (value == null) return fallback;
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

export function cmsEntryOf(row) {
  if (!row) return null;
  return {
    id: row.id,
    siteId: row.site_id,
    pageKey: row.page_key,
    slotKey: row.slot_key,
    locale: row.locale,
    status: row.status,
    draft: cmsJson(row.draft, {}),
    published: cmsJson(row.published),
    revision: Number(row.revision),
    publishedRevision: row.published_revision == null ? null : Number(row.published_revision),
    changeNote: row.change_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    publishedBy: row.published_by,
  };
}
