'use client';
import { useModelLabel } from '@/lib/model-labels';
import { notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/history` 侧栏视图切换（**等价实现**）。
 *
 * 侧栏四个按钮（全部项目 / 全部素材 / 收藏 / 废纸篓）此前**都没有行为**。
 *   - 全部项目：默认视图，不需要请求
 *   - 全部素材 / 收藏：拉 `/api/user/history` 后在弹层里按「有结果」/「已收藏」过滤
 *   - **废纸篓**：`GET /api/generate/trash`（`deleted_at IS NOT NULL`），
 *     每条可 `PATCH /api/user/history/:id {action:'restore'}` 恢复
 *
 * 线上这些视图是切换主列表还是开弹层我们没抓到（只抓到侧栏本身），
 * 这里统一用弹层，避免与主列表的项目卡片网格冲突。
 */
type Row = {
  id: string;
  title?: string;
  model?: string;
  prompt?: string;
  deletedAt?: string | null;
  resultUrl?: string | null;
  thumbUrl?: string | null;
  isFavorite?: boolean;
};

export function HistoryViews() {
  const modelLabel = useModelLabel();
  const router = useRouter();
  const [view, setView] = React.useState<null | 'assets' | 'favorite' | 'trash'>(null);
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const load = React.useCallback(async (which: 'assets' | 'favorite' | 'trash') => {
    setLoading(true);
    setErr(null);
    try {
      if (which === 'trash') {
        const res = await fetch('/api/generate/trash');
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        setRows(data.generations ?? []);
      } else {
        const res = await fetch('/api/user/history?limit=100');
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        let list: Row[] = data.generations ?? [];
        if (which === 'favorite') list = list.filter((g) => g.isFavorite);
        else list = list.filter((g) => !!g.resultUrl);
        setRows(list);
      }
    } catch (e: any) {
      setErr(e?.message || String(e));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const onClick = (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-history-view]') as HTMLElement | null;
      if (!btn) return;
      const which = btn.getAttribute('data-history-view');
      if (which === 'all') {
        setView(null);
        return;
      }
      if (which !== 'assets' && which !== 'favorite' && which !== 'trash') return;
      e.preventDefault();
      e.stopPropagation();
      setView(which);
      void load(which);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [load]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setView(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!view) return null;

  const TITLE = { assets: '全部素材', favorite: '收藏', trash: '废纸篓' }[view];

  const restore = async (id: string) => {
    try {
      const res = await fetch(`/api/user/history/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'restore' }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await load('trash');
      router.refresh();
    } catch (e: any) {
      await notify(`恢复失败：${e?.message || e}`);
    }
  };

  return (
    <div
      role="dialog"
      aria-label={TITLE}
      onClick={() => setView(null)}
      style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(860px, 94vw)', maxHeight: '82vh', display: 'flex', flexDirection: 'column',
          background: 'var(--bg-primary, #111)', borderRadius: 14, border: '1px solid var(--border-subtle, #2a3340)', overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderBottom: '1px solid var(--border-subtle, #2a3340)' }}>
          <strong style={{ fontSize: 15, flex: 1 }}>{TITLE}</strong>
          <span style={{ fontSize: 12, color: 'var(--text-muted, #9aa6b2)' }}>
            {loading ? '加载中…' : `${rows.length} 项`}
          </span>
          <button
            type="button"
            onClick={() => setView(null)}
            style={{ padding: '5px 12px', borderRadius: 8, border: '1px solid var(--border-subtle, #2a3340)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12.5 }}
          >
            关闭
          </button>
        </div>

        <div style={{ overflow: 'auto', padding: 12, display: 'grid', gap: 8 }}>
          {err ? (
            <div style={{ fontSize: 13, color: '#ff8787', padding: 12 }}>{err}</div>
          ) : rows.length === 0 && !loading ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted, #9aa6b2)', padding: 24, textAlign: 'center' }}>
              {view === 'trash' ? '废纸篓是空的。' : view === 'favorite' ? '还没有收藏的素材。' : '还没有素材。'}
            </div>
          ) : (
            rows.map((g) => (
              <div
                key={g.id}
                data-trash-row={g.id}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px', border: '1px solid var(--border-subtle, #2a3340)', borderRadius: 10 }}
              >
                <div style={{ width: 56, height: 38, borderRadius: 6, overflow: 'hidden', background: 'var(--overlay-2,#1b222c)', flexShrink: 0 }}>
                  {g.thumbUrl || g.resultUrl ? (
                    <img src={g.thumbUrl || g.resultUrl || ''} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : null}
                </div>
                <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                  <span style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {g.title || g.prompt || g.model || g.id}
                  </span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted, #9aa6b2)' }}>
                    {modelLabel(g.model)}
                    {g.deletedAt ? ` · 删除于 ${String(g.deletedAt).slice(0, 19).replace('T', ' ')}` : ''}
                    {g.isFavorite ? ' · ★ 已收藏' : ''}
                  </span>
                </div>
                {view === 'trash' ? (
                  <button
                    type="button"
                    onClick={() => void restore(g.id)}
                    style={{ padding: '5px 12px', borderRadius: 8, border: '1px solid var(--accent,#4f8cff)', background: 'var(--accent,#4f8cff)', color: '#fff', cursor: 'pointer', fontSize: 12 }}
                  >
                    恢复
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
