import { resolveUpstreamModel } from './model-map.js';

/**
 * 灵境 / Dragon 视频（style = 'lingjing' 且 output_type 为视频）：
 *   POST {base}/videos → GET {base}/videos/{id} 轮询 → completed 后下载 metadata.url
 *   图片仍由 openai.js 兼容分支处理。
 */
export async function callLingjingVideo(provider, gen, ctx) {
  const { upstreamFetch, log, sleep, refsOf, cacheRemote } = ctx;
  const key = process.env[provider.credential_ref] || '';
  const base = String(provider.base_url || '').replace(/\/$/, '');
  const refs = refsOf(gen).filter((u) => /^https?:\/\//i.test(u) && !/127\.0\.0\.1|localhost|0\.0\.0\.0/i.test(u));

  const body = {
    model: resolveUpstreamModel(gen.model),
    prompt: String(gen.prompt || ''),
    seconds: Math.max(4, Math.min(30, Number(gen.duration) || 5)),
  };
  const isDragon = String(provider.id || '') === 'provider-dragon-video';
  if (!isDragon) {
    body.aspect_ratio = String(gen.ratio || '16:9');
  }
  const res = String(gen.resolution || '').trim();
  if (res) body.resolution = res;
  if (refs.length) body.images = refs.slice(0, 3);

  const sub = await upstreamFetch(`${base}/videos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  if (!sub.ok) {
    const txt = await sub.text().catch(() => '');
    log.error(`[pipeline] upstream ${provider.name} HTTP ${sub.status}:`, txt.slice(0, 500));
    throw new Error(`上游服务返回 HTTP ${sub.status}`);
  }
  const task = await sub.json().catch(() => ({}));
  const taskId = task?.id;
  if (!taskId) throw new Error('上游服务未返回任务号');

  for (let i = 0; i < 160; i += 1) {
    await sleep(5000);
    const r = await upstreamFetch(`${base}/videos/${taskId}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) continue;
    const t = await r.json().catch(() => ({}));
    const status = String(t?.status || '');
    if (status === 'completed') {
      const url = t?.metadata?.url || t?.video_url || t?.url || t?.data?.[0]?.url;
      if (!url) throw new Error('上游任务完成但无 URL');
      return { resultUrl: await cacheRemote(String(url), gen, 'video', provider), thumbUrl: null, raw: t };
    }
    if (status === 'failed') {
      const detail = String(t?.error?.message || t?.message || '').slice(0, 160);
      log.error(`[pipeline] lingjing task failed:`, JSON.stringify(t).slice(0, 600));
      throw new Error(detail ? `上游任务失败：${detail}` : '上游任务失败');
    }
  }
  throw new Error('上游任务超时');
}
