import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export async function GET(_request: Request, context: { params: Promise<{ name: string }> }) {
  const { name } = await context.params;
  const ext = path.extname(name).toLowerCase();
  if (!/^shot_[a-z0-9]+\.(png|jpg|webp|gif)$/i.test(name) || !TYPES[ext]) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  try {
    const bytes = await fs.readFile(path.join(process.cwd(), '.feedback-uploads', name));
    return new NextResponse(bytes, {
      headers: {
        'content-type': TYPES[ext],
        'cache-control': 'private, max-age=86400',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
}
