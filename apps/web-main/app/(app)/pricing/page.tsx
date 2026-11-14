import { cookies } from 'next/headers';
import { PricingContent } from '@/components/pages/PricingContent';
import { PricingInteractive } from '@/components/pages/PricingInteractive';
import { PricingHistory } from '@/components/pages/PricingHistory';
import { PricingActions } from '@/components/pages/PricingActions';
import { backendGet, resolveSession } from '@/lib/server-data';

/**
 * /pricing — coin top-up page.
 *
 * The layout is converted from the captured hydrated DOM
 * (`recon/dom_raw/pricing.html`); `PricingInteractive` adds the purchase-flow
 * state machine the page runs on the live site (tier ↔ custom amount, payment
 * method, order summary, pay-button readiness). The starting balance comes from
 * the session so `充值后余额` is computed the same way.
 */
export default async function PricingPage() {
  const cookieStore = await cookies();
  const [session, cms] = await Promise.all([
    resolveSession(cookieStore.toString()),
    backendGet('/api/cms/pricing?locale=zh-CN'),
  ]);
  // the API reports credits in tenths of a coin (5626 -> 562.6)
  const balance = (session.user?.credits ?? 0) / 10;
  const publishedTiers = cms?.entries?.tiers?.items;
  const tiers = Array.isArray(publishedTiers)
    ? publishedTiers.filter((tier: any) => Number.isInteger(tier?.price) && tier.price >= 10 && tier.price <= 5000 && tier.coins === tier.price * 10).slice(0, 5)
    : [];

  return (
    <>
      <PricingContent balance={balance} userName={session.user?.name} content={cms?.entries?.header} tiers={tiers} />
      <PricingInteractive balance={balance} />
      <PricingHistory />
      <PricingActions />
    </>
  );
}
