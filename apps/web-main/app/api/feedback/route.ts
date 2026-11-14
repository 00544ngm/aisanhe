import { NextResponse } from 'next/server';
import { makeId, store } from '@/lib/store';

/**
 * /api/feedback — enumerated from the bundle (`/api/feedback`).
 *
 * GET  lists this session's submissions (the shape mirrors the dock's feedback
 *      list: id / category / content / status / createdAt / screenshots).
 * POST files a new item.
 */
export async function GET() {
  const items = store().feedback;
  return NextResponse.json({
    items,
    unreadCount: items.filter((i) => i.status === 'new').length,
  });
}

export async function POST(request: Request) {
  let body: { category?: string; content?: string; shots?: string[] } = {};
  try {
    body = await request.json();
  } catch {
    /* empty */
  }
  const content = (body.content || '').trim();
  if (!content) return NextResponse.json({ error: 'content required' }, { status: 400 });

  const item = {
    id: makeId('fb'),
    category: body.category || '其他',
    content,
    status: 'new' as const,
    createdAt: new Date().toISOString(),
    shots: body.shots ?? [],
  };
  store().feedback.unshift(item);
  return NextResponse.json({ item });
}
