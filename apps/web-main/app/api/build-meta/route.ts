import { NextResponse } from 'next/server';
import fs from 'node:fs';

export const dynamic = 'force-dynamic';

// 进程启动时生成唯一版本号；每次重新构建并重启 sanhe-web 后会自动变化
const BOOT_BUILD_ID = process.env.NEXT_BUILD_ID || `b-${Date.now().toString(36)}`;
const UPDATING_FLAG = '/tmp/sanhe-updating';

export async function GET() {
  let updating = false;
  let message = '';
  try {
    if (fs.existsSync(UPDATING_FLAG)) {
      updating = true;
      message = String(fs.readFileSync(UPDATING_FLAG, 'utf8') || '').trim();
    }
  } catch {
    /* ignore */
  }
  return NextResponse.json(
    {
      ok: true,
      buildId: BOOT_BUILD_ID,
      updating,
      message: message || (updating ? '系统正在升级优化中，预计 1 分钟内恢复' : ''),
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    },
  );
}
