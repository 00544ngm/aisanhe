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
      /* 统一圆角对话框样式：底部面板大圆角 + 原版左侧斜卡片槽位 + 侧边栏顶部一体化附件托盘 */
      .generate-side-panel[data-layout="composer"]{border-radius:20px !important}
      .generate-side-panel[data-layout="composer"]:has(.generate-media-tab.is-active[data-media="image"]) > [data-block="refs"]{
        display:flex !important;align-items:center;justify-content:center;
        width:64px !important;min-width:64px !important;height:80px !important;
        overflow:visible !important;position:relative;
      }
      .generate-side-panel[data-layout="composer"]:has(.generate-media-tab.is-active[data-media="image"]) > [data-block="refs"] > *{
        opacity:0 !important;pointer-events:none !important;
      }
      .generate-side-panel[data-layout="composer"]:has(.generate-media-tab.is-active[data-media="image"]) > [data-block="prompt"]{
        margin-left:8px !important;
      }
      .generate-prompt-box{border-radius:14px !important;overflow:hidden !important;transition:padding-top .16s ease}
      .generate-prompt-foot{border-radius:0 0 14px 14px !important}
      .generate-media-tabs{border-radius:16px !important}

      /* ---------- 底部悬浮卡片左侧：原版倾斜小卡片 + 悬停展开浮层 ---------- */
      .wp-composer-ref-dock{position:fixed;z-index:35;width:64px;height:80px;display:flex;align-items:center;justify-content:center;pointer-events:auto}
      .wp-composer-ref-dock[hidden]{display:none !important}
      .wp-composer-ref-card{
        position:relative;width:48px;height:64px;border-radius:10px;border:1px solid var(--border);
        background:var(--bg-secondary);color:var(--text-secondary);
        display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;overflow:visible;
        transform:rotate(-8deg);transition:transform .2s cubic-bezier(.2,.8,.2,1),box-shadow .2s ease,border-color .15s ease,background .15s ease;
        box-shadow:0 4px 12px rgba(0,0,0,.08);
      }
      html[data-theme="dark"] .wp-composer-ref-card{
        background:var(--bg-secondary);border-color:var(--border);color:var(--text-secondary);
        box-shadow:0 6px 16px rgba(0,0,0,.38);
      }
      .wp-composer-ref-card:hover{transform:rotate(-8deg) scale(1.06);background:var(--bg-card-hover);border-color:var(--text-secondary);color:var(--text-primary)}
      .wp-composer-ref-card__media{width:100%;height:100%;border-radius:9px;overflow:hidden;display:block}
      .wp-composer-ref-card__media img,.wp-composer-ref-card__media video{width:100%;height:100%;object-fit:cover;display:block}
      .wp-composer-ref-card__plus-badge{
        position:absolute;right:-6px;bottom:-6px;width:20px;height:20px;border-radius:50%;
        background:var(--bg-elevated,var(--bg-card));color:var(--text-primary);
        border:1px solid var(--border);box-shadow:0 2px 6px rgba(0,0,0,.2);
        display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;line-height:1;
        transform:rotate(8deg);pointer-events:none;
      }
      html[data-theme="dark"] .wp-composer-ref-card__plus-badge{
        background:var(--bg-elevated,var(--bg-card));color:var(--text-primary);border-color:var(--border);
      }
      .wp-composer-ref-card__count{
        position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 4px;border-radius:999px;
        background:var(--text-primary);color:var(--bg-card);font-size:10px;font-weight:700;
        display:flex;align-items:center;justify-content:center;transform:rotate(8deg);pointer-events:none;
        box-shadow:0 2px 6px rgba(0,0,0,.26);
      }
      /* 悬停展开的圆角浮层（横排：已传缩略图 + 继续添加 + 一键清空） */
      .wp-composer-ref-popover{
        position:absolute;left:-6px;top:50%;transform:translateY(-50%) scale(.96);
        opacity:0;pointer-events:none;
        display:flex;align-items:center;gap:8px;padding:8px;border-radius:14px;
        background:var(--bg-elevated,var(--bg-card));border:1px solid var(--border);
        box-shadow:0 12px 32px rgba(0,0,0,.2),0 2px 8px rgba(0,0,0,.08);
        transition:opacity .16s ease,transform .18s cubic-bezier(.2,.8,.2,1);
        z-index:38;width:max-content;max-width:min(420px,calc(100vw - 48px));overflow-x:auto;scrollbar-width:none;
      }
      .wp-composer-ref-popover::-webkit-scrollbar{display:none}
      html[data-theme="dark"] .wp-composer-ref-popover{
        background:var(--bg-elevated,var(--bg-card));border-color:var(--border);
        box-shadow:0 14px 36px rgba(0,0,0,.6);
      }
      .wp-composer-ref-dock[data-has-items="1"]:hover .wp-composer-ref-popover,
      .wp-composer-ref-dock[data-open="1"] .wp-composer-ref-popover{
        opacity:1;pointer-events:auto;transform:translateY(-50%) scale(1);
      }
      .wp-composer-ref-pop-thumb{
        position:relative;flex:0 0 auto;width:48px;height:64px;border-radius:10px;overflow:hidden;
        border:1px solid var(--border);background:var(--bg-secondary);
        transform:rotate(-5deg);transition:transform .15s ease;
      }
      .wp-composer-ref-pop-thumb:hover{transform:rotate(0deg) scale(1.04)}
      .wp-composer-ref-pop-thumb img,.wp-composer-ref-pop-thumb video{width:100%;height:100%;object-fit:cover;display:block}
      .wp-composer-ref-pop-x{
        position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:50%;border:0;padding:0;
        background:rgba(0,0,0,.76);color:#fff;font-size:11px;line-height:1;cursor:pointer;
        display:flex;align-items:center;justify-content:center;
      }
      .wp-composer-ref-pop-x:hover{background:#ef4444}
      .wp-composer-ref-pop-btn{
        flex:0 0 auto;width:48px;height:64px;border-radius:10px;border:1px solid var(--border);
        background:var(--bg-secondary);color:var(--text-secondary);
        display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;
        transition:background .15s ease,color .15s ease,border-color .15s ease,transform .15s ease;
      }
      html[data-theme="dark"] .wp-composer-ref-pop-btn{
        background:var(--bg-secondary);border-color:var(--border);color:var(--text-secondary);
      }
      .wp-composer-ref-pop-btn:hover{background:var(--bg-card-hover);border-color:var(--text-secondary);color:var(--text-primary);transform:translateY(-1px)}
      .wp-composer-ref-pop-btn--clear{background:rgba(239,68,68,.09);color:#ef4444;border-color:rgba(239,68,68,.18)}
      html[data-theme="dark"] .wp-composer-ref-pop-btn--clear{background:rgba(239,68,68,.14);color:#f87171;border-color:rgba(239,68,68,.24)}
      .wp-composer-ref-pop-btn--clear:hover{background:rgba(239,68,68,.18);color:#dc2626;border-color:rgba(239,68,68,.4)}

      /* ---------- 侧边栏模式：附件条锚定在 .generate-prompt-box 内部顶部 ---------- */
      .prompt-uploads-bar{position:fixed;z-index:30;display:flex;align-items:center;gap:8px;
        padding:0;pointer-events:auto;box-sizing:border-box}
      .prompt-uploads-bar[hidden]{display:none}
      .prompt-uploads-bar[data-has-items="1"]{
        padding:8px 10px;
        border-radius:13px 13px 0 0;
        background:rgba(0,0,0,.028);
        border-bottom:1px solid var(--border-subtle,rgba(0,0,0,.08));
      }
      html[data-theme="dark"] .prompt-uploads-bar[data-has-items="1"]{
        background:rgba(255,255,255,.035);
        border-bottom-color:rgba(255,255,255,.09);
      }
      .prompt-uploads{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:8px;flex:0 1 auto;min-width:0;scrollbar-width:none}
      .prompt-uploads::-webkit-scrollbar{display:none}
      .prompt-uploads:empty{display:none}
      .prompt-uploads__item{position:relative;width:44px;height:44px;border-radius:10px;overflow:hidden;
        border:1px solid var(--border-subtle,rgba(255,255,255,.14));background:var(--bg-secondary,#11161f);flex:0 0 auto}
      .prompt-uploads__item img,.prompt-uploads__item video{width:100%;height:100%;object-fit:cover;display:block}
      .prompt-uploads__item[data-uploading="1"]{opacity:.55}
      .prompt-uploads__item[data-error="1"]{border-color:#f87171}
      .prompt-uploads__badge{position:absolute;left:0;right:0;bottom:0;padding:1px 3px;font-size:9px;line-height:1.35;
        color:#fff;background:rgba(0,0,0,.68);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .prompt-uploads__x{position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:50%;border:0;padding:0;
        display:flex;align-items:center;justify-content:center;cursor:pointer;background:rgba(0,0,0,.78);color:#fff;
        font-size:11px;line-height:1;font-family:inherit;transition:background .15s ease}
      .prompt-uploads__x:hover{background:var(--accent-pink,#ff58ae)}
      .generate-prompt-box[data-drop="1"]{outline:2px dashed var(--accent-pink,#ff58ae);outline-offset:-3px;border-radius:14px !important}
      .prompt-uploads__add{flex:0 0 auto;width:28px;height:28px;border-radius:8px;padding:0;cursor:pointer;
        display:inline-flex;align-items:center;justify-content:center;transition:all .15s ease;
        border:1px solid var(--border-subtle,rgba(255,255,255,.12));background:rgba(255,255,255,.04);color:var(--text-muted,#8a8d94)}
      .prompt-uploads-bar[data-has-items="1"] .prompt-uploads__add{width:44px;height:44px;border-radius:10px;border-style:dashed}
      .prompt-uploads__add:hover{color:var(--accent-pink,#ff58ae);border-color:var(--accent-pink,#ff58ae);background:rgba(255,88,174,.08)}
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

      // 通知外部并立即同步托盘位置和底部斜卡片
      const ready = items.filter((i) => !i.uploading && !i.error);
      try {
        window.dispatchEvent(new CustomEvent('prompt-uploads:change', {
          detail: { count: ready.length, slots: ready.map((i) => i.slot) },
        }));
      } catch { /* ignore */ }
      syncExclusive();
      renderComposerDock();
      syncPos();
    };

    /* ---------- 兼容清理（不再锁灰左侧参考图，两侧自由共用 window.__referenceInputs） ---------- */
    const syncExclusive = () => {
      const grid = document.querySelector('.generate-reference-grid') as HTMLElement | null;
      if (grid && grid.hasAttribute('data-disabled')) grid.removeAttribute('data-disabled');
      if (btn.hasAttribute('data-off')) btn.removeAttribute('data-off');
    };

    /* ---------- 图片极速前端压缩（5MB 大图 30ms 内压到 ~150KB，大幅加速上传） ---------- */
    const compressImage = async (file: File): Promise<File> => {
      if (kindOf(file) !== 'image' || file.type === 'image/gif') return file;
      if (file.size < 260 * 1024 && /^image\/(jpeg|webp|png)$/.test(file.type)) return file;
      let bitmap: ImageBitmap | null = null;
      try {
        bitmap = await createImageBitmap(file);
        const edge = Math.max(bitmap.width, bitmap.height);
        const scale = Math.min(1, 1280 / edge);
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return file;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
        if (!blob || (blob.size >= file.size && /^image\/(jpeg|png|webp)$/.test(file.type))) return file;
        return new File([blob], (file.name || 'image').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
      } catch {
        return file;
      } finally {
        bitmap?.close?.();
      }
    };

    /* ---------- 上传 ---------- */
    const uploadOne = async (file: File, slot: string) => {
      const kind = kindOf(file);
      if (!kind) return;
      const id = `f${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
      const preview = URL.createObjectURL(file);
      const tooBig = kind === 'video' && file.size > MAX_BYTES;

      if (items.length >= MAX_FILES) return;
      items.push({ id, url: '', preview, kind, name: file.name, slot, uploading: !tooBig, error: tooBig ? '超过 11MB' : undefined });
      render();
      if (tooBig) return;

      try {
        const payload = kind === 'image' ? await compressImage(file) : file;
        if (payload.size > MAX_BYTES) throw new Error('压缩后仍超过 11MB');
        // 统一走流式二进制 /api/upload?purpose=reference（比 FormData /api/video/upload 更快更轻量）
        const res = await fetch(`/api/upload?purpose=reference&name=${encodeURIComponent(payload.name || file.name)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: payload,
          credentials: 'include',
        });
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

      /* 左侧「参考图片」槽位也要清 —— 用户实际用的是那边的 4 个格子，
         提交后提示词空了、格子里的图还留着，看起来就像没清干净。
         这里照 ReferenceUploads 的 resetOnTab 做法：移除缩略图节点、
         把被隐藏的 + 图标恢复、计数归零。 */
      document.querySelectorAll('[data-ref-thumb]').forEach((n) => n.remove());
      document.querySelectorAll<SVGElement>('.generate-reference-tile svg, .generate-reference-slot svg, .generate-reference-media-grid svg')
        .forEach((svg) => { svg.style.display = ''; });
      document.querySelectorAll<HTMLElement>('.generate-reference-count').forEach((el) => {
        const max = /\/\s*(\d+)\s*$/.exec(el.textContent || '')?.[1] || '4';
        el.textContent = `0/${max}`;
      });
      const grid = document.querySelector('.generate-reference-grid');
      if (grid) grid.removeAttribute('data-disabled');
      // 左侧的自定义事件监听也让它重新算一遍计数
      window.dispatchEvent(new CustomEvent('reference-uploads:reset'));

      const ta = document.querySelector(`.generate-prompt-textarea`) as HTMLElement | null;
      if (ta) {
        ta.textContent = '';
        ta.classList.add('rich-empty');
        try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch { /* ignore */ }
      }
    };

    /* ---------- 落位 ---------- */
    const bar = document.createElement('div');
    bar.className = 'prompt-uploads-bar';
    bar.setAttribute('data-prompt-uploads-bar', '1');
    bar.appendChild(wrap);
    bar.appendChild(btn);

    /* 挂到 body 上用 fixed 定位跟随 .generate-prompt-box。
     *
     * 为什么不能插进 DOM 里任何 React 管的容器：
     *   ① 插进 .generate-prompt-box 内部 → 切布局时崩 removeChild
     *   ② 插到它父元素（section）里 → React 的 diff 少了一个子节点，
     *      切布局时崩 insertOrAppendPlacementNode（react-dom 内部函数）
     * 这个项目的生成页是静态快照 + 一堆手动 DOM 操作，往中间插节点迟早
     * 和 React 的协调打架。所以彻底独立：bar 挂在 body，位置每次重算。
     *
     * 侧边布局 → 贴在输入框上方；底部布局 → 贴在悬浮对话框上方。
     * 两种情况下都是「输入框的正上方」，正好是用户要的位置。 */
    document.body.appendChild(bar);

    /* ---------- 底部悬浮卡片左侧：原版倾斜小卡片 + 悬停展开浮层 ---------- */
    const composerDock = document.createElement('div');
    composerDock.className = 'wp-composer-ref-dock';
    composerDock.setAttribute('data-composer-ref-dock', '1');
    composerDock.hidden = true;
    document.body.appendChild(composerDock);

    let composerPreviewEl: HTMLDivElement | null = null;
    const hideComposerPreview = () => {
      if (composerPreviewEl) {
        composerPreviewEl.remove();
        composerPreviewEl = null;
      }
    };
    const showComposerPreview = (src: string, anchor: HTMLElement) => {
      const rect = anchor.getBoundingClientRect();
      const size = 240;
      const left = Math.max(10, Math.min(rect.left, window.innerWidth - size - 12));
      const preferTop = rect.top - size - 12;
      const top = preferTop >= 10 ? preferTop : Math.min(window.innerHeight - size - 12, rect.bottom + 12);
      if (!composerPreviewEl) {
        composerPreviewEl = document.createElement('div');
        composerPreviewEl.className = 'wp-tilt-hover-preview';
        document.body.appendChild(composerPreviewEl);
      }
      composerPreviewEl.style.left = `${Math.round(left)}px`;
      composerPreviewEl.style.top = `${Math.round(top)}px`;
      composerPreviewEl.innerHTML = '';
      const img = document.createElement('img');
      img.src = src;
      img.alt = '参考图预览';
      composerPreviewEl.appendChild(img);
    };

    const PLUS_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
    const TRASH_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>';

    type DockEntry = { id?: string; url: string; preview: string; kind: MediaKind; slot?: string };
    const collectAllEntries = (): DockEntry[] => {
      const list: DockEntry[] = items.map((it) => ({
        id: it.id,
        url: it.url,
        preview: it.preview || it.url,
        kind: it.kind,
        slot: it.slot,
      }));
      const seen = new Set(list.map((x) => x.url).filter(Boolean));
      // 同步侧边栏 4 格子里上传的参考图，切到底部模式时无缝接管显示
      const refMap = window.__referenceInputs || {};
      for (const [slot, url] of Object.entries(refMap)) {
        if (!url || seen.has(url)) continue;
        if (!/^image_url/.test(slot)) continue;
        seen.add(url);
        list.push({ url, preview: url, kind: 'image', slot });
      }
      return list;
    };

    const removeEntry = (entry: DockEntry) => {
      if (entry.id) {
        removeItem(entry.id);
        return;
      }
      if (entry.slot && window.__referenceInputs) delete window.__referenceInputs[entry.slot];
      document.querySelectorAll<HTMLElement>('[data-ref-thumb]').forEach((el) => {
        if (el.dataset.refThumb === entry.url) {
          const slotEl = el.parentElement;
          el.remove();
          const icon = slotEl?.querySelector('svg');
          if (icon) (icon as SVGElement).style.display = '';
        }
      });
      renderComposerDock();
    };

    const renderComposerDock = () => {
      const entries = collectAllEntries();
      composerDock.dataset.hasItems = entries.length > 0 ? '1' : '0';
      if (entries.length === 0) composerDock.removeAttribute('data-open');
      while (composerDock.firstChild) composerDock.removeChild(composerDock.firstChild);

      // 1) 主倾斜小卡片
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'wp-composer-ref-card';
      card.title = entries.length > 0 ? '悬停查看 / 管理参考图，点击添加' : '上传参考图片（也可拖拽或 Ctrl+V）';
      if (entries.length === 0) {
        card.innerHTML = PLUS_SVG;
        card.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          fileInput.click();
        });
      } else {
        const latest = entries[entries.length - 1];
        const media = document.createElement('span');
        media.className = 'wp-composer-ref-card__media';
        if (latest.kind === 'video') {
          const v = document.createElement('video');
          v.src = latest.preview;
          v.muted = true;
          v.playsInline = true;
          media.appendChild(v);
        } else {
          const img = document.createElement('img');
          img.src = latest.preview;
          img.alt = '参考图';
          media.appendChild(img);
        }
        card.appendChild(media);

        const plusBadge = document.createElement('span');
        plusBadge.className = 'wp-composer-ref-card__plus-badge';
        plusBadge.textContent = '+';
        card.appendChild(plusBadge);

        if (entries.length > 1) {
          const cnt = document.createElement('span');
          cnt.className = 'wp-composer-ref-card__count';
          cnt.textContent = String(entries.length);
          card.appendChild(cnt);
        }

        card.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          fileInput.click();
        });
      }
      composerDock.appendChild(card);

      // 2) 悬停展开的圆角浮层（横排：已传缩略图 + 继续添加 + 一键清空）
      if (entries.length > 0) {
        const pop = document.createElement('div');
        pop.className = 'wp-composer-ref-popover';

        for (const en of entries) {
          const th = document.createElement('div');
          th.className = 'wp-composer-ref-pop-thumb';
          if (en.kind === 'video') {
            const v = document.createElement('video');
            v.src = en.preview;
            v.muted = true;
            v.playsInline = true;
            th.appendChild(v);
          } else {
            const img = document.createElement('img');
            img.src = en.preview;
            img.alt = '参考图';
            img.style.cursor = 'zoom-in';
            img.addEventListener('mouseenter', () => showComposerPreview(en.preview, img));
            img.addEventListener('mouseleave', hideComposerPreview);
            th.appendChild(img);
          }
          const x = document.createElement('button');
          x.type = 'button';
          x.className = 'wp-composer-ref-pop-x';
          x.textContent = '×';
          x.setAttribute('aria-label', '移除');
          x.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            removeEntry(en);
          });
          th.appendChild(x);
          pop.appendChild(th);
        }

        if (entries.length < MAX_FILES) {
          const addBtn = document.createElement('button');
          addBtn.type = 'button';
          addBtn.className = 'wp-composer-ref-pop-btn';
          addBtn.title = '继续添加参考图';
          addBtn.innerHTML = PLUS_SVG;
          addBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            fileInput.click();
          });
          pop.appendChild(addBtn);
        }

        const clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'wp-composer-ref-pop-btn wp-composer-ref-pop-btn--clear';
        clrBtn.title = '清空全部参考图';
        clrBtn.innerHTML = TRASH_SVG;
        clrBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearAll();
        });
        pop.appendChild(clrBtn);

        composerDock.appendChild(pop);
      }
    };

    let paddedBox: HTMLElement | null = null;
    const syncPos = () => {
      const box = document.querySelector(`.generate-prompt-box`) as HTMLElement | null;
      const panel = document.querySelector('.generate-side-panel') as HTMLElement | null;
      const isComposerImage = panel?.getAttribute('data-layout') === 'composer'
        && !!panel.querySelector('.generate-media-tab.is-active[data-media="image"]');

      // 底部悬浮卡片（图片模式）：用左侧原版斜卡片，隐藏输入框顶部附件条
      if (isComposerImage) {
        bar.style.display = 'none';
        if (paddedBox) { paddedBox.style.paddingTop = ''; paddedBox = null; }
        const refSec = panel?.querySelector('[data-block="refs"]') as HTMLElement | null;
        if (refSec && refSec.isConnected) {
          const rr = refSec.getBoundingClientRect();
          if (rr.width >= 20 && rr.height >= 20) {
            composerDock.hidden = false;
            composerDock.style.top = `${Math.round(rr.top + (rr.height - 80) / 2)}px`;
            composerDock.style.left = `${Math.round(rr.left + (rr.width - 64) / 2)}px`;
            return;
          }
        }
        composerDock.hidden = true;
        return;
      }

      composerDock.hidden = true;

      if (!box || !box.isConnected) {
        bar.style.display = 'none';
        if (paddedBox) { paddedBox.style.paddingTop = ''; paddedBox = null; }
        return;
      }
      const hasItems = items.length > 0;
      if (paddedBox && paddedBox !== box) paddedBox.style.paddingTop = '';
      paddedBox = box;
      const nextPad = hasItems ? '64px' : '';
      if (box.style.paddingTop !== nextPad) box.style.paddingTop = nextPad;

      bar.style.display = '';
      bar.dataset.hasItems = hasItems ? '1' : '0';
      const r = box.getBoundingClientRect();
      if (r.width < 40 || r.height < 10) { bar.style.display = 'none'; return; }

      bar.style.bottom = 'auto';
      if (hasItems) {
        // 有图态：贴合 .generate-prompt-box 内部顶部，形成一体化圆角附件托盘
        bar.style.top = `${Math.round(r.top + 1)}px`;
        bar.style.left = `${Math.round(r.left + 1)}px`;
        bar.style.width = `${Math.round(Math.max(40, r.width - 2))}px`;
        bar.style.right = 'auto';
      } else {
        // 空态：只把紧凑的 + 按钮放到输入框右上角，不占顶部高度
        bar.style.top = `${Math.round(r.top + 8)}px`;
        bar.style.left = `${Math.round(r.right - 38)}px`;
        bar.style.width = '28px';
        bar.style.right = 'auto';
      }
    };

    /* ---------- 事件 ---------- */
    btn.addEventListener('click', (e) => { e.preventDefault(); fileInput.click(); });
    fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });

    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragDepth += 1;
      document.querySelector(`.generate-prompt-box`)?.setAttribute('data-drop', '1');
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) document.querySelector(`.generate-prompt-box`)?.removeAttribute('data-drop');
    };
    const onDrop = (e: DragEvent) => {
      dragDepth = 0;
      document.querySelector(`.generate-prompt-box`)?.removeAttribute('data-drop');
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      e.stopPropagation();
      addFiles(e.dataTransfer.files);
    };

    const attachZone = () => {
      /* 拖拽要绑在 .generate-prompt-box 上，不能绑 [data-block="prompt"]。
         底部布局时 GenerateControls 会把 prompt-box 单独搬进 #wp-bottom-dock，
         section 还留在侧栏 —— 绑在 section 上就等于「在侧栏空白处才能拖」。 */
      const sec = document.querySelector('.generate-prompt-box') as HTMLElement | null;
      const ta = document.querySelector('.generate-prompt-textarea') as HTMLElement | null;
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
    syncPos();
    attachZone();

    /* 位置跟随：滚动、窗口变化、布局切换（side ↔ bottom 会把 prompt-box
       搬到 #wp-bottom-dock 里）都要重算。
       MutationObserver 负责布局突变，rAF 节流避免连续触发时抖动；
       再加一个 200ms 的兜底轮询 —— 布局切换是纯 DOM 搬运，
       有时候 observer 拿到的还是旧 rect。 */
    let raf = 0;
    const kick = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        syncPos();
        attachZone();
      });
    };

    const mo = new MutationObserver(kick);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', kick, true);
    window.addEventListener('resize', kick);
    const poll = window.setInterval(() => {
      if (!document.querySelector('[data-prompt-uploads-bar]')) return;
      syncPos();
    }, 200);

    // 左侧参考图变动时也同步刷新底部斜卡片
    const onRight = () => { syncExclusive(); renderComposerDock(); };
    window.addEventListener('prompt-uploads:change', onRight);
    const gridMo = new MutationObserver(() => { syncExclusive(); renderComposerDock(); });
    const grid = document.querySelector('.generate-reference-grid');
    if (grid) gridMo.observe(grid, { childList: true, subtree: true });

    // 提交成功后清空
    const onSubmitted = () => clearAll();
    window.addEventListener('generate-submitted', onSubmitted);

    /* 双保险：除了等 GenerateFlow 派发 generate-submitted，再直接盯「生成」按钮。
       实测用户反馈「提示词清空了但缩略图还在」—— 说明事件在某些路径下没派发到。
       绑 document 的捕获阶段，而不是 querySelector('.generate-submit-row')：
       那个容器在 effect 执行时可能还没渲染（拿到 null 就白绑了），
       而且底部布局时它会被搬进 #wp-bottom-dock，元素身份会变。 */
    const onGenerateClick = (e: Event) => {
      const el = e.target as HTMLElement | null;
      if (!el) return;
      const btn = el.closest('button') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      if (!btn.closest('.generate-submit-row')) return;
      if (!/生成/.test(String(btn.textContent || ''))) return;
      // 等这一拍 DOM 更新完再清，避免和按钮自身的 disabled 变化打架
      window.setTimeout(() => clearAll(), 0);
    };
    document.addEventListener('click', onGenerateClick, true);

    render();

    // 卸载时收拾干净（StrictMode 会重挂载，不能留下悬挂的定时器/监听）
    return () => {
      window.clearInterval(poll);
      if (raf) cancelAnimationFrame(raf);
      mo.disconnect();
      gridMo.disconnect();
      window.removeEventListener('scroll', kick, true);
      window.removeEventListener('resize', kick);
      window.removeEventListener('prompt-uploads:change', onRight);
      window.removeEventListener('generate-submitted', onSubmitted);
      document.removeEventListener('click', onGenerateClick, true);
      bar.remove();
      hideComposerPreview();
      composerDock.remove();
      if (paddedBox) { paddedBox.style.paddingTop = ''; paddedBox = null; }
      fileInput.remove();
      style.remove();
      delete (window as unknown as Record<string, unknown>)[STATE_KEY];
    };
  }, [block]);

  return null;
}
