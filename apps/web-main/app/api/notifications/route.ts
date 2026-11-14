import { NextResponse } from 'next/server';
import { notifications } from '@/lib/server-data';

/**
 * GET /api/notifications?tab=inbox|whatsNew
 *
 * Observed shape: `{ notifications: [], unreadCount: 0, readKeys: [] }`.
 */
export async function GET() {
  return NextResponse.json(await notifications());
}
