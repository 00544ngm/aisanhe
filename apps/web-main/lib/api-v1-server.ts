import {
  DAILY_CAP,
  ERROR_MESSAGES,
  RESULT_MEDIA,
  SUBMIT_PER_MIN,
  QUERY_PER_MIN,
  UPLOAD_PER_MIN,
  CREDITS_PER_MIN,
  MAX_PROMPT_CHARS,
  MAX_UPLOAD_BYTES,
  makeId,
  priceFor,
  rateLimit,
  state,
  viewOf,
  type ApiModel,
} from '@/lib/api-v1';

/**
 * Shared helpers for the local partner-API stand-in.
 *
 * Every response follows the published spec (`recon/api_v1_docs/docs.md` §9):
 * non-2xx answers are `{ error, code }`, and programs are expected to branch on
 * `code` only. Rate-limit buckets are the documented ones — submit 100/min,
 * query 120/min, upload 100/min, credits 30/min — and `429 rate_limited` carries
 * `Retry-After` while `429 daily_cap_exceeded` deliberately does not.
 */

export type ApiError = { body: Record<string, unknown>; status: number };

export function fail(status: number, code: string, message?: string, extra: Record<string, unknown> = {}) {
  return Response.json(
    { error: message ?? ERROR_MESSAGES[code] ?? code, code, ...extra },
    { status, headers: code === 'rate_limited' && typeof extra.retryAfter === 'number'
      ? { 'Retry-After': String(extra.retryAfter) }
      : undefined },
  );
}

/** `Authorization: Bearer wp_…`; any non-empty `wp_` value is accepted locally. */
export function authenticate(request: Request): { key: string } | { error: Response } {
  const header = request.headers.get('authorization') ?? '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1].trim()) {
    return { error: fail(401, 'unauthorized', '缺少 Authorization: Bearer <API key>') };
  }
  return { key: match[1].trim() };
}

export function guard(request: Request, op: 'submit' | 'query' | 'upload' | 'credits') {
  const auth = authenticate(request);
  if ('error' in auth) return auth;
  const limit = { submit: SUBMIT_PER_MIN, query: QUERY_PER_MIN, upload: UPLOAD_PER_MIN, credits: CREDITS_PER_MIN }[op];
  const rl = rateLimit(auth.key, op, limit);
  if (!rl.ok) {
    return { error: fail(429, 'rate_limited', `超过 ${op} 限频（${limit}/分钟）`, { retryAfter: rl.retryAfter }) };
  }
  return auth;
}

/**
 * Validate `inputs` against the model's parameter table, filling enum defaults
 * the way the spec describes (case-insensitive enum matching, normalised to the
 * declared value). Returns the normalised inputs or a spec-shaped error.
 */
export function validateInputs(model: ApiModel, raw: unknown): { inputs: Record<string, unknown> } | ApiError {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { status: 400, body: { error: 'inputs 必须是对象', code: 'invalid_request' } };
  }
  const given = raw as Record<string, unknown>;
  const known = new Set(model.inputs.map((i) => i.id));
  const inputs: Record<string, unknown> = {};

  for (const spec of model.inputs) {
    let value = given[spec.id];
    if (spec.type === 'enum') {
      if (value === undefined && spec.id !== 'duration' && spec.default !== undefined) value = spec.default;
      if (value === undefined) {
        if (spec.required) return { status: 400, body: { error: `缺少必填参数 ${spec.id}`, code: 'invalid_request' } };
        continue;
      }
      const options = spec.options ?? [];
      const hit = options.find((o) => o.toLowerCase() === String(value).toLowerCase());
      if (!hit) {
        return {
          status: 400,
          body: { error: `${spec.id} 不在可选范围（${options.join(' / ')}）`, code: 'invalid_request' },
        };
      }
      inputs[spec.id] = hit;
      continue;
    }
    if (value === undefined) {
      if (spec.required) return { status: 400, body: { error: `缺少必填参数 ${spec.id}`, code: 'invalid_request' } };
      continue;
    }
    if (spec.type === 'text') {
      const text = String(value);
      const max = spec.max ?? MAX_PROMPT_CHARS;
      // the spec counts UTF-16 code units and applies the limit per text input
      if (text.length > max) {
        return { status: 400, body: { error: `提示词最多 ${max} 个字符`, code: 'invalid_request' } };
      }
      inputs[spec.id] = text;
      continue;
    }
    if (spec.type === 'imageUrl' || spec.type === 'videoUrl' || spec.type === 'audioUrl') {
      const url = String(value);
      if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) {
        return { status: 400, body: { error: `${spec.id} 必须是 http(s) 直链或站内地址`, code: 'invalid_request' } };
      }
      inputs[spec.id] = url;
      continue;
    }
    inputs[spec.id] = value;
  }

  const unknown = Object.keys(given).filter((k) => !known.has(k) && k !== 'images');
  if (unknown.length) {
    return { status: 400, body: { error: `未知参数：${unknown.join(', ')}`, code: 'invalid_request' } };
  }
  return { inputs };
}

