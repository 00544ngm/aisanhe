'use client';

import { MediaThumb } from '@/components/pages/MediaThumb';
import * as React from 'react';
import { showToast } from '@/components/app/Toast';
import { askConfirm } from '@/lib/dialog';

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
          aria-label="作品预览"
          onClick={() => setActive(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,.62)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(880px, 94vw)', maxHeight: '90vh', background: '#fff', borderRadius: 16,
              overflow: 'hidden', display: 'flex', flexDirection: 'column',
              boxShadow: '0 24px 64px rgba(0,0,0,.35)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid rgba(0,0,0,.07)' }}>
              <strong style={{ fontSize: 14, color: 'var(--text-primary, #111)' }}>作品预览</strong>
              <button
                type="button"
                onClick={() => setActive(null)}
                aria-label="关闭"
                style={{ width: 28, height: 28, borderRadius: 8, border: 0, background: 'transparent', cursor: 'pointer', fontSize: 18, lineHeight: '28px', color: '#6b7280' }}
              >
                ×
              </button>
            </div>
            <div style={{ background: '#f4f5f7', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 240, maxHeight: '62vh', overflow: 'hidden' }}>
              {/(\.mp4|\.mov|\.webm)/i.test(active.resultUrl || '') || String(active.outputType || '').includes('video') ? (
                <video src={active.resultUrl ?? undefined} controls autoPlay style={{ maxWidth: '100%', maxHeight: '62vh' }} />
              ) : (
                <MediaThumb src={active.resultUrl || active.thumbUrl} alt={active.prompt || active.id} objectFit="contain" maxHeight="62vh" hoverPlay={false} />
              )}
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: 160, fontSize: 12, color: 'var(--text-secondary, #6b7280)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {active.prompt || active.model || active.id}
              </span>
              <button
                type="button"
                onClick={() => void removeActive()}
                disabled={removing}
                aria-label="删除"
                title="移入废纸篓"
                style={{ height: 32, padding: '0 14px', borderRadius: 8, border: '1px solid #8a3a3a', background: 'transparent', color: '#c62828', fontSize: 12, cursor: removing ? 'not-allowed' : 'pointer', opacity: removing ? 0.6 : 1 }}
              >
                {removing ? '删除中…' : '删除'}
              </button>
              {active.resultUrl ? (
                <>
                  <a
                    href={active.resultUrl}
                    download
                    style={{ height: 32, padding: '0 14px', borderRadius: 8, background: '#ff2f92', color: '#fff', fontSize: 12, lineHeight: '32px', textDecoration: 'none' }}
                  >
                    下载
                  </a>
                  <a
                    href={active.resultUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ height: 32, padding: '0 14px', borderRadius: 8, border: '1px solid rgba(0,0,0,.14)', color: 'var(--text-primary, #111)', fontSize: 12, lineHeight: '30px', textDecoration: 'none' }}
                  >
                    打开原图
                  </a>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
