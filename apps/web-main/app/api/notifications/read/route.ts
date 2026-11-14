import { NextResponse } from 'next/server';
import { store } from '@/lib/store';

/**
 * POST /api/notifications/read — enumerated from the bundle.
 * Body: `{ keys: string[] }` (the list endpoint returns `readKeys`).
 */
export async function POST(request: Request) {
  let body: { keys?: string[] } = {};
  try {
    body = await request.json();
  } catch {
    /* empty */
  }
  const keys = Array.isArray(body.keys) ? body.keys : [];
  const s = store();
  for (const key of keys) if (!s.readKeys.includes(key)) s.readKeys.push(key);
  return NextResponse.json({ readKeys: s.readKeys });
}
