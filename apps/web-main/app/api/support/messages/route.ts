import { NextResponse } from 'next/server';
import { makeId, store } from '@/lib/store';

/**
 * /api/support/messages — enumerated from the bundle.
 *
 * GET  returns the support thread (as the dock's chat panel renders it).
 * POST appends a visitor message and answers with the admin auto-reply that the
 *      live dock shows when the desk is offline.
 */
export async function GET() {
  return NextResponse.json({
    messages: store().support,
    unreadCount: store().support.filter((m) => m.role === 'admin' && !m.read).length,
  });
}

export async function POST(request: Request) {
  let body: { text?: string } = {};
  try {
    body = await request.json();
  } catch {
    /* empty */
  }
  const text = (body.text || '').trim();
  if (!text) return NextResponse.json({ error: 'text required' }, { status: 400 });

  const s = store();
  const message = {
    id: makeId('msg'),
    role: 'user' as const,
    text,
    createdAt: new Date().toISOString(),
    read: true,
  };
  s.support.push(message);

  const reply = {
    id: makeId('msg'),
    role: 'admin' as const,
    text: '已收到，客服会尽快回复。如需充值请联系管理员微信 TAN-Jun212。',
    createdAt: new Date().toISOString(),
    read: false,
  };
  s.support.push(reply);

  return NextResponse.json({ message, reply });
}
