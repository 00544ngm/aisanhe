import { cookies } from 'next/headers';
import { backendGet } from '@/lib/server-data';
import { ExploreContent, EXPLORE_PILLS } from '@/components/pages/ExploreContent';
import { ExploreFilters } from '@/components/pages/ExploreFilters';
import { ExploreDetailDialog } from '@/components/pages/ExploreDetailDialog';
import { ExploreLikes } from '@/components/pages/ExploreLikes';

/**
 * /explore（社区作品流）
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/explore.html`）。
 *   - `ExploreFilters` 还原 pill 工具栏与搜索（`?pill=&q=`）
 *   - `ExploreDetailDialog` 还原点开作品后的详情弹窗
 *
 * **数据来源**：`/api/explore` 用跨用户、已完成且有结果的生成记录构造公开作品流
 * （含作者、类型、点赞数、是否已赞）；`ExploreLikes` 负责点赞切换。
 */
export const dynamic = 'force-dynamic';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ pill?: string }>;
}) {
  const jar = (await cookies()).toString();
  const sp = await searchParams;
  const rawPill = typeof sp.pill === 'string' ? sp.pill.trim() : '';
  const activePill = EXPLORE_PILLS.includes(rawPill as (typeof EXPLORE_PILLS)[number]) ? rawPill : '全部';
  const feedQuery = `/api/explore?limit=40${activePill === '全部' ? '' : `&pill=${encodeURIComponent(activePill)}`}`;
  const [feed, cms] = await Promise.all([
    backendGet<{ items: any[]; total: number }>(feedQuery, jar),
    backendGet('/api/cms/explore?locale=zh-CN'),
  ]);

  return (
    <>
      <ExploreContent
        items={feed?.items ?? []}
        total={feed?.total ?? 0}
        content={cms?.entries?.header}
        activePill={activePill}
      />
      <ExploreFilters />
      <ExploreDetailDialog />
      <ExploreLikes />
    </>
  );
}
