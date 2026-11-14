import { authenticate, fail, guard } from '@/lib/api-v1-server';
import { state } from '@/lib/api-v1';

/**
 * /api/v1/credits — read and adjust the bound account's balance (§8).
 *
 * ⚠️ The spec marks this capability **off by default: every call is
 * `403 forbidden`** until the operator grants 额度管理权限 for the key. The
 * stand-in reproduces that default exactly (`WANGPAI_API_V1_CREDITS=on` flips it
 * locally so the success path can be exercised).
 *
 * GET and POST share one 30/min bucket, as documented. `POST` requires
 * `idempotencyKey` and exactly one of `delta` / `targetCredits`.
 */
const ENABLED = process.env.WANGPAI_API_V1_CREDITS === 'on';

export async function GET(request: Request) {
  const auth = authenticate(request);
  if ('error' in auth) return auth.error;
  const g = guard(request, 'credits');
  if ('error' in g) return g.error;
  if (!ENABLED) return fail(403, 'forbidden', '这把 key 没有被授予「额度管理权限」');

  const s = state();
  return Response.json({ account: { credits: Math.round(s.credits * 10) / 10 }, scope: g.key });
}

export async function POST(request: Request) {
  const auth = authenticate(request);
  if ('error' in auth) return auth.error;
  const g = guard(request, 'credits');
  if ('error' in g) return g.error;
  if (!ENABLED) return fail(403, 'forbidden', '这把 key 没有被授予「额度管理权限」');

  let body: { idempotencyKey?: string; delta?: number; targetCredits?: number; userId?: string; email?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, 'invalid_request', '请求体不是合法 JSON');
  }

  if (!body.idempotencyKey || body.idempotencyKey.length > 128) {
    return fail(400, 'invalid_request', 'idempotencyKey 必填且不超过 128 字符');
  }
  const hasDelta = typeof body.delta === 'number';
  const hasTarget = typeof body.targetCredits === 'number';
  if (hasDelta === hasTarget) return fail(400, 'invalid_request', 'delta 与 targetCredits 二选一');

  const s = state();
  const logKey = `creditlog:${body.idempotencyKey}`;
  const seen = s.creditLog.find((l) => l.id === logKey);
  if (seen) {
    // idempotent replay: no second write
    return Response.json({ applied: false, delta: 0, creditLogId: seen.id, account: { credits: s.credits } });
  }

  const before = s.credits;
  const next = hasDelta ? before + (body.delta as number) : (body.targetCredits as number);
  const magnitude = Math.abs(next - before);
  if (magnitude > 1_000_000) return fail(400, 'invalid_request', '单笔绝对值上限 1,000,000');
  if (Math.abs(next - before) > 0 && Math.abs(next - before) < 0.1) return fail(400, 'invalid_request', '最小 0.1 元宝');
  if (next < 0) return Response.json({ error: '余额不能为负', code: 'insufficient_credits' }, { status: 402 });

  s.credits = Math.round(next * 10) / 10;
  s.creditLog.push({ id: logKey, delta: s.credits - before, at: new Date().toISOString(), note: 'local stand-in' });

  return Response.json({
    applied: true,
    delta: Math.round((s.credits - before) * 10) / 10,
    creditLogId: logKey,
    account: { credits: s.credits },
  });
}
