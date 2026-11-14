'use client';
import { askText, notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * `/explore/prompts` 的交互层（**等价实现**）。
 *
 * 线上这一页抓到的渲染是空态（0 条提示词），官方内容不可观测；复刻版建了
 * `prompts` 表并写入 20 条真实可用的模板，这里负责：
 *   - 筛选 pill（全部 / 热门 / 最新 / 视频 / 图片 / 已收藏）→ 改 URL 参数
 *   - 搜索（输入停顿 500ms 后生效）→ `?q=`
 *   - 复制（写剪贴板 + 上报使用次数）
 *   - 去生成（上报使用次数 + 带着提示词跳到生成页）
 *   - 收藏（toggle，落 `prompt_likes`）
 */
export function ExplorePromptsInteractive() {
  const router = useRouter();
  const search = useSearchParams();

  const push = React.useCallback(
    (patch: Record<string, string | null>) => {
      const sp = new URLSearchParams(search?.toString() ?? '');
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === '') sp.delete(k);
        else sp.set(k, v);
      }
      const qs = sp.toString();
      router.push(`/explore/prompts${qs ? `?${qs}` : ''}`);
      router.refresh();
    },
    [router, search],
  );

  // 搜索
  React.useEffect(() => {
    const input = document.getElementById('explore-search') as HTMLInputElement | null;
    if (!input) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onInput = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => push({ q: input.value.trim() || null }), 500);
    };
    input.addEventListener('input', onInput);
    return () => {
      if (timer) clearTimeout(timer);
      input.removeEventListener('input', onInput);
    };
  }, [push]);

  // 卡片动作
  React.useEffect(() => {
    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-prompt-action]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      const action = btn.getAttribute('data-prompt-action');
      const id = btn.getAttribute('data-prompt-id');
      const card = btn.closest('[data-prompt-id]') as HTMLElement | null;
      const body = card?.getAttribute('data-prompt-body') ?? '';
      if (!id) return;

      if (action === 'copy') {
        try {
          await navigator.clipboard.writeText(body);
          btn.textContent = '已复制';
          setTimeout(() => { btn.textContent = '复制'; }, 1500);
        } catch {
          await askText('复制这段提示词：', body);
        }
        void fetch(`/api/prompts/${id}/use`, { method: 'POST' }).catch(() => {});
        return;
      }

      if (action === 'use') {
        void fetch(`/api/prompts/${id}/use`, { method: 'POST' }).catch(() => {});
        router.push(`/generate?prompt=${encodeURIComponent(body)}`);
        return;
      }

      if (action === 'like') {
        try {
          const res = await fetch(`/api/prompts/${id}/like`, { method: 'POST' });
          const data = (await res.json().catch(() => ({}))) as any;
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
          router.refresh();
        } catch (err: any) {
          await notify(`收藏失败：${err?.message || err}（需要登录）`);
        }
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);

  return null;
}
