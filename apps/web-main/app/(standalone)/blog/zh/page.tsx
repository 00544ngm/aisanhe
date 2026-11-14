import { BlogZhContent } from '@/components/pages/BlogZhContent';
import { backendGet } from '@/lib/server-data';

export const dynamic = 'force-dynamic';

export default async function BlogZhPage() {
  const cms = await backendGet('/api/cms/blog?locale=zh-CN');
  return <BlogZhContent content={cms?.entries?.main} />;
}
