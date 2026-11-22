export type TabKey =
  | 'image'
  | 'whitebg'
  | 'batch'
  | 'edit'
  | 'optimize'
  | 'imitate'
  | 'marketing'
  | 'reverse'
  | 'combo'
  | 'history';

export type ModelOption = {
  id: string;
  displayName: string;
  outputType: 'imageUrl' | 'videoUrl' | 'audioUrl' | 'text';
  priceCredits?: number;
  inputs?: string[];
};

export type GenImage = {
  id?: string;
  url: string;
  prompt?: string;
  model?: string;
  status?: 'pending' | 'done' | 'failed';
  error?: string;
  kind?: 'image' | 'video';
};

export type VideoTask = {
  id: string;
  status: string;
  progress?: number;
  prompt?: string;
  model?: string;
  modelName?: string;
  resultUrl?: string;
  cost?: number;
  error?: string;
  createdAt?: string;
};

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(String((data as { error?: string })?.error || `请求失败（${res.status}）`));
  return data;
}

export async function loadModels(): Promise<ModelOption[]> {
  const data = await jsonFetch<{ imageModels?: string[]; videoModels?: string[]; defaultImageModel?: string }>(
    '/api/models',
  );
  const seen = new Set<string>();
  const out: ModelOption[] = [];
  for (const name of data.imageModels || []) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ id: name, displayName: name, outputType: 'imageUrl' });
  }
  for (const name of data.videoModels || []) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ id: name, displayName: name, outputType: 'videoUrl' });
  }
  return out;
}

/**
 * 拉每个模型支持哪些参数（供前端按模型动态显示下拉用）。
 *
 * `/api/models` 只给名字，没有参数表；`/api/generate/models` 才带 inputs。
 * 这里把 inputs 归一成「参数名字符串数组」——后端返回的元素是对象（{id,...}），
 * 直接当字符串用会变成 [object Object]。
 *
 * 返回：{ 模型显示名: ['prompt','resolution','aspect_ratio',...] }
 */
export async function loadModelArgs(): Promise<Record<string, string[]>> {
  try {
    const data = await jsonFetch<{ models?: { id?: string; displayName?: string; inputs?: unknown[] }[] }>('/api/generate/models');
    const out: Record<string, string[]> = {};
    for (const m of data.models || []) {
      const key = String(m.displayName || m.id || '');
      if (!key) continue;
      const args = (m.inputs || [])
        .map((i) => (typeof i === 'string' ? i : String((i as { id?: string; name?: string })?.id || (i as { name?: string })?.name || '')))
        .filter(Boolean);
      out[key] = args;
      if (m.id && m.id !== key) out[m.id] = args; // 同时按 id 索引，防止上游用 id 查
    }
    return out;
  } catch {
    return {};
  }
}

