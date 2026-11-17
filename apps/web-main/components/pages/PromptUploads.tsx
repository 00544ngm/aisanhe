'use client';

/**
 * 提示词区上方的「拖拽 / 粘贴 / 点 +」上传。
 *
 * 需求（用户）：
 *   · 把图片或视频拖进输入框就能上传，缩略图显示在**输入框上方**
 *   · 和左侧「参考图片」互斥：用一个，另一个禁用
 *   · 以后上传的为准，不弹提示
 *   · 缩略图带 × 可删
 *
 * 为什么整段用原生 DOM 而不是 React 渲染：
 *   第一版用 React state 渲染缩略图、再用 insertBefore/appendChild 把节点挪到
 *   .generate-prompt-box 里，切换「视频/图片」tab 时直接崩：
 *     NotFoundError: Failed to execute 'removeChild' on 'Node':
 *     The node to be removed is not a child of this node.
 *   React 卸载时发现自己的子节点已经被挪走。所以这里和 ReferenceUploads 一样，
 *   组件只负责在 effect 里初始化，节点全部 createElement + addEventListener。
 *
 * 数据流：上传成功后直接写 window.__referenceInputs[slot]，
 *   GenerateFlow 提交时会按 model.inputs 里的字段名逐个带走。
 */

import { useEffect } from 'react';

declare global {
  interface Window {
    __referenceInputs?: Record<string, string>;
  }
}

type MediaKind = 'image' | 'video';
type Item = { id: string; url: string; preview: string; kind: MediaKind; name: string; slot: string; uploading: boolean; error?: string };

const MAX_FILES = 6;
const MAX_BYTES = 11 * 1024 * 1024;
const STATE_KEY = '__promptUploads';

