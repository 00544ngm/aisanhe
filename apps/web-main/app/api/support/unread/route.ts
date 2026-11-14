import { NextResponse } from 'next/server';
import { supportUnread } from '@/lib/server-data';

/**
 * GET /api/support/unread?viewer=<userId>
 *
 * Observed on the live site with the viewer id taken from the session token
 * (`?viewer=cmq1wz9g40047ioyvv9nuuinv`), returning `{ unreadCount }`.
 */
export async function GET() {
  return NextResponse.json(await supportUnread());
}
