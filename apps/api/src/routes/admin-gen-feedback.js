import express from 'express';
import { ensureGenFeedbackTable } from './ecomm.js';
import { signMediaUrl } from '../lib/media-access.js';

/**
 * 管理台：生图质量反馈（👍/👎 + 截图 + 厂商/模型/参数/提示词/原图/成品图全量溯源）
 * 挂载在 /api/admin 下，复用 admin.js 的 requireAuth + requireAdmin + audit。
 */
export function createAdminGenFeedbackRouter({ q, send, err, audit }) {
  const r = express.Router();

  r.get('/gen-feedbacks', async (req, res) => {
    try {
      await ensureGenFeedbackTable(q);
      const rating = req.query?.rating === 'up' ? 'up' : req.query?.rating === 'down' ? 'down' : '';
      const limit = Math.min(200, Math.max(1, Number(req.query?.limit) || 100));
      const sql = rating
        ? 'SELECT * FROM generation_feedbacks WHERE rating = $1 ORDER BY created_at DESC LIMIT $2'
        : 'SELECT * FROM generation_feedbacks ORDER BY created_at DESC LIMIT $1';
      const args = rating ? [rating, limit] : [limit];
      const { rows } = await q(sql, args);

      const signIfLocal = (u) => {
        if (!u || typeof u !== 'string') return '';
        if (/^(https?:|data:)/i.test(u)) return u;
        return signMediaUrl(u);
      };
      const parseJson = (v, fallback) => {
        if (v == null) return fallback;
        if (typeof v !== 'string') return v;
        try { return JSON.parse(v); } catch { return fallback; }
      };

      const items = (rows || []).map((row) => ({
        id: row.id,
        generationId: row.generation_id,
        userId: row.user_id,
        userEmail: row.user_email,
        rating: row.rating,
        tags: parseJson(row.tags, []),
        note: row.note || '',
        screenshots: parseJson(row.screenshots, []).map(signIfLocal).filter(Boolean),
        model: row.model || '',
        modelName: row.model_name || row.model || '',
        provider: row.provider || '',
        upstreamTaskId: row.upstream_task_id || '',
        prompt: row.prompt || '',
        params: parseJson(row.params, {}),
        referenceUrls: parseJson(row.reference_urls, []).map(signIfLocal).filter(Boolean),
        resultUrl: signIfLocal(row.result_url),
        status: row.status || 'open',
        createdAt: row.created_at,
      }));
      const upCount = items.filter((i) => i.rating === 'up').length;
      const downCount = items.filter((i) => i.rating === 'down').length;
      const openCount = items.filter((i) => i.status === 'open').length;
      send(res, 200, { ok: true, items, counts: { total: items.length, up: upCount, down: downCount, open: openCount } });
    } catch (e) {
      err(res, 500, '读取生图反馈失败：' + (e?.message || e));
    }
  });

  r.patch('/gen-feedbacks/:id', async (req, res) => {
    const id = String(req.params.id || '');
    const status = String(req.body?.status || '').trim();
    if (!['open', 'resolved', 'ignored'].includes(status)) return err(res, 400, '状态不合法');
    try {
      await ensureGenFeedbackTable(q);
      await q('UPDATE generation_feedbacks SET status = $2 WHERE id = $1', [id, status]);
      await audit(req.user?.id, 'gen_feedback.status', id, { status });
      send(res, 200, { ok: true });
    } catch (e) {
      err(res, 500, '更新反馈状态失败');
    }
  });

  return r;
}