/** `images: [...]` fills the model's reference-image slots in order (§6). */
export function expandImages(model: ApiModel, inputs: Record<string, unknown>, raw: unknown): ApiError | null {
  if (raw === undefined) return null;
  if (!Array.isArray(raw) || raw.length === 0 || raw.some((v) => typeof v !== 'string' || !v)) {
    return { status: 400, body: { error: 'images 必须是非空字符串数组', code: 'invalid_request' } };
  }
  const slots = model.inputs.filter((i) => i.type === 'imageUrl').map((i) => i.id);
  if (!slots.length) {
    return { status: 400, body: { error: '该模型没有参考图槽位', code: 'invalid_request' } };
  }
  if (raw.length > slots.length) {
    return { status: 400, body: { error: `images 最多 ${slots.length} 项`, code: 'invalid_request' } };
  }
  raw.forEach((url, i) => {
    if (inputs[slots[i]] === undefined) inputs[slots[i]] = url;
  });
  return null;
}

/** `[fail:code]` in the prompt drives the simulated failure path (§7). */
export function forcedErrorOf(inputs: Record<string, unknown>): string | undefined {
  const prompt = typeof inputs.prompt === 'string' ? inputs.prompt : '';
  const m = prompt.match(/\[fail:([a-z_]+)\]/i);
  return m ? m[1] : undefined;
}

export function createGeneration(options: {
  key: string;
  model: ApiModel;
  inputs: Record<string, unknown>;
  callbackUrl?: string;
  origin: string;
}): ReturnType<typeof viewOf> {
  const s = state();
  const { model, inputs } = options;
  const cost = priceFor(model, inputs) ?? model.priceCredits;
  const id = makeId();
  const media = RESULT_MEDIA[model.outputTypes[0]] ?? RESULT_MEDIA.videoUrl;
  const token = id.slice(-10);
  const isVideo = model.outputTypes[0] === 'videoUrl';
  const generation = {
    id,
    key: options.key,
    modelId: model.id,
    inputs,
    cost,
    createdAt: Date.now(),
    outputType: model.outputTypes[0],
    callbackUrl: options.callbackUrl,
    forcedError: forcedErrorOf(inputs),
    // the live service exposes results under /media-cache/…; this stand-in
    // serves the same path shape from a local file (see the media-cache route)
    resultUrl: `${options.origin}/media-cache/${token}${isVideo ? '.mp4' : media.result.endsWith('.webm') ? '.webm' : '.webp'}`,
    thumbUrl: `${options.origin}${media.thumb}`,
  };
  s.generations.set(id, generation);
  s.order.unshift(id);
  s.credits = Math.max(0, s.credits - cost);
  s.usedToday += 1;
  return viewOf(generation);
}

export function dailyCapError() {
  const s = state();
  if (s.usedToday >= DAILY_CAP) {
    return fail(429, 'daily_cap_exceeded', `当日生成条数上限 ${DAILY_CAP} 已用完，北京时间 0 点恢复`);
  }
  return null;
}

export function uploadBudget(bytes: number) {
  const s = state();
  const window = Math.floor(Date.now() / 3600_000);
  if (s.uploadBytesWindow.window !== window) s.uploadBytesWindow = { window, bytes: 0 };
  s.uploadBytesWindow.bytes += bytes;
  const limit = 512 * 1024 * 1024;
  if (s.uploadBytesWindow.bytes > limit) {
    const retry = 3600 - Math.floor((Date.now() % 3600_000) / 1000);
    return fail(429, 'rate_limited', '本小时上传字节预算已用完', { retryAfter: Math.max(1, retry) });
  }
  return null;
}

export { MAX_UPLOAD_BYTES };
