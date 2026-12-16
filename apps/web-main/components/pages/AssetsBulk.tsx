'use client';
import { askConfirm, notify } from '@/lib/dialog';
import { downloadFilesAsZip } from '@/lib/zip-download';
import { downloadMediaWithFormat } from '@/lib/image-download';
import { FormatSelectPill, useDownloadFormat } from '@/components/ui/DownloadFormatMenu';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/assets` 的选择模式与批量操作（**等价实现**）。
 *
 * 「选择」按钮一直存在但没行为，后端的批量删除也一直没被调用：
 *   `DELETE /api/user/history {generationIds: string[]}` → `{ok, deleted}`
 *   `DELETE /api/user/history/:id`                     → 单条
 *
 * 行为：
 *   - 点「选择」进入选择模式：每张卡片左上角出现勾选圈
 *   - 底部浮出工具栏：已选 N 项 / 全选 / 批量下载 / 批量删除 / 退出
 *   - 点卡片本体 = 勾选/取消（此模式下不再打开详情）
 *   - 退出选择模式会清空选择
 *
 * 卡片本身是服务端渲染的静态快照（`AssetsGrid`），这里通过 DOM 注入勾选圈，
 * 不改动原结构，避免与 `AssetsActions`（收藏/下载/详情）抢事件。
 */
export function AssetsBulk() {
  const router = useRouter();
  const [active, setActive] = React.useState(false);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [downloadFmt, setDownloadFmt] = useDownloadFormat();
  const activeRef = React.useRef(false);

  const cards = () =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-asset-card]'));

  /** 注入/移除勾选圈 */
  const paint = React.useCallback(() => {
    for (const card of cards()) {
      const id = card.getAttribute('data-asset-card') || '';
      let ring = card.querySelector<HTMLElement>('[data-bulk-ring]');
      if (!activeRef.current) {
        ring?.remove();
        card.style.outline = '';
        continue;
      }
      if (!ring) {
        ring = document.createElement('span');
        ring.setAttribute('data-bulk-ring', '1');
        ring.style.cssText =
          'position:absolute;top:8px;left:8px;z-index:3;width:22px;height:22px;border-radius:50%;' +
          'display:grid;place-items:center;font-size:13px;line-height:1;' +
          'border:2px solid rgba(255,255,255,0.85);background:rgba(0,0,0,0.4);color:#fff;' +
          'transition:background .15s,border-color .15s;pointer-events:none';
        if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
        card.appendChild(ring);
      }
      const on = selected.includes(id);
      ring.textContent = on ? '✓' : '';
      ring.style.background = on ? 'var(--accent,#4f8cff)' : 'rgba(0,0,0,0.4)';
      ring.style.borderColor = on ? 'var(--accent,#4f8cff)' : 'rgba(255,255,255,0.85)';
      card.style.outline = on ? '2px solid var(--accent,#4f8cff)' : '';
      card.style.outlineOffset = on ? '-2px' : '';
    }
  }, [selected]);

  React.useEffect(() => {
    activeRef.current = active;
    paint();
  }, [active, paint]);

  // 卡片点击 = 勾选（仅在选择模式）
  React.useEffect(() => {
    const onClick = (e: Event) => {
      if (!activeRef.current) return;
      const t = e.target as HTMLElement;
      // 卡片上的收藏/下载/详情按钮不参与
      if (t.closest('[data-asset-action]')) return;
      const card = t.closest('[data-asset-card]') as HTMLElement | null;
      if (!card) return;
      e.preventDefault();
      e.stopPropagation();
      const id = card.getAttribute('data-asset-card') || '';
      if (!id) return;
      setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // 切换选择模式
  React.useEffect(() => {
    const onClick = (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-asset-select-toggle]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      setActive((v) => {
        if (v) setSelected([]);
        return !v;
      });
      btn.classList.toggle('is-active');
      btn.setAttribute('aria-pressed', String(!activeRef.current));
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  const allIds = React.useCallback(() => {
    return cards()
      .filter((c) => c.style.display !== 'none') // 尊重筛选
      .map((c) => c.getAttribute('data-asset-card') || '')
      .filter(Boolean);
  }, []);

  const selectAll = () => {
    const ids = allIds();
    setSelected((prev) => (prev.length === ids.length ? [] : ids));
  };

  const downloadAll = async () => {
    if (downloading) return;
    const files = selected
      .map((id, idx) => {
        const card = document.querySelector<HTMLElement>(`[data-asset-card="${id}"]`);
        const src = card?.querySelector<HTMLElement>('[data-asset-media]')?.getAttribute('data-asset-media')
          || card?.querySelector('img')?.getAttribute('src')
          || '';
        const title = card?.querySelector<HTMLElement>('[data-asset-title]')?.getAttribute('data-asset-title') || `asset-${idx + 1}`;
        return src ? { url: src, baseName: title } : null;
      })
      .filter(Boolean) as Array<{ url: string; baseName: string }>;
    if (!files.length) return;
    setDownloading(true);
    try {
      if (files.length === 1) {
        await downloadMediaWithFormat(files[0].url, files[0].baseName, downloadFmt);
      } else {
        await downloadFilesAsZip(files.slice(0, 30), `sanhe-assets-${files.length}.zip`, downloadFmt);
      }
    } finally {
      setDownloading(false);
    }
  };

  const removeAll = async () => {
    if (!selected.length || busy) return;
    if (!await askConfirm(`删除选中的 ${selected.length} 项？会移到废纸篓，可恢复。`)) return;
    setBusy(true);
    try {
      const res = await fetch('/api/user/history', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ generationIds: selected }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setSelected([]);
      setActive(false);
      router.refresh();
    } catch (err: any) {
      await notify(`删除失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  if (!active) return null;

  const visible = allIds().length;
  const allSelected = visible > 0 && selected.length >= visible;

  return (
    <div
      role="toolbar"
      aria-label="批量操作"
      style={{
        position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)',
        zIndex: 1500, display: 'flex', alignItems: 'center', gap: 12,
        padding: '8px 10px 8px 14px', borderRadius: 12,
        background: 'var(--bg-elevated, var(--bg-card))', border: '1px solid var(--border)',
        color: 'var(--text-primary)',
        boxShadow: '0 12px 32px rgba(0,0,0,0.22)', fontSize: 12.5,
      }}
    >
      <span style={{ color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
        已选 <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{selected.length}</strong> 项
      </span>
      <span style={{ width: 1, height: 16, background: 'var(--border)' }} aria-hidden="true" />
      <button
        type="button"
        onClick={selectAll}
        style={{ height: 30, padding: '0 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 12, fontWeight: 500 }}
      >
        {allSelected ? '取消全选' : `全选（${visible}）`}
      </button>
      <FormatSelectPill format={downloadFmt} onChange={setDownloadFmt} dropUp />
      <button
        type="button"
        onClick={() => void downloadAll()}
        disabled={!selected.length || downloading}
        style={{ height: 30, padding: '0 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: selected.length && !downloading ? 'pointer' : 'not-allowed', opacity: selected.length && !downloading ? 1 : 0.42, fontSize: 12, fontWeight: 500 }}
      >
        {downloading ? '处理中…' : selected.length > 1 ? '打包下载' : '下载'}
      </button>
      <button
        type="button"
        onClick={() => void removeAll()}
        disabled={!selected.length || busy}
        style={{ height: 30, padding: '0 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: selected.length ? 'pointer' : 'not-allowed', opacity: selected.length && !busy ? 1 : 0.42, fontSize: 12, fontWeight: 500 }}
      >
        {busy ? '删除中…' : '删除'}
      </button>
      <button
        type="button"
        onClick={() => {
          setActive(false);
          setSelected([]);
        }}
        style={{ height: 30, padding: '0 10px', borderRadius: 8, border: '1px solid transparent', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12, fontWeight: 500 }}
      >
        取消
      </button>
    </div>
  );
}
