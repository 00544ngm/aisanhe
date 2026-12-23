import { resolveUpstreamModel } from './model-map.js';

const LOWERCASE_TIER_MODELS = new Set(['wp_162b6f79114f', 'wp_24372b8af647']);
const NO_QUALITY_MODELS = new Set(['wp_d91ab4e26d0a']);

function normalizeWangpaiImageQuality(raw, upstreamModel) {
  if (NO_QUALITY_MODELS.has(upstreamModel)) return '';
  const s = String(raw || '').trim();
  let tier = '';
  if (/^(1k|2k|4k)$/i.test(s)) tier = s.toUpperCase();
  else if (/4096|3840/i.test(s)) tier = '4K';
  else if (/2048|2560/i.test(s)) tier = '2K';
  else if (/1024|hd|standard/i.test(s)) tier = '1K';
  if (!tier) return '';
  return LOWERCASE_TIER_MODELS.has(upstreamModel) ? tier.toLowerCase() : tier;
}

/**
 * 王牌线上 API（style = 'wangpai-v1'）：
 *   POST {base}/generations → 轮询 GET {base}/generations/{id} → cacheRemote 落盘
 */
export async function callWangpaiV1(provider, gen, ctx) {
  const { upstreamFetch, log, sleep, publicRef, cacheRemote, BROWSER_HEADERS } = ctx;
  const key = provider.credential_ref ? process.env[provider.credential_ref] || '' : '';
  if (!key) throw new Error(`未配置 ${provider.credential_ref || 'THIRD_PARTY_WANGPAI_KEY'}`);
  const base = String(provider.base_url || 'https://wangpaiai.com/api/v1').replace(/\/$/, '');
  const origin = new URL(base).origin;
  const upstreamModel = resolveUpstreamModel(gen.model);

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
    const q = normalizeWangpaiImageQuality(gen.resolution || gen.quality, upstreamModel);
    if (q) inputs.quality = q;
  } else if (gen.quality) {
    inputs.quality = String(gen.quality);
  }
  if (gen.ratio) inputs.aspect_ratio = String(gen.ratio);

  let rawRefs = [];
  try {
    rawRefs = Array.isArray(gen.reference_urls)
      ? gen.reference_urls
      : typeof gen.reference_urls === 'string'
        ? JSON.parse(gen.reference_urls || '[]')
        : [];
  } catch { rawRefs = []; }
  const refs = (Array.isArray(rawRefs) ? rawRefs : [])
    .filter(Boolean)
    .map((u) => (typeof publicRef === 'function' ? publicRef(u) : String(u)))
    .filter((u) => /^https?:\/\//i.test(String(u || '')) && !/127\.0\.0\.1|localhost/i.test(String(u || '')));
  if (refs.length) {
    refs.slice(0, 16).forEach((url, i) => {
      inputs[i === 0 ? 'image_url' : `image_url_${i + 1}`] = url;
    });
  } else if (Array.isArray(rawRefs) && rawRefs.length) {
    log.warn(`[pipeline] wangpai 参考图无法转为公网链接，本单按纯文生处理（gen=${gen.id}）`);
  }

  const sub = await upstreamFetch(`${base}/generations`, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/json', ...auth, 'idempotency-key': `replica-${gen.id}` },
    body: JSON.stringify({ modelId: upstreamModel, outputType: gen.output_type, inputs }),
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
