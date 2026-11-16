'use client';
import { askConfirm, notify } from '@/lib/dialog';

import * as React from 'react';

/**
 * 生成页的提示词工具（**等价实现**）。
 *
 * 页面上的两个按钮此前都没有行为：
 *   - **AI 提示词**（`generate-ai-toggle`）：图像页是 `is-live`（线上可用），视频/音频页是
 *     `aria-disabled`（线上就是禁用的 → 保持禁用，不动）
 *   - **放大编辑**（`generate-prompt-expand`）：四个变体都有，点了没反应
 *
 * AI 扩写走 `POST /api/generate/optimize-prompt`（后端每次扣 **2 积分**），
 * 所以这里在执行前明确确认，不做静默扣费。
 */
export function GeneratePromptTools() {
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);

  const promptBox = () =>
    document.querySelector<HTMLElement>('[aria-label="提示词"][contenteditable="true"]');

  React.useEffect(() => {
    const onClick = async (e: Event) => {
      const opt = (e.target as HTMLElement).closest('[data-optimize-prompt]') as HTMLElement | null;
      const exp = (e.target as HTMLElement).closest('[data-expand-prompt]') as HTMLElement | null;

      if (exp) {
        e.preventDefault();
        e.stopPropagation();
        setExpanded(promptBox()?.textContent ?? '');
        return;
      }

      if (!opt) return;
      e.preventDefault();
      e.stopPropagation();
      if (busyRef.current) return;

      const box = promptBox();
      const prompt = (box?.textContent ?? '').trim();
      if (!prompt) {
        await notify('请先输入提示词');
        return;
      }
      const modelId = window.__currentModelId;
      if (!modelId) {
        await notify('请先选择模型');
        return;
      }
      if (!await askConfirm('AI 扩写会消耗 2 积分，继续？')) return;

      busyRef.current = true;
      setBusy(true);
      try {
        const tabEl = [...document.querySelectorAll<HTMLElement>('.generate-media-tab')].find((t) =>
          t.classList.contains('is-active'),
        );
        const tab = (tabEl?.textContent ?? '图像').trim();
        /* 按当前 tab 判定扩写目标：图像补构图/光线，视频补运镜，音频补语气/语速。
           以前音频页也被当成 video，会补进"运镜、镜头"这类完全无关的词。 */
        const target = /图像|image/i.test(tab) ? 'image' : /音频|audio/i.test(tab) ? 'audio' : 'video';
        const body: Record<string, unknown> = { target, modelId, prompt };
        if (target === 'video') body.durationSec = 5; // 后端要求视频目标时长是 4-15 的整数

        const res = await fetch('/api/generate/optimize-prompt', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);

        const improved: string = data?.result?.prompt ?? '';
        if (box && improved) {
          box.textContent = improved;
          box.classList.remove('rich-empty');
          box.dispatchEvent(new Event('input', { bubbles: true }));
        }
      } catch (err: any) {
        await notify(`AI 扩写失败：${err?.message || err}`);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // 内容编辑框的空态类：原来只有「填充模板」时才移除 rich-empty，
  // 用户手动输入后类名一直留着，占位文案会和正文叠在一起。
  React.useEffect(() => {
    const onInput = (e: Event) => {
      const el = e.target as HTMLElement | null;
      if (!el || el.getAttribute?.('contenteditable') !== 'true') return;
      const text = (el.textContent || '').replace(/\u200b/g, '');
      el.classList.toggle('rich-empty', !text.trim());
    };
    document.addEventListener('input', onInput, true);
    return () => document.removeEventListener('input', onInput, true);
  }, []);

  const applyExpanded = () => {
    const box = promptBox();
    const text = expanded ?? '';
    if (box) {
      box.textContent = text;
      box.classList.toggle('rich-empty', !text.trim());
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
    setExpanded(null);
  };

  if (expanded === null) return null;

  return (
    <div
      role="dialog"
      aria-label="放大编辑提示词"
      onClick={() => setExpanded(null)}
      style={{
        position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.7)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(760px, 92vw)', display: 'flex', flexDirection: 'column', gap: 12,
          background: 'var(--bg-primary, #111)', borderRadius: 14, padding: 16,
          border: '1px solid var(--border-subtle, #2a3340)',
        }}
      >
        <strong style={{ fontSize: 14 }}>放大编辑提示词</strong>
        <textarea
          value={expanded}
          onChange={(e) => setExpanded(e.target.value)}
          autoFocus
          rows={12}
          style={{
            width: '100%', resize: 'vertical', fontSize: 14, lineHeight: 1.7, padding: 12,
            borderRadius: 10, border: '1px solid var(--border-subtle, #2a3340)',
            background: 'var(--bg-card, #151a21)', color: 'inherit', fontFamily: 'inherit',
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <span style={{ flex: 1, fontSize: 12, color: 'var(--text-muted, #9aa6b2)', alignSelf: 'center' }}>
            {expanded.length} 字符{busy ? ' · AI 扩写中…' : ''}
          </span>
          <button
            type="button"
            onClick={() => setExpanded(null)}
            style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border-subtle, #2a3340)', background: 'transparent', color: 'inherit', cursor: 'pointer' }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={applyExpanded}
            style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--accent,#4f8cff)', background: 'var(--accent,#4f8cff)', color: '#fff', cursor: 'pointer' }}
          >
            应用
          </button>
        </div>
      </div>
    </div>
  );
}
