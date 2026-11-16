'use client';
import { askText, askConfirm, notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/canvas`（无限画布 / 空间）的交互接线。
 *
 * 卡片由 CanvasContent 用真实空间数据（`/api/spaces`）服务端渲染，这里负责卡片上的动作：
 *   - 收藏 → `PATCH /api/spaces/:id {favorite}`
 *   - 更多操作 → 重命名（标题）/ 复制（`POST .../duplicate`）/ 删除（`DELETE`）
 *   - 状态、添加标签 → `PATCH` 对应字段
 *   - 顶部「新建」→ `POST /api/spaces`
 *
 * 线上这些操作的响应不可观测，契约按等价业务逻辑实现（非本人空间一律 404）。
 */
export function CanvasInteractive() {
  const router = useRouter();

  React.useEffect(() => {
    let busy = false;
    let menu: HTMLDivElement | null = null;

    const closeMenu = () => {
      menu?.remove();
      menu = null;
    };

    const spaceIdOf = (el: Element | null): string | null =>
      el?.closest('[data-space-id]')?.getAttribute('data-space-id') ?? null;

    const patch = async (id: string, body: Record<string, unknown>) => {
      const res = await fetch(`/api/spaces/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      return data;
    };

    // ---------------- 收藏 ----------------
    const onFavClick = async (e: Event) => {
      const el = (e.target as HTMLElement).closest('[data-space-action="favorite"]') as HTMLElement | null;
      if (!el || busy) return;
      e.preventDefault();
      e.stopPropagation();
      const id = spaceIdOf(el);
      if (!id) return;
      const next = el.getAttribute('aria-pressed') !== 'true';
      busy = true;
      try {
        await patch(id, { favorite: next });
        el.setAttribute('aria-pressed', String(next));
        el.style.color = next ? 'var(--accent-pink, #ff58ae)' : '';
        router.refresh();
      } catch (err: any) {
        await notify(`收藏失败：${err?.message || err}`);
      } finally {
        busy = false;
      }
    };

    // ---------------- 更多操作菜单 ----------------
    const openMenu = (btn: HTMLElement, id: string) => {
      closeMenu();
      const rect = btn.getBoundingClientRect();
      menu = document.createElement('div');
      menu.style.cssText = `position:fixed;left:${Math.max(8, rect.left - 150)}px;top:${rect.bottom + 6}px;z-index:90;
        min-width:170px;padding:6px;border-radius:10px;background:var(--bg-card,#161616);
        border:1px solid var(--border,#2a3340);box-shadow:0 10px 30px rgba(0,0,0,.45);font-size:13px`;
      const item = (label: string, fn: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.style.cssText = 'display:block;width:100%;text-align:left;padding:7px 10px;border:0;border-radius:7px;background:transparent;color:inherit;cursor:pointer;font-size:13px';
        b.onmouseenter = () => (b.style.background = 'var(--bg-card-hover,#1e1e1e)');
        b.onmouseleave = () => (b.style.background = 'transparent');
        b.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          closeMenu();
          fn();
        };
        menu!.appendChild(b);
      };

      item('重命名', async () => {
        const title = await askText('空间名称', id);
        if (title === null || !title.trim()) return;
        try {
          await patch(id, { title: title.trim() });
          router.refresh();
        } catch (err: any) {
          await notify(`重命名失败：${err?.message || err}`);
        }
      });
      item('复制一份', async () => {
        try {
          const res = await fetch(`/api/spaces/${id}/duplicate`, { method: 'POST' });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          router.refresh();
        } catch (err: any) {
          await notify(`复制失败：${err?.message || err}`);
        }
      });
      item('删除', async () => {
        if (!await askConfirm('删除这个空间？此操作不可撤销。')) return;
        try {
          const res = await fetch(`/api/spaces/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          router.refresh();
        } catch (err: any) {
          await notify(`删除失败：${err?.message || err}`);
        }
      });
      document.body.appendChild(menu);
    };

    const onMoreClick = (e: Event) => {
      const el = (e.target as HTMLElement).closest('[data-space-action="more"]') as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const id = spaceIdOf(el);
      if (!id) return;
      if (menu) return closeMenu();
      openMenu(el, id);
    };

    // ---------------- 状态 / 标签 ----------------
    const onStatusClick = async (e: Event) => {
      const el = (e.target as HTMLElement).closest('[data-space-action="status"]') as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const id = spaceIdOf(el);
      if (!id) return;
      const status = await askText('状态（draft / in-progress / done，留空表示清除）', 'draft');
      if (status === null) return;
      try {
        await patch(id, { status: status.trim() || null });
        router.refresh();
      } catch (err: any) {
        await notify(`设置状态失败：${err?.message || err}`);
      }
    };

    const onTagsClick = async (e: Event) => {
      const el = (e.target as HTMLElement).closest('[data-space-action="tags"]') as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const id = spaceIdOf(el);
      if (!id) return;
      const raw = await askText('标签（逗号分隔）', 'starter,video');
      if (raw === null) return;
      const tags = raw.split(',').map((s) => s.trim()).filter(Boolean);
      try {
        await patch(id, { tags });
        router.refresh();
      } catch (err: any) {
        await notify(`设置标签失败：${err?.message || err}`);
      }
    };

    // ---------------- 点卡片进入画布 ----------------
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    // 卡片上的操作按钮有各自 data-space-action，不抢
    if (t.closest('[data-space-action]')) return;
    const card = t.closest('[data-space-open]') as HTMLElement | null;
    if (!card) return;
    const id = card.getAttribute('data-space-open');
    if (id) {
      e.preventDefault();
      window.location.href = `/canvas/${id}`;
    }
  }, true);

  // ---------------- 打开最近的空间 ----------------
  const openRecent = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    (b.textContent || '').includes('打开最近的空间'));
  if (openRecent) {
    openRecent.addEventListener('click', async (e) => {
      e.preventDefault();
      const first = document.querySelector<HTMLElement>('[data-space-id]');
      const id = first?.getAttribute('data-space-id');
      if (id) {
        window.location.href = `/canvas/${id}`;
      } else {
        await notify('还没有空间，先创建一个吧。');
      }
    });
  }

  // ---------------- 新建空间 ----------------
    /* 注意用 filter 拿全部、不要用 find 拿第一个：
       页面上既有顶部「新建/新空间」，也有展示区的「空白画布」大按钮，
       find 只会给第一个绑定事件，剩下那个点了完全没反应（实测就是这个问题）。 */
    const newBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).filter((b) => {
      const t = (b.textContent ?? '').trim();
      const a = b.getAttribute('aria-label') ?? '';
      // 线上按钮文案是「新空间」，早期只匹配了「新建」导致点了没反应
      return t === '新建' || t === '新建空间' || t === '新空间'
        || t.includes('空白画布') || a.includes('新建') || a.includes('新空间');
    });
    const onNew = async (e: Event) => {
      e.preventDefault();
      const title = await askText('新空间名称', '未命名空间');
      if (title === null) return;
      try {
        const res = await fetch('/api/spaces', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: title.trim() || 'Untitled space' }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        router.refresh();
      } catch (err: any) {
        await notify(`新建失败：${err?.message || err}`);
      }
    };
    newBtns.forEach((btn) => btn.addEventListener('click', onNew));

    document.addEventListener('click', onFavClick, true);
    document.addEventListener('click', onMoreClick, true);
    document.addEventListener('click', onStatusClick, true);
    document.addEventListener('click', onTagsClick, true);
    const onQuickGenerate = (e: Event) => {
      const el = (e.target as HTMLElement).closest('[data-quick-generate]') as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      const href = el.getAttribute('data-quick-generate');
      if (href) router.push(href);
    };
    const onAnyClick = () => closeMenu();
    document.addEventListener('click', onQuickGenerate, true);
    document.addEventListener('click', onAnyClick);

    return () => {
      document.removeEventListener('click', onFavClick, true);
      document.removeEventListener('click', onMoreClick, true);
      document.removeEventListener('click', onStatusClick, true);
      document.removeEventListener('click', onTagsClick, true);
      document.removeEventListener('click', onQuickGenerate, true);
      document.removeEventListener('click', onAnyClick);
      newBtns.forEach((btn) => btn.removeEventListener('click', onNew));
      closeMenu();
    };
  }, [router]);

  return null;
}
