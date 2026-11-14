import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

/**
 * GET /_next/image?url=<encoded path>&w=<width>&q=<quality>
 *
 * The captured markup and the shipped components reference the site's image
 * optimizer for logos, posters and use-case art. The replica keeps those URLs
 * working by resolving the `url` parameter to the original asset captured
 * under public/ (no re-encoding is performed).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get('url');
  if (!raw) return NextResponse.json({ error: 'url required' }, { status: 400 });

  const decoded = decodeURIComponent(raw);
  const normalized = path.posix.normalize(decoded).replace(/^\/+/, '');
  if (normalized.includes('..')) {
    return NextResponse.json({ error: 'invalid path' }, { status: 400 });
  }

  const file = path.join(process.cwd(), 'public', normalized);
  if (!file.startsWith(path.join(process.cwd(), 'public')) || !fs.existsSync(file)) {
    return NextResponse.json({ error: 'asset missing', url: normalized }, { status: 404 });
  }

  const ext = path.extname(file).toLowerCase();
  const type =
    ext === '.png' ? 'image/png'
      : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
        : ext === '.svg' ? 'image/svg+xml'
          : ext === '.webp' ? 'image/webp'
            : 'application/octet-stream';

  return new NextResponse(fs.readFileSync(file) as unknown as BodyInit, {
    headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' },
  });
}
