'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { askText, notify } from '@/lib/dialog';

/**
 * `/workspace` 的「创建项目」按钮（**等价实现**）。
 *
 * 原来用 `window.prompt` 拿名称：该 API 在被抑制时静默返回 null，表现为「点了没反应」。
 * 现在换成本地 `<dialog>`（lib/dialog.ts），任何环境下都能弹。
 */
export function WorkspaceProjectActions() {
  const router = useRouter();

  React.useEffect(() => {
    let busy = false;
    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-workspace-new-project]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      if (busy) return;

      const name = await askText('新项目名称', '');
      if (name === null) return;
      if (!name.trim()) {
        await notify('项目名称不能为空');
        return;
      }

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
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);

  return null;
}
