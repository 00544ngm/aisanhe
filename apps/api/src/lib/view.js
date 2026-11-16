/**
 * 数据库行 → 对外 JSON 投影。
 *
 * 拆出来的理由：`genOf` 被 user（历史列表）与 generate（提交/详情/回收站）两域共用，
 * `profileOf` 被 user 域内部多处共用。留在 server.js 里会导致拆路由时两处各抄一份，
 * 一旦线上字段名调整就会分叉。这里集中一处，两域都 import 它。
 *
 * 两个投影都只读入参、不碰数据库；`profileOf` 需要查统计，所以由调用方注入 `q`。
 */

import { signMediaUrl } from './media-access.js';

/** Generation 行 → 驼峰对象（字段名与线上网页端一致，前端直接读） */
export function genOf(g) {
  return {
    id: g.id, type: g.type, model: g.model, prompt: g.prompt, status: g.status, error: g.error,
    progress: g.progress, resultUrl: signMediaUrl(g.result_url), resultUrls: g.result_urls, thumbUrl: signMediaUrl(g.thumb_url),
    /* 失败原因分类：前端据此给「换个模型 / 改提示词 / 稍后重试」的不同建议，
       否则所有失败都显示同一句话，用户不知道下一步该干什么。 */
    errorKind: g.error_kind ?? null,
    outputType: g.output_type, ratio: g.ratio, quality: g.quality, duration: g.duration,
    cost: g.cost_credits, projectId: g.project_id, createdAt: g.created_at,
    completedAt: g.completed_at, updatedAt: g.updated_at, deletedAt: g.deleted_at,
    referenceUrls: g.reference_urls ? JSON.stringify(g.reference_urls) : null,
    mediaExpiresAt: g.media_expires_at, mediaDeletedAt: g.media_deleted_at,
    resubmitCount: g.resubmit_count, isFavorite: !!g.is_favorite,
  };
}

/** users 行 → 个人资料对象（含三条聚合计数） */
export function makeProfileOf(q) {
  return async function profileOf(u) {
    const c = await q(
      `SELECT (SELECT count(*) FROM generations WHERE user_id=$1 AND deleted_at IS NULL)::int AS g,
              (SELECT count(*) FROM posts WHERE user_id=$1)::int AS p,
              (SELECT count(*) FROM likes WHERE user_id=$1)::int AS l`, [u.id]
    );
    return {
      id: u.id, name: u.name, email: u.email, phone: u.phone, avatar: u.avatar,
      credits: u.credits, plan: u.plan, createdAt: u.created_at,
      _count: { generations: c.rows[0].g, posts: c.rows[0].p, likes: c.rows[0].l },
    };
  };
}
