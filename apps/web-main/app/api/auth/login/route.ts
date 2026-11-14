import { NextResponse } from 'next/server';
import { store } from '@/lib/store';
import { SESSION_COOKIE } from '@/lib/server-data';

/**
 * POST /api/auth/login
 *
 * Enumerated from the bundle. The replica accepts the shipped demo credential
 * (`297449102@qq.com` / `wangpai-demo`) as well as any account created through
 * `/api/auth/register`, and signs the visitor in with the same cookie the live
 * site uses. No password material is checked against a real backend — there is
 * no observable server-side auth to reproduce.
 */
export async function POST(request: Request) {
  let body: { email?: string; password?: string } = {};
  try {
    body = await request.json();
  } catch {
    /* empty body */
  }

  const email = (body.email || '').trim();
  const account = store().accounts.get(email);
  if (!account) {
    return NextResponse.json({ error: '账号或密码不正确' }, { status: 401 });
  }
  if (account.password && body.password && account.password !== body.password) {
    return NextResponse.json({ error: '账号或密码不正确' }, { status: 401 });
  }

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
