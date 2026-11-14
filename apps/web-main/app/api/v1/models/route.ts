import { authenticate, guard } from '@/lib/api-v1-server';
import { MODELS } from '@/lib/api-v1';

/**
 * GET /api/v1/models — the model catalogue (§4).
 *
 * The spec scopes the answer to the key ("只列出这把 Key 当前可用"), so it carries
 * the same `Authorization: Bearer` requirement as every other JSON endpoint.
 *
 * Shape taken from `recon/api_v1_docs/docs.md`; the catalogue itself is
 * synthetic — the live ids are account-specific shelf names that were never
 * observed, so these are labelled local stand-ins with the same structure
 * (inputs table, priceTiers, compatibility fields).
 */
export async function GET(request: Request) {
  const auth = authenticate(request);
  if ('error' in auth) return auth.error;
  const g = guard(request, 'query');
  if ('error' in g) return g.error;

  return Response.json({ models: MODELS, keyScope: g.key });
}
