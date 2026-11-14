import { fail, guard } from '@/lib/api-v1-server';
import { state, viewOf } from '@/lib/api-v1';

/**
 * GET /api/v1/generations/{id} — poll (§7).
 *
 * Poll every 5–10 s until `status` leaves `processing`. Per the spec, HTTP 200
 * does **not** mean success: a `failed` task is also 200, and callers must branch
 * on `generation.status`, never on the status code.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = guard(request, 'query');
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const g = state().generations.get(id);
  if (!g || g.key !== auth.key) return fail(404, 'not_found');

  return Response.json({ generation: viewOf(g) });
}
