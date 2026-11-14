import { Router } from 'express';

/**
 * 项目 / 空间域：项目 CRUD + 空间 CRUD + 快照 + 运行全图 + 复制（11 条）。
 *
 * 空间的 `snapshot` 列存画布 JSON 字符串（`{nodes:[...]}`）。线上 original 用
 * `PUT /snapshot + application/octet-stream`（二进制快照），复刻版用 JSON 更直观；
 * 两条入口都留着 —— PUT 仍按线上语义校验 content-type（非二进制 → 415）。
 */
/** 画布快照上限 2MB —— 超过基本是塞了 base64 原图进来，正确做法是先上传拿 URL */
const SNAPSHOT_MAX_BYTES = 2 * 1024 * 1024;

export function createWorkspaceRouter(ctx) {
  const { requireAuth, q, send, err, now, cuid, FAIL, MODELS, submitGeneration } = ctx;

  const r = Router();

  /** 包一层，避免 PG 类型错误变成 unhandledRejection（请求既不返回也不断开）。 */
  const guard = (label, fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      console.error(`[workspace:${label}]`, e?.message || e);
      if (!res.headersSent) err(res, 500, `${label}失败`);
    }
  };

  // ---------------------------------------------------------------- 项目
  r.get('/projects', requireAuth, async (req, res) => {
    const { rows } = await q(
      'SELECT * FROM projects WHERE user_id=$1 AND deleted_at IS NULL ORDER BY created_at', [req.user.id]);
    send(res, 200, { projects: rows });
  });

  r.post('/projects', requireAuth, async (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) return err(res, 400, '请输入项目名称');
    const { rows } = await q(
      `INSERT INTO projects(id,user_id,name,site_id) VALUES ($1,$2,$3,$4) RETURNING *`,
      [cuid(), req.user.id, name, req.site?.id ?? req.user.site_id ?? null]);
    send(res, 200, { project: rows[0] });
  });

  // 项目改名 / 收藏 / 描述 / 颜色（线上这些操作响应不可观测，按等价业务逻辑实现）
  r.patch('/projects/:id', requireAuth, async (req, res) => {
    const cur = (await q(
      'SELECT * FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [req.params.id, req.user.id]
    )).rows[0];
    if (!cur) return err(res, 404, '未找到');
    const b = req.body || {};
    const sets = [];
    const vals = [req.params.id];
    const push = (col, v) => { vals.push(v); sets.push(`${col} = $${vals.length}`); };
    if (b.name !== undefined) {
      const n = String(b.name).trim().slice(0, 120);
      if (!n) return err(res, 400, '请输入项目名称');
      push('name', n);
    }
    if (b.description !== undefined) push('description', b.description === null ? null : String(b.description).slice(0, 500));
    if (b.color !== undefined) push('color', String(b.color).slice(0, 20));
    if (b.isFavorite !== undefined) push('is_favorite', b.isFavorite ? 1 : 0);
    if (b.kind !== undefined) push('kind', String(b.kind).slice(0, 20));
    if (!sets.length) return err(res, 400, '没有需要更新的字段');
    await q(`UPDATE projects SET ${sets.join(', ')} WHERE id = $1`, vals);
    const row = (await q('SELECT * FROM projects WHERE id = $1', [req.params.id])).rows[0];
    send(res, 200, { project: row });
  });

  // 删除项目（软删除，与表的 deleted_at 一致）
  r.delete('/projects/:id', requireAuth, async (req, res) => {
    const del = await q(
      'UPDATE projects SET deleted_at = $2 WHERE id = $1 AND user_id = $3 AND deleted_at IS NULL',
      [req.params.id, now(), req.user.id]
    );
    if (!del.rowCount) return err(res, 404, '未找到');
    send(res, 200, { ok: true, id: req.params.id });
  });

  r.get('/projects/:id', requireAuth, async (req, res) => {
    const { rows } = await q('SELECT * FROM projects WHERE id=$1', [req.params.id]);
    const p = rows[0];
    if (!p || p.user_id !== req.user.id) return err(res, 404, FAIL.notFound);
    const assets = await q(
      'SELECT * FROM generations WHERE project_id=$1 AND user_id=$2 AND deleted_at IS NULL', [p.id, req.user.id]);
    send(res, 200, { project: { ...p, assets: assets.rows } });
  });

  // ---------------------------------------------------------------- 空间
  const spaceView = (row) => ({
    id: row.id, title: row.title, thumbnail: row.thumbnail ?? null, favorite: !!row.favorite,
    revision: row.revision, tags: row.tags ?? null, status: row.status ?? null,
    createdAt: row.created_at, updatedAt: row.updated_at,
  });

  r.get('/spaces', requireAuth, async (req, res) => {
    const { rows } = await q(
      `SELECT id,title,thumbnail,favorite,revision,updated_at AS "updatedAt",created_at AS "createdAt",
              tags,status FROM spaces WHERE user_id=$1 AND deleted_at IS NULL ORDER BY updated_at DESC`,
      [req.user.id]);
    send(res, 200, { spaces: rows });
  });

  // 新建空间（线上不可观测，按等价业务逻辑实现）
  r.post('/spaces', requireAuth, guard('新建空间', async (req, res) => {
    const title = req.body?.title ? String(req.body.title).trim().slice(0, 120) : 'Untitled space';
    const id = cuid();
    await q(
      `INSERT INTO spaces(id, user_id, title, revision, favorite, tags, created_at, updated_at)
       VALUES ($1,$2,$3,1,$4,$5,$6,$6)`,
      [id, req.user.id, title, 0, '[]', now()]   // favorite 在 PG 是 bigint，传 JS false 会报 invalid input syntax
    );
    const row = (await q('SELECT * FROM spaces WHERE id = $1', [id])).rows[0];
    send(res, 201, { space: spaceView(row) });
  }));

  // 改名 / 收藏 / 标签 / 状态 / 快照
  r.patch('/spaces/:id', requireAuth, guard('保存空间', async (req, res) => {
    const cur = (await q('SELECT * FROM spaces WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id])).rows[0];
    if (!cur) return err(res, 404, '未找到');
    const b = req.body || {};
    const sets = [];
    const vals = [req.params.id];
    const push = (col, v) => { vals.push(v); sets.push(`${col} = $${vals.length}`); };
    if (b.title !== undefined) push('title', String(b.title).trim().slice(0, 120) || 'Untitled space');
    if (b.favorite !== undefined) push('favorite', b.favorite ? 1 : 0);
    if (b.tags !== undefined) push('tags', Array.isArray(b.tags) ? JSON.stringify(b.tags) : (b.tags === null ? '[]' : String(b.tags)));
    if (b.status !== undefined) push('status', b.status === null ? null : String(b.status).slice(0, 40));
    // 画布节点的持久化：snapshot 存 JSON 字符串（{nodes:[...]}），上限 2MB。
    if (b.snapshot !== undefined) {
      const v = b.snapshot === null ? null : (typeof b.snapshot === 'string' ? b.snapshot : JSON.stringify(b.snapshot));
      if (v && v.length > 2 * 1024 * 1024) return err(res, 413, '快照过大');
      push('snapshot', v);
      push('revision', (cur.revision || 0) + 1);
    }
    if (!sets.length) return err(res, 400, '没有需要更新的字段');
    vals.push(now());
    sets.push(`updated_at = $${vals.length}`);
    await q(`UPDATE spaces SET ${sets.join(', ')} WHERE id = $1`, vals);
    const row = (await q('SELECT * FROM spaces WHERE id = $1', [req.params.id])).rows[0];
    send(res, 200, { space: spaceView(row) });
  }));

  // 删除空间
  r.delete('/spaces/:id', requireAuth, async (req, res) => {
    const del = await q('DELETE FROM spaces WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (!del.rowCount) return err(res, 404, '未找到');
    send(res, 200, { ok: true, id: req.params.id });
  });

  r.get('/spaces/:id', requireAuth, async (req, res) => {
    const { rows } = await q('SELECT * FROM spaces WHERE id=$1', [req.params.id]);
    const s = rows[0];
    if (!s || s.user_id !== req.user.id) return err(res, 404, FAIL.notFound);
    send(res, 200, { space: s });
  });

  r.post('/spaces/:id/snapshot', requireAuth, (req, res) => err(res, 405, '方法不允许'));
  /**
   * PUT /api/spaces/:id/snapshot —— 写画布快照
   *
   * 线上是 `PUT + application/octet-stream`（二进制快照）。复刻版额外接受 JSON：
   *   Content-Type: application/octet-stream|multipart/form-data  → 只推进 revision（保持线上语义）
   *   Content-Type: application/json（或干脆没带）              → 把 body.snapshot 真正落库
   *
   * 早期实现只写了「+1 revision」这一半：客户端 PUT 上来以为存住了，实际内容一个字都没落库，
   * 刷新后画布空白。这里补上真正的持久化分支。
   */
  r.put('/spaces/:id/snapshot', requireAuth, async (req, res) => {
    const ct = String(req.headers['content-type'] || '');
    const binary = /application\/octet-stream|multipart\/form-data/.test(ct);

    const { rows } = await q('SELECT * FROM spaces WHERE id=$1', [req.params.id]);
    const s = rows[0];
    if (!s || s.user_id !== req.user.id) return err(res, 404, FAIL.notFound);

    const nextRev = Number(s.revision || 0) + 1;

    if (binary) {
      // 二进制快照的解析属于客户端职责；服务端只认「收到了一次写」
      await q('UPDATE spaces SET revision=$2, updated_at=now() WHERE id=$1', [s.id, nextRev]);
      return send(res, 200, { ok: true, revision: nextRev, stored: false });
    }

    const raw = req.body?.snapshot;
    if (raw === undefined) return err(res, 400, '缺少 snapshot 字段');
    const text = raw === null ? null : typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (text && text.length > SNAPSHOT_MAX_BYTES) return err(res, 413, '画布数据过大（上限 2MB）');

    await q('UPDATE spaces SET snapshot=$2, revision=$3, updated_at=now() WHERE id=$1', [s.id, text, nextRev]);
    return send(res, 200, { ok: true, revision: nextRev, stored: true });
  });

  /**
   * POST /api/spaces/:id/run-all
   *
   * 「运行全图」——画布编辑器里把所有**可生成**的节点（image / video，且有 prompt 或 text）
   * 各提一个真实生成任务，返回任务 id 列表。不可生成的节点（纯 text / output）跳过。
   *
   * 线上就是这个语义：点一下按节点顺序排队，结果回来后再写回节点。
   * 复刻版之前只在前端弹一句「已排队（仅示意）」，这里是真接到 pipeline 上。
   */
  r.post('/spaces/:id/run-all', requireAuth, async (req, res) => {
    const space = (await q(
      'SELECT * FROM spaces WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [req.params.id, req.user.id],
    )).rows[0];
    if (!space) return err(res, 404, '空间不存在');

    let snapshot = null;
    try {
      snapshot = typeof space.snapshot === 'string' ? JSON.parse(space.snapshot) : space.snapshot;
    } catch {
      return err(res, 400, '画布快照格式不正确');
    }
    const nodes = Array.isArray(snapshot?.nodes) ? snapshot.nodes : [];
    const requestedIds = req.body?.nodeIds === undefined
      ? null
      : new Set(Array.isArray(req.body.nodeIds) ? req.body.nodeIds.map(String) : []);
    if (req.body?.nodeIds !== undefined && !Array.isArray(req.body.nodeIds)) return err(res, 400, 'nodeIds 必须是数组');
    const candidates = requestedIds ? nodes.filter((n) => requestedIds.has(String(n.id))) : nodes;

    const RUNNABLE = new Set(['image', 'video', 'audio', 'model', 'prompt', 'text']);
    const targets = candidates.filter((n) => RUNNABLE.has(String(n?.type || 'text')) && String(n?.prompt || n?.text || '').trim());
    if (!targets.length) return send(res, 200, { ok: true, submitted: 0, skipped: candidates.length, tasks: [], failures: [] });

    const defaultModels = { image: 'wp_06f6c8c2171a', video: 'wp_a4f5de6f0c3a', audio: 'wp_d68cd101e951' };
    const tasks = [];
    const failures = [];
    for (const n of targets) {
      const nodeType = String(n.type || 'text');
      // 「文字节点」在画布里也带模型选择器（默认 GPT Image 2），用户输入提示词点运行就是出图；
      // 之前把它排除在 RUNNABLE 外，点运行只返回 submitted:0，看起来像画布坏了。
      const type = ['image', 'video', 'audio'].includes(nodeType) ? nodeType : 'image';
      const requestedModel = String(n.model || defaultModels[type]);
      const model = MODELS.find((m) => m.id === requestedModel || m.name === requestedModel || m.name.startsWith(`${requestedModel} (`));
      if (!model) {
        failures.push({ nodeId: n.id, status: 400, error: '节点模型不存在，请重新选择' });
        continue;
      }
      const outputType = type === 'video' ? 'videoUrl' : type === 'audio' ? 'audioUrl' : 'imageUrl';
      const referenceNames = Array.isArray(n.refs) ? n.refs.map((ref) => ref?.url).filter(Boolean) : [];
      const result = await submitGeneration({
        user: req.user,
        site: req.site,
        idempotencyKey: `space-${space.id}-r${space.revision}-${n.id}`,
        body: {
          modelId: model.id,
          outputType,
          projectId: space.project_id || null,
          referenceNames,
          inputs: {
            prompt: String(n.prompt || n.text || '').trim(),
            aspect_ratio: n.ratio || undefined,
            ratio: n.ratio || undefined,
            duration: n.duration || undefined,
            quality: n.quality || undefined,
          },
        },
      });
      if (result.status !== 200 || !result.body?.generation?.id) {
        failures.push({ nodeId: n.id, status: result.status, error: result.body?.error || '提交失败' });
        continue;
      }
      tasks.push({ nodeId: n.id, generationId: result.body.generation.id, type, model: model.id, cost: result.body.generation.cost });
    }

    const status = !tasks.length && failures.length ? failures[0].status : 200;
    send(res, status, { ok: failures.length === 0, submitted: tasks.length, skipped: candidates.length - targets.length, tasks, failures });
  });

  r.post('/spaces/:id/duplicate', requireAuth, async (req, res) => {
    const { rows } = await q('SELECT * FROM spaces WHERE id=$1', [req.params.id]);
    const s = rows[0];
    if (!s || s.user_id !== req.user.id) return err(res, 404, FAIL.notFound);
    const copy = await q(
      // snapshot 必须一起复制：只复制 title/thumbnail 会得到一个「标题一样、内容空白」的副本，
      // 用户点开复制品看到的是一片空画布，等于复制功能失效。
      `INSERT INTO spaces(id,user_id,title,thumbnail,snapshot) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [cuid(), req.user.id, `${s.title} 副本`, s.thumbnail, s.snapshot]);
    send(res, 200, { space: copy.rows[0] });
  });

  return r;
}
