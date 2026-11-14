/**
 * Local stand-in for the partner API described by
 * `https://wangpaiai.com/api/v1/docs` (spec copy kept at
 * `recon/api_v1_docs/docs.md`).
 *
 * This is NOT the live service and holds no key: it re-implements the documented
 * contract — paths, field names, status codes, error `code` values, idempotency
 * and rate-limit semantics — so the replica can exercise the whole
 * submit → poll → result path offline.
 *
 * Deliberately different from the live service, and labelled as such:
 *   * the model catalogue is synthetic (real ids are account-specific and were
 *     never observed; the docs call them `wp_…` shelf ids)
 *   * generation is simulated from elapsed time; no upstream model is called
 *   * "media" is a local file already in `public/media` rather than a produced
 *     asset, and `/media-cache/...` is answered by a route that redirects there
 */

export const API_VERSION = 'v1';
export const DAILY_CAP = 100;
export const SUBMIT_PER_MIN = 100;
export const QUERY_PER_MIN = 120;
export const UPLOAD_PER_MIN = 100;
export const CREDITS_PER_MIN = 30;
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_PROMPT_CHARS = 5000;

/** The simulated generation starts producing a result after this long. */
const DONE_AFTER_MS = 3000;
/** And a `failed` marker in the prompt fails this long after submission. */
const FAIL_AFTER_MS = 1500;

export type ApiInput = {
  id: string;
  type: 'text' | 'enum' | 'number' | 'boolean' | 'imageUrl' | 'videoUrl' | 'audioUrl';
  label: string;
  required?: boolean;
  options?: string[];
  default?: string | boolean | number;
  max?: number;
  min?: number;
};

export type ApiModel = {
  id: string;
  name: string;
  outputTypes: string[];
  capabilities: string[];
  priceCredits: number;
  priceByTier: Record<string, number>;
  proratesByDuration: boolean;
  perSecondBilling?: boolean;
  priceTiers: { inputs: Record<string, string>; priceCredits: number }[];
  inputs: ApiInput[];
};

const QUALITY = {
  id: 'quality',
  type: 'enum' as const,
  label: '画质',
  required: true,
  options: ['720p', '1080p'],
  default: '720p',
};
const DURATION = {
  id: 'duration',
  type: 'enum' as const,
  label: '时长(秒)',
  required: true,
  options: ['5', '15'],
  default: '5',
};
const PROMPT = {
  id: 'prompt',
  type: 'text' as const,
  label: '提示词',
  required: false,
  max: MAX_PROMPT_CHARS,
};

/** Synthetic catalogue; ids are local shelf names, not the live ones. */
export const MODELS: ApiModel[] = [
  {
    id: 'wp_local_t2v',
    name: '文生视频 (wp_local_t2v)',
    outputTypes: ['videoUrl'],
    capabilities: ['text-to-video'],
    priceCredits: 25,
    priceByTier: { '5/720p': 25, '15/720p': 75, '5/1080p': 50, '15/1080p': 150 },
    proratesByDuration: false,
    priceTiers: [
      { inputs: { duration: '5', quality: '720p' }, priceCredits: 25 },
      { inputs: { duration: '15', quality: '720p' }, priceCredits: 75 },
      { inputs: { duration: '5', quality: '1080p' }, priceCredits: 50 },
      { inputs: { duration: '15', quality: '1080p' }, priceCredits: 150 },
    ],
    inputs: [
      PROMPT,
      QUALITY,
      DURATION,
      { id: 'aspect_ratio', type: 'enum', label: '画幅', required: false, options: ['16:9', '9:16', '1:1'], default: '16:9' },
    ],
  },
  {
    id: 'wp_local_i2v',
    name: '图生视频 (wp_local_i2v)',
    outputTypes: ['videoUrl'],
    capabilities: ['image-to-video'],
    priceCredits: 30,
    priceByTier: { '5/720p': 30, '15/720p': 90 },
    proratesByDuration: false,
    priceTiers: [
      { inputs: { duration: '5', quality: '720p' }, priceCredits: 30 },
      { inputs: { duration: '15', quality: '720p' }, priceCredits: 90 },
    ],
    inputs: [
      PROMPT,
      { id: 'image_url', type: 'imageUrl', label: '参考图片', required: true },
      { id: 'image_url_2', type: 'imageUrl', label: '参考图片 2', required: false },
      QUALITY,
      DURATION,
      { id: 'faceModeEnabled', type: 'boolean', label: '人脸打码', required: false, default: true },
    ],
  },
  {
    id: 'wp_local_t2i',
    name: '文生图像 (wp_local_t2i)',
    outputTypes: ['videoUrl'],
    capabilities: ['text-to-image'],
    priceCredits: 5,
    priceByTier: { '1024/standard': 5, '2048/hd': 12 },
    proratesByDuration: false,
    priceTiers: [
      { inputs: { resolution: '1024', quality: 'standard' }, priceCredits: 5 },
      { inputs: { resolution: '2048', quality: 'hd' }, priceCredits: 12 },
    ],
    inputs: [
      PROMPT,
      { id: 'resolution', type: 'enum', label: '分辨率', required: true, options: ['1024', '2048'], default: '1024' },
      { id: 'quality', type: 'enum', label: '画质', required: true, options: ['standard', 'hd'], default: 'standard' },
      { id: 'aspect_ratio', type: 'enum', label: '画幅', required: false, options: ['16:9', '9:16', '1:1'], default: '1:1' },
    ],
  },
  {
    id: 'wp_local_audio',
    name: '音频生成 (wp_local_audio)',
    outputTypes: ['audioUrl'],
    capabilities: ['text-to-audio'],
    priceCredits: 8,
    priceByTier: { '10/standard': 8 },
    proratesByDuration: false,
    priceTiers: [{ inputs: { duration: '10', quality: 'standard' }, priceCredits: 8 }],
    inputs: [
      PROMPT,
      { id: 'duration', type: 'enum', label: '时长(秒)', required: true, options: ['10'], default: '10' },
      { id: 'quality', type: 'enum', label: '音质', required: true, options: ['standard'], default: 'standard' },
    ],
  },
  {
    id: 'wp_local_upscale',
    name: '视频超分 (wp_local_upscale)',
    outputTypes: ['videoUrl'],
    capabilities: ['video-upscale'],
    priceCredits: 4,
    priceByTier: { '1/2x': 4 },
    proratesByDuration: false,
    perSecondBilling: true,
    priceTiers: [{ inputs: { scale: '2x' }, priceCredits: 4 }],
    inputs: [
      { id: 'video_url', type: 'videoUrl', label: '源视频', required: true },
      { id: 'scale', type: 'enum', label: '倍率', required: true, options: ['2x', '4x'], default: '2x' },
    ],
  },
];

