import { NextResponse } from 'next/server';
import { resolveSession } from '@/lib/server-data';

/**
 * GET /api/auth/session
 *
 * Observed on the live site: returns the authenticated user object plus the
 * caller's client IP, or `{ user: null, clientIp }` for anonymous visitors.
 * The replica answers from the captured payload (see data/session.json) and
 * only treats the request as authenticated when the `wangpai_token` cookie is
 * present, which mirrors the original cookie-driven behaviour.
 */
export async function GET(request: Request) {
  const session = await resolveSession(request.headers.get('cookie'));
  return NextResponse.json(session, { headers: { 'cache-control': 'no-store' } });
}
