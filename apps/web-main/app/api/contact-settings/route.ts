import { NextResponse } from 'next/server';
import { contactSettings } from '@/lib/server-data';

/** GET /api/contact-settings — public payload that feeds the contact dock. */
export async function GET() {
  return NextResponse.json(await contactSettings());
}
