import { resolveUpstreamModel } from './model-map.js';

/**
 * 王牌线上 API（style = 'wangpai-v1'）：
 *   POST {base}/generations → 轮询 GET {base}/generations/{id} → cacheRemote 落盘
 */
export async function callWangpaiV1(provider, gen, ctx) {
  const { upstreamFetch, log, sleep, refsOf, cacheRemote, BROWSER_HEADERS } = ctx;
  const key = process.env[provider.credential_ref] || '';
  const base = String(provider.base_url || 'https://wangpaiai.com/api/v1').replace(/\/$/, '');
  const origin = new URL(base).origin;

  const toLocal = (u) => {
    const s = String(u || '');
    if (!s) return s;
    if (/^https?:/i.test(s)) {
      try {
        const uu = new URL(s);
        if (/(^|\.)wangpaiai\.com$/i.test(uu.hostname)) return origin + uu.pathname + uu.search;
      } catch { /* 保持原样 */ }
      return s;
    }
    return origin + s;
  };
  const auth = { Authorization: `Bearer ${key}` };

  const isImage = /image/i.test(String(gen.output_type || ''));
  const inputs = { prompt: String(gen.prompt || '') };
  if (gen.duration != null) inputs.duration = String(gen.duration);
  if (isImage) {
    const res = String(gen.resolution || '').trim();
    if (res) inputs.quality = res;
  } else if (gen.quality) {
    inputs.quality = String(gen.quality);
  }
  if (gen.ratio) inputs.aspect_ratio = String(gen.ratio);

  const refs = refsOf(gen).filter((u) => /^https?:\/\//i.test(String(u || '')));
  if (refs.length) {
    refs.slice(0, 16).forEach((url, i) => {
      inputs[i === 0 ? 'image_url' : `image_url_${i + 1}`] = url;
    });
  } else if (refsOf(gen).length) {
    log.warn(`[pipeline] wangpai 参考图全是 dataURL，上游读不出尺寸，本单按纯文生处理（gen=${gen.id}）`);
  }

  const sub = await upstreamFetch(`${base}/generations`, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/json', ...auth, 'idempotency-key': `replica-${gen.id}` },
    body: JSON.stringify({ modelId: resolveUpstreamModel(gen.model), outputType: gen.output_type, inputs }),
    signal: AbortSignal.timeout(60_000),
  });
  const subText = await sub.text();
  if (!sub.ok && sub.status !== 202) {
    log.error(`[pipeline] upstream ${provider.name} HTTP ${sub.status}:`, subText.slice(0, 500));
    throw new Error(`上游服务返回 HTTP ${sub.status}`);
  }
  let created = {};
  try { created = JSON.parse(subText); } catch { /* ignore */ }
  const gid = created?.generation?.id;
  if (!gid) throw new Error('上游服务未返回任务号');

  const isVideo = /video/i.test(String(gen.output_type || ''));
  for (let i = 0; i < 120; i += 1) {
    await sleep(5000);
    const r = await upstreamFetch(`${base}/generations/${gid}`, {
      headers: auth,
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) continue;
    const body = await r.json().catch(() => ({}));
    const g = body?.generation || {};
    if (g.status === 'done' && g.resultUrl) {
      const abs = toLocal(g.resultUrl);
      const resultUrl = await cacheRemote(abs, gen, isVideo ? 'video' : 'image', provider);
      let thumbUrl = null;
      if (g.thumbUrl) {
        const ta = toLocal(g.thumbUrl);
        thumbUrl = await cacheRemote(ta.replace(/(\.\w+)$/, '-thumb$1'), gen, 'thumb').catch(() => null);
      }
      return { resultUrl, thumbUrl, raw: g, upstreamId: gid };
    }
    if (g.status === 'failed') {
      throw new Error('上游任务失败');
    }
  }
  throw new Error('上游任务超时');
}
