import { cookies } from 'next/headers';
import { resolveSession, backendGet } from '@/lib/server-data';
import { WorkspaceContent } from '@/components/pages/WorkspaceContent';
import { WorkspaceProjectActions } from '@/components/pages/WorkspaceProjectActions';
import { WorkspaceInteractive } from '@/components/pages/WorkspaceInteractive';

/**
 * /workspace
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/workspace.html`）。
 * `WorkspaceInteractive` 还原了 hero deck 的点击/Enter/Space → `/generate?type=video`。
 *
 * **数据来源**：问候语用 session 里的真实用户名；「最近作品」瀑布流用
 * `/api/user/history` 的真实生成记录（缩略图直指后端的媒体文件）。
 */
export const dynamic = 'force-dynamic';

/**
 * 「最近作品」卡片右下角的标签。
 *
 * 线上展示形如 `640×640 · 低`（分辨率 · 质量）/ `5s`（视频时长）。
 * 本地库里有 `ratio` 和 `quality` 两列，没有像素宽高，所以拼成 `16:9 · 720P`
 * 这种「比例 · 质量」形式 —— 视觉结构与官方一致，信息维度对应得上。
 */
function qualityLabel(q?: string | null): string {
  const s = String(q ?? '').trim();
  if (!s) return '';
  const map: Record<string, string> = {
    // 清晰度档位（DB 里实际出现过的值：480p / hd / low / 720P / 1080P / "Pro 480p"）
    low: '低', medium: '中', high: '高', hd: '高清', sd: '标清', uhd: '超清',
    auto: '自动',
    '480p': '480P', '720p': '720P', '1080p': '1080P', '2k': '2K', '4k': '4K',
  };
  const hit = map[s.toLowerCase()];
  if (hit) return hit;
  // "Pro 480p" 这类带前缀的：保留前缀、翻译尾部档位
  const m = /^(\S+)\s+(\d{3,4}p)$/i.exec(s);
  if (m) return `${m[1]} ${m[2].toUpperCase()}`;
  return s;
}

function recentBadge(g: any): string {
  if (g?.duration) return `${g.duration}s`;
  const ratio = String(g?.ratio ?? '').trim();
  const quality = qualityLabel(g?.quality);
  if (ratio && ratio !== 'auto' && quality) return `${ratio} · ${quality}`;
  return ratio || quality || '';
}

export default async function Page() {
  const cookieStore = await cookies();
  const jar = cookieStore.toString();

  const session = await resolveSession(jar);
  const history = await backendGet<{ generations: any[] }>('/api/user/history?limit=12', jar);
  const projects = await backendGet<{ projects: any[] }>('/api/projects', jar);
  const news = await backendGet<{ announcements: any[] }>('/api/site/announcements?limit=6', jar);
  const hero = await backendGet<{ hero: any }>('/api/site/hero', jar);

  const recent = (history?.generations ?? [])
    .filter((g) => g.resultUrl || g.thumbUrl)
    .slice(0, 10)
    .map((g) => ({
      id: g.id,
      title: String(g.prompt || g.model || g.id),
      thumbUrl: g.thumbUrl,
      resultUrl: g.resultUrl,
      kind: String(g.outputType || '').includes('video') ? '视频' : '照片',
      badge: recentBadge(g),
    }));

  return (
    <>
      <WorkspaceContent
        projects={projects?.projects ?? []}
        userName={session.user?.name}
        userEmail={session.user?.email}
        recent={recent}
        news={news?.announcements ?? []}
        hero={hero?.hero ?? null}
      />
      <WorkspaceProjectActions />
      <WorkspaceInteractive />
    </>
  );
}
