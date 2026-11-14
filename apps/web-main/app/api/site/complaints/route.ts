import { NextResponse } from 'next/server';
import { makeId, store } from '@/lib/store';

/**
 * /api/site/complaints — enumerated from the bundle.
 *
 * GET  lists filed complaints. The live route answers 405 for GET (observed),
 *      so the replica keeps POST as the only supported write and mirrors the
 *      405 for GET to stay faithful to the observed contract.
 * POST files a complaint.
 */
export async function GET() {
  return NextResponse.json({ error: 'method not allowed' }, { status: 405 });
}

export async function POST(request: Request) {
  let body: { target?: string; reason?: string } = {};
  try {
    body = await request.json();
  } catch {
    /* empty */
  }
  const target = (body.target || '').trim();
  const reason = (body.reason || '').trim();
  if (!target || !reason) {
    return NextResponse.json({ error: 'target and reason required' }, { status: 400 });
  }

  const item = {
    id: makeId('cmp'),
    target,
    reason,
    status: 'new' as const,
    createdAt: new Date().toISOString(),
  };
  store().complaints.unshift(item);
  return NextResponse.json({ item });
}
