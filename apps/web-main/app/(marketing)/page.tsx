import { cookies } from 'next/headers';
import { backendGet, resolveSession } from '@/lib/server-data';
import { HeroSection, ModelTrustStrip } from '@/components/sections/Hero';
import { CreateAnythingTabs, LatestModelsMarquee } from '@/components/sections/Create';
import { HeroCreatorProof, PickAToolRail, ScaleSection, UseCasesGrid } from '@/components/sections/Sections';
import { CtaBanner, FaqSection, MadeWithWangpai, TeamPlansSection } from '@/components/sections/Sections2';

/**
 * Homepage.
 *
 * Section order, wrapper elements and the light surface palette reproduce the
 * captured render of https://wangpaiai.com/ :
 *   HeroSection → ModelTrustStrip → [CreateAnythingTabs, LatestModelsMarquee,
 *   HeroCreatorProof, ScaleWhenReady, PickAToolRail, UseCasesGrid,
 *   MadeWithWangpai] → TeamPlansSection → FaqSection → CtaBanner
 */
export default async function HomePage() {
  const cookieStore = await cookies();
  const [session, cms] = await Promise.all([
    resolveSession(cookieStore.toString()),
    backendGet('/api/cms/home?locale=zh-CN'),
  ]);

  return (
    <main className="flex-1 bg-[#f4f3ef] text-[#292928]">
      <HeroSection initialAuthed={!!session.user} content={cms?.entries?.hero} />
      <ModelTrustStrip />
      <div className="bg-[#f4f3ef] text-[#292928]">
        <CreateAnythingTabs />
        <LatestModelsMarquee />
        <HeroCreatorProof />
        <ScaleSection />
        <PickAToolRail />
        <UseCasesGrid />
        <MadeWithWangpai />
      </div>
      <TeamPlansSection />
      <FaqSection content={cms?.entries?.faq} />
      <CtaBanner />
    </main>
  );
}
