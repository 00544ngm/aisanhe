import { ApiDocsContent } from '@/components/pages/ApiDocsContent';
import { ApiDocsCopy } from '@/components/pages/ApiDocsCopy';
import { backendGet } from '@/lib/server-data';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const cms = await backendGet('/api/cms/api-docs?locale=zh-CN');
  return (
    <>
      <ApiDocsContent header={cms?.entries?.header} quickstart={cms?.entries?.quickstart} />
      <ApiDocsCopy />
    </>
  );
}
