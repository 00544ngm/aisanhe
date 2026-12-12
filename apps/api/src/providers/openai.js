import { resolveUpstreamModel } from './model-map.js';
import { ARK_SIZE } from './volcengine.js';

/**
 * 通用 OpenAI / NewAPI / 灵境图片 兼容适配器（style = 'openai' | 'lingjing'(图) | 默认）：
 *   POST {base}/images/generations
 *   注意：/images/generations 规范不含参考图输入，带参考图时会直接抛出跳过，交由支持图生图的渠道处理。
 */
export async function callOpenAICompat(provider, gen, ctx) {
  const { upstreamFetch, refsOf, cacheRemote, writeMedia, VAR_DIR, BROWSER_HEADERS } = ctx;
  const key = provider.credential_ref ? process.env[provider.credential_ref] : null;
  const style = String(provider.style || 'wangpai');
  const openaiCompatible = style === 'openai' || style === 'lingjing';
  const url = openaiCompatible
    ? `${provider.base_url.replace(/\/$/, '')}/images/generations`
    : `${provider.base_url.replace(/\/$/, '')}/generations`;
  const refs = refsOf(gen);

  if (openaiCompatible && refs.length) {
    throw new Error(`${provider.name || provider.id} 不支持参考图（/images/generations 无图输入），跳过`);
  }

  const body = style === 'lingjing'
    ? {
      model: resolveUpstreamModel(gen.model),
      prompt: gen.prompt,
      n: 1,
      aspect_ratio: String(gen.ratio || '1:1'),
      resolution: String(gen.resolution || '1K').toUpperCase(),
      response_format: 'url',
    }
    : openaiCompatible
      ? {
        model: resolveUpstreamModel(gen.model),
        prompt: gen.prompt,
        n: 1,
        size: ARK_SIZE[String(gen.ratio || '')] || '1024x1024',
        response_format: 'url',
      }
      : {
        model: gen.model, prompt: gen.prompt, outputType: gen.output_type,
        ratio: gen.ratio, quality: gen.quality, duration: gen.duration,
      };

  const res = await upstreamFetch(url, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`上游 HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  const data = await res.json().catch(() => ({}));
  const resultUrl = data.resultUrl || data.url || data.output?.[0] || data.data?.[0]?.url;
  const outputType = /video/i.test(String(gen.output_type || '')) ? 'video' : 'image';
  let cachedResult = null;
  if (resultUrl) {
    cachedResult = await cacheRemote(new URL(resultUrl, provider.base_url).toString(), gen, outputType, provider);
  } else if (data.data?.[0]?.b64_json) {
    const buffer = Buffer.from(data.data[0].b64_json, 'base64');
    if (!buffer.length || buffer.length > 50 * 1024 * 1024) throw new Error('上游 base64 产物大小不合法');
    cachedResult = writeMedia({ varDir: VAR_DIR, generationId: gen.id, kind: outputType, buffer, ext: outputType === 'video' ? 'mp4' : 'png' }).url;
  }
  if (!cachedResult) throw new Error('上游未返回结果');
  const thumb = data.thumbUrl || data.thumbnail || data.data?.[0]?.thumb_url;
  return {
    resultUrl: cachedResult,
    thumbUrl: thumb ? await cacheRemote(new URL(thumb, provider.base_url).toString(), gen, 'thumb', provider).catch(() => null) : null,
    bucketKey: data.bucketKey || data.bucket_key || null,
    raw: data,
  };
}
