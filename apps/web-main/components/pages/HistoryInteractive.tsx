'use client';
import { askText, askConfirm, notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/history`（我的项目）的卡片动作接线。
 *
 * `HistoryFilters` 已经负责「全部 / 个人 / 团队」筛选与搜索（客户端过滤 + URL 同步），
 * 这里补齐卡片本身的操作：
 *   - 编辑 → `PATCH /api/projects/:id {name}`（重命名）
 *   - 删除 → `DELETE /api/projects/:id`（后端软删除，与表结构的 deleted_at 一致）
 *   - 新建项目（网格里的新建卡 / 页头加号 / 侧栏创建）→ `POST /api/projects`
 *
 * 线上这些操作的响应不可观测，契约按等价业务逻辑实现（非本人项目一律 404）。
 */
export function HistoryInteractive() {
  const router = useRouter();

  React.useEffect(() => {
    let busy = false;

    const idOf = (el: Element | null): string | null =>
      el?.closest('[data-project-id]')?.getAttribute('data-project-id') ?? null;

    const onEdit = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('button[aria-label="编辑"]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const id = idOf(btn);
      if (!id || busy) return;
      const card = btn.closest('[data-project-id]');
      const current = card?.querySelector('.projects-work-card-title')?.textContent?.trim() ?? '';
      const name = await askText('项目名称', current);
      if (name === null) return;
      if (!name.trim()) return await notify('项目名称不能为空');
      busy = true;
      try {
        const res = await fetch(`/api/projects/${id}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: name.trim() }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        router.refresh();
      } catch (err: any) {
        await notify(`重命名失败：${err?.message || err}`);
      } finally {
        busy = false;
      }
    };

    const onDelete = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('button[aria-label="删除"]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const id = idOf(btn);
      if (!id || busy) return;
      const card = btn.closest('[data-project-id]');
      const name = card?.querySelector('.projects-work-card-title')?.textContent?.trim() ?? '这个项目';
      if (!await askConfirm(`删除「${name}」？项目里的作品会保留在素材库里。`)) return;
      busy = true;
      try {
        const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        router.refresh();
      } catch (err: any) {
        await notify(`删除失败：${err?.message || err}`);
      } finally {
        busy = false;
      }
    };

    // 新建项目的入口：网格里的新建卡、页头「新建项目」、侧栏「创建项目」
    // 注意页头按钮没有 aria-label，只能靠文本匹配（旧实现只认 aria-label，点了没反应）
    const isNewProject = (b: HTMLButtonElement) => {
      const a = b.getAttribute('aria-label') ?? '';
      const t = (b.textContent ?? '').replace(/\s+/g, '');
      return (
        a === '新建项目' ||
        a === '创建项目' ||
        t === '新建项目' ||
        t === '创建项目' ||
        t === '新建' ||
        t.startsWith('新建项目') ||
        b.classList.contains('projects-work-new-card') ||
        (t === '' && b.closest('.projects-work-main-head') !== null)
      );
    };

    const onCreate = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (!btn || !isNewProject(btn)) return;
      e.preventDefault();
      e.stopPropagation();
      const name = await askText('新项目名称', '未命名项目');
      if (name === null) return;
      if (!name.trim()) return await notify('项目名称不能为空');
      busy = true;
      try {
        const res = await fetch('/api/projects', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: name.trim() }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        router.refresh();
      } catch (err: any) {
        await notify(`创建失败：${err?.message || err}`);
      } finally {
        busy = false;
      }
    };

    document.addEventListener('click', onEdit, true);
    document.addEventListener('click', onDelete, true);
    document.addEventListener('click', onCreate, true);

    return () => {
      document.removeEventListener('click', onEdit, true);
      document.removeEventListener('click', onDelete, true);
      document.removeEventListener('click', onCreate, true);
    };
  }, [router]);

  return null;
}
