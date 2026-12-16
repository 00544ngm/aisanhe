'use client';

import { MediaThumb } from '@/components/pages/MediaThumb';
import * as React from 'react';
import { showToast } from '@/components/app/Toast';
import { askConfirm } from '@/lib/dialog';
import { DownloadWithFormatButton } from '@/components/ui/DownloadFormatMenu';

type Gen = {
  id: string;
  model?: string;
  prompt?: string;
  status?: string;
  resultUrl?: string | null;
  thumbUrl?: string | null;
  outputType?: string;
  cost?: number;
  createdAt?: string;
};

const fmtTime = (iso?: string) => (iso ? String(iso).replace('T', ' ').slice(0, 16) : '');

/**
 * 「最近作品」网格。
 *
 * 之前的卡片是深色 (#141414) 底 + 固定 110px 高的封面，在浅色页面上表现为
 * 「图片下面拖一块黑边」，正方形产品图还会被上下裁掉；点卡片直接打开
 * /media-cache/xxx.jpg 裸图。这里改成白底卡片 + 1:1 封面 + 点击开预览弹层。
 */
export function HistoryWorksGrid({ works }: { works: Gen[] }) {
  const [active, setActive] = React.useState<Gen | null>(null);
  const [removed, setRemoved] = React.useState<string[]>([]);
  const [removing, setRemoving] = React.useState(false);
  const list = works.filter((g) => !removed.includes(g.id));

  // 预览里直接删：DELETE /api/user/history（软删 → 我的资产 / 废纸篓可恢复）
  const removeActive = async () => {
    if (!active || removing) return;
    if (!(await askConfirm('把这个作品移入废纸篓？可在「我的资产 → 废纸篓」恢复。'))) return;
    setRemoving(true);
    const id = active.id;
    try {
      const res = await fetch('/api/user/history', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ generationIds: [id] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setRemoved((current) => [...current, id]);
      setActive(null);
      showToast('已移入废纸篓');
    } catch (e) {
      showToast(`删除失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRemoving(false);
    }
  };

  React.useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActive(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  if (!list.length) return null;

  return (
    <section aria-label="最近作品" style={{ marginTop: 22 }}>
      <h2 style={{ fontSize: 15, fontWeight: 500, margin: '0 0 12px', color: 'var(--text-primary, #111)' }}>
        最近作品（{list.length}）
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12 }}>
        {list.map((g) => {
          const isVideo =
            String(g.outputType || '').includes('video') || /\.(mp4|mov|webm)$/i.test(g.resultUrl || '');
          return (
            <a
              key={g.id}
              href={g.resultUrl || '#'}
              onClick={(e) => {
                if (!g.resultUrl && !g.thumbUrl) return;
                e.preventDefault();
                setActive(g);
              }}
              style={{
                display: 'block',
                border: '1px solid rgba(0,0,0,.08)',
                borderRadius: 12,
                overflow: 'hidden',
                background: '#fff',
                textDecoration: 'none',
                color: 'inherit',
                boxShadow: '0 1px 2px rgba(0,0,0,.03)',
              }}
            >
              <div style={{ position: 'relative', aspectRatio: '1 / 1', background: '#f4f5f7' }}>
                {isVideo ? (
                  <video
                    src={g.resultUrl ?? undefined}
                    poster={g.thumbUrl || undefined}
                    muted
                    playsInline
                    preload="metadata"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  <img
                    src={g.thumbUrl || g.resultUrl || undefined}
                    alt={g.prompt || g.id}
                    loading="lazy"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                )}
                {isVideo ? (
                  <span
                    style={{
                      position: 'absolute', right: 8, bottom: 8, height: 20, padding: '0 7px',
                      borderRadius: 6, background: 'rgba(0,0,0,.55)', color: '#fff',
                      fontSize: 11, lineHeight: '20px',
                    }}
                  >
                    视频
                  </span>
                ) : null}
              </div>
              <div style={{ padding: '8px 10px 10px', fontSize: 11, lineHeight: 1.6 }}>
                <div
                  title={g.prompt || ''}
                  style={{
                    color: 'var(--text-primary, #111)', whiteSpace: 'nowrap',
                    overflow: 'hidden', textOverflow: 'ellipsis',
                  }}
                >
                  {g.prompt || g.model || g.id}
                </div>
                <div style={{ color: 'var(--text-secondary, #6b7280)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.model || '—'}</span>
                  <span style={{ flex: 'none' }}>{fmtTime(g.createdAt)}</span>
                </div>
              </div>
            </a>
          );
        })}
      </div>

      {active ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="作品预览"
          className="explore-detail-backdrop"
          style={{ opacity: 1, zIndex: 3000 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setActive(null);
          }}
        >
          <div className="explore-detail-shell" style={{ opacity: 1, transform: 'none', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="explore-detail-close" aria-label="关闭" title="关闭 (Esc)" onClick={() => setActive(null)}>
              <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18" /><path d="m6 6 12 12" />
              </svg>
            </button>
            <section className="explore-detail-stage">
              <div className="explore-detail-media-frame">
                {/(\.mp4|\.mov|\.webm)/i.test(active.resultUrl || '') || String(active.outputType || '').includes('video') ? (
                  <video className="explore-detail-media" src={active.resultUrl ?? undefined} controls autoPlay loop playsInline />
                ) : (
                  <img className="explore-detail-media" src={active.resultUrl || active.thumbUrl || ''} alt={active.prompt || active.id} />
                )}
              </div>
            </section>

            <aside className="explore-detail-panel">
              <div className="explore-detail-author">
                <div className="explore-detail-avatar">
                  <img alt="" loading="lazy" src="/logo.png" />
                </div>
                <div className="explore-detail-author-copy">
                  <strong>{active.model || '作品详情'}</strong>
                  <span>{fmtTime(active.createdAt)}</span>
                </div>
              </div>

              <div className="explore-detail-panel-scroll">
                <div className="explore-detail-engagement" style={{ gap: 12 }}>
                  {active.resultUrl ? (
                    /(\.mp4|\.mov|\.webm)/i.test(active.resultUrl) || String(active.outputType || '').includes('video') ? (
                      <a className="explore-detail-plain-action" href={active.resultUrl} download style={{ textDecoration: 'none' }}>
                        <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" />
                        </svg>
                        下载
                      </a>
                    ) : (
                      <DownloadWithFormatButton
                        url={active.resultUrl}
                        baseName={(active.prompt || active.id).slice(0, 28)}
                        className="explore-detail-plain-action"
                        onDone={(fmt) => showToast(`已按 ${fmt === 'original' ? '原图' : fmt.toUpperCase()} 格式下载`)}
                      />
                    )
                  ) : null}
                  {active.resultUrl ? (
                    <a
                      className="explore-detail-plain-action"
                      href={active.resultUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textDecoration: 'none' }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      </svg>
                      原图
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className="explore-detail-plain-action"
                    onClick={() => void removeActive()}
                    disabled={removing}
                    aria-label="删除"
                    title="移入废纸篓"
                    style={{ marginLeft: 'auto', opacity: removing ? 0.5 : 0.72 }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                    </svg>
                  </button>
                </div>

                {active.prompt ? (
                  <section className="explore-detail-section">
                    <h3>提示词</h3>
                    <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.65, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {active.prompt}
                    </p>
                  </section>
                ) : null}
              </div>
            </aside>
          </div>
        </div>
      ) : null}
    </section>
  );
}