export function fileToDataUrl(file: File, maxEdge = 1280, quality = 0.85): Promise<string> {  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const src = String(reader.result || '');
      if (!/^image\//.test(file.type)) return resolve(src);
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(src);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export type SubmitImageInput = {
  module: string;
  model: string;
  prompt: string;
  negativePrompt?: string;
  ratio?: string;
  size?: string;
  quality?: string;
  count?: number;
  references?: string[];
  signal?: AbortSignal;
};

/** 提交一张图，返回轮询后的结果（兼容 202 + /api/generate/result） */
export async function submitImage(input: SubmitImageInput): Promise<GenImage[]> {
  const body = {
    module: input.module,
    mode: input.module,
    model: input.model,
    provider: 'sanhe',
    prompt: input.prompt,
    negativePrompt: input.negativePrompt || '',
    imageRatio: input.ratio || '1:1',
    imageSize: input.size || '1024x1024',
    imageCount: 1,
    quality: input.quality || 'high',
    references: input.references || [],
    allowProviderFallback: false,
  };
  const first = await jsonFetch<{ pending?: boolean; generationId?: string; data?: { url: string }[] }>(
    '/api/generate',
    { method: 'POST', body: JSON.stringify(body), signal: input.signal },
  );
  if (!first.pending || !first.generationId) {
    return (first.data || []).map((d) => ({ url: d.url, prompt: input.prompt, model: input.model, id: first.generationId }));
  }
  const started = Date.now();
  while (Date.now() - started < 240_000) {
    await new Promise((r) => setTimeout(r, 1500));
    if (input.signal?.aborted) throw new Error('已取消');
    const r = await jsonFetch<{ status: string; data?: { url: string }[]; error?: string }>(
      `/api/generate/result?id=${encodeURIComponent(first.generationId)}`,
      { signal: input.signal },
    );
    if (r.status === 'done') {
      return (r.data || []).map((d) => ({ url: d.url, prompt: input.prompt, model: input.model, id: first.generationId }));
    }
    if (r.status === 'failed') throw new Error(r.error || '生成失败');
  }
  throw new Error('生成超时，请稍后在「我的资产」查看');
}

/** 局部修改：把浏览器合成好的最终图落库，替换这条生成记录的产物 */
export async function finalizeLocalEdit(input: { generationId: string; dataUrl: string }): Promise<string> {
  const data = await jsonFetch<{ ok?: boolean; url?: string }>('/api/ecomm/finalize-edit', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (!data.url) throw new Error('保存修改结果失败');
  return data.url;
}

export async function submitVideo(input: {
  model: string;
  prompt: string;
  duration?: number;
  quality?: string;
  ratio?: string;
  references?: string[];
}): Promise<VideoTask> {
  const data = await jsonFetch<{ task?: VideoTask }>('/api/video/generate', {
    method: 'POST',
    body: JSON.stringify({
      model: input.model,
      prompt: input.prompt,
      options: {
        duration: input.duration ?? 5,
        quality: input.quality ?? '768p',
        aspect_ratio: input.ratio ?? '16:9',
      },
      media: input.references || [],
    }),
  });
  if (!data.task?.id) throw new Error('视频任务提交失败');
  return data.task;
}

export async function pollVideo(id: string): Promise<VideoTask> {
  const data = await jsonFetch<{ task?: VideoTask }>(`/api/video/tasks/${encodeURIComponent(id)}`);
  if (!data.task) throw new Error('任务不存在');
  return data.task;
}

export async function loadVideoTasks(limit = 12): Promise<VideoTask[]> {
  const data = await jsonFetch<{ tasks?: VideoTask[] }>(`/api/video/tasks?limit=${limit}`);
  return data.tasks || [];
}

export type HistoryItem = {
  id: string;
  createdAt?: string;
  createdAtText?: string;
  module?: string;
  model?: string;
  prompt?: string;
  images?: string[];
  /** 'failed' 的历史项没有图，但有错误原因 —— 用来在画布上继续显示失败卡片 */
  status?: string;
  error?: string | null;
};

type RawHistoryItem = {
  id: string;
  created_at?: string;
  action?: string;
  model?: string;
  status?: string;
  error?: string | null;
  metadata?: { images?: string[]; prompt?: string; summary?: string };
};

export async function loadHistory(): Promise<HistoryItem[]> {
  const data = await jsonFetch<{ promptHistory?: RawHistoryItem[]; imageHistory?: RawHistoryItem[]; failedHistory?: RawHistoryItem[] }>('/api/history');
  const merged = [...(data.imageHistory || []), ...(data.promptHistory || []), ...(data.failedHistory || [])];
  const seen = new Set<string>();
  return merged
    .filter((it) => {
      if (!it?.id || seen.has(it.id)) return false;
      seen.add(it.id);
      return true;
    })
    .map((it) => ({
      id: it.id,
      createdAt: it.created_at,
      createdAtText: it.created_at ? new Date(it.created_at).toLocaleString('zh-CN', { hour12: false }) : undefined,
      module: it.action === 'video' ? '视频生成' : it.action === 'image' ? '图片生成' : it.action,
      model: it.model,
      prompt: it.metadata?.prompt || it.metadata?.summary || '',
      images: it.metadata?.images || [],
      status: it.status,
      error: it.error ?? null,
    }));
}

export async function reversePrompt(image: string, extra?: string): Promise<{ prompt: string; model?: string }> {
  return jsonFetch<{ prompt: string; model?: string }>('/api/reverse', {
    method: 'POST',
    body: JSON.stringify({ imageBase64: image, instructionTemplate: extra || undefined }),
  });
}

/** 让视觉模型分析一组图片（产品组 / 场景组），返回可直接写进生图提示词的描述 */
export async function analyzeImageSet(images: string[], purpose: 'product' | 'scene'): Promise<string> {
  const data = await jsonFetch<{ text?: string }>('/api/ecomm/analyze-set', {
    method: 'POST',
    body: JSON.stringify({ images, purpose }),
  });
  return String(data.text || '').trim();
}

/** 把画布里的图片地址转成 dataURL，作为参考图提交 */
export async function urlToDataUrl(url: string): Promise<string> {
  if (/^data:image\//i.test(url)) return url;
  const data = await jsonFetch<{ dataUrl?: string }>('/api/image-to-base64', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
  if (!data.dataUrl) throw new Error('图片读取失败');
  return data.dataUrl;
}

export type PromptPreset = { id: string; label: string; prompt: string; sort?: number };

/** 读取电商各模块的内置提示词（后台可维护） */
export async function loadPresets(): Promise<Record<string, PromptPreset[]>> {
  const data = await jsonFetch<{ presets?: Record<string, PromptPreset[]> }>('/api/ecommerce/presets');
  return data.presets || {};
}
