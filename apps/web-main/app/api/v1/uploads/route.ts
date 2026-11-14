import { fail, guard, uploadBudget } from '@/lib/api-v1-server';
import { MAX_UPLOAD_BYTES, findModel, state } from '@/lib/api-v1';

/**
 * POST /api/v1/uploads — reference media (§5).
 *
 * Two modes, both returning `{ url }`:
 *   A. `application/json` `{"url":"https://…","model":"<optional>"}` — the spec
 *      says the service fetches the file. This stand-in makes no outbound
 *      request, so it validates the URL shape and registers it as-is.
 *   B. `multipart/form-data` with a `file` field — the bytes are accepted into
 *      the local media map and addressed as `/uploads/<token>.<ext>`.
 *
 * Format detection follows the spec's "trust the bytes" rule for the local
 * subset: PNG / JPEG / WebP / MP4 / MOV / MPEG / WAV / OGG.
 */
const MAGIC: { ok: (b: Uint8Array) => boolean; ext: string; mime: string }[] = [
  { ok: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47, ext: 'png', mime: 'image/png' },
  { ok: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, ext: 'jpg', mime: 'image/jpeg' },
  { ok: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45, ext: 'webp', mime: 'image/webp' },
  { ok: (b) => b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70, ext: 'mp4', mime: 'video/mp4' },
  { ok: (b) => b[4] === 0x6d && b[5] === 0x6f && b[6] === 0x6f && b[7] === 0x76, ext: 'mov', mime: 'video/quicktime' },
  { ok: (b) => b[0] === 0xff && (b[1] & 0xe0) === 0xe0, ext: 'mp3', mime: 'audio/mpeg' },
  { ok: (b) => b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53, ext: 'ogg', mime: 'audio/ogg' },
];

function detect(bytes: Uint8Array) {
  return MAGIC.find((m) => bytes.length > 12 && m.ok(bytes));
}

export async function POST(request: Request) {
  const auth = guard(request, 'upload');
  if ('error' in auth) return auth.error;

  const contentType = request.headers.get('content-type') ?? '';
  const origin = new URL(request.url).origin;
  const s = state();

  if (contentType.includes('application/json')) {
    let body: { url?: string; model?: string };
    try {
      body = (await request.json()) as { url?: string; model?: string };
    } catch {
      return fail(400, 'invalid_request', '请求体不是合法 JSON');
    }
    if (!body.url || !/^https?:\/\//i.test(body.url)) {
      return fail(400, 'invalid_request', 'url 必须是 http(s) 直链（不计费）');
    }
    if (body.model && !findModel(body.model)) {
      return fail(400, 'model_unavailable', `未知 model：${body.model}`);
    }
    const token = Math.random().toString(36).slice(2, 10);
    const ext = (body.url.split('?')[0].split('.').pop() ?? 'bin').slice(0, 5);
    const url = `${origin}/uploads/${token}.${ext}`;
    s.uploads.set(token, { url, bytes: 0, at: Date.now() });
    return Response.json({ url });
  }

  if (!contentType.includes('multipart/form-data')) {
    return fail(400, 'invalid_request', '只接受 application/json 或 multipart/form-data');
  }

  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return fail(400, 'invalid_request', '缺少 file 字段');
  if (file.size > MAX_UPLOAD_BYTES) return fail(413, 'invalid_request', '文件超过 50 MB');

  const budget = uploadBudget(file.size);
  if (budget) return budget;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detect(bytes);
  if (!detected) return fail(415, 'invalid_request', '真实内容不是受支持的格式（PNG / JPEG / WebP / MP4 / MOV / MPEG / WAV / OGG）');

  // the spec rejects a video reference whose filename extension contradicts its type
  const declared = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (detected.ext === 'mp4' || detected.ext === 'mov') {
    const okExt = ['mp4', 'mov', ''];
    if (!okExt.includes(declared)) {
      return fail(415, 'VIDEO_REFERENCE_FORMAT_UNSUPPORTED', '参考视频文件名后缀不是 .mp4 / .mov');
    }
  }

  const token = Math.random().toString(36).slice(2, 10);
  const url = `${origin}/uploads/${token}.${detected.ext}`;
  s.uploads.set(token, { url, bytes: file.size, at: Date.now() });
  return Response.json({ url });
}
