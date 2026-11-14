import { cookies } from 'next/headers';
import { backendGet } from '@/lib/server-data';
import { AssetsContent } from '@/components/pages/AssetsContent';
import { AssetsActions } from '@/components/pages/AssetsActions';
import { AssetsDetailDialog } from '@/components/pages/AssetsDetailDialog';
import { AssetsFilters } from '@/components/pages/AssetsFilters';
import { AssetsBulk } from '@/components/pages/AssetsBulk';

/**
 * /assets
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/assets.html`）。
 *
 * **数据来源**：把后端「生成记录」+「上传素材」合并成素材网格的条目形状
 * （`AssetsGrid` 原本吃的是线上抓取的 99 项快照，现在优先用真实数据，
 * 后端不可达时才回退快照）。筛选 / 搜索 / 分页 / 视图切换沿用原实现。
 */
export const dynamic = 'force-dynamic';

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDate(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.getFullYear()}年${pad(d.getMonth() + 1)}月${pad(d.getDate())}日`;
}

function kindOf(url: string) {
  const ext = (String(url).split('?')[0].split('.').pop() || '').toLowerCase();
  if (['mp4', 'mov', 'webm'].includes(ext)) return 'Video';
  if (['mp3', 'wav', 'ogg'].includes(ext)) return 'Audio';
  if (['txt', 'md', 'json'].includes(ext)) return 'Text';
  return 'Image';
}

type Item = {
  id: string; kind: string; media: string; video: string | null;
  title: string; model: string; date: string; dateLabel: string;
  expiry: string; favourite: boolean;
};

function toItems(gens: any[], uploads: any[]): Item[] {
  const items: Item[] = [];

  for (const g of gens) {
    const isVideo = String(g.outputType || '').includes('video');
    const media = g.thumbUrl || g.resultUrl;
    if (!media) continue;
    items.push({
      id: g.id,
      kind: isVideo ? 'Video' : 'Image',
      media,
      video: isVideo ? g.resultUrl : null,
      title: String(g.prompt || g.model || g.id).slice(0, 120),
      model: g.model || '',
      date: g.createdAt || '',
      dateLabel: fmtDate(g.createdAt),
      expiry: g.mediaExpiresAt ? '5 天' : '长期',
      favourite: !!(g.isFavorite ?? g.is_favorite),
    });
  }

  for (const u of uploads) {
    items.push({
      id: u.id,
      kind: kindOf(u.url || ''),
      media: u.url,
      video: kindOf(u.url || '') === 'Video' ? u.url : null,
      title: u.name || u.url,
      model: u.purpose === 'feedback' ? '反馈附件' : u.purpose === 'scene-video' ? '场景视频' : '上传素材',
      date: u.createdAt || '',
      dateLabel: fmtDate(u.createdAt),
      expiry: '长期',
      favourite: !!(u.isFavorite ?? u.is_favorite),
    });
  }

  // 新的排前面
  items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return items;
}

export default async function Page() {
  const jar = (await cookies()).toString();
  const [history, uploads] = await Promise.all([
    backendGet<{ generations: any[] }>('/api/user/history?limit=120', jar),
    backendGet<{ uploads: any[] }>('/api/uploads', jar),
  ]);

  const items = toItems(history?.generations ?? [], uploads?.uploads ?? []);

  return (
    <>
      <AssetsContent items={items} total={items.length} />
      <AssetsActions />
      <AssetsFilters />
      <AssetsBulk />
      <AssetsDetailDialog />
    </>
  );
}
