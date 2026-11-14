import { NextResponse } from 'next/server';
import { store } from '@/lib/store';
import { SESSION_COOKIE } from '@/lib/server-data';

/** POST /api/auth/magic-link/consume — enumerated from the bundle. */
export async function POST(request: Request) {
  let body: { token?: string } = {};
  try {
    body = await request.json();
  } catch {
    /* empty */
  }
  const token = (body.token || '').trim();
  const email = store().magicLinks.get(token);
  if (!email) return NextResponse.json({ error: '链接已失效' }, { status: 400 });

  const account = store().accounts.get(email);
  store().magicLinks.delete(token);
  if (!account) return NextResponse.json({ error: '账号不存在' }, { status: 404 });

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
