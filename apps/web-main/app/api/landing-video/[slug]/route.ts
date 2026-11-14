import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { NextResponse } from 'next/server';

/**
 * GET /api/landing-video/[slug]?inline=1
 *
 * The site serves its hero landing clips from this endpoint (observed slugs:
 * hero-1, hero-2) and answers media range requests with 206 responses. The
 * replica serves the captured clips from public/media/hero with the same
 * range semantics.
 */
const SLUGS: Record<string, string> = {
  'hero-1': 'media/hero/hero-1.mp4',
  'hero-2': 'media/hero/hero-2.mp4',
};

export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const rel = SLUGS[slug];
  if (!rel) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }

  const file = path.join(process.cwd(), 'public', rel);
  if (!fs.existsSync(file)) {
    return NextResponse.json({ error: 'asset missing' }, { status: 404 });
  }

  const stat = fs.statSync(file);
  const range = request.headers.get('range');
  const baseHeaders: Record<string, string> = {
    'content-type': 'video/mp4',
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=31536000, immutable',
  };

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start <= end) {
        const stream = fs.createReadStream(file, { start, end });
        return new NextResponse(Readable.toWeb(stream) as unknown as ReadableStream, {
          status: 206,
          headers: {
            ...baseHeaders,
            'content-range': `bytes ${start}-${end}/${stat.size}`,
            'content-length': String(end - start + 1),
          },
        });
      }
    }
  }

  const stream = fs.createReadStream(file);
  return new NextResponse(Readable.toWeb(stream) as unknown as ReadableStream, {
    status: 200,
    headers: { ...baseHeaders, 'content-length': String(stat.size) },
  });
}
