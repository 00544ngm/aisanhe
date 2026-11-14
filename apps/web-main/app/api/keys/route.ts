import { NextResponse } from 'next/server';
import { makeId, store } from '@/lib/store';

/**
 * /api/keys — API key management for the 接入 page.
 *
 * The create form is real (it was captured from the live page in its expanded
 * state: `recon/captures/d_apiaccess_newkey.html`), but the endpoint behind it
 * was never observed on the wire, so this path and its payload are inferred from
 * the rendered table columns (名称 / 密钥 / 状态 / 创建时间 / 最近使用 / 使用限制).
 * New keys live in the process-local store; the two keys shipped with the
 * captured account remain part of the fixture.
 */
export type ApiKey = {
  id: string;
  name: string;
  masked: string;
  status: 'active' | 'revoked';
  createdAt: string;
  lastUsed: string;
  todayUses: number;
};

export async function GET() {
  return NextResponse.json({ keys: store().apiKeys });
}

export async function POST(request: Request) {
  let body: { name?: string } = {};
  try {
    body = await request.json();
  } catch {
    /* empty */
  }
  const name = (body.name || '').trim();
  if (!name) return NextResponse.json({ error: '名称不能为空' }, { status: 400 });
  if (name.length > 80) return NextResponse.json({ error: '名称过长' }, { status: 400 });

  const secret = Math.random().toString(36).slice(2, 10).toUpperCase();
  const key = {
    id: makeId('key'),
    name,
    masked: `wp_live_${secret.slice(0, 4)}…`,
    status: 'active' as const,
    createdAt: new Date().toISOString(),
    lastUsed: '',
    todayUses: 0,
  };
  store().apiKeys.unshift(key);
  return NextResponse.json({ key });
}
