import { NextResponse } from 'next/server';
import { makeId, store } from '@/lib/store';

/**
 * POST /api/auth/magic-link/send — enumerated from the bundle.
 * Returns the link in the response because there is no mail transport offline.
 */
export async function POST(request: Request) {
  let body: { email?: string } = {};
  try {
    body = await request.json();
  } catch {
    /* empty */
  }
  const email = (body.email || '').trim();
  if (!email) return NextResponse.json({ error: 'email required' }, { status: 400 });
  const token = makeId('ml');
  store().magicLinks.set(token, email);
  return NextResponse.json({ ok: true, expiresInSeconds: 600, stubLink: `/login?magic=${token}` });
}
