import { NextResponse } from 'next/server';

/**
 * GET /api/site/announcement
 *
 * The live site pushes a "网站公告" window into every application route until
 * the visitor acknowledges it (`recon/modal_live_pp.html`). The replica serves
 * the captured announcement; the exact producer endpoint was not observed on
 * the wire, so this path is an inference from the rendered payload (the
 * `/api/site/*` family is present in the bundle).
 */
export async function GET() {
  return NextResponse.json(
    {
      announcement: {
        id: 'channel-notice-2026-10-14',
        title: '渠道通知',
        body: 'wan3  按条计算的  晚上12点刷新额度',
        image: null,
      },
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
