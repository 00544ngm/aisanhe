/**
 * 火山方舟（Volcengine Ark，style = 'volcengine'）：
 *   图像：POST {base}/images/generations（同步返回 URL，支持 1~10 张参考图）
 *   视频：POST {base}/contents/generations/tasks → 轮询 GET .../tasks/{id}（异步）
 */
export const ARK_BASE = 'https://ark.cn-beijing.volces.com/api/v3';

export const ARK_IMG = {
  best: 'doubao-seedream-5-5-261028',       // images/generations ✓
  std: 'doubao-seedream-5-0-pro-260628',    // 5-0-260128 端点已关闭，改用 5-0-pro ✓
  lite: 'doubao-seedream-5-0-flash-260915', // images/generations ✓
};

export const ARK_VID_T2V = 'doubao-seedance-1-0-pro-250528';
export const ARK_VID_I2V = 'doubao-seedance-1-0-pro-250528';

// 火山 Seedream 5.x 要求面积 >= 921,600 像素
export const ARK_SIZE = {
  '16:9': '1280x720', '9:16': '720x1280', '1:1': '1024x1024',
  '4:3': '1280x960', '3:4': '960x1280', '21:9': '1512x648',
  '2:3': '832x1248', '3:2': '1248x832',
};

export function arkPlan(gen, refsOf) {
  const isVideo = /video/i.test(String(gen.output_type || ''));
  const refs = refsOf(gen);
  if (isVideo) {
    return { isVideo, model: refs.length ? ARK_VID_I2V : ARK_VID_T2V, refs };
  }
  const key = String(gen.model || '').toLowerCase();
  let model;
  if (refs.length) model = ARK_IMG.best;
  else if (/pro|max|ultra|hd|5-5/.test(key)) model = ARK_IMG.best;
  else if (/lite|fast|mini|flash/.test(key)) model = ARK_IMG.lite;
  else model = ARK_IMG.std;
  return { isVideo, model, refs };
}

export async function callVolcengine(provider, gen, ctx) {
  const { upstreamFetch, sleep, refsOf, cacheRemote } = ctx;
  const key = process.env[provider.credential_ref] || '';
  const base = String(provider.base_url || ARK_BASE).replace(/\/$/, '');
  const { isVideo, model, refs } = arkPlan(gen, refsOf);

  if (!isVideo) {
    const res = await upstreamFetch(`${base}/images/generations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        prompt: String(gen.prompt || ''),
        size: ARK_SIZE[String(gen.ratio || '')] || '1024x1024',
        response_format: 'url',
        ...(refs.length ? { image: refs.length === 1 ? refs[0] : refs.slice(0, 10) } : {}),
      }),
      signal: AbortSignal.timeout(180_000),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Ark 图像 HTTP ${res.status} ${txt.slice(0, 200)}`);
    }
    const data = await res.json().catch(() => ({}));
    const url = data?.data?.[0]?.url;
    if (!url) throw new Error('Ark 图像未返回 URL');
    return { resultUrl: await cacheRemote(url, gen, 'image', provider), thumbUrl: null, raw: data, arkModel: model };
  }

  const content = [{ type: 'text', text: String(gen.prompt || '') }];
  if (refs.length) content.push({ type: 'image_url', image_url: { url: refs[0] } });
  const cre = await upstreamFetch(`${base}/contents/generations/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, content, ...(gen.duration ? { duration: Number(gen.duration) } : {}) }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!cre.ok) {
    const txt = await cre.text().catch(() => '');
    throw new Error(`Ark 视频提交 HTTP ${cre.status} ${txt.slice(0, 200)}`);
  }
  const task = await cre.json().catch(() => ({}));
  const taskId = task?.id;
  if (!taskId) throw new Error('Ark 视频未返回任务 ID');

  for (let i = 0; i < 120; i += 1) {
    await sleep(5000);
    const r = await upstreamFetch(`${base}/contents/generations/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) continue;
    const t = await r.json().catch(() => ({}));
    const status = String(t?.status || '');
    if (status === 'succeeded') {
      const url = t?.content?.video_url || t?.content?.url;
      if (!url) throw new Error('Ark 视频成功但无 URL');
      return { resultUrl: await cacheRemote(url, gen, 'video', provider), thumbUrl: null, raw: t, arkModel: model };
    }
    if (status === 'failed') throw new Error(`Ark 视频失败：${t?.error?.message || status}`);
  }
  throw new Error('Ark 视频任务超时（10 分钟）');
}