export const LIMITS: Record<string, number> = {
  submit: SUBMIT_PER_MIN,
  query: QUERY_PER_MIN,
  upload: UPLOAD_PER_MIN,
  credits: CREDITS_PER_MIN,
};

export type GenerationStatus = 'processing' | 'done' | 'failed';

export type Generation = {
  id: string;
  key: string;
  modelId: string;
  inputs: Record<string, unknown>;
  cost: number;
  createdAt: number;
  outputType: string;
  callbackUrl?: string;
  /** set when the caller asked for a forced failure, for testing the error path */
  forcedError?: string;
  resultUrl?: string | null;
  thumbUrl?: string | null;
  notified?: boolean;
};

type Bucket = { window: number; counts: Record<string, number> };
type State = {
  generations: Map<string, Generation>;
  order: string[];
  idempotency: Map<string, string>;
  buckets: Map<string, Bucket>;
  credits: number;
  usedToday: number;
  day: string;
  creditLog: { id: string; delta: number; at: string; note: string }[];
  uploads: Map<string, { url: string; bytes: number; at: number }>;
  uploadBytesWindow: { window: number; bytes: number };
  idSeq: number;
};

// A module-level singleton survives for the life of the dev/prod server process,
// matching the other local stubs in this project (see lib/store.ts).
const globalRef = globalThis as unknown as { __wangpaiApiV1?: State };

function nowDay(now = Date.now()): string {
  // the docs define the daily window as Beijing midnight
  const beijing = new Date(now + 8 * 3600 * 1000);
  return beijing.toISOString().slice(0, 10);
}

export function state(): State {
  if (!globalRef.__wangpaiApiV1) {
    globalRef.__wangpaiApiV1 = {
      generations: new Map(),
      order: [],
      idempotency: new Map(),
      buckets: new Map(),
      credits: 5000,
      usedToday: 0,
      day: nowDay(),
      creditLog: [],
      uploads: new Map(),
      uploadBytesWindow: { window: Math.floor(Date.now() / 3600_000), bytes: 0 },
      idSeq: 0,
    };
  }
  const s = globalRef.__wangpaiApiV1;
  const day = nowDay();
  if (s.day !== day) {
    s.day = day;
    s.usedToday = 0;
  }
  return s;
}

