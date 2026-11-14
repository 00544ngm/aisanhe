import {  guard } from '@/lib/api-v1-server';
import { DAILY_CAP, state } from '@/lib/api-v1';

/** GET /api/v1/account — balance, daily cap and webhook secret (§8). */
export async function GET(request: Request) {
  const auth = guard(request, 'query');
  if ('error' in auth) return auth.error;

  const s = state();
  return Response.json({
    account: {
      credits: Math.round(s.credits * 10) / 10,
      dailyCap: DAILY_CAP,
      usedToday: s.usedToday,
      remainingToday: Math.max(0, DAILY_CAP - s.usedToday),
      // local placeholder; the live value is issued per account
      webhookSecret: 'whsec_local_stand_in',
    },
  });
}
