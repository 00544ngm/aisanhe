import fs from 'node:fs';
import path from 'node:path';

/**
 * 统一的本地媒体文件存在性校验与过期图自愈过滤。
 * 供「我的资产」(/api/user/history) 与「电商画布」(/api/history) 共用，避免两处逻辑分叉。
 */
export const DEFAULT_VAR_DIR = path.join(import.meta.dirname, '..', '..', '..', 'var');

export function localMediaExists(url, varDir = DEFAULT_VAR_DIR) {
  const m = /^\/media-cache\/([a-zA-Z0-9._-]+)$/.exec(String(url || '').split('?')[0]);
  if (!m) return true;
  return fs.existsSync(path.join(varDir, 'media-cache', m[1]));
}

/**
 * 过滤掉磁盘文件已丢失的旧生成记录，并在后台自愈补标 media_deleted_at，
 * 避免前端画布或资产页出现 404 破图与满屏 alt 提示词文字。
 */
export function filterAliveGenerations(rows, { q, nowIso = new Date().toISOString(), varDir = DEFAULT_VAR_DIR, onlyCheckDone = false } = {}) {
  const alive = [];
  for (const row of rows || []) {
    const shouldCheck = onlyCheckDone ? row.status === 'done' : true;
    if (shouldCheck && row.result_url && !localMediaExists(row.result_url, varDir)) {
      if (q) {
        q('UPDATE generations SET media_deleted_at = $2 WHERE id = $1 AND media_deleted_at IS NULL', [row.id, nowIso]).catch(() => {});
      }
      continue;
    }
    alive.push(row);
  }
  return alive;
}
