import { resolveUpstreamModel } from './model-map.js';

/**
 * ArtArt / CatsAPI（猫图，style = 'catsapi'）：
 *   提交  POST {base}/api/tasks      → { id, status: 'pending' }
 *   轮询  GET  {base}/api/tasks/{id} → { status: 'completed', result_images: [url] }
 *   参考图必须转成 [{ base64, name }]（不接受 URL）。
 */
export function catsParams(gen, isVideo = false) {
  if (isVideo) {
    const p = {};
    const res = String(gen.resolution || '').trim();
    if (res) p.resolution = res;
    const dur = String(gen.duration || '').trim();
    if (dur) p.duration = dur;
    p.aspect_ratio = String(gen.ratio || '16:9');
    return p;
  }

  const ratio = String(gen.ratio || '1:1');
  const wanted = String(gen.resolution || '').toLowerCase();
  const upstream = String(resolveUpstreamModel(gen.model) || '').toLowerCase();
  const key = `${String(gen.model || '').toLowerCase()} ${upstream}`;

  if (/flux/.test(key)) {
    const ASPECT = {
      '1:1': 'square',
      '3:4': 'portrait', '9:16': 'portrait', '2:3': 'portrait',
      '4:3': 'landscape', '16:9': 'landscape', '3:2': 'landscape',
    };
    return { aspectRatio: ASPECT[ratio] || 'square' };
  }

  if (/nanobanana/.test(key)) {
    const isNb3 = /nanobanana3/.test(key);
    const VERIFIED_NB = isNb3 ? new Set(['1k', '2k', '4k']) : new Set(['1k', '2k']);
    const picked = VERIFIED_NB.has(wanted) ? wanted : '1k';
    return { aspectRatio: ratio, resolution: isNb3 ? picked.toUpperCase() : picked };
  }

  const VERIFIED = new Set(['1k', '2k']);
  return { size: ratio, resolution: VERIFIED.has(wanted) ? wanted : '1k' };
}

async function catsImagePayload(ref, index, provider, fetchMediaWithRetry) {
  const raw = String(ref || '').trim();
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(raw);
  if (m) {
    const subtype = m[1].toLowerCase().split('/')[1].replace('jpeg', 'jpg');
    return { base64: m[2].replace(/\s+/g, ''), name: `ref${index + 1}.${subtype}` };
  }
  const res = await fetchMediaWithRetry(raw, provider, 'image', 2);
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = String(res.headers.get('content-type') || 'image/png').toLowerCase();
  const ext = ct.includes('jpeg') ? 'jpg' : ct.includes('webp') ? 'webp' : ct.includes('gif') ? 'gif' : 'png';
  return { base64: buf.toString('base64'), name: `ref${index + 1}.${ext}` };
}

export async function callCatsApi(provider, gen, ctx) {
  const { query, log, upstreamFetch, sleep, refsOf, cacheRemote, fetchMediaWithRetry, BROWSER_HEADERS } = ctx;
  const key = provider.credential_ref ? process.env[provider.credential_ref] : '';
  if (!key) throw new Error(`未配置 ${provider.credential_ref}`);
  const base = String(provider.base_url || 'https://artart.icu').replace(/\/$/, '');
  const isVideo = /video/i.test(String(gen.output_type || ''));
  const upstreamModel = resolveUpstreamModel(gen.model);

  const params = catsParams(gen, isVideo);
  const refs = refsOf(gen);

  const auth = {
    'user-agent': BROWSER_HEADERS['user-agent'],
    'accept': 'application/json',
    'accept-language': BROWSER_HEADERS['accept-language'],
    'content-type': 'application/json',
    authorization: `Bearer ${key}`,
  };
  const sub = await upstreamFetch(`${base}/api/tasks`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      model: upstreamModel,
      prompt: String(gen.prompt || ''),
      task_type: isVideo ? 'video' : 'image',
      params,
      num_images: 1,
      ...(refs.length ? { images: await Promise.all(refs.slice(0, 4).map((r, i) => catsImagePayload(r, i, provider, fetchMediaWithRetry))) } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!sub.ok) {
    const text = await sub.text().catch(() => '');
    throw new Error(`上游 HTTP ${sub.status} ${text.slice(0, 200)}`);
  }
  const created = await sub.json().catch(() => ({}));
  const taskId = created?.id || created?.task_id;
  if (!taskId) throw new Error('上游没有返回任务号');

  try {
    await query(
      `UPDATE generations SET upstream_provider=$2, upstream_task_id=$3, upstream_status='submitted', updated_at=now() WHERE id=$1`,
      [gen.id, provider.id, String(taskId)],
    );
  } catch (e) {
    log.warn('[pipeline] 记录上游任务号失败（不中断生成）', { genId: gen.id, err: String(e?.message).slice(0, 120) });
  }

  const deadline = Date.now() + 10 * 60 * 1000;
  let last = null;
  while (Date.now() < deadline) {
    await sleep(4000);
    const r = await upstreamFetch(`${base}/api/tasks/${encodeURIComponent(taskId)}`, {
      headers: { 'user-agent': BROWSER_HEADERS['user-agent'], accept: 'application/json', authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) continue;
    const d = await r.json().catch(() => ({}));
    last = d;
    if (d.status === 'completed' || d.status === 'succeeded' || d.status === 'success') {
      const url = (d.result_images || [])[0] || d.result_video || d.result_url;
      if (!url) throw new Error('上游完成但没有结果地址');
      const cached = await cacheRemote(new URL(url, base).toString(), gen, isVideo ? 'video' : 'image', provider);
      return { resultUrl: cached, thumbUrl: null, raw: d };
    }
    if (d.status === 'failed' || d.status === 'error') {
      throw new Error(`上游任务失败：${String(d.error_message || d.failure || '未知').slice(0, 200)}`);
    }
  }
  throw new Error(`上游任务超时（task ${taskId}，最后状态 ${last?.status || 'unknown'}）`);
}
