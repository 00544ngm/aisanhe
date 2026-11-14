import { cookies } from 'next/headers';
import { backendGet, resolveSession } from '@/lib/server-data';
import { HelpContent } from '@/components/pages/HelpContent';
import { HelpFaq } from '@/components/pages/HelpFaq';
import { HelpSupportStatus } from '@/components/pages/HelpSupportStatus';

/**
 * /help
 *
 * Content converted from the captured hydrated DOM of the live route
 * (`recon/dom_raw/help.html`); the application shell comes from
 * components/app/AppFrame.tsx.
 */
export const dynamic = 'force-dynamic';

export default async function Page() {
  const jar = (await cookies()).toString();
  const [session, cms] = await Promise.all([
    resolveSession(jar),
    backendGet('/api/cms/help?locale=zh-CN'),
  ]);
  const loggedIn = !!session.user;
  const publishedFaq = cms?.entries?.faq?.items;
  const faqItems = Array.isArray(publishedFaq)
    ? publishedFaq.filter((item: any) => typeof item?.q === 'string' && typeof item?.a === 'string')
    : [];
  return (
    <>
      <HelpContent content={cms?.entries?.main} faqItems={faqItems} />
      <HelpFaq publishedItems={faqItems} />
      <HelpSupportStatus loggedIn={loggedIn} />
    </>
  );
}
