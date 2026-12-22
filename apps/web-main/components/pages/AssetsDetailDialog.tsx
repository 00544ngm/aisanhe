'use client';
import { useModelLabel } from '@/lib/model-labels';
import { askConfirm } from '@/lib/dialog';
import { showToast } from '@/components/app/Toast';
import { downloadMediaWithFormat, getSavedDownloadFormat } from '@/lib/image-download';
import { DownloadWithFormatButton } from '@/components/ui/DownloadFormatMenu';
import { UniversalImageLightbox } from '@/components/ecommerce-next/UniversalImageLightbox';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';

/**
 * 资产卡片的**详情弹层**（等价实现，对齐线上 `explore-detail-backdrop`）
 *
 * 线上点「查看详情」弹出的浮层结构（真实抓取）：
 *
 *   按钮：关闭 · 详情 · 评论 · 删除 · Like · Bookmark · PNG · <taskId>
 *         · 使用此图 · 编辑图片 · 生成视频 · 保存为模板 · 分享
 *   文本：100% 详情 评论 · PNG · 2026年10月17日 22:38:36 · 保存至 个人
 *         · 7 天后自动删除 · 提示词 <prompt> · 模型 <model> · 文生图
 *         · 任务 ID <taskId>
 *
 * 复刻版原来只有一个极简弹层（文件名 + 下载 + 删除文件 + 关闭），
 * 既没有「详情/评论」分区，也没有提示词/模型/任务 ID 这些关键信息。
 *
 * 这里补齐：
 *   - 顶部 详情 / 评论 两个 tab（评论走本地 `/api/posts` 只读展示，无则空态）
 *   - 左图右信息：缩放百分比、格式、时间、保存位置、过期提示
 *   - 提示词 / 模型 / 任务 ID / 生成类型
 *   - 底部操作：使用此图 / 编辑图片 / 生成视频 / 保存为模板 / 分享 / 删除
 *   - Like / Bookmark 两个图标按钮（Bookmark 复用收藏接口）
 */
type Detail = {
  id: string;
  title: string;
  media: string;
  video: string | null;
  model: string;
  date?: string;
  expiry?: string;
  favourite?: boolean;
  prompt?: string;
  taskId?: string;
  format?: string;
};

