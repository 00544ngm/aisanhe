import { NextResponse } from 'next/server';
import { makeId, store } from '@/lib/store';
import { SESSION_COOKIE } from '@/lib/server-data';

/**
 * POST /api/auth/register
 *
 * Enumerated from the bundle (`/api/auth/register`). The replica creates the
 * account in its in-memory store, signs it in (same `wangpai_token` cookie the
 * live site uses) and returns the same user shape as `/api/auth/session`.
 */
export async function POST(request: Request) {
  let body: { email?: string; password?: string; name?: string } = {};
  try {
    body = await request.json();
  } catch {
    /* empty body */
  }

  const email = (body.email || '').trim();
  if (!email) {
    return NextResponse.json({ error: 'email required' }, { status: 400 });
  }
  if (store().accounts.has(email)) {
    return NextResponse.json({ error: '该邮箱已注册' }, { status: 409 });
  }

  const account = {
    id: makeId('cm'),
    name: body.name || email.split('@')[0],
    email,
    password: body.password || '',
    avatar: '/avatars/defaults/2.png',
    credits: 0,
    plan: 'free',
    isAdmin: false,
    createdAt: new Date().toISOString(),
  };
  store().accounts.set(email, account);

  const res = NextResponse.json({ user: { ...account, password: undefined } });
  res.cookies.set(SESSION_COOKIE, `stub.${account.id}`, {
    path: '/',
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
