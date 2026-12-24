export type TabKey =
  | 'image'
  | 'whitebg'
  | 'batch'
  | 'edit'
  | 'optimize'
  | 'imitate'
  | 'detail_set'
  | 'material_set'
  | 'fission'
  | 'single_tools'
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
  /** 生成该图时使用的原图/参考图（用于大图弹窗 1:1 等宽原图对比） */
  sourceRefs?: string[];
  /** 生成时间（时间戳或 ISO 串，用于画布卡片展示与区分批次） */
  createdAt?: string | number;
  /** 生成模式标签（如 防侵权重构 / 两步重构 / 先构图后换品 / 精准复刻） */
  modeLabel?: string;
  /** 失败卡片的一键重试回调（套图/裂变/模仿套图单张失败时留在画布上可直接重跑） */
  retryFn?: () => void;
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
  let bearer = '';
  try {
    if (typeof window !== 'undefined') {
      bearer =
        window.localStorage.getItem('sanhe.feishu.apiKey') ||
        window.localStorage.getItem('sanhe.iframe.token') ||
        '';
    }
  } catch { /* ignore */ }
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      ...(init?.headers || {}),
    },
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
  const specs = await loadModelArgSpecs();
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(specs)) out[k] = v.ids;
  return out;
}

/** 每个模型每个参数的候选值，例如 { 'MT · GPT Image 2': { aspect_ratio: ['1:1','4:3','3:4'] } } */
export type ModelArgSpec = {
  ids: string[];
  options: Record<string, string[]>;
  supportsRef?: boolean;
  priceCredits?: number;
};

function cleanModelDisplayName(raw: string): string {
  const clean = String(raw || '').replace(/\s*[（(]\s*[A-Za-z0-9][A-Za-z0-9._-]{1,40}\s*[)）]\s*$/, '').trim();
  return clean || String(raw || '');
}

/**
 * 参数级 + 选项级映射。
 *
 * `loadModelArgs` 只知道「模型有哪些参数」，不知道「每个参数能取哪些值」，
 * 于是模型只支持 1:1/4:3/3:4 时，前端下拉里仍然会出现 2:3、21:9 这些选不了的值。
 * 这里把 options 一起读出来，前端据此过滤下拉选项。
 *
 * 接口没返回 options 时该参数留空数组，前端回落到「显示全部」。
 */
export async function loadModelArgSpecs(): Promise<Record<string, ModelArgSpec>> {
  try {
    const data = await jsonFetch<{
      models?: {
        id?: string;
        name?: string;
        displayName?: string;
        priceCredits?: number;
        supportsRef?: boolean;
        inputs?: { id?: string; name?: string; options?: unknown[] }[] | string[];
      }[];
    }>('/api/generate/models');
    const out: Record<string, ModelArgSpec> = {};
    for (const m of data.models || []) {
      const primary = String(m.displayName || (m.name ? cleanModelDisplayName(m.name) : '') || m.id || '');
      if (!primary) continue;
      const raw = Array.isArray(m.inputs) ? m.inputs : [];
      const ids: string[] = [];
      const options: Record<string, string[]> = {};
      for (const i of raw) {
        if (typeof i === 'string') { ids.push(i); continue; }
        const id = String(i?.id || i?.name || '');
        if (!id) continue;
        ids.push(id);
        const opts = Array.isArray(i?.options) ? i.options.map((o) => String(o)) : [];
        if (opts.length) options[id] = opts;
      }
      const spec: ModelArgSpec = {
        ids,
        options,
        supportsRef: m.supportsRef,
        priceCredits: typeof m.priceCredits === 'number' ? m.priceCredits : undefined,
      };
      out[primary] = spec;
      if (m.name && m.name !== primary) out[m.name] = spec;
      if (m.id && m.id !== primary) out[m.id] = spec;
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
    return (first.data || []).map((d) => ({ url: d.url, status: 'done' as const, prompt: input.prompt, model: input.model, id: first.generationId, createdAt: Date.now() }));
  }
  const started = Date.now();
  while (Date.now() - started < 240_000) {
    const elapsed = Date.now() - started;
    await new Promise((r) => setTimeout(r, elapsed < 10_000 ? 2000 : 3000));
    if (input.signal?.aborted) throw new Error('已取消');
    const r = await jsonFetch<{ status: string; data?: { url: string }[]; error?: string }>(
      `/api/generate/result?id=${encodeURIComponent(first.generationId)}`,
      { signal: input.signal },
    );
    if (r.status === 'done') {
      return (r.data || []).map((d) => ({ url: d.url, status: 'done' as const, prompt: input.prompt, model: input.model, id: first.generationId, createdAt: Date.now() }));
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
  sourceRefs?: string[];
  modeLabel?: string;
};

type RawHistoryItem = {
  id: string;
  created_at?: string;
  action?: string;
  model?: string;
  status?: string;
  error?: string | null;
  metadata?: { images?: string[]; prompt?: string; summary?: string; sourceRefs?: string[]; modeLabel?: string };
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
      sourceRefs: it.metadata?.sourceRefs,
      modeLabel: it.metadata?.modeLabel,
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

/** 沃尔玛美国站 A+B 组合图前置视觉识别（单次同时分析 A/B 主体外形、商标Logo、自然比例与美式场景） */
export async function analyzeCombo<T = Record<string, unknown>>(imageA: string, imageB: string, signal?: AbortSignal): Promise<T | null> {
  const data = await jsonFetch<{ ok?: boolean; analysis?: T }>('/api/ecomm/analyze-combo', {
    method: 'POST',
    body: JSON.stringify({ imageA, imageB }),
    signal,
  });
  return data.analysis ?? null;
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

export type GenFeedbackInput = {
  generationId?: string;
  rating: 'up' | 'down';
  tags?: string[];
  note?: string;
  screenshots?: string[];
  modelName?: string;
  prompt?: string;
  resultUrl?: string;
};

/** 提交单张作品的 👍/👎 反馈（支持备注与最多 3 张截图粘贴） */
export async function submitGenFeedback(input: GenFeedbackInput): Promise<{ ok: boolean; feedback?: { id: string; rating: 'up' | 'down' } }> {
  return jsonFetch('/api/ecomm/feedback', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