const btn: React.CSSProperties = {
  height: 32,
  padding: '0 12px',
  borderRadius: 8,
  border: '1px solid var(--border-subtle, #2a3340)',
  background: 'transparent',
  color: 'inherit',
  fontSize: 12.5,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

/**
 * 时间格式化：官方显示「2026年10月17日 22:38:36」。
 * 传进来的可能是 ISO 串、秒级/毫秒级时间戳，或已经是本地化文本。
 */
function fmtDate(v?: string | number | null): string {
  if (v == null || v === '') return '—';
  if (typeof v === 'string' && /\d{4}年\d{1,2}月\d{1,2}日/.test(v)) return v;
  const s = String(v);
  let d = new Date(s);
  if (Number.isNaN(d.getTime()) && /^\d+$/.test(s)) {
    const n = Number(s);
    d = new Date(n < 1e12 ? n * 1000 : n);
  }
  if (Number.isNaN(d.getTime())) return s;
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const metaRow: React.CSSProperties = { display: 'flex', gap: 8, fontSize: 12, lineHeight: 1.7 };
const metaKey: React.CSSProperties = { color: 'var(--text-muted, #9aa6b2)', minWidth: 62, flexShrink: 0 };
const metaVal: React.CSSProperties = { wordBreak: 'break-all', opacity: 0.92 };

export function AssetsDetailDialog() {
  const modelLabel = useModelLabel();
  const router = useRouter();
  const [detail, setDetail] = React.useState<Detail | null>(null);
  const [tab, setTab] = React.useState<'detail' | 'comment'>('detail');
  const [zoom, setZoom] = React.useState(100);
  const [fav, setFav] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);

  /* ---------------- 接管「查看详情」 ---------------- */
  React.useEffect(() => {
    const onClick = (e: Event) => {
      const el = (e.target as HTMLElement)?.closest?.('[data-asset-action="detail"]') as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const card = el.closest('[data-asset-card]') as HTMLElement | null;
      if (!card) return;
      const d = card.dataset;
      setDetail({
        id: d.assetCard || '',
        title: d.assetTitle || '未命名',
        media: d.assetMedia || '',
        video: d.assetVideo || null,
        model: d.assetModel || '',
        date: d.assetDate || '',
        expiry: d.assetExpiry || '',
        favourite: d.assetFavourite === '1',
        prompt: d.assetPrompt || '',
        taskId: d.assetTaskId || d.assetCard || '',
        format: d.assetFormat || '',
      });
      setFav(d.assetFavourite === '1');
      setTab('detail');
      setZoom(100);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  /* ---------------- 补拉 prompt / 时间（卡片上可能没有） ---------------- */
  React.useEffect(() => {
    if (!detail?.id || detail.prompt) return;
    let alive = true;
    fetch(`/api/generate/${detail.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        const g = d.generation || d;
        setDetail((cur) =>
          cur
            ? {
                ...cur,
                prompt: cur.prompt || g.prompt || '',
                model: cur.model || g.model || '',
                date: cur.date || g.createdAt || '',
                format: cur.format || (g.type === 'video' ? 'MP4' : 'PNG'),
              }
            : cur,
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [detail?.id, detail?.prompt]);

  /* ---------------- Esc 关闭 ---------------- */
  React.useEffect(() => {
    if (!detail) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetail(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detail]);

  const flash = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 1800);
  };

  const toggleFav = async () => {
    if (!detail?.id || busy) return;
    setBusy(true);
    try {
      const next = !fav;
      /* 后端是 POST /api/user/history/:id/favorite（toggle），路径里要带 id、不需要 body。
         原来打的是 /api/user/history/favorite（漏了 id 段），所以一直 404「收藏失败」。 */
      const res = await fetch(`/api/user/history/${detail.id}/favorite`, { method: 'POST' });
      if (res.ok) {
        setFav(next);
        flash(next ? '已收藏' : '已取消收藏');
      } else {
        flash(`收藏失败 HTTP ${res.status}`);
      }
    } catch {
      flash('收藏失败');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!detail?.id) return;
    if (!await askConfirm(`永久删除「${detail.title}」？文件会从磁盘移除。`)) return;
    setBusy(true);
    try {
      // 上传素材走 uploads 接口；生成作品走 history 软删
      const isUpload = /上传素材|场景视频|反馈附件/.test(detail.model);
      const res = isUpload
        ? await fetch(`/api/uploads/${detail.id}`, { method: 'DELETE' })
        : await fetch('/api/user/history', {
            method: 'DELETE',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ generationIds: [detail.id] }),
          });
      const d = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(d?.error || `HTTP ${res.status}`);
      setDetail(null);
      router.refresh();
    } catch (e: any) {
      flash(`删除失败：${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    const url = detail ? `${location.origin}${detail.media}` : location.href;
    try {
      await navigator.clipboard.writeText(url);
      flash('链接已复制');
    } catch {
      flash('复制失败，请手动复制地址');
    }
  };

  const reuse = (target: 'image' | 'video' | 'template') => {
    if (!detail) return;
    if (target === 'image') {
      // 直接进入局部修改并载入原图；只跳 /generate 会让用户面对空白生图页。
      const absolute = new URL(detail.media, window.location.origin).href;
      try {
        window.sessionStorage.setItem('wangpai.ec.edit', JSON.stringify({ url: absolute, prompt: detail.prompt || '' }));
      } catch {
        /* 隐私模式下忽略，仍会进入电商页 */
      }
      router.push('/ecommerce');
      setDetail(null);
      return;
    }
    const q = new URLSearchParams();
    if (target === 'video') {
      q.set('type', 'video');
      q.set('intent', 'image-to-video');
    } else {
      q.set('type', 'video');
    }
    if (detail.prompt) q.set('prompt', detail.prompt);
    router.push(`/generate?${q.toString()}`);
    setDetail(null);
  };

  if (!detail || typeof document === 'undefined') return null;

  const isVideo = !!detail.video;

  /* 图片资产统一使用新版大图弹窗（零遮挡顶栏 + 同步放大镜 + 原图对比 + 当场双图圈换局部修改 + 一键白底主图） */
  if (!isVideo && detail.media) {
    return (
      <UniversalImageLightbox
        tile={{
          id: detail.id,
          url: detail.media,
          kind: 'image',
          status: 'done',
          prompt: detail.prompt || '',
          model: detail.model || '',
          createdAt: detail.date,
        }}
        onClose={() => setDetail(null)}
        onReuse={() => reuse('image')}
        onNewImage={() => router.refresh()}
      />
    );
  }

  return createPortal(
    <div
      data-asset-detail-dialog="1"
      role="dialog"
      aria-label="素材详情"
      style={{
        position: 'fixed', inset: 0, zIndex: 2000,
        background: 'rgba(0,0,0,.72)', backdropFilter: 'blur(3px)',
        display: 'grid', placeItems: 'center', padding: 24,
      }}
      onClick={() => setDetail(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(1180px, 94vw)', maxHeight: '88vh',
          display: 'grid', gridTemplateRows: 'auto 1fr', gap: 0,
          background: 'var(--bg-primary, #111)', borderRadius: 16, overflow: 'hidden',
          border: '1px solid var(--border-subtle, #2a3340)',
        }}
      >
        {/* -------- 顶栏：关闭 / 详情 / 评论 / 删除 / Like / Bookmark -------- */}
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle, #2a3340)',
          }}
        >
          <button type="button" aria-label="关闭" data-detail-act="close" onClick={() => setDetail(null)} style={{ ...btn, width: 32, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            ×
          </button>
          <button
            type="button"
            data-detail-tab="detail"
            aria-selected={tab === 'detail'}
            onClick={() => setTab('detail')}
            style={{ ...btn, border: 0, borderBottom: tab === 'detail' ? '2px solid var(--accent-pink,#e2408a)' : '2px solid transparent', borderRadius: 0, fontWeight: tab === 'detail' ? 600 : 400 }}
          >
            详情
          </button>
          <button
            type="button"
            data-detail-tab="comment"
            aria-selected={tab === 'comment'}
            onClick={() => setTab('comment')}
            style={{ ...btn, border: 0, borderBottom: tab === 'comment' ? '2px solid var(--accent-pink,#e2408a)' : '2px solid transparent', borderRadius: 0, fontWeight: tab === 'comment' ? 600 : 400 }}
          >
            评论
          </button>
          <span style={{ flex: 1 }} />
          {toast ? <span style={{ fontSize: 12, color: 'var(--text-muted,#9aa6b2)' }}>{toast}</span> : null}
          <button type="button" aria-label="删除" data-detail-act="delete" onClick={() => void remove()} disabled={busy} style={{ ...btn, width: 32, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#ff8787', borderColor: 'rgba(255, 135, 135, 0.32)' }}>
            {/* 原来这里是 🗑 / ♥ / 🔖 三个 emoji，字体不带这些字形就渲染成空白按钮。
                统一改成 SVG，任何环境都能画出来。 */}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="收藏"
            data-detail-act="like"
            onClick={() => void toggleFav()}
            disabled={busy}
            aria-pressed={fav}
            style={{ ...btn, width: 32, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: fav ? '#ff5c8a' : 'inherit', borderColor: fav ? 'rgba(255, 92, 138, 0.55)' : 'var(--border-subtle, #2a3340)' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill={fav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
          </button>
          {/* 书签和上面的♥都调 toggleFav，功能重复 —— 这里改成「下载」，
              和素材卡片的操作对齐，也不再和收藏抢同一个状态。 */}
          <button
            type="button"
            aria-label="下载"
            data-detail-act="download"
            onClick={() => {
              const url = detail?.video || detail?.media;
              if (!url) return;
              void downloadMediaWithFormat(url, detail?.title || 'asset', detail?.video ? 'original' : getSavedDownloadFormat());
            }}
            style={{ ...btn, width: 32, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" />
            </svg>
          </button>
        </div>

        {/* -------- 主体 -------- */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 360px', minHeight: 0 }}>
          {/* 左：预览 */}
          <div
            style={{
              position: 'relative', display: 'grid', placeItems: 'center',
              background: '#0b0e12', padding: 16, overflow: 'auto',
            }}
          >
            {isVideo ? (
              <video
                src={detail.video!}
                controls
                autoPlay
                style={{ maxWidth: '100%', maxHeight: '62vh', borderRadius: 10, transform: `scale(${zoom / 100})`, transition: 'transform .12s' }}
              />
            ) : (
              <img
                src={detail.media}
                alt={detail.title}
                style={{ maxWidth: '100%', maxHeight: '62vh', borderRadius: 10, objectFit: 'contain', transform: `scale(${zoom / 100})`, transition: 'transform .12s' }}
              />
            )}
            {/* 缩放控件 */}
            <div style={{ position: 'absolute', right: 12, bottom: 12, display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(0,0,0,.5)', padding: '4px 8px', borderRadius: 8 }}>
              <button type="button" onClick={() => setZoom((z) => Math.max(25, z - 25))} style={{ ...btn, height: 24, padding: '0 8px' }}>
                −
              </button>
              <span data-detail-zoom="1" style={{ fontSize: 12, minWidth: 42, textAlign: 'center' }}>
                {zoom}%
              </span>
              <button type="button" onClick={() => setZoom((z) => Math.min(300, z + 25))} style={{ ...btn, height: 24, padding: '0 8px' }}>
                +
              </button>
            </div>
          </div>

          {/* 右：信息 / 评论 */}
          <div style={{ display: 'grid', gridTemplateRows: '1fr auto', minHeight: 0, borderLeft: '1px solid var(--border-subtle,#2a3340)' }}>
            <div style={{ overflow: 'auto', padding: 16, display: 'grid', gap: 10, alignContent: 'start' }}>
              {tab === 'detail' ? (
                <>
                  <div style={{ fontSize: 15, fontWeight: 600, wordBreak: 'break-all' }}>{detail.title}</div>
                  <div style={metaRow}>
                    <span style={metaKey}>格式</span>
                    <span style={metaVal} data-detail-field="format">
                      {detail.format || (isVideo ? 'MP4' : 'PNG')}
                    </span>
                  </div>
                  <div style={metaRow}>
                    <span style={metaKey}>时间</span>
                    <span style={metaVal} data-detail-field="date">
                      {fmtDate(detail.date)}
                    </span>
                  </div>
                  <div style={metaRow}>
                    <span style={metaKey}>保存至</span>
                    <span style={metaVal}>个人</span>
                  </div>
                  <div style={metaRow}>
                    <span style={metaKey}>过期</span>
                    <span style={metaVal}>{detail.expiry || '7 天后自动删除'}</span>
                  </div>
                  <div style={{ height: 1, background: 'var(--border-subtle,#2a3340)', margin: '4px 0' }} />
                  <div style={metaRow}>
                    <span style={metaKey}>提示词</span>
                    <span style={metaVal} data-detail-field="prompt">
                      {detail.prompt || '—'}
                    </span>
                  </div>
                  <div style={metaRow}>
                    <span style={metaKey}>模型</span>
                    <span style={metaVal} data-detail-field="model">
                      {modelLabel(detail.model) || '—'}
                    </span>
                  </div>
                  <div style={metaRow}>
                    <span style={metaKey}>任务 ID</span>
                    <span style={{ ...metaVal, fontSize: 11.5, opacity: 0.7 }} data-detail-field="taskId">
                      {detail.taskId || detail.id}
                    </span>
                  </div>
                </>
              ) : (
                <div data-detail-comments="1" style={{ fontSize: 13, color: 'var(--text-muted,#9aa6b2)', lineHeight: 1.8 }}>
                  还没有评论。
                </div>
              )}
            </div>

            {/* 底部操作 */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 14, borderTop: '1px solid var(--border-subtle,#2a3340)' }}>
              <button type="button" data-detail-act="use-image" onClick={() => reuse('image')} style={{ ...btn, borderColor: 'var(--accent-pink,#e2408a)', color: 'var(--accent-pink,#e2408a)' }}>
                使用此图
              </button>
              <button type="button" data-detail-act="edit-image" onClick={() => reuse('image')} style={btn}>
                编辑图片
              </button>
              <button type="button" data-detail-act="gen-video" onClick={() => reuse('video')} style={btn}>
                生成视频
              </button>
              <button type="button" data-detail-act="save-template" onClick={() => reuse('template')} style={btn}>
                保存为模板
              </button>
              <button type="button" data-detail-act="share" onClick={() => void share()} style={btn}>
                分享
              </button>
              {!detail.video ? (
                <DownloadWithFormatButton
                  url={detail.media}
                  baseName={detail.title || 'asset'}
                  label="下载"
                  compact
                  align="right"
                  dropUp
                  style={{ ...btn, background: 'var(--text-primary)', color: 'var(--bg-card)', borderColor: 'var(--text-primary)' }}
                  onDone={(fmt) => showToast(`已按 ${fmt === 'original' ? '原图' : fmt.toUpperCase()} 格式下载`)}
                />
              ) : (
                <a href={detail.media} download style={{ ...btn, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', background: 'var(--text-primary)', color: 'var(--bg-card)', borderColor: 'var(--text-primary)' }}>
                  下载
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
