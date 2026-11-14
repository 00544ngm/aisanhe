import { cookies } from 'next/headers';
import { backendGet } from '@/lib/server-data';
import { ToolsContent } from '@/components/pages/ToolsContent';
import { ToolsCardLinks } from '@/components/pages/ToolsCardLinks';

/**
 * /tools
 *
 * Content converted from the captured hydrated DOM of the live route
 * (`recon/dom_raw/tools.html`); the application shell comes from
 * components/app/AppFrame.tsx.
 */
export const dynamic = 'force-dynamic';

export default async function Page() {
  const jar = (await cookies()).toString();
  const [catalog, cms] = await Promise.all([
    backendGet<{ models: any[] }>('/api/generate/models', jar),
    backendGet('/api/cms/tools?locale=zh-CN'),
  ]);

  return (
    <>
      <ToolsContent models={catalog?.models ?? []} content={cms?.entries?.header} />
      <ToolsCardLinks />
    </>
  );
}
