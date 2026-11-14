import { fail, guard } from '@/lib/api-v1-server';
import { state, viewOf } from '@/lib/api-v1';

/**
 * GET /api/v1/usage?month=YYYY-MM — per-day reconciliation (§8).
 *
 * `done` / `byDuration` / `byTier` count finished tasks in the database, while
 * `creditsSpent` covers every non-failed task including in-flight ones. The
 * buckets here are derived from the local generation store, so the same caveat
 * the spec gives applies: these numbers are a snapshot and move as tasks settle.
 */
export async function GET(request: Request) {
  const auth = guard(request, 'query');
  if ('error' in auth) return auth.error;

  const url = new URL(request.url);
  const beijing = new Date(Date.now() + 8 * 3600 * 1000);
  const month = url.searchParams.get('month') ?? beijing.toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return fail(400, 'invalid_request', 'month 格式应为 YYYY-MM');

  const s = state();
  const days = new Map<string, { done: number; processing: number; failed: number; creditsSpent: number; byDuration: Record<string, number>; byTier: Record<string, number> }>();

  for (const id of s.order) {
    const g = s.generations.get(id);
    if (!g || g.key !== auth.key) continue;
    const day = new Date(g.createdAt + 8 * 3600 * 1000).toISOString().slice(0, 10);
    if (!day.startsWith(month)) continue;
    const view = viewOf(g);
    const entry = days.get(day) ?? { done: 0, processing: 0, failed: 0, creditsSpent: 0, byDuration: {}, byTier: {} };
    if (view.status === 'done') {
      entry.done += 1;
      const duration = String(g.inputs.duration ?? '—');
      entry.byDuration[duration] = (entry.byDuration[duration] ?? 0) + 1;
      const quality = String(g.inputs.quality ?? g.inputs.resolution ?? 'hd');
      const tier = `${duration}/${quality}`;
      entry.byTier[tier] = (entry.byTier[tier] ?? 0) + 1;
    } else if (view.status === 'failed') {
      entry.failed += 1;
    } else {
      entry.processing += 1;
    }
    if (view.status !== 'failed') entry.creditsSpent += g.cost;
    days.set(day, entry);
  }

  const totals = [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, v]) => ({ day, ...v }));

  return Response.json({
    month,
    days: totals,
    totals: totals.reduce(
      (acc, d) => ({
        done: acc.done + d.done,
        processing: acc.processing + d.processing,
        failed: acc.failed + d.failed,
        creditsSpent: Math.round((acc.creditsSpent + d.creditsSpent) * 10) / 10,
      }),
      { done: 0, processing: 0, failed: 0, creditsSpent: 0 },
    ),
  });
}
