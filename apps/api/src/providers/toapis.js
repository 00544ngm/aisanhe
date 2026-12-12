import { resolveUpstreamModel } from './model-map.js';

/**
 * ToAPIs (toapis.cn/v1，style = 'toapis')：
 *   提交  POST {base}/images/generations   body: { model, prompt, size: '3:4', n: 1, image_urls?: [https://...] }
 *   轮询  GET  {base}/images/generations/{id}  -> status: 'completed', result.data[0].url, billing.cost_usd
 *   注意：image_urls 只接受公网直链，不支持 base64。
 */
export async function callToapis(provider, gen, ctx) {
  const { query, upstreamFetch, sleep, publicRef, cacheRemote } = ctx;
  const key = provider.credential_ref ? process.env[provider.credential_ref] : '';
  if (!key) throw new Error(`未配置 ${provider.credential_ref}`);
  const base = String(provider.base_url || 'https://toapis.cn/v1').replace(/\/$/, '');
  const upstreamModel = resolveUpstreamModel(gen.model);

  let rawRefs = [];
  try {
    rawRefs = Array.isArray(gen.reference_urls)
      ? gen.reference_urls
      : typeof gen.reference_urls === 'string'
        ? JSON.parse(gen.reference_urls || '[]')
        : [];
  } catch { rawRefs = []; }
  const publicUrls = (Array.isArray(rawRefs) ? rawRefs : [])
    .filter(Boolean)
    .map((u) => publicRef(u))
    .filter((u) => /^https?:\/\//i.test(u) && !/127\.0\.0\.1|localhost/i.test(u))
    .slice(0, 6);

  const ratio = String(gen.ratio || '1:1');
  const size = /^grok-image/i.test(upstreamModel) ? '1k' : ratio;
  const payload = {
    model: upstreamModel,
    prompt: String(gen.prompt || ''),
    size,
    n: 1,
    ...(publicUrls.length ? { image_urls: publicUrls } : {}),
  };

  const sub = await upstreamFetch(`${base}/images/generations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60_000),
  });
  const subText = await sub.text();
  if (!sub.ok) throw new Error(`ToAPIs HTTP ${sub.status} ${subText.slice(0, 200)}`);
  const created = JSON.parse(subText || '{}');
  const taskId = created?.id;
  if (!taskId) throw new Error('ToAPIs 未返回任务号');

  try {
    await query(
      `UPDATE generations SET upstream_provider=$2, upstream_task_id=$3, upstream_status='submitted', updated_at=now() WHERE id=$1`,
      [gen.id, provider.id, String(taskId)],
    );
  } catch { /* ignore */ }

  const deadline = Date.now() + 5 * 60 * 1000;
  let last = null;
  while (Date.now() < deadline) {
    await sleep(3000);
    const r = await upstreamFetch(`${base}/images/generations/${encodeURIComponent(taskId)}`, {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) continue;
    const d = await r.json().catch(() => ({}));
    last = d;
    if (d.status === 'completed' || d.status === 'succeeded') {
      const url = d?.result?.data?.[0]?.url || d?.data?.[0]?.url;
      if (!url) throw new Error('ToAPIs 完成但无结果地址');
      const costUsd = Number(d?.billing?.cost_usd);
      if (Number.isFinite(costUsd) && costUsd > 0) {
        await query(`UPDATE generations SET upstream_cost=$2, upstream_status='completed' WHERE id=$1`, [gen.id, costUsd]).catch(() => {});
      }
      const cached = await cacheRemote(String(url), gen, 'image', provider);
      return { resultUrl: cached, thumbUrl: null, raw: d };
    }
    if (d.status === 'failed' || d.status === 'error') {
      throw new Error(`ToAPIs 任务失败：${String(d?.error?.message || d?.message || '未知').slice(0, 200)}`);
    }
  }
  throw new Error(`ToAPIs 任务超时（task ${taskId}，最后状态 ${last?.status || 'unknown'}）`);
}
