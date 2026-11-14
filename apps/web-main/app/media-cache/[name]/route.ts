import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * GET /media-cache/{name} — serves the simulated generation result.
 *
 * The live service hosts finished media under `/media-cache/…` with a ~7-day
 * lifetime. This stand-in has no produced media, so the path is answered from the
 * local placeholder files in `public/media` (see RESULT_MEDIA in lib/api-v1.ts).
 */
const EXT: Record<string, { file: string; type: string }> = {
  '.mp4': { file: 'media/hero/hero-1.mp4', type: 'video/mp4' },
  '.webm': { file: 'media/models/Elevenlabs.webm', type: 'audio/webm' },
  '.webp': { file: 'media/start-2x.webp', type: 'image/webp' },
  '.jpg': { file: 'media/hero/hero-1-poster.webp', type: 'image/webp' },
};

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const ext = path.extname(name).toLowerCase();
  const entry = EXT[ext];
  if (!entry) return Response.json({ error: '媒体不存在或已过期', code: 'not_found' }, { status: 404 });

  const buf = await readFile(path.join(process.cwd(), 'public', entry.file));
  return new Response(new Uint8Array(buf), {
    headers: {
      'content-type': entry.type,
      'cache-control': 'public, max-age=604800',
      'x-media-cache': 'local-stand-in',
    },
  });
}
