'use client';
import { notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/canvas` 模板动作（**等价实现**）。
 *
 * 「模板」tab 之前是固定空态，但后端 `GET /api/space-templates` 一直有数据
 * （`space_templates` 表里已有 Starter 画布），`POST /api/space-templates/:id/use`
 * 也一直没被调用 —— 现在把卡片渲染出来并接上「使用」。
 *
 * 使用模板 = 以该模板的 title / thumbnail / tags / snapshot 复制出一个属于当前用户的
 * space（后端负责），成功后跳到「我的空间」。
 */
export function CanvasTemplates() {
  const router = useRouter();

  React.useEffect(() => {
    let busy = false;

    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-template-action]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      if (busy) return;

      const action = btn.getAttribute('data-template-action');
      const id = btn.getAttribute('data-template-id');
      if (action !== 'use' || !id) return;

      busy = true;
      const prev = btn.textContent;
      btn.textContent = '创建中…';
      try {
        const res = await fetch(`/api/space-templates/${id}/use`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        // 切回「我的空间」tab 并刷新，让新空间出现
        const mine = document.querySelector<HTMLElement>('[data-space-tab="mine"], .spaces_tab__R1yQx, [aria-label="我的空间"]');
        mine?.click();
        router.refresh();
      } catch (err: any) {
        await notify(`使用模板失败：${err?.message || err}`);
      } finally {
        btn.textContent = prev || '使用';
        busy = false;
      }
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);

  return null;
}
