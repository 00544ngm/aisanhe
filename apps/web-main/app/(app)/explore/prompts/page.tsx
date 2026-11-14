import { cookies } from 'next/headers';
import { backendGet } from '@/lib/server-data';
import { ExplorePromptsContent } from '@/components/pages/ExplorePromptsContent';
import { ExplorePromptsInteractive } from '@/components/pages/ExplorePromptsInteractive';
import { ExploreFilters } from '@/components/pages/ExploreFilters';

/**
 * /explore/prompts（提示词社区）
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/explore_prompts.html`）；
 * 抓到的那一帧是**空态**（0 条提示词），官方内容不可观测。
 *
 * 数据来源（等价实现）：复刻后端的 `prompts` 表 —— 启动了 20 条真实可用的模板
 * （10 视频 / 10 图像），支持 热门/最新/视频/图片/已收藏 筛选、关键词搜索、
 * 收藏（`prompt_likes`）与使用计数。`?q=` 走服务端搜索。
 */
export const dynamic = 'force-dynamic';

type SP = { sort?: string; type?: string; filter?: string; q?: string };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const jar = (await cookies()).toString();

  const params = new URLSearchParams();
  if (sp.sort) params.set('sort', sp.sort);
  if (sp.type) params.set('type', sp.type);
  if (sp.filter) params.set('filter', sp.filter);
  if (sp.q) params.set('q', sp.q);
  const qs = params.toString();

  const [data, cms] = await Promise.all([
    backendGet<{ prompts: any[] }>(`/api/prompts${qs ? `?${qs}` : ''}`, jar),
    backendGet('/api/cms/prompts?locale=zh-CN'),
  ]);
  const prompts = data?.prompts ?? [];

  return (
    <>
      <ExplorePromptsContent
        prompts={prompts}
        activeSort={sp.sort ?? ''}
        activeType={sp.type ?? ''}
        activeFav={sp.filter === 'fav'}
        query={sp.q ?? ''}
        content={cms?.entries?.header}
      />
      <ExplorePromptsInteractive />
      <ExploreFilters />
    </>
  );
}
