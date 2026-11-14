import { AboutContent } from '@/components/pages/AboutContent';
import { backendGet } from '@/lib/server-data';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const cms = await backendGet('/api/cms/about?locale=zh-CN');
  return <AboutContent content={cms?.entries?.main} />;
}
