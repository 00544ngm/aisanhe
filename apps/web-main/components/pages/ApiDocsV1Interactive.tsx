'use client';

import * as React from 'react';

/**
 * `/api/v1/docs` 的交互层。
 *
 * 这一页是从线上抓下来的完整 API 文档快照（21 个 `<pre>` 代码块），之前是纯静态：
 * 一个按钮都没有，连「复制 curl 示例」都做不了。线上每个代码块右上角都有「复制」按钮。
 *
 * ⚠️ 关键教训：**不能给每个按钮单独 `addEventListener`**。
 * 这些 `<pre>` 是 `dangerouslySetInnerHTML` 渲染的，React 在后续 re-render
 * （主题切换、语言切换、水合补丁）时会把 pre 的 innerHTML 整体重置，
 * 我之前注入的 button 元素虽然还在（因为 `data-code-copy` 属性看着还在），
 * 但挂在旧元素上的 listener 已经跟着旧节点一起被丢弃了 —— 点了没反应。
 *
 * 所以这里改成**事件委托**：一个 listener 挂在 document 上，
 * 靠 `closest('[data-code-copy]')` 判断点击目标。这样无论 React 怎么重建 DOM，
 * 委托始终有效。
 *
 * 另外按钮本身用 CSS 悬停显示（`:hover`），不依赖 JS 的 mouseenter/mouseleave。
 */
const COPY_CSS = `
pre[data-code-copy-block]{position:relative;overflow-x:auto}
pre[data-code-copy-block] > [data-code-copy]{
  position:absolute;top:6px;right:6px;height:24px;padding:0 8px;border-radius:6px;
  border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.45);color:#cfd6e0;
  font-size:11.5px;cursor:pointer;opacity:0;transition:opacity .12s;z-index:2;
}
pre[data-code-copy-block]:hover > [data-code-copy]{opacity:1}
pre[data-code-copy-block] > [data-code-copy]:hover{background:rgba(0,0,0,.7)}
`;

export function ApiDocsV1Interactive() {
  React.useEffect(() => {
    // ---------- ① 注入样式（只一次） ----------
    let style = document.getElementById('apidocs-copy-style') as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = 'apidocs-copy-style';
      style.textContent = COPY_CSS;
      document.head.appendChild(style);
    }

    // ---------- ② 给每个 pre 标属性 + 注入按钮 ----------
    const decorate = () => {
      const pres = [...document.querySelectorAll<HTMLPreElement>('pre')];
      for (const pre of pres) {
        if (pre.dataset.codeCopyBlock === '1' && pre.querySelector('[data-code-copy]')) continue;
        pre.dataset.codeCopyBlock = '1';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '复制';
        btn.setAttribute('aria-label', '复制代码');
        btn.setAttribute('data-code-copy', '1');
        pre.appendChild(btn);
      }
    };
    decorate();

    // React re-render 后重扫（MutationObserver，节流）
    let pending = 0;
    const mo = new MutationObserver(() => {
      if (pending) return;
      pending = window.setTimeout(() => {
        pending = 0;
        decorate();
      }, 120) as unknown as number;
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // ---------- ③ 事件委托：复制 ----------
    const onDocClick = (e: Event) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest?.('[data-code-copy]') as HTMLButtonElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const pre = btn.closest('pre');
      if (!pre) return;
      const code = pre.querySelector('code') ?? pre;
      // 去掉按钮自身的文本
      const clone = code.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('[data-code-copy]').forEach((n) => n.remove());
      const text = (clone.textContent || '').trim();

      // ⚠️ 先改文案、再异步复制。
      // navigator.clipboard.writeText 在没有真实用户手势（或非 https）时会挂起很久才 reject，
      // 如果先 await 再改按钮，用户点下去会看到按钮「没反应」。这里把顺序反过来。
      const canClipboard = !!(navigator.clipboard && navigator.clipboard.writeText);
      const label = canClipboard ? '已复制' : '已选中';
      btn.textContent = label;
      btn.dataset.copied = '1';

      if (canClipboard) {
        navigator.clipboard.writeText(text).catch(() => {
          // 复制失败（权限/手势）→ 退化为选中代码
          try {
            const r = document.createRange();
            r.selectNodeContents(code);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(r);
            const again = pre.querySelector('[data-code-copy]') as HTMLButtonElement | null;
            if (again) again.textContent = '已选中';
          } catch {
            /* ignore */
          }
        });
      } else {
        try {
          const r = document.createRange();
          r.selectNodeContents(code);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(r);
        } catch {
          /* ignore */
        }
      }
      window.setTimeout(() => {
        // 按钮可能已被 React 重建，重新找一次
        const again = pre.querySelector('[data-code-copy]') as HTMLButtonElement | null;
        if (again) {
          again.textContent = '复制';
          delete again.dataset.copied;
        }
      }, 1600);
    };
    document.addEventListener('click', onDocClick, true);

    // ---------- ④ 目录锚点平滑滚动 ----------
    const onAnchorClick = (e: Event) => {
      const a = (e.target as HTMLElement)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      if (!a) return;
      const id = a.getAttribute('href')?.slice(1);
      if (!id) return;
      const el = document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, '', `#${id}`);
    };
    document.addEventListener('click', onAnchorClick, false);

    return () => {
      document.removeEventListener('click', onDocClick, true);
      document.removeEventListener('click', onAnchorClick, false);
      if (pending) window.clearTimeout(pending);
      mo.disconnect();
    };
  }, []);

  return null;
}
