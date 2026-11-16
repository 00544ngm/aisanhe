'use client';
import { MediaThumb } from '@/components/pages/MediaThumb';
import { useModelLabel } from '@/lib/model-labels';

import * as React from 'react';
import { MosaicImage } from '@/components/ui/MosaicImage';

/**
 * `/history` 项目素材弹层（**等价实现**）。
 *
 * 项目卡片一直是个可点的 `projects-work-card-hit` 按钮，但**点了没有任何反应**；
 * 后端 `GET /api/projects/:id/assets` 也一直没被调用。
 * 这里点开卡片就列出该项目里的作品（缩略图 + 模型 + 时间），并提供「查看」跳转。
 */
type Asset = {
  id: string;
  type?: string;
  model?: string;
  status?: string;
  resultUrl?: string | null;
  thumbUrl?: string | null;
  outputType?: string;
  createdAt?: string;
};

export function ProjectAssets() {
  const modelLabel = useModelLabel();
  const [open, setOpen] = React.useState<{ id: string; name: string } | null>(null);
  const [rows, setRows] = React.useState<Asset[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onClick = (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-project-open]') as HTMLElement | null;
      if (!btn) return;
      // 卡片上的编辑/删除按钮有自己的 data-project-action，不抢它们
      if ((e.target as HTMLElement).closest('[data-project-action]')) return;
      e.preventDefault();
      const id = btn.getAttribute('data-project-open') || '';
      const name = btn.getAttribute('data-project-name') || '项目素材';
      if (!id) return;
      setOpen({ id, name });
      setRows(null);
      setErr(null);
      fetch(`/api/projects/${id}/assets`)
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => setRows(data.generations ?? data.assets ?? []))
        .catch((e) => setErr(e?.message || String(e)));
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!open) return null;

  const fmt = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };

  return (
    <div
      role="dialog"
      aria-label="项目素材"
      onClick={() => setOpen(null)}
      style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(900px, 94vw)', maxHeight: '84vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-primary, #111)', borderRadius: 14, border: '1px solid var(--border-subtle, #2a3340)', overflow: 'hidden' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderBottom: '1px solid var(--border-subtle, #2a3340)' }}>
          <strong style={{ fontSize: 15, flex: 1 }}>
            {open.name} · {rows === null ? '加载中…' : `${rows.length} 项素材`}
          </strong>
          <button
            type="button"
            onClick={() => setOpen(null)}
            style={{ padding: '5px 12px', borderRadius: 8, border: '1px solid var(--border-subtle, #2a3340)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12.5 }}
          >
            关闭
          </button>
        </div>

        <div style={{ overflow: 'auto', padding: 12 }}>
          {err ? (
            <div style={{ fontSize: 13, color: '#ff8787', padding: 12 }}>{err}</div>
          ) : rows !== null && rows.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted, #9aa6b2)', padding: 24, textAlign: 'center' }}>
              这个项目里还没有作品。
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
              {(rows ?? []).map((a) => (
                <a
                  key={a.id}
                  href={a.resultUrl || '#'}
                  target={a.resultUrl ? '_blank' : undefined}
                  rel="noreferrer"
                  data-project-asset={a.id}
                  style={{ display: 'grid', gap: 4, textDecoration: 'none', color: 'inherit' }}
                >
                  <div style={{ aspectRatio: '16/10', borderRadius: 8, overflow: 'hidden', background: 'var(--overlay-2,#1b222c)' }}>
                    {a.thumbUrl || a.resultUrl ? (
                      <MediaThumb src={a.thumbUrl || a.resultUrl || ''} kind={a.outputType} />
                    ) : null}
                  </div>
                  <span style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{modelLabel(a.model) || a.id}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted, #9aa6b2)' }}>
                    {a.status} · {fmt(a.createdAt)}
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
