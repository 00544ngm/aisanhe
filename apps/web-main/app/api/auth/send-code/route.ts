import { NextResponse } from 'next/server';
import { makeId, store } from '@/lib/store';

/**
 * POST /api/auth/send-code — enumerated from the bundle.
 *
 * The live site e-mails a short code; the replica issues a fixed stub code and
 * echoes it in the response (only because there is no mail transport offline).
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
  const code = '000000';
  store().codes.set(email, code);
  return NextResponse.json({ ok: true, expiresInSeconds: 300, stubCode: code });
}

/** POST /api/auth/send-code with an `verify` field checks the issued stub code. */
export async function PUT(request: Request) {
  let body: { email?: string; code?: string } = {};
  try {
    body = await request.json();
  } catch {
    /* empty */
  }
  const email = (body.email || '').trim();
  const expected = store().codes.get(email);
  const ok = !!expected && expected === (body.code || '').trim();
  return NextResponse.json({ ok, requestId: ok ? makeId('req') : null });
}