function kindOf(file: File): MediaKind | null {
  if (/^image\//.test(file.type)) return 'image';
  if (/^video\//.test(file.type)) return 'video';
  if (/\.(png|jpe?g|webp|gif|avif)$/i.test(file.name)) return 'image';
  if (/\.(mp4|mov|webm|m4v)$/i.test(file.name)) return 'video';
  return null;
}

function pickSlot(kind: MediaKind, used: Set<string>): string {
  const base = kind === 'image' ? 'image_url' : 'video_url';
  if (!used.has(base)) return base;
  for (let i = 2; i <= 30; i += 1) {
    const k = `${base}_${i}`;
    if (!used.has(k)) return k;
  }
  return `${base}_${Date.now()}`;
}

export function PromptUploads({ block = 'prompt' }: { block?: string }) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // 只初始化一次（React StrictMode 会跑两遍 effect）
    const flag = window as unknown as Record<string, unknown>;
    if (flag[STATE_KEY]) return;
    flag[STATE_KEY] = true;

    const items: Item[] = [];
    let dragDepth = 0;

    /* ---------- DOM 骨架 ---------- */
    const wrap = document.createElement('div');
    wrap.className = 'prompt-uploads';
    wrap.setAttribute('data-prompt-uploads', '1');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prompt-uploads__add';
    btn.setAttribute('aria-label', '上传图片或视频');
    btn.title = '上传图片或视频（也可以拖进来或 Ctrl+V）';
    btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*,video/*';
    fileInput.multiple = true;
    fileInput.hidden = true;
    /* 让 ReferenceUploads 别接管这个 input：
       它的 renderThumbs 假设每个 input 都在 <label> 里，否则 fallback 到
       parentElement 画一个 position:absolute;inset:0 的缩略图，会把整页铺满。 */
    fileInput.dataset.promptAttach = '1';

    const style = document.createElement('style');
    style.textContent = `
      /* 顶栏那一条：缩略图靠左、加号靠右 */
      .prompt-uploads-bar{display:flex;align-items:center;gap:8px;padding:8px 16px 0}
      .prompt-uploads-bar:empty{display:none}
      .prompt-uploads{display:flex;flex-wrap:wrap;gap:6px;flex:1 1 auto;min-width:0}
      .prompt-uploads:empty{display:none}
      .prompt-uploads__item{position:relative;width:52px;height:52px;border-radius:8px;overflow:hidden;
        border:1px solid var(--border-subtle,#2a3340);background:var(--bg-secondary,#11161f);flex:0 0 auto}
      .prompt-uploads__item img,.prompt-uploads__item video{width:100%;height:100%;object-fit:cover;display:block}
      .prompt-uploads__item[data-uploading="1"]{opacity:.5}
      .prompt-uploads__item[data-error="1"]{border-color:#f87171}
      .prompt-uploads__badge{position:absolute;left:0;right:0;bottom:0;padding:1px 3px;font-size:9px;line-height:1.35;
        color:#fff;background:rgba(0,0,0,.65);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .prompt-uploads__x{position:absolute;top:1px;right:1px;width:15px;height:15px;border-radius:50%;border:0;padding:0;
        display:flex;align-items:center;justify-content:center;cursor:pointer;background:rgba(0,0,0,.72);color:#fff;
        font-size:11px;line-height:1;font-family:inherit}
      .prompt-uploads__x:hover{background:var(--accent-pink,#ff58ae)}
      .generate-prompt-box[data-drop="1"]{outline:2px dashed var(--accent-pink,#ff58ae);outline-offset:-3px;border-radius:12px}
      .generate-reference-grid[data-disabled="1"]{opacity:.35;pointer-events:none;filter:grayscale(1);position:relative}
      .generate-reference-grid[data-disabled="1"]::after{content:'已使用顶栏附件，清空后可用';position:absolute;
        inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;
        color:var(--text-muted,#8a8d94);pointer-events:none}
      .prompt-uploads__add{flex:0 0 auto;width:28px;height:28px;border-radius:8px;padding:0;cursor:pointer;
        display:inline-flex;align-items:center;justify-content:center;
        border:1px dashed var(--border-subtle,#2f3540);background:transparent;color:var(--text-muted,#8a8d94)}
      .prompt-uploads__add:hover{color:var(--accent-pink,#ff58ae);border-color:var(--accent-pink,#ff58ae)}
      .prompt-uploads__add[data-off="1"]{opacity:.35;pointer-events:none}
      /* 提示词框底栏补下两角圆角。
         .generate-prompt-box 本身是 8px 圆角，但里面 .generate-prompt-foot
         自带背景和 1px 边框且 radius=0，把父元素的底部圆角盖成了直角。 */
      .generate-prompt-foot{border-radius:0 0 8px 8px}
      /* 媒体 tab 行原本只有上两角圆角（16px 16px 0 0），
         它带浅灰底色，在深色侧栏上能看出下边缘是直的 ——
         整个对话框里就这一处和提示词底栏是方的。
         page.css 里有同名规则且优先级更高，这里必须 !important 才盖得住。 */
      .generate-media-tabs{border-radius:16px !important}
    `;
    document.head.appendChild(style);

    /* ---------- 渲染 ---------- */
    const render = () => {
      // 缩略图
      while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
      for (const it of items) {
        const cell = document.createElement('div');
        cell.className = 'prompt-uploads__item';
        cell.dataset.uploading = it.uploading ? '1' : '0';
        cell.dataset.error = it.error ? '1' : '0';
        cell.title = it.error || it.name;

        if (it.kind === 'video') {
          const v = document.createElement('video');
          v.src = it.preview || it.url;
          v.muted = true;
          v.playsInline = true;
          v.preload = 'metadata';
          cell.appendChild(v);
        } else {
          const img = document.createElement('img');
          img.src = it.preview || it.url;
          img.alt = it.name;
          cell.appendChild(img);
        }

        if (it.uploading || it.error) {
          const badge = document.createElement('span');
          badge.className = 'prompt-uploads__badge';
          badge.textContent = it.uploading ? '上传中…' : (it.error || '');
          cell.appendChild(badge);
        } else {
          const x = document.createElement('button');
          x.type = 'button';
          x.className = 'prompt-uploads__x';
          x.textContent = '×';
          x.setAttribute('aria-label', '移除');
          x.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            removeItem(it.id);
          });
          cell.appendChild(x);
        }
        wrap.appendChild(cell);
      }

      // 通知外部（互斥用）
      const ready = items.filter((i) => !i.uploading && !i.error);
      try {
        window.dispatchEvent(new CustomEvent('prompt-uploads:change', {
          detail: { count: ready.length, slots: ready.map((i) => i.slot) },
        }));
      } catch { /* ignore */ }
      syncExclusive();
    };

    /* ---------- 互斥 ---------- */
    const syncExclusive = () => {
      const grid = document.querySelector('.generate-reference-grid') as HTMLElement | null;
      if (!grid) return;
      const ready = items.filter((i) => !i.uploading && !i.error).length;
      const leftFilled = grid.querySelectorAll('[data-ref-thumb]').length > 0;

      if (ready > 0) {
        if (grid.getAttribute('data-disabled') !== '1') grid.setAttribute('data-disabled', '1');
      } else if (grid.hasAttribute('data-disabled')) {
        grid.removeAttribute('data-disabled');
      }

      const off = leftFilled && ready === 0;
      if (off) { if (btn.getAttribute('data-off') !== '1') btn.setAttribute('data-off', '1'); }
      else if (btn.hasAttribute('data-off')) btn.removeAttribute('data-off');
    };

    /* ---------- 上传 ---------- */
    const uploadOne = async (file: File, slot: string) => {
      const kind = kindOf(file);
      if (!kind) return;
      const id = `f${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
      const preview = URL.createObjectURL(file);
      const tooBig = file.size > MAX_BYTES;

      if (items.length >= MAX_FILES) return;
      items.push({ id, url: '', preview, kind, name: file.name, slot, uploading: !tooBig, error: tooBig ? '超过 11MB' : undefined });
      render();
      if (tooBig) return;

      try {
        const fd = new FormData();
        fd.append('file', file, file.name);
        const res = await fetch('/api/video/upload', { method: 'POST', body: fd, credentials: 'include' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.url) throw new Error(data?.error || `HTTP ${res.status}`);

        window.__referenceInputs = window.__referenceInputs || {};
        window.__referenceInputs[slot] = data.url;

        const it = items.find((x) => x.id === id);
        if (it) { it.url = data.url; it.preview = data.url; it.uploading = false; }
        render();
      } catch (e: unknown) {
        const it = items.find((x) => x.id === id);
        if (it) { it.uploading = false; it.error = (e instanceof Error ? e.message : String(e)).slice(0, 30); }
        render();
      } finally {
        setTimeout(() => { try { URL.revokeObjectURL(preview); } catch { /* ignore */ } }, 0);
      }
    };

    const addFiles = (files: FileList | File[] | null) => {
      if (!files) return;
      const used = new Set<string>([
        ...Object.keys(window.__referenceInputs || {}),
        ...items.map((i) => i.slot),
      ]);
      for (const f of Array.from(files)) {
        const kind = kindOf(f);
        if (!kind) continue;
        const slot = pickSlot(kind, used);
        used.add(slot);
        void uploadOne(f, slot);
      }
    };

    const removeItem = (id: string) => {
      const idx = items.findIndex((x) => x.id === id);
      if (idx < 0) return;
      const [it] = items.splice(idx, 1);
      if (it && window.__referenceInputs) delete window.__referenceInputs[it.slot];
      render();
    };

    const clearAll = () => {
      for (const it of items) {
        if (window.__referenceInputs) delete window.__referenceInputs[it.slot];
      }
      items.length = 0;
      render();
      const ta = document.querySelector(`[data-block="${block}"] .generate-prompt-textarea`) as HTMLElement | null;
      if (ta) {
        ta.textContent = '';
        ta.classList.add('rich-empty');
        try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch { /* ignore */ }
      }
    };

    /* ---------- 落位 ---------- */
    /* 用户要求：上传后的缩略图显示在**顶栏**（模型选择那一块的上方），
       不是在提示词框里。所以整条（缩略图 + 加号）插到模型区之前，
       tab 行下面紧挨着。 */
    const bar = document.createElement('div');
    bar.className = 'prompt-uploads-bar';
    bar.setAttribute('data-prompt-uploads-bar', '1');
    bar.appendChild(wrap);
    bar.appendChild(btn);

    const place = () => {
      const sec = document.querySelector(`[data-block="${block}"]`);
      if (!sec) return;
      const modelSec = document.querySelector('[data-block="model"]');
      const host = modelSec?.parentElement;
      if (!host) return;
      // 已经在模型区前面就不动，避免 MutationObserver 自激
      if (bar.parentElement !== host || bar.nextElementSibling !== modelSec) {
        host.insertBefore(bar, modelSec);
      }
    };

    /* ---------- 事件 ---------- */
    btn.addEventListener('click', (e) => { e.preventDefault(); fileInput.click(); });
    fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });

    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragDepth += 1;
      document.querySelector(`[data-block="${block}"] .generate-prompt-box`)?.setAttribute('data-drop', '1');
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) document.querySelector(`[data-block="${block}"] .generate-prompt-box`)?.removeAttribute('data-drop');
    };
    const onDrop = (e: DragEvent) => {
      dragDepth = 0;
      document.querySelector(`[data-block="${block}"] .generate-prompt-box`)?.removeAttribute('data-drop');
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      e.stopPropagation();
      addFiles(e.dataTransfer.files);
    };

    const attachZone = () => {
      const sec = document.querySelector(`[data-block="${block}"]`) as HTMLElement | null;
      const ta = sec?.querySelector('.generate-prompt-textarea') as HTMLElement | null;
      if (!sec) return;
      if (sec.dataset.uploadsZone !== '1') {
        sec.dataset.uploadsZone = '1';
        sec.addEventListener('dragenter', onDragEnter);
        sec.addEventListener('dragover', onDragOver);
        sec.addEventListener('dragleave', onDragLeave);
        sec.addEventListener('drop', onDrop);
      }
      if (ta && ta.dataset.uploadsPaste !== '1') {
        ta.dataset.uploadsPaste = '1';
        ta.addEventListener('paste', (e: ClipboardEvent) => {
          const files = Array.from(e.clipboardData?.files || []);
          if (!files.length) return;   // 纯文字不拦
          e.preventDefault();
          addFiles(files);
        });
      }
    };

    document.body.appendChild(fileInput);
    place();
    attachZone();

    // tab 切换会重建 DOM：节点丢了就重新落位。
    // place() 内部先比对父子关系再写，所以这个 observer 不会自激。
    const mo = new MutationObserver(() => {
      if (!document.querySelector(`[data-block="${block}"]`)) return;
      place();
      attachZone();
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // 左侧变了也要重新算互斥
    const onRight = () => syncExclusive();
    window.addEventListener('prompt-uploads:change', onRight);
    const gridMo = new MutationObserver(syncExclusive);
    const grid = document.querySelector('.generate-reference-grid');
    if (grid) gridMo.observe(grid, { childList: true, subtree: true });

    // 提交成功后清空
    const onSubmitted = () => clearAll();
    window.addEventListener('generate-submitted', onSubmitted);

    render();
  }, [block]);

  return null;
}
