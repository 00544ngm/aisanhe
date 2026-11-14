import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { makeId } from '@/lib/store';

/**
 * POST /api/feedback/upload — 反馈截图上传。
 *
 * 不能写到 public/uploads：线上 `/uploads/*` 被 next.config 重写到 API 的
 * 私有媒体网关，前端这份文件永远不会被服务；这里落到应用目录下的
 * `.feedback-uploads`，再由 /api/feedback/file/[name] 读回。
 */
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: '请选择图片' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: '图片不能超过 5MB' }, { status: 413 });
  }
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json({ error: '仅支持 PNG / JPG / WEBP / GIF' }, { status: 415 });
  }

  const ext =
    file.type === 'image/png' ? '.png' :
    file.type === 'image/jpeg' ? '.jpg' :
    file.type === 'image/webp' ? '.webp' : '.gif';
  const name = `${makeId('shot')}${ext}`;
  const dir = path.join(process.cwd(), '.feedback-uploads');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), Buffer.from(await file.arrayBuffer()));

  return NextResponse.json({ url: `/api/feedback/file/${name}` });
}
