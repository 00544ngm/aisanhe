import { NextResponse } from 'next/server';
import { store } from '@/lib/store';

/**
 * POST /api/support/read — enumerated from the bundle.
 * Marks the visitor's support thread as read and answers with the new count,
 * matching the `{ unreadCount }` shape of `/api/support/unread`.
 */
export async function POST() {
  const s = store();
  s.support.forEach((m) => {
    m.read = true;
  });
  return NextResponse.json({ unreadCount: 0 });
}
