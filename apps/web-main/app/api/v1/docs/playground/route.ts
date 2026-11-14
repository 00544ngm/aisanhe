import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * /api/v1/docs/playground
 *
 * The live page links this as a download of a single-file HTML test bench:
 *   content-type: text/html; charset=utf-8
 *   content-disposition: attachment; filename="wangpai-api-playground.html"
 * (captured verbatim; the body is `data/api-playground.html`).
 */
export async function GET() {
  const file = path.join(process.cwd(), 'data', 'api-playground.html');
  const html = await readFile(file, 'utf8');
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-disposition': 'attachment; filename="wangpai-api-playground.html"',
    },
  });
}
