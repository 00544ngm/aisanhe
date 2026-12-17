/**
 * /api/reverse 专用代理。
 *
 * 为什么不用 next.config 的 rewrite：
 *   Next 内置 rewrite 代理会在约 30 秒切断上游
 *   （日志：Failed to proxy ... [Error: socket hang up] { code: 'ECONNRESET' }），
 *   而 /api/reverse 现在要 60~240 秒（多模态模型读多张图 + 长提示词）。
 *
 * 所以把这条路径从 beforeFiles 代理里排除（见 next.config.mjs 的负向前瞻），
 * 由本 route handler 自己 fetch 后端，超时放宽到 280 秒。
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const API_BACKEND = process.env.API_BACKEND || 'http://127.0.0.1:3200';
const TIMEOUT_MS = 280_000;

export async function POST(req: Request) {
  const body = await req.text();
  const cookie = req.headers.get('cookie') ?? '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const upstream = await fetch(`${API_BACKEND}/api/reverse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body,
      signal: controller.signal,
    });
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const timeout = msg.includes('abort') || msg.includes('timeout');
    return Response.json(
      { ok: false, error: timeout ? '识别超时，请减少图片数量后重试' : `识别失败：${msg}` },
      { status: timeout ? 504 : 502 },
    );
  } finally {
    clearTimeout(timer);
  }
}
