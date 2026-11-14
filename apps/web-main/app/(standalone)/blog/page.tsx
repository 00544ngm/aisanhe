import { BlogContent } from '@/components/pages/BlogContent';
import { backendGet } from '@/lib/server-data';

export const dynamic = 'force-dynamic';

export default async function BlogPage() {
  const cms = await backendGet('/api/cms/blog?locale=en-US');
  return <BlogContent content={cms?.entries?.main} />;
}
