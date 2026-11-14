import { cookies } from 'next/headers';
import { backendGet } from '@/lib/server-data';
import { CanvasContent } from '@/components/pages/CanvasContent';
import { CanvasTabs } from '@/components/pages/CanvasTabs';
import { CanvasInteractive } from '@/components/pages/CanvasInteractive';
import { CanvasTemplates } from '@/components/pages/CanvasTemplates';
import { CanvasToolbar } from '@/components/pages/CanvasToolbar';

/**
 * /canvas（无限画布 / 我的空间）
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/canvas.html`）；
 * `CanvasTabs` 还原 我的空间 / 已分享 / 模板 的 tab 状态机。
 *
 * **数据来源**：`/api/spaces` 返回真实空间（标题 / 封面 / 收藏 / 标签 / 状态 / 更新时间），
 * 由 `CanvasInteractive` 接管卡片上的收藏、更多操作（重命名·复制·删除）、状态、标签，
 * 以及顶部「新建」。
 */
export const dynamic = 'force-dynamic';

export default async function Page() {
  const jar = (await cookies()).toString();
  const data = await backendGet<{ spaces: any[] }>('/api/spaces', jar);
  const templates = await backendGet<{ templates: any[] }>('/api/space-templates', jar);

  return (
    <>
      <CanvasContent spaces={data?.spaces ?? []} 
        templates={templates?.templates ?? []}
      />
      <CanvasTabs />
      <CanvasToolbar />
      <CanvasInteractive />
      <CanvasTemplates />
    </>
  );
}