export const ERROR_MESSAGES: Record<string, string> = {
  unauthorized: '缺少或无效的 API key',
  forbidden: '这把 key 没有被授予该能力',
  invalid_request: '参数缺失或不合法',
  model_unavailable: '模型不存在或不在可用范围',
  insufficient_credits: '余额不足',
  not_found: '任务不存在或不属于这把 key',
  conflict: '并发冲突，请稍后重试',
  rate_limited: '请求过于频繁',
  daily_cap_exceeded: '当日生成条数已达上限',
  storage_capacity_exceeded: '上传存储已达上限',
  provider_unavailable: '上游生成服务暂不可用',
  server_error: '内部错误',
  VIDEO_REFERENCE_FORMAT_UNSUPPORTED: '参考视频不是 MP4/MOV',
};

export function viewOf(g: Generation, now = Date.now()) {
  const elapsed = now - g.createdAt;
  const base = {
    id: g.id,
    model: g.modelId,
    prompt: typeof g.inputs.prompt === 'string' ? g.inputs.prompt : '',
    duration: String(g.inputs.duration ?? ''),
    ratio: String(g.inputs.aspect_ratio ?? '16:9'),
    quality: String(g.inputs.quality ?? g.inputs.resolution ?? 'hd'),
    outputType: g.outputType,
    cost: g.cost,
    createdAt: new Date(g.createdAt).toISOString(),
    bucketKey: null as string | null,
  };

  if (g.forcedError) {
    if (elapsed < FAIL_AFTER_MS) {
      return { ...base, status: 'processing' as GenerationStatus, progress: 40, resultUrl: null, thumbUrl: null, mediaExpiresAt: null };
    }
    return {
      ...base,
      status: 'failed' as GenerationStatus,
      progress: 40,
      resultUrl: null,
      thumbUrl: null,
      mediaExpiresAt: null,
      error: g.forcedError,
      errorMessage: g.forcedError === 'generation_rejected'
        ? '上游拒单但未返回具体原因，可先原样重试一次。'
        : '生成失败（复刻版模拟）。',
    };
  }

  if (elapsed < DONE_AFTER_MS) {
    const progress = Math.max(0, Math.min(99, Math.floor((elapsed / DONE_AFTER_MS) * 99)));
    return { ...base, status: 'processing' as GenerationStatus, progress, resultUrl: null, thumbUrl: null, mediaExpiresAt: null };
  }
  return {
    ...base,
    status: 'done' as GenerationStatus,
    progress: 100,
    resultUrl: g.resultUrl ?? null,
    thumbUrl: g.thumbUrl ?? null,
    mediaExpiresAt: new Date(g.createdAt + 7 * 86400_000).toISOString(),
  };
}

export const RESULT_MEDIA: Record<string, { result: string; thumb: string }> = {
  videoUrl: { result: '/media/hero/hero-1.mp4', thumb: '/media/hero/hero-1-poster.webp' },
  audioUrl: { result: '/media/models/Elevenlabs.webm', thumb: '/media/start-2x.webp' },
  imageUrl: { result: '/media/start-2x.webp', thumb: '/media/start-2x.webp' },
};

export function makeId(): string {
  const s = state();
  s.idSeq += 1;
  return `cmb${s.idSeq.toString(36).padStart(6, '0')}local${Math.random().toString(36).slice(2, 8)}`;
}

/** Sliding one-minute window per key + operation. */
export function rateLimit(key: string, op: string, limit: number, now = Date.now()) {
  const s = state();
  const window = Math.floor(now / 60_000);
  const id = `${key}:${op}`;
  let bucket = s.buckets.get(id);
  if (!bucket || bucket.window !== window) {
    bucket = { window, counts: {} };
    s.buckets.set(id, bucket);
  }
  const used = (bucket.counts[key] ?? 0) + 1;
  bucket.counts[key] = used;
  if (used > limit) {
    const retry = 60 - Math.floor((now % 60_000) / 1000);
    return { ok: false as const, retryAfter: Math.max(1, retry) };
  }
  return { ok: true as const, used };
}

/** Look a model up by the id the caller passed as `modelId`. */
export function findModel(id: unknown): ApiModel | undefined {
  return typeof id === 'string' ? MODELS.find((m) => m.id === id) : undefined;
}

export function priceFor(model: ApiModel, inputs: Record<string, unknown>): number | null {
  for (const tier of model.priceTiers) {
    const match = Object.entries(tier.inputs).every(([k, v]) => String(inputs[k] ?? '') === v);
    if (match) return tier.priceCredits;
  }
  // a tier that only constrains one parameter still applies when the rest are absent
  for (const tier of model.priceTiers) {
    const keys = Object.keys(tier.inputs);
    if (keys.length === 1 && String(inputs[keys[0]] ?? model.inputs.find((i) => i.id === keys[0])?.default ?? '') === tier.inputs[keys[0]]) {
      return tier.priceCredits;
    }
  }
  return null;
}
