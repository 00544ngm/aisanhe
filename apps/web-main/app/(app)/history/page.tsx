import { cookies } from 'next/headers';
import { HistoryContent } from '@/components/pages/HistoryContent';
import { HistoryFilters } from '@/components/pages/HistoryFilters';
import { HistoryProjectActions } from '@/components/pages/HistoryProjectActions';
import { HistoryViews } from '@/components/pages/HistoryViews';
import { ProjectAssets } from '@/components/pages/ProjectAssets';

/**
 * /history
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/history.html`）；
 * `HistoryFilters` 还原了 全部/个人/团队 筛选与项目搜索，含团队 tab 的空态面板。
 *
 * **数据来源**：服务端直接调复刻后端（`API_BACKEND`，默认 http://127.0.0.1:3200），
 * 并把浏览器的 `wangpai_token` 原样转发过去 —— 因此页面渲染出来的项目、
 * 统计与作品缩略图都是后端数据库/磁盘上的真实数据。
 */
export const dynamic = 'force-dynamic'; // 每次都取实时数据，不做静态化

const API = process.env.API_BACKEND || 'http://127.0.0.1:3200';

async function apiGet<T = any>(path: string): Promise<T | null> {
  try {
    const jar = await cookies();
    const token = jar.get('wangpai_token')?.value;
    const res = await fetch(API + path, {
      headers: token ? { cookie: `wangpai_token=${token}` } : {},
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function Page({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const sp = await searchParams;
  const statsRange = Number(sp?.range) > 0 ? Number(sp.range) : Number(sp?.range) === 0 ? 0 : 30;
  const rangeQ = statsRange === 0 ? 3650 : statsRange;
  const [projects, stats, history] = await Promise.all([
    apiGet<{ projects: any[] }>('/api/projects'),
    apiGet<{ kpi: any }>(`/api/user/stats?range=${rangeQ}`),
    apiGet<{ generations: any[] }>('/api/user/history?limit=24'),
  ]);

  return (
    <>
      <HistoryContent
        statsRange={statsRange}
        projects={projects?.projects ?? []}
        generations={history?.generations ?? []}
        kpi={stats?.kpi ?? null}
      />
      <HistoryFilters />
      <HistoryProjectActions />
      <HistoryViews />
      <ProjectAssets />
    </>
  );
}
