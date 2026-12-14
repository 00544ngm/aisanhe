import { Router } from 'express';
import { signMediaUrl } from '../lib/media-access.js';
import { intParam } from '../lib/query.js';
import {
  pickChatModel,
  resolveChatProviders,
  streamChat,
  toUpstreamMessages,
} from '../lib/chat-upstream.js';

/**
 * 内容域：提示词库（/prompts）+ AI 助手（/chat）+ 社区（/explore）。
 *
 * 挂载方式：`app.use('/api', createContentRouter(ctx))`。
 *
 * 三块都只依赖 q/响应工具/ID 与时间工具，彼此不交叉，
 * 从 server.js 的 1795 行巨石里剥离时零行为变更（对外 JSON 字段与顺序原样保留）。
 */
export function createContentRouter({
  requireAuth,
  optionalAuth,
  q,
  send,
  err,
  cuid,
  now,
  rateLimit,
  REDEEM_WINDOW_MS,
  FAIL,
  BALANCE_UNIT,
  log,
}) {
  const r = Router();

  // ================================================================ 提示词库（/prompts）

  r.get('/prompts', optionalAuth, async (req, res) => {
    const sort = String(req.query.sort || 'hot');
    const type = String(req.query.type || '');
    const qtext = String(req.query.q || '').trim();
    const fav = String(req.query.filter || '') === 'fav';
    const mine = String(req.query.mine || '') === '1';
    const order = sort === 'new' ? 'p.created_at DESC' : 'p.likes DESC, p.created_at DESC';
    const params = [];
    const where = [];
    if (type === 'video' || type === 'image') { params.push(type); where.push(`p.media_type = $${params.length}`); }
    if (qtext) { params.push(`%${qtext}%`); where.push(`(p.title ILIKE $${params.length} OR p.body ILIKE $${params.length})`); }
    if (mine) {
      // 生成页「我的模板」：只列自己保存的，不与社区混在一起
      if (!req.user) return send(res, 200, { prompts: [] });
      params.push(req.user.id);
      where.push(`p.user_id = $${params.length}`);
    }
    if (fav) {
      if (!req.user) return send(res, 200, { prompts: [] });
      params.push(req.user.id);
      where.push(`EXISTS (SELECT 1 FROM prompt_likes l WHERE l.prompt_id = p.id AND l.user_id = $${params.length})`);
    }
    const sql = `SELECT * FROM prompts p ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT 100`;
    let rows = [];
    try { rows = (await q(sql, params)).rows; } catch { rows = (await q(sql.replace(/ILIKE/g, 'LIKE'), params)).rows; }
    send(res, 200, {
      prompts: rows.map((p) => ({
        id: p.id, title: p.title, body: p.body,
        tags: (() => { try { return JSON.parse(p.tags || '[]'); } catch { return []; } })(),
        mediaType: p.media_type, likes: Number(p.likes || 0), uses: Number(p.uses || 0),
        official: !p.user_id, createdAt: p.created_at,
      })),
    });
  });

  r.post('/prompts', requireAuth, async (req, res) => {
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!title || !body) return err(res, 400, '标题和提示词内容必填');
    if (title.length > 80 || body.length > 2000) return err(res, 400, '内容过长');
    const mediaType = ['video', 'image'].includes(String(req.body?.mediaType)) ? String(req.body.mediaType) : 'video';
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.slice(0, 6).map((x) => String(x).slice(0, 16)) : [];
    const id = cuid();
    await q(
      `INSERT INTO prompts(id,user_id,title,body,tags,media_type,likes,uses,created_at)
       VALUES($1,$2,$3,$4,$5,$6,0,0,$7)`,
      [id, req.user.id, title, body, JSON.stringify(tags), mediaType, now()]
    );
    send(res, 201, { prompt: { id, title, body, tags, mediaType, likes: 0, uses: 0, official: false } });
  });

  r.delete('/prompts/:id', requireAuth, async (req, res) => {
    const ret = await q('DELETE FROM prompts WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (!ret.rowCount) return err(res, 404, '模板不存在或无权限删除');
    send(res, 200, { ok: true, id: req.params.id });
  });

  r.post('/prompts/:id/like', requireAuth, async (req, res) => {
    const p = (await q('SELECT id, likes FROM prompts WHERE id = $1', [req.params.id])).rows[0];
    if (!p) return err(res, 404, '未找到');
    const has = (await q('SELECT 1 FROM prompt_likes WHERE user_id = $1 AND prompt_id = $2',
      [req.user.id, p.id])).rowCount > 0;
    if (has) {
      await q('DELETE FROM prompt_likes WHERE user_id = $1 AND prompt_id = $2', [req.user.id, p.id]);
      await q('UPDATE prompts SET likes = CASE WHEN likes > 0 THEN likes - 1 ELSE 0 END WHERE id = $1', [p.id]);
    } else {
      await q('INSERT INTO prompt_likes(user_id, prompt_id) VALUES($1,$2)', [req.user.id, p.id]);
      await q('UPDATE prompts SET likes = likes + 1 WHERE id = $1', [p.id]);
    }
    const row = (await q('SELECT likes FROM prompts WHERE id = $1', [p.id])).rows[0];
    send(res, 200, { ok: true, liked: !has, likes: Number(row.likes || 0) });
  });

  // 计次写入也要鉴权：这条以前是裸的，任何人可以对任意 prompt 刷 uses。
  // 用 optionalAuth 而不是 requireAuth：线上未登录浏览提示词库是正常的，
  // 只是「使用」这个动作要记在某人头上，未登录就不计次（也不报错）。
  r.post('/prompts/:id/use', optionalAuth, async (req, res) => {
    if (!req.user) return send(res, 200, { ok: true, counted: false });
    const p = (await q('SELECT id FROM prompts WHERE id = $1', [req.params.id])).rows[0];
    if (!p) return err(res, 404, '未找到');
    if (!(await rateLimit('prompt-use', `${req.user.id}:${p.id}`, 10, REDEEM_WINDOW_MS)))
      return err(res, 429, FAIL.rateLimited);
    await q('UPDATE prompts SET uses = uses + 1 WHERE id = $1', [p.id]);
    send(res, 200, { ok: true, counted: true });
  });

  // ================================================================ AI 助手（/chat）
  // 线上这一域没有可观测的接口（对话走的是模型服务）。复刻版没有 LLM，因此按等价业务逻辑实现：
  //   - 对话与消息**真实持久化**（chat_conversations / chat_messages）
  //   - 助手回复由本地规则生成，并**明确标注**是复刻版的本地应答，同时尽量给出该用哪个模型的建议
  function localAssistantReply(content, model) {
    const text = String(content || '').trim();
    const hints = [];
    if (/视频|镜头|video|短片/i.test(text)) hints.push('视频类可以到「生成」页挑 MiniMax H3 / Seedance 系列。');
    if (/图|海报|logo|封面|image|画/i.test(text)) hints.push('图像类可以试 GPT Image 2 或 Nano Banana 系列。');
    if (/音频|配音|音乐|音效|audio|语音/i.test(text)) hints.push('音频类有 ElevenLabs 音效模型。');
    if (/超分|增强|清晰|放大|upscale|白膜/i.test(text)) hints.push('画质增强有 vCube 视频增强（约 0.4 积分/次）。');
    const head = `（复刻版本地应答${model ? ` · ${model}` : ''}）已收到你的消息：${text.slice(0, 140)}`;
    const tail = hints.length
      ? `相关能力建议：${hints.join(' ')}`
      : '把主体、场景、镜头和时长说清楚，我可以告诉你该用哪个模型。';
    return `${head}\n\n${tail}`;
  }

  /**
   * 调用真实对话上游并落库；上游不可用时降级为本地规则回复（meta.via 会写明）。
   * 返回可直接下发的助手消息对象。
   */
  /**
   * 对话按 token 扣费。
   *
   * 之前这里**一分钱不收**：上游 LLM 是真调用的（claude 0.9 币/1k tokens、
   * gpt-5.6 1.2 币/1k tokens），每次对话都在烧钱，但 model_pricing 里那些
   * chat 模型的成本/售价从来没被读过。改成按结算用量扣。
   *
   * 口径：
   *   - 单价取 model_pricing.sell_price（单位「币 / 1k tokens」）
   *   - 用量优先 total_tokens，没有就 prompt+completion 相加
   *   - 换算成 credits（1 币 = BALANCE_UNIT credits），最少扣 1 credit，
   *     避免极短回复算出 0 之后免费无限刷
   *   - 上游降级到本地规则回复时不收费（没走上游就不该收钱）
   *   - 余额不够不拦对话（回复已经生成了），只记账并标 out_of_credits，
   *     由前端提示；余额变负数在下面的 SQL 里做保护，不允许扣成负值
   */
  async function billChat(userId, model, usage) {
    if (!userId || !usage) return null;
    const tokens = Number(usage.total_tokens)
      || (Number(usage.prompt_tokens) || 0) + (Number(usage.completion_tokens) || 0);
    if (!Number.isFinite(tokens) || tokens <= 0) return null;
    const row = (await q(
      `SELECT sell_price, unit FROM model_pricing
        WHERE upstream_model = $1 AND status = 'active' AND sell_price IS NOT NULL`,
      [String(model)],
    )).rows[0];
    if (!row) return { model, tokens, credits: 0, note: '该模型未配置价格，本次未计费' };
    const per1k = Number(row.sell_price);
    if (!Number.isFinite(per1k) || per1k <= 0) return null;
    const unit = String(row.unit || '1k_tokens');
    // 目前只按 1k_tokens 计价；换成别的单位（比如 per_call）时这里要跟着改
    const credits = unit === '1k_tokens'
      ? Math.max(1, Math.round((tokens / 1000) * per1k * BALANCE_UNIT))
      : Math.max(1, Math.round(per1k * BALANCE_UNIT));
    try {
      // 不允许扣成负数：余额不足就只扣到 0，并标记出来
      const upd = await q(
        `UPDATE users SET credits = GREATEST(0, credits - $2), updated_at = now()
          WHERE id = $1 RETURNING credits`,
        [userId, credits],
      );
      const balance = upd.rows[0]?.credits ?? null;
      await q(
        `INSERT INTO credit_logs(id, user_id, delta, balance, kind, ref_id, meta)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [cuid(), userId, -credits, balance, 'chat', null, JSON.stringify({ model, tokens, credits })],
      ).catch(() => {});
      return { model, tokens, credits, balance, out_of_credits: balance === 0 };
    } catch (e) {
      log?.error?.('chat.billing.failed', { err: e?.message });
      return { model, tokens, credits, error: String(e?.message || e) };
    }
  }

  async function replyAndPersist(c, content, isFirst, opts = {}) {
    const { signal, onDelta, onFallback, excludeId, userId } = opts;
    const model = pickChatModel(c.model);
    const history = (await q(
      `SELECT role, content FROM chat_messages
       WHERE conversation_id = $1 AND ($2::text IS NULL OR id <> $2::text)
       ORDER BY created_at ASC LIMIT 200`,
      [c.id, excludeId ?? null]
    )).rows;
    const messages = toUpstreamMessages(history, content);

    let text = '';
    let meta;
    try {
      const providers = await resolveChatProviders(q);
      if (!providers.length) throw new Error('未配置可用的对话上游');
      const out = await streamChat({ providers, model, messages, onDelta: onDelta ?? (() => {}), signal, extra: { reasoning_effort: 'low' } });
      text = out.text;
      meta = { via: 'upstream', provider: out.provider, model: out.model, usage: out.usage ?? null };
      /* 只有真走了上游才收费；降级到本地规则时不收（见 catch 分支） */
      const bill = await billChat(userId, out.model || model, out.usage);
      if (bill) meta.billing = bill;
    } catch (error) {
      const message = String(error?.message || error);
      if (signal?.aborted || /aborted/i.test(message)) throw error;
      onFallback?.(message);
      text = localAssistantReply(content, model).replace('（复刻版本地应答', '（本地降级应答');
      meta = { via: 'replica-local-reply', model, error: message.slice(0, 200) };
    }

    const id = cuid();
    const at = now();
    await q(
      `INSERT INTO chat_messages(id, conversation_id, role, content, meta, created_at) VALUES ($1,$2,'assistant',$3,$4,$5)`,
      [id, c.id, text, JSON.stringify(meta), at]
    );
    await q('UPDATE chat_conversations SET updated_at = $2 WHERE id = $1', [c.id, at]);
    return { id, role: 'assistant', content: text, meta: JSON.stringify(meta), createdAt: at };
  }

  async function chatConvView(c) {    const last = (await q(
      'SELECT content, role, created_at FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 1',
      [c.id]
    )).rows[0];
    const count = (await q('SELECT count(*) AS n FROM chat_messages WHERE conversation_id = $1', [c.id])).rows[0].n;
    return {
      id: c.id, title: c.title, model: c.model ?? null,
      messageCount: Number(count || 0),
      lastMessage: last ? String(last.content).slice(0, 80) : null,
      lastRole: last?.role ?? null,
      createdAt: c.created_at, updatedAt: c.updated_at,
    };
  }

  r.get('/chat/conversations', requireAuth, async (req, res) => {
    const rows = (await q(
      'SELECT * FROM chat_conversations WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 100', [req.user.id]
    )).rows;
    const conversations = [];
    for (const c of rows) conversations.push(await chatConvView(c));
    send(res, 200, { conversations });
  });

  r.post('/chat/conversations', requireAuth, async (req, res) => {
    const title = req.body?.title ? String(req.body.title).slice(0, 80) : '新对话';
    const model = req.body?.model ? String(req.body.model).slice(0, 60) : null;
    const id = cuid();
    await q(
      `INSERT INTO chat_conversations(id, user_id, title, model, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$5)`, [id, req.user.id, title, model, now()]
    );
    const row = (await q('SELECT * FROM chat_conversations WHERE id = $1', [id])).rows[0];
    send(res, 201, { conversation: await chatConvView(row) });
  });

  r.get('/chat/conversations/:id', requireAuth, async (req, res) => {
    const c = (await q(
      'SELECT * FROM chat_conversations WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]
    )).rows[0];
    if (!c) return err(res, 404, '未找到');
    const msgs = (await q(
      'SELECT * FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC LIMIT 500', [c.id]
    )).rows;
    send(res, 200, {
      conversation: await chatConvView(c),
      messages: msgs.map((m) => ({ id: m.id, role: m.role, content: m.content, meta: m.meta ?? null, createdAt: m.created_at })),
    });
  });

  r.post('/chat/conversations/:id/messages', requireAuth, async (req, res) => {
    const c = (await q(
      'SELECT * FROM chat_conversations WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]
    )).rows[0];
    if (!c) return err(res, 404, '未找到');
    const content = String(req.body?.content || '').trim();
    if (!content) return err(res, 400, '消息不能为空');
    if (content.length > 4000) return err(res, 400, '消息过长');
    const attachments = (Array.isArray(req.body?.attachments) ? req.body.attachments : [])
      .slice(0, 4)
      .map((item) => ({ url: String(item?.url || ''), name: String(item?.name || '图片').slice(0, 200), mime: String(item?.mime || '') }))
      .filter((item) => /^\/uploads\/[a-f0-9]+\.(?:png|jpe?g|webp|gif)$/i.test(item.url));
    const userMsgId = cuid();
    const at = now();
    await q(
      `INSERT INTO chat_messages(id, conversation_id, role, content, meta, created_at) VALUES ($1,$2,'user',$3,$4,$5)`,
      [userMsgId, c.id, content, attachments.length ? JSON.stringify({ attachments }) : null, at]
    );
    // 首条消息用作用户问题当作标题
    const isFirst = (await q('SELECT count(*) AS n FROM chat_messages WHERE conversation_id = $1', [c.id])).rows[0].n <= 1;
    const saved = await replyAndPersist(c, content, isFirst, { excludeId: userMsgId, userId: req.user.id });
    send(res, 201, {
      userMessage: { id: userMsgId, role: 'user', content, meta: attachments.length ? JSON.stringify({ attachments }) : null, createdAt: at },
      assistantMessage: { id: saved.id, role: 'assistant', content: saved.content, meta: saved.meta, createdAt: saved.createdAt },
    });
  });

  // 流式对话：先落用户消息，再逐段下发 delta，最后落库助手消息。
  // 事件（每行 `data: <json>`）：user / delta / fallback / done / error。
  r.post('/chat/conversations/:id/messages/stream', requireAuth, async (req, res) => {
    const c = (await q(
      'SELECT * FROM chat_conversations WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]
    )).rows[0];
    if (!c) return err(res, 404, '未找到');
    const content = String(req.body?.content || '').trim();
    if (!content) return err(res, 400, '消息不能为空');
    if (content.length > 4000) return err(res, 400, '消息过长');
    const attachments = (Array.isArray(req.body?.attachments) ? req.body.attachments : [])
      .slice(0, 4)
      .map((item) => ({ url: String(item?.url || ''), name: String(item?.name || '图片').slice(0, 200), mime: String(item?.mime || '') }))
      .filter((item) => /^\/uploads\/[a-f0-9]+\.(?:png|jpe?g|webp|gif)$/i.test(item.url));

    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    const flush = (event) => res.write(`data: ${JSON.stringify(event)}\n\n`);
    const ctrl = new AbortController();
    res.on('close', () => ctrl.abort());

    const userMsgId = cuid();
    const at = now();
    try {
      await q(
        `INSERT INTO chat_messages(id, conversation_id, role, content, meta, created_at) VALUES ($1,$2,'user',$3,$4,$5)`,
        [userMsgId, c.id, content, attachments.length ? JSON.stringify({ attachments }) : null, at]
      );
      const isFirst = (await q('SELECT count(*) AS n FROM chat_messages WHERE conversation_id = $1', [c.id])).rows[0].n <= 1;
      if (isFirst) {
        await q('UPDATE chat_conversations SET title = $2, updated_at = $3 WHERE id = $1', [c.id, content.slice(0, 40), now()]);
      }
      flush({
        type: 'user',
        message: { id: userMsgId, role: 'user', content, meta: attachments.length ? JSON.stringify({ attachments }) : null, createdAt: at },
      });

      const saved = await replyAndPersist(c, content, isFirst, {
        signal: ctrl.signal,
        excludeId: userMsgId,
        userId: req.user.id,
        onDelta: (text) => flush({ type: 'delta', text }),
        onFallback: (reason) => flush({ type: 'fallback', reason }),
      });
      flush({ type: 'done', message: saved });
    } catch (error) {
      // 已经写出响应头，只能用事件报错，不能改状态码。
      flush({ type: 'error', error: error?.message || '生成失败' });
    } finally {
      res.end();
    }
  });

  r.delete('/chat/conversations/:id', requireAuth, async (req, res) => {
    const c = (await q(
      'SELECT id FROM chat_conversations WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]
    )).rows[0];
    if (!c) return err(res, 404, '未找到');
    await q('DELETE FROM chat_messages WHERE conversation_id = $1', [c.id]);
    await q('DELETE FROM chat_conversations WHERE id = $1', [c.id]);
    send(res, 200, { ok: true, id: c.id });
  });

  // ================================================================ 社区（/explore）
  // 线上是服务端渲染的公开作品流；这里用跨用户、已完成且有结果的生成记录构造同一形状，
  // 点赞写到已有的 likes 表（user_id + target_id）。
  // 社区分类：只有能落到真实字段上的才做筛选，避免抓到站分类名点下去把列表清空。
  const EXPLORE_PILL_FILTERS = {
    图片: "g.output_type IN ('image', 'imageUrl')",
    视频: "g.output_type IN ('video', 'videoUrl')",
    音频: "g.output_type IN ('audio', 'audioUrl')",
    精选: '(SELECT count(*) FROM likes WHERE target_id = g.id) >= 5',
  };
  r.get('/explore', requireAuth, async (req, res) => {
    try {
      const limit = intParam(req.query.limit, { fallback: 40, min: 1, max: 100 });
      const pill = typeof req.query.pill === 'string' ? req.query.pill.trim() : '';
      const filter = Object.prototype.hasOwnProperty.call(EXPLORE_PILL_FILTERS, pill)
        ? EXPLORE_PILL_FILTERS[pill]
        : null;
      const nowIso = new Date().toISOString();
      const rows = (await q(
        `SELECT g.id, g.user_id, g.model, g.prompt, g.output_type, g.ratio, g.duration,
                g.result_url, g.thumb_url, g.created_at,
                u.name AS author_name, u.avatar AS author_avatar,
                (SELECT count(*) FROM likes WHERE target_id = g.id) AS like_count,
                (SELECT count(*) FROM likes WHERE target_id = g.id AND user_id = $1) AS liked
           FROM generations g JOIN users u ON u.id = g.user_id
          WHERE g.deleted_at IS NULL AND g.media_deleted_at IS NULL AND g.result_url IS NOT NULL
          AND (g.media_expires_at IS NULL OR g.media_expires_at > $4)
          AND ($3::text IS NULL OR u.site_id = $3::text OR u.site_id IS NULL)
          ${filter ? `AND ${filter}` : ''}
          ORDER BY g.created_at DESC LIMIT $2`, [req.user.id, limit, req.site?.id ?? null, nowIso]
      )).rows;
      send(res, 200, {
        items: rows.map((x) => ({
          id: x.id, authorId: x.user_id, authorName: x.author_name, authorAvatar: signMediaUrl(x.author_avatar),
          title: String(x.prompt || x.model || x.id).slice(0, 120),
          model: x.model, outputType: x.output_type, ratio: x.ratio,
          duration: x.duration == null ? null : Number(x.duration),
          resultUrl: signMediaUrl(x.result_url), thumbUrl: signMediaUrl(x.thumb_url),
          featured: Number(x.like_count || 0) >= 5,
          likeCount: Number(x.like_count || 0),
          liked: Number(x.liked || 0) > 0,
          createdAt: x.created_at,
        })),
        total: rows.length,
      });
    } catch (e) {
      console.error('explore.feed_failed', e?.message || e);
      err(res, 500, '社区作品加载失败');
    }
  });

  // 点赞 / 取消点赞（幂等切换）
  r.post('/explore/:id/like', requireAuth, async (req, res) => {
    const gen = (await q(
      'SELECT id FROM generations WHERE id = $1 AND deleted_at IS NULL', [req.params.id]
    )).rows[0];
    if (!gen) return err(res, 404, '未找到');
    const existing = (await q(
      'SELECT 1 FROM likes WHERE user_id = $1 AND target_id = $2', [req.user.id, req.params.id]
    )).rowCount > 0;
    if (existing) {
      await q('DELETE FROM likes WHERE user_id = $1 AND target_id = $2', [req.user.id, req.params.id]);
    } else {
      await q('INSERT INTO likes(user_id, target_id, created_at) VALUES ($1,$2,$3)',
        [req.user.id, req.params.id, now()]);
    }
    const n = (await q('SELECT count(*) AS n FROM likes WHERE target_id = $1', [req.params.id])).rows[0].n;
    send(res, 200, { liked: !existing, likeCount: Number(n) });
  });

  return r;
}
