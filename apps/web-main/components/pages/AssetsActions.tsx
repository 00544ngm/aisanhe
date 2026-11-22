'use client';
import { MediaThumb } from '@/components/pages/MediaThumb';
import { useModelLabel } from '@/lib/model-labels';
import { askConfirm, notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/assets` 素材卡片三个动作（**等价实现**）。
 *
 * 卡片上的「收藏 / 下载 / 查看详情」三个按钮此前**完全没有行为**：
 *   - 收藏：`generations` 表原本**没有收藏字段**（前端类型里有 `favourite`，后端没有）
 *     → 已补 `is_favorite` 列 + `POST /api/user/history/:id/favorite`（toggle）
 *   - 下载：直接用 `<a download>` 触发浏览器下载（同源 `/media-cache/*`，不会跨域失败）
 *   - 查看详情：线上是弹层，我们没抓到它的 DOM，这里用一个最小可用的自建弹层
 *     （显示大图/视频 + 标题/模型 + 下载与关闭），不复制不可验证的样式
 */
export function AssetsActions() {
  const modelLabel = useModelLabel();
  const router = useRouter();
  const [detail, setDetail] = React.useState<{
    id: string;
    title: string;
    media: string;
    video: string;
    model: string;
  } | null>(null);

  React.useEffect(() => {
    let busy = false;

    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-asset-action]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();

      const action = btn.getAttribute('data-asset-action');
      const id = btn.getAttribute('data-asset-id');

      if (action === 'download') {
        const media = btn.getAttribute('data-asset-media');
        if (!media) return;
        /* 文件名原来直接用 title，**没有扩展名** —— 下载下来是一个无后缀文件，
           Windows 无法关联打开、也看不出格式。这里补上 URL 上的真实扩展名。 */
        const ext = (media.split('?')[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'jpg').toLowerCase();
        const base = String(btn.getAttribute('data-asset-title') || 'asset').replace(/[/\\?%*:|"<>]/g, '_');
        const name = /\.[a-z0-9]{2,5}$/i.test(base) ? base : `${base}.${ext}`;
        const a = document.createElement('a');
        a.href = media;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }

      if (action === 'detail') {
        // 详情弹层已由 AssetsDetailDialog 接管（内容更完整，对齐线上 explore-detail-backdrop）
        return;
      }

      if (action === 'favorite') {
        if (!id || busy) return;
        busy = true;
        try {
          const res = await fetch(`/api/user/history/${id}/favorite`, { method: 'POST' });
          const data = (await res.json().catch(() => ({}))) as any;
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
          btn.setAttribute('aria-pressed', String(!!data.favorite));
          router.refresh();
        } catch (err: any) {
          await notify(`收藏失败：${err?.message || err}`);
        } finally {
          busy = false;
        }
      }
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);

  if (!detail) return null;

  return (
    <div
      role="dialog"
      aria-label="素材详情"
      onClick={() => setDetail(null)}
      style={{
        position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.72)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '86vw', maxHeight: '86vh', display: 'flex', flexDirection: 'column',
          gap: 12, background: 'var(--bg-primary, #111)', borderRadius: 14, padding: 16,
          border: '1px solid var(--border-subtle, #2a3340)',
        }}
      >
        {detail.video ? (
          <video src={detail.video} controls autoPlay style={{ maxWidth: '78vw', maxHeight: '66vh', borderRadius: 10 }} />
        ) : (
          /* 图片走 MediaThumb → 内部复用 MosaicImage，保留马赛克渐显 */
        <div style={{ width: '78vw', maxWidth: 900, borderRadius: 10, overflow: 'hidden' }}>
          <MediaThumb src={detail.media} alt={detail.title} objectFit="contain" maxHeight="66vh" hoverPlay={false} />
        </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <strong style={{ fontSize: 14, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {detail.title}
          </strong>
          {detail.model ? (
            <span style={{ fontSize: 12, color: 'var(--text-muted, #9aa6b2)' }}>{modelLabel(detail.model)}</span>
          ) : null}
          <a
            href={detail.media}
            download
            style={{ fontSize: 12.5, padding: '5px 12px', borderRadius: 8, border: '1px solid var(--accent,#4f8cff)', color: '#fff', background: 'var(--accent,#4f8cff)', textDecoration: 'none' }}
          >
            下载
          </a>
          {/上传素材|场景视频|反馈附件/.test(detail.model) ? (
            <button
              type="button"
              onClick={async () => {
                if (!detail.id) return;
                if (!await askConfirm(`永久删除「${detail.title}」？文件会从磁盘移除。`)) return;
                try {
                  const res = await fetch(`/api/uploads/${detail.id}`, { method: 'DELETE' });
                  const data = (await res.json().catch(() => ({}))) as any;
                  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
                  setDetail(null);
                  router.refresh();
                } catch (e: any) {
                  await notify(`删除失败：${e?.message || e}`);
                }
              }}
              style={{ fontSize: 12.5, padding: '5px 12px', borderRadius: 8, border: '1px solid #7a2e2e', background: 'transparent', color: '#ff8787', cursor: 'pointer' }}
            >
              删除文件
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setDetail(null)}
            style={{ fontSize: 12.5, padding: '5px 12px', borderRadius: 8, border: '1px solid var(--border-subtle,#2a3340)', background: 'transparent', color: 'inherit', cursor: 'pointer' }}
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
