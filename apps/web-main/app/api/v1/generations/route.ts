import { expandImages, createGeneration, dailyCapError, fail, guard, validateInputs } from '@/lib/api-v1-server';
import { findModel, priceFor, state, viewOf } from '@/lib/api-v1';

/**
 * /api/v1/generations
 *
 * POST — submit (§6). 202 with `{ generation, account }`; `generation.cost` is
 * charged synchronously and `account.credits` is the balance afterwards.
 * `Idempotency-Key` replays the original task's *current* state and never charges
 * twice. `callbackUrl` is accepted and validated, but nothing is delivered — this
 * stand-in makes no outbound network calls.
 *
 * GET — list (§8): `status`, `limit` (default 20, max 100), `cursor`.
 */
export async function POST(request: Request) {
  const auth = guard(request, 'submit');
  if ('error' in auth) return auth.error;

  const cap = dailyCapError();
  if (cap) return cap;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400, 'invalid_request', '请求体不是合法 JSON');
  }

  const model = findModel(body.modelId);
  if (!model) return fail(400, 'model_unavailable', `未知 modelId：${String(body.modelId ?? '')}`);

  const rawInputs = (body.inputs ?? {}) as Record<string, unknown>;
  const validated = validateInputs(model, rawInputs);
  if ('status' in validated) {
    return fail(validated.status, String(validated.body.code), String(validated.body.error));
  }

  const imgErr = expandImages(model, validated.inputs, rawInputs.images);
  if (imgErr) return fail(imgErr.status, String(imgErr.body.code), String(imgErr.body.error));

  if (typeof body.callbackUrl === 'string') {
    if (!/^https:\/\//i.test(body.callbackUrl) || body.callbackUrl.length > 2000) {
      return fail(400, 'invalid_request', 'callbackUrl 必须是 https 且不超过 2000 字符（不计费）');
    }
  }

  const s = state();
  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey !== null) {
    if (idempotencyKey.length < 1 || idempotencyKey.length > 128) {
      return fail(400, 'invalid_request', 'Idempotency-Key 长度须在 1–128 之间（不计费）');
    }
    const existingId = s.idempotency.get(`${auth.key}:${idempotencyKey}`);
    const existing = existingId ? s.generations.get(existingId) : undefined;
    if (existing) {
      // replay: the original task, in its current state (§6)
      return Response.json({ generation: viewOf(existing), account: { credits: s.credits } });
    }
  }

  // the spec checks the balance before charging; nothing is refunded locally
  const cost = priceFor(model, validated.inputs) ?? model.priceCredits;
  if (cost > s.credits) return fail(402, 'insufficient_credits');

  const generation = createGeneration({
    key: auth.key,
    model,
    inputs: validated.inputs,
    callbackUrl: typeof body.callbackUrl === 'string' ? body.callbackUrl : undefined,
    origin: new URL(request.url).origin,
  });
  if (idempotencyKey) s.idempotency.set(`${auth.key}:${idempotencyKey}`, generation.id);

  return Response.json({ generation, account: { credits: s.credits } }, { status: 202 });
}

export async function GET(request: Request) {
  const auth = guard(request, 'query');
  if ('error' in auth) return auth.error;

  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const limitRaw = Number(url.searchParams.get('limit') ?? 20);
  const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, Math.floor(limitRaw))) : 20;
  const cursor = url.searchParams.get('cursor');

  if (status && !['pending', 'processing', 'done', 'failed'].includes(status)) {
    return fail(400, 'invalid_request', 'status 只能是 pending / processing / done / failed');
  }

  const s = state();
  const mine = s.order
    .map((id) => s.generations.get(id))
    .filter((g): g is NonNullable<typeof g> => !!g && g.key === auth.key);

  let start = 0;
  if (cursor) {
    const at = mine.findIndex((g) => g.id === cursor);
    if (at < 0) return fail(400, 'invalid_request', 'cursor 无效或不属于这把 key');
    start = at + 1;
  }

  const filtered = mine.map((g) => viewOf(g)).filter((v) => (status ? v.status === status : true));
  const page = filtered.slice(start, start + limit);
  const nextCursor = start + limit < filtered.length ? (page[page.length - 1]?.id ?? null) : null;

  return Response.json({ generations: page, nextCursor });
}
