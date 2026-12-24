import { sellForSync } from '../lib/pricing.js';
import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { optimizePrompt } from '../lib/prompt.js';
import { applyNegativeConstraint } from '../lib/negative.js';
import { modelCatalog, applyOverride } from '../lib/model-price.js';
import { ensureVideoQuotaTable, checkMediaQuota, getUserVideoQuota } from '../lib/video-quota.js';

function loadModelSamples() {
  try {
    const p = path.join(import.meta.dirname, '..', '..', 'data', 'model-samples.json');
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch { /* ignore */ }
  return {};
}

/**
 * 生成域：模型目录 / 历史 / 提交 / 状态查询 / 回收站 / 提示词优化（9 条）。
 *
 * 计费三段式在这里体现：`priceCreditsOf` 先算价 → `charge` 在事务里扣款 → 失败时 pipeline 退款。
 * 提交路径必须用事务包住「建任务 + 扣款 + 写幂等键」，否则扣了款没建任务、或幂等键写失败，
 * 都会让用户花钱买到一个不存在的任务。
 */
export function createGenerateRouter(ctx) {
  const {
    requireAuth, q, send, err, MODELS, FAIL, genOf, priceCreditsOf,
    tx, cuid, charge, emitToUser, enqueue, failAndRefund, log, rateLimit,
  } = ctx;

  const r = Router();

  r.get('/generate/models', requireAuth, async (req, res) => {
    // 管理台改价 / 停用 / 改名要立即反映到生成页
    const models = await modelCatalog(MODELS).catch(() => MODELS);
    /* 给每个模型附上它实际走哪条「路线」（providers.route_label）。
       前端模型弹窗的筛选就靠这个，只显示路线编号，不出现厂商名。
       一个模型可能被多条渠道覆盖，按 providers 的上线顺序先到先得 ——
       与 pipeline.pickProviders 的优先顺序一致，所以看到的就是它真正会走的线。 */
    let routeOfModel = new Map();
    const refCapableModels = new Set();
    const hasProviderForModel = new Set();
    const REF_CAPABLE_STYLES = new Set(['volcengine', 'catsapi', 'wangpai-v1', 'toapis']);
    try {
      const { rows } = await q(
        `SELECT id, style, COALESCE(NULLIF(route_label, ''), name) AS route, models
           FROM providers WHERE status = 'active' ORDER BY created_at, id`,
      );
      for (const p of rows) {
        let list = [];
        try {
          list = JSON.parse(p.models || '[]');
        } catch {
          // 兼容历史上没有引号的 [wp_a,wp_b] 写法
          list = String(p.models || '').replace(/[\[\]"]/g, '').split(',').map((s) => s.trim()).filter(Boolean);
        }
        if (!Array.isArray(list)) list = [];
        const canRef = REF_CAPABLE_STYLES.has(String(p.style || ''));
        for (const mid of list) {
          hasProviderForModel.add(mid);
          if (canRef) refCapableModels.add(mid);
          if (!routeOfModel.has(mid)) routeOfModel.set(mid, p.route);
        }
      }
    } catch {
      routeOfModel = new Map();
    }
    /* 卖价以定价引擎为准：成本 × 倍率（见 lib/pricing.js）。
       没录成本的模型退回目录里的 priceCredits，前端只认 priceCredits 一个字段就行。
       与扣费侧 priceCreditsOf 用同一个 sellForSync，保证「看到的价 = 扣的钱」。 */
    send(res, 200, {
      /* 下架/停用的模型不给前端。
         之前这里原样吐全部 105 个，前端列表里就还挂着已下架的模型，
         用户点进去提交才被拒 —— 看起来像"点了没反应"。
         现在列表和提交口对齐：列表里没有的，提交也一定被拒。 */
      models: models
        .filter((m) => m && m.onSale !== false && m.enabled !== false)
        .map((m) => {
          const engineSell = sellForSync(m.id);
          // 分档定价的模型（按 duration × quality 出档位）保留原档位，不能被单一引擎价覆盖
          const tiers = m.priceTiers || [];
          const hasRealTiers = tiers.some((t) => t && t.inputs && Object.keys(t.inputs).length > 0);
          const supportsRef = hasProviderForModel.has(m.id) ? refCapableModels.has(m.id) : true;
          return {
            ...m,
            priceCredits:
              !hasRealTiers && engineSell !== null && Number.isFinite(engineSell) ? engineSell : m.priceCredits,
            route: routeOfModel.get(m.id) || '',
            supportsRef,
          };
        }),
    });
  });
  r.get('/generate/availability', requireAuth, (req, res) => send(res, 200, { w1: { usable: true } }));

  /**
   * GET /api/generate/model-health —— 模型中心：实时可用性（最近 50 条任务）+ 同题实测样图
   * 直接统计 generations 表里已完成/失败的真实任务，不依赖外部监控服务。
   */
  r.get('/generate/model-health', requireAuth, async (req, res) => {
    const models = (await modelCatalog(MODELS).catch(() => MODELS))
      .filter((m) => m && m.onSale !== false && m.enabled !== false);
    const samplesMap = loadModelSamples();

    // 活跃渠道与参考图能力
    const routeOfModel = new Map();
    const refCapableModels = new Set();
    const hasProviderForModel = new Set();
    const REF_CAPABLE_STYLES = new Set(['volcengine', 'catsapi', 'wangpai-v1', 'toapis']);
    try {
      const { rows: provRows } = await q(
        `SELECT id, style, COALESCE(NULLIF(route_label, ''), name) AS route, models
           FROM providers WHERE status = 'active' ORDER BY created_at, id`,
      );
      for (const p of provRows) {
        let list = [];
        try { list = JSON.parse(p.models || '[]'); } catch {
          list = String(p.models || '').replace(/[\[\]"]/g, '').split(',').map((s) => s.trim()).filter(Boolean);
        }
        if (!Array.isArray(list)) list = [];
        const canRef = REF_CAPABLE_STYLES.has(String(p.style || ''));
        for (const mid of list) {
          hasProviderForModel.add(mid);
          if (canRef) refCapableModels.add(mid);
          if (!routeOfModel.has(mid)) routeOfModel.set(mid, p.route);
        }
      }
    } catch { /* ignore */ }

    // 读取最近 2000 条已结算生成记录，按模型各取最近 50 条
    const byModel = new Map();
    try {
      const { rows: genRows } = await q(
        `SELECT model, status, created_at, completed_at
           FROM generations
          WHERE status IN ('done', 'failed')
          ORDER BY created_at DESC
          LIMIT 2000`,
      );
      for (const row of genRows) {
        const arr = byModel.get(row.model) || [];
        if (arr.length < 50) {
          arr.push(row);
          byModel.set(row.model, arr);
        }
      }
    } catch { /* ignore */ }

    const summary = { total: 0, normal: 0, fluctuating: 0, abnormal: 0, insufficient: 0 };
    const cleanName = (m) =>
      String(m.name || m.id || '').replace(/\s*[（(]\s*[A-Za-z0-9][A-Za-z0-9._-]{1,40}\s*[)）]\s*$/, '').trim() || String(m.id);

    const items = models.map((m) => {
      const recent = byModel.get(m.id) || []; // newest -> oldest
      const total = recent.length;
      const succeeded = recent.filter((r) => r.status === 'done').length;
      const successRate = total > 0 ? Math.round((succeeded / total) * 100) : null;

      let durSum = 0;
      let durCount = 0;
      for (const r of recent) {
        if (r.status === 'done' && r.created_at && r.completed_at) {
          const sec = (new Date(r.completed_at).getTime() - new Date(r.created_at).getTime()) / 1000;
          if (Number.isFinite(sec) && sec > 0 && sec < 1800) {
            durSum += sec;
            durCount += 1;
          }
        }
      }
      const avgDurationSec = durCount > 0 ? Number((durSum / durCount).toFixed(1)) : null;
      const lastTaskAt = recent[0]?.created_at || null;

      let health = 'insufficient';
      if (total >= 5 && successRate !== null) {
        if (successRate >= 95) health = 'normal';
        else if (successRate >= 80) health = 'fluctuating';
        else health = 'abnormal';
      }
      summary.total += 1;
      summary[health] += 1;

      const engineSell = sellForSync(m.id);
      const tiers = m.priceTiers || [];
      const hasRealTiers = tiers.some((t) => t && t.inputs && Object.keys(t.inputs).length > 0);
      const priceCredits = !hasRealTiers && engineSell !== null && Number.isFinite(engineSell) ? engineSell : m.priceCredits;
      const ot = (m.outputTypes || [])[0] || 'imageUrl';
      const category = ot === 'videoUrl' ? 'video' : ot === 'audioUrl' ? 'audio' : ot === 'text' ? 'text' : 'image';
      const supportsRef = hasProviderForModel.has(m.id) ? refCapableModels.has(m.id) : true;

      return {
        id: m.id,
        name: cleanName(m),
        category,
        priceCredits,
        supportsRef,
        route: routeOfModel.get(m.id) || '',
        total,
        succeeded,
        successRate,
        avgDurationSec,
        lastTaskAt,
        health,
        // oldest -> newest for left-to-right 50-bar chart with per-task detail for hover tooltip
        bars: recent.slice().reverse().map((r) => {
          let sec = null;
          if (r.created_at && r.completed_at) {
            const d = (new Date(r.completed_at).getTime() - new Date(r.created_at).getTime()) / 1000;
            if (Number.isFinite(d) && d > 0 && d < 3600) sec = Number(d.toFixed(1));
          }
          return { ok: r.status === 'done', at: r.created_at || null, sec };
        }),
        samples: samplesMap[m.id] || null,
      };
    });

    send(res, 200, {
      ok: true,
      updatedAt: new Date().toISOString(),
      summary,
      models: items,
    });
  });

  /**
   * GET /api/generate/history —— 作品历史
   *
   * 查询参数（与官方前端一致）：
   *   limit  1..100，默认 50
   *   offset 默认 0，配合 limit 翻页
   *   type   image | video | audio | text，过滤输出类型
   *   status 过滤任务状态
   *
   * 早期实现把 `LIMIT 50` 和过滤条件全写死在 SQL 里，前端传 limit/type 一律被忽略 ——
   * 作品多于一页时既翻不了页也筛不了类型。这里改成按参数拼条件，值一律走占位符。
   */
  r.get('/generate/history', requireAuth, async (req, res) => {
    const rawLimit = Number(req.query.limit);
    const rawOffset = Number(req.query.offset);
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 50;
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;

    const conds = ['user_id = $1', 'deleted_at IS NULL'];
    const params = [req.user.id];

    const type = String(req.query.type || '').trim();
    if (type) {
      params.push(type);
      conds.push(`type = $${params.length}`);
    }
    const status = String(req.query.status || '').trim();
    if (status) {
      params.push(status);
      conds.push(`status = $${params.length}`);
    }
    const where = conds.join(' AND ');

    params.push(limit, offset);
    const { rows } = await q(
      `SELECT * FROM generations WHERE ${where} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    // total 是「满足过滤条件的总数」，不是当前页长度 —— 前端翻页要它
    const countParams = params.slice(0, params.length - 2);
    const { rows: countRows } = await q(`SELECT count(*) AS c FROM generations WHERE ${where}`, countParams);
    const total = Number(countRows[0]?.c ?? rows.length);

    send(res, 200, {
      /* 必须过 genOf 投影，不能直接吐数据库行。
         原因：库里是 snake_case（media_expires_at / result_url / error_kind …），
         前端读的是 camelCase（mediaExpiresAt / resultUrl / errorKind …）。
         这里原来直接 rows，导致前端 isExpired() 拿到的 mediaExpiresAt 永远是
         undefined → 永远认为没过期 → 生成页的「到期图片」tab 恒为 0，
         哪怕真有图过期了也不会出现在那儿。 */
      generations: rows.map(genOf),
      total,
      limit,
      offset,
      hasMore: offset + rows.length < total,
    });
  });

  async function submitGeneration({ user, site, body, idempotencyKey }) {
    const { modelId, inputs, referenceNames, outputType, projectId } = body || {};
    if (!modelId) return { status: 400, body: { error: '请选择模型' } };
    if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) return { status: 400, body: { error: '请输入参数' } };
    // 套用管理台改价/改名的同时，也要拒绝已停用的模型（直连 API 也不能绕过）
    const model = applyOverride(MODELS.find((m) => m.id === modelId));
    /* 下架（onSale=false）和停用（enabled=false）都必须在这里拦。
       原先只查 enabled，于是 onSale:false 仅影响前端列表展示 ——
       用户停在旧页面（或直连 API）提交已下架的模型，服务端照样受理、照样扣费，
       然后因为没有任何可用厂商而失败退款。实测就发生过：
       wp_wpai_bananaPro 下架 3 分钟后仍被提交，14 币扣了又退。 */
    if (model && (model.enabled === false || model.onSale === false)) {
      return { status: 404, body: { error: '该模型已下架' } };
    }
    if (!model) return { status: 404, body: { error: FAIL.notFound } };
    if (!(model.outputTypes || []).includes(outputType)) return { status: 400, body: { error: FAIL.badOutput } };
    // 音频模型（ElevenLabs 音效）目前没有可用的上游通道：直接拒绝，避免扣费后回落成本地图片。
    // 接入 ElevenLabs 后删除此拦截，并在 pipeline 中按 audioUrl 写入 mp3。
    if (outputType === 'audioUrl' && !process.env.ELEVENLABS_API_KEY) {
      return { status: 503, body: { error: '音频生成正在接入上游供应商，暂不可用；本次未扣费。' } };
    }

    const normalized = { ...inputs };
    for (const field of model.inputs || []) {
      if ((normalized[field.id] === undefined || normalized[field.id] === null || normalized[field.id] === '') && field.default !== undefined && field.default !== null) {
        normalized[field.id] = field.default;
      }
      const value = normalized[field.id];
      if (field.required && (value === undefined || value === null || String(value).trim() === '')) {
        return { status: 400, body: { error: `请填写${field.label || field.id}` } };
      }
      if (value === undefined || value === null || value === '') continue;
      if (field.type === 'enum' && field.options?.length && !field.options.includes(String(value))) {
        return { status: 400, body: { error: `${field.label || field.id}选项不合法` } };
      }
      if (field.type === 'text' && field.max && String(value).length > field.max) {
        return { status: 400, body: { error: `${field.label || field.id}不能超过 ${field.max} 字` } };
      }
      if ((field.type === 'number' || field.type === 'integer') && (!Number.isFinite(Number(value)) || (field.min !== undefined && Number(value) < field.min) || (field.max !== undefined && Number(value) > field.max))) {
        return { status: 400, body: { error: `${field.label || field.id}数值不合法` } };
      }
    }

    if (projectId) {
      const project = (await q('SELECT id FROM projects WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL', [projectId, user.id])).rows[0];
      // 本地/历史可能带着已不存在的项目 ID：不硬失败，补建一个占位项目，
      // 这样既不会 404 掉整次生成，也不会让后续写入撞外键。
      if (!project) {
        try {
          await q(
            `INSERT INTO projects (id, user_id, name, created_at, updated_at)
             VALUES ($1, $2, $3, now(), now()) ON CONFLICT (id) DO NOTHING`,
            [projectId, user.id, '未命名项目'],
          );
        } catch { /* 建不出来也不能挡住生成 */ }
      }
    }

    const idem = idempotencyKey || null;
    if (idem) {
      const hit = await q(
        `SELECT generation_id FROM idempotency_keys WHERE user_id=$1 AND scope='generate' AND key=$2`,
        [user.id, idem]);
      if (hit.rows[0]?.generation_id) {
        const g = (await q('SELECT * FROM generations WHERE id=$1', [hit.rows[0].generation_id])).rows[0];
        if (g) return { status: 200, body: { generation: genOf(g) } };
      }
    }

    /* negativePrompt: image channels have no negative_prompt field, so fold it into a strong constraint at the end of the prompt */
    {
      const negRaw = String(body?.negativePrompt || body?.negative_prompt || '').trim();
      if (negRaw && normalized.prompt) {
        normalized.prompt = applyNegativeConstraint(String(normalized.prompt), negRaw);
      }
    }
    const cost = priceCreditsOf(model, normalized);
    if ((user.credits ?? 0) < cost) return { status: 402, body: { error: FAIL.insufficient, stage: 'precheck' } };
    const references = Array.isArray(referenceNames)
      ? referenceNames
      : (model.inputs || []).filter((f) => /Url$/.test(f.type || '') && normalized[f.id]).map((f) => normalized[f.id]);
    const type = outputType === 'videoUrl' ? 'video' : outputType === 'audioUrl' ? 'audio' : 'image';
    if (type === 'video' || type === 'image') {
      await ensureVideoQuotaTable(q);
    }

    let rows;
    try {
      rows = await tx(async (c) => {
        await c.query('UPDATE users SET updated_at=now() WHERE id=$1', [user.id]);
        if (type === 'video' || type === 'image') {
          await checkMediaQuota((sql, p) => c.query(sql, p), user, type, cost);
        }
        const active = (await c.query(
          `SELECT count(*) AS n FROM generations WHERE user_id=$1 AND status='processing'`,
          [user.id],
        )).rows[0].n;
        const limit = Math.max(1, Number(process.env.USER_GENERATION_CONCURRENCY || 10));
        if (Number(active) >= limit) {
          const error = new Error(`同时进行中的生成任务不能超过 ${limit} 个，请等待当前任务完成`);
          error.code = 'USER_GENERATION_LIMIT';
          throw error;
        }
        const id = cuid();
        const { rows: inserted } = await c.query(
          `INSERT INTO generations(id,user_id,project_id,type,model,prompt,status,progress,
                                  output_type,ratio,quality,duration,resolution,cost_credits,reference_urls,site_id)
          VALUES ($1,$2,$3,$4,$5,$6,'processing',0,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
          [id, user.id, projectId || null, type, model.id, String(normalized.prompt || ''), outputType,
          normalized.ratio || normalized.aspect_ratio || '16:9', normalized.quality || 'hd', normalized.duration || null,
          /* 清晰度只在模型自己的 inputs 里声明了才算数。
             否则前端硬塞一个 resolution 进来（模型根本没有这个参数），
             我们会存一条假的 4K，用户以为出了 4K，实际还是默认尺寸。 */
          (model.inputs || []).some((f) => f.id === 'resolution') ? (normalized.resolution || null) : null, cost,
           references.length ? JSON.stringify(references) : null, site?.id ?? user.site_id ?? null]
        );
        await charge(c, user.id, cost, 'generate', id, { modelId });
        if (idem)
          await c.query(
            `INSERT INTO idempotency_keys(user_id,scope,key,generation_id) VALUES ($1,'generate',$2,$3)
             ON CONFLICT DO NOTHING`, [user.id, idem, id]);
        return inserted;
      });
    } catch (e) {
      if (e?.code === 'INSUFFICIENT_CREDITS') return { status: 402, body: { error: FAIL.insufficient, stage: 'charge' } };
      if (e?.code === 'VIDEO_QUOTA_EXCEEDED' || e?.code === 'IMAGE_QUOTA_EXCEEDED') {
        return { status: 403, body: { error: e.message, code: e.code, quota: e.quota } };
      }
      if (e?.code === 'USER_GENERATION_LIMIT') return { status: 429, body: { error: e.message } };
      log.error('generate.submit.failed', { userId: user.id, modelId, err: e });
      return { status: 500, body: { error: FAIL.server } };
    }
    emitToUser(user.id, 'history-changed');
    setImmediate(() => finishGeneration(rows[0].id).catch(() => {}));
    return {
      status: 200,
      body: {
        generation: { id: rows[0].id, status: rows[0].status, progress: 0, cost: rows[0].cost_credits,
                      outputType: rows[0].output_type, resultUrl: null, resultUrls: null, thumbUrl: null },
      },
    };
  }

  r.submitGeneration = submitGeneration;

  /** GET /api/video/quota —— 查询当前登录用户的视频日/月额度与已用量 */
  r.get('/video/quota', requireAuth, async (req, res) => {
    try {
      const quota = await getUserVideoQuota(q, req.user);
      send(res, 200, { ok: true, quota });
    } catch (e) {
      log.error('video.quota.failed', { userId: req.user.id, err: e });
      err(res, 500, '查询视频额度失败');
    }
  });

  /** POST /api/generate —— 计费 precheck + 幂等 + 建任务 */
  r.post('/generate', requireAuth, async (req, res) => {
    // 生成层限流：余额能挡住「刷穷」，但挡不住短时间把上游打满，单独按用户限速。
    const max = Math.max(1, Number(process.env.GENERATE_RATE_MAX || 60));
    const windowMs = Math.max(1000, Number(process.env.GENERATE_RATE_WINDOW_MS || 5 * 60_000));
    if (rateLimit && !(await rateLimit('generate:user', req.user.id, max, windowMs))) {
      return err(res, 429, `提交太快了，请稍后再试（每 ${Math.round(windowMs / 60000)} 分钟最多 ${max} 次）`, { retryAfter: 30 });
    }
    const result = await submitGeneration({ user: req.user, site: req.site, body: req.body, idempotencyKey: req.get('Idempotency-Key') });
    send(res, result.status, result.body);
  });

  /** 模拟异步产出（真实实现应投递到上游队列/供应商） */
  async function finishGeneration(id) {
    const g = (await q('SELECT * FROM generations WHERE id=$1', [id])).rows[0];
    if (!g || g.status !== 'processing') return;

    // 失败注入开关：用于验证「失败自动全额退款」
    if (process.env.FAIL_ALL === '1') {
      await failAndRefund(g, '上游生成失败（FAIL_ALL 注入）');
      emitToUser(g.user_id, 'history-changed');
      return;
    }

    // 真实链路：入队 → pipeline worker 执行（有上游就调上游，没有就本地渲染出真文件）
    await enqueue(id);
    emitToUser(g.user_id, 'history-changed');
  }

  r.post('/generate/status', requireAuth, async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const { rows } = await q(
      'SELECT * FROM generations WHERE id = ANY($1) AND user_id = $2', [ids, req.user.id]);
    const map = {};
    for (const g of rows) map[g.id] = genOf(g);
    send(res, 200, { generations: map });
  });

  r.get('/generate/trash', requireAuth, async (req, res) => {
    const { rows } = await q(
      `SELECT * FROM generations WHERE user_id=$1 AND deleted_at IS NOT NULL
       ORDER BY deleted_at DESC LIMIT 100`, [req.user.id]);
    send(res, 200, { generations: rows.map(genOf) });
  });

  r.put('/generate/trash', requireAuth, async (req, res) => {
    const ids = Array.isArray(req.body?.generationIds) ? req.body.generationIds : [];
    if (!ids.length) return err(res, 400, '请选择要移入回收站的作品');
    await q(
      `UPDATE generations SET deleted_at = now() WHERE id = ANY($1) AND user_id = $2`, [ids, req.user.id]);
    emitToUser(req.user.id, 'history-changed');
    send(res, 200, { ok: true });
  });

  // 注意：这条必须在 /generate/optimize-prompt 之后 —— 否则 `:id` 会吞掉后者。
  // 当前顺序下 optimize-prompt 是 POST、这条是 GET，方法不冲突，但改动时别调序。
  r.get('/generate/:id', requireAuth, async (req, res) => {
    const { rows } = await q('SELECT * FROM generations WHERE id=$1', [req.params.id]);
    const g = rows[0];
    if (!g || g.user_id !== req.user.id) return err(res, 404, FAIL.notFound);   // 属主校验 → 404
    send(res, 200, { generation: genOf(g) });
  });

  r.post('/generate/optimize-prompt', requireAuth, async (req, res) => {
    const { target, modelId, prompt, durationSec } = req.body || {};
    const OPTIMIZE_COST = 2;
    if (!modelId) return err(res, 400, '请选择模型');
    if (!prompt || !String(prompt).trim()) return err(res, 400, '请输入提示词');
    // 只有视频目标需要时长（4-15 秒整数）；音频/图片不需要
    if (target === 'video' && !Number.isInteger(durationSec))
      return err(res, 400, '目标时长须为 4-15 秒整数');
    if (req.user.credits < OPTIMIZE_COST)
      return err(res, 402, FAIL.insufficient, { stage: 'precheck' });
    const t0 = Date.now();
    // 真按内容增强（检测已有要素、只补缺的），而不是此前那种「不管输入是什么都追加
    // 同一串固定后缀」—— 那个实现收 2 积分却与用户的提示词无关，接口名与行为不符。
    const { prompt: improved, added, skipped } = optimizePrompt(prompt, { target });
    // 同样必须走 tx()（见上方提交路径的注释）
    let balance;
    try {
      balance = await tx(async (c) =>
        charge(c, req.user.id, OPTIMIZE_COST, 'optimize-prompt', null, { modelId }));
    } catch (e) {
      log.error('generate.optimize.failed', { userId: req.user.id, err: e });
      return err(res, 500, FAIL.server);
    }
    send(res, 200, {
      result: { prompt: improved }, spent: OPTIMIZE_COST, balance,
      // added/skipped 让前端能说明「补了什么、你已写了什么没重复加」
      added, skipped,
      meta: { model: process.env.OPTIMIZE_MODEL || 'local-rules', ms: Date.now() - t0 },
    });
  });

  /**
   * 重启对账：提交生成后是靠 setTimeout(1500ms) 才把任务交给管线的，
   * 这个定时器活在内存里 —— 进程在窗口内重启，那条记录就永久停在 processing，
   * 而积分已经在提交事务里扣掉了。用户看到"生成中"，永远不会完成，也没有退款。
   *
   * 启动时扫一遍 processing：
   *   · 超过 STUCK_MS 的一律判失败并全额退款（无法确认上游是否已接单）
   *   · 未超时的重新入队，让管线接着跑（幂等：pipeline 会先看状态）
   */
  const STUCK_MS = 10 * 60_000;
  async function reconcileStuckGenerations() {
    const { rows } = await q(
      `SELECT id FROM generations WHERE status = 'processing' AND deleted_at IS NULL`
    );
    if (!rows.length) return { requeued: 0, failed: 0 };
    let requeued = 0;
    let failed = 0;
    for (const { id } of rows) {
      const g = (await q('SELECT * FROM generations WHERE id = $1', [id])).rows[0];
      if (!g || g.status !== 'processing') continue;
      const age = Date.now() - new Date(g.created_at).getTime();
      try {
        if (!Number.isFinite(age) || age > STUCK_MS) {
          await failAndRefund(g, '服务重启导致生成中断（超过 10 分钟未完成）');
          failed += 1;
        } else {
          await enqueue(g.id);
          requeued += 1;
        }
      } catch (e) {
        log.error('generate.reconcile.failed', { id, err: e });
      }
    }
    if (requeued || failed) log.warn('generate.reconcile', { requeued, failed });
    return { requeued, failed };
  }
  r.reconcileStuckGenerations = reconcileStuckGenerations;

  return r;
}
