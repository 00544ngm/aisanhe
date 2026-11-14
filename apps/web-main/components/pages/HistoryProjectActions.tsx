'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { askText, askConfirm, notify } from '@/lib/dialog';

/**
 * `/history` 项目卡片操作（**等价实现**）。
 *
 * 项目卡片上一直有「编辑」「删除」两个按钮，但**完全没有行为**（后端
 * `PATCH/DELETE /api/projects/:id` 一直没被调用）。线上这两个按钮点开是什么
 * 交互我们没抓到（弹的是原生 prompt 还是自定义弹层不可知），这里按等价业务逻辑
 * 用本地对话框实现。
 *
 * 两个后端的归属校验都返回 404（不是 403），这里原样透传。
 */
export function HistoryProjectActions() {
  const router = useRouter();

  React.useEffect(() => {
    let busy = false;

    const call = async (path: string, method: string, body?: unknown) => {
      const res = await fetch(path, {
        method,
        headers: body === undefined ? undefined : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      return data;
    };

    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-project-action]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      if (busy) return;

      const action = btn.getAttribute('data-project-action');
      const id = btn.getAttribute('data-project-id');
      const name = btn.getAttribute('data-project-name') || '';

      busy = true;
      try {
        if (action === 'create') {
          const next = await askText('新建项目名称', '');
          if (next === null || !next.trim()) return;
          await call('/api/projects', 'POST', { name: next.trim() });
          router.refresh();
          return;
        }

        if (!id) return;

        if (action === 'rename') {
          const next = await askText('重命名项目', name);
          if (next === null || !next.trim() || next.trim() === name) return;
          await call(`/api/projects/${id}`, 'PATCH', { name: next.trim() });
          router.refresh();
          return;
        }

        if (action === 'delete') {
          if (!(await askConfirm(`删除项目「${name || '未命名'}」？项目里的素材会一起隐藏。`))) return;
          await call(`/api/projects/${id}`, 'DELETE');
          router.refresh();
        }
      } catch (err: any) {
        await notify(`操作失败：${err?.message || err}`);
      } finally {
        busy = false;
      }
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);

  return null;
}
