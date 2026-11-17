'use client';

/**
 * 提示词框上方的「拖拽 / 粘贴上传」区。
 *
 * 需求（用户原话）：
 *   · 把图片或视频拖进输入框就能上传，缩略图显示在**输入框上方**
 *   · 和左侧「参考图片」是**互斥**的两套入口：用一个，另一个就禁用
 *   · 以后上传的为准，不弹提示
 *
 * 和现有链路的关系（关键）：
 *   现有提交逻辑是 GenerateFlow.tsx 里遍历 `window.__referenceInputs`，
 *   只有 key 命中 `model.inputs` 里某个 field.id 才会被带上去：
 *     for (const [key, value] of Object.entries(window.__referenceInputs || {}))
 *       if (model.inputs.some(f => f.id === key)) inputs[key] = value;
 *   所以这里**不另造一套数据**，上传成功后直接写 `image_url` / `image_url_2` …
 *   （视频写 `video_url` / `video_url_2` …），和左侧槽位共用同一个池子。
 *   区别只在「谁来填」和「缩略图显示在哪」。
 *
 *   副作用是天然安全的：如果模型只有 image_url 一个字段，
 *   我们写进去的 image_url_2 会被上面那个 some() 过滤掉，不会被误传。
 */

import { useCallback, useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    /** 参考素材池：key 必须命中 model.inputs 里某个 field.id 才会被提交带上 */
    __referenceInputs?: Record<string, string>;
  }
}

type MediaKind = 'image' | 'video';
type Item = { id: string; url: string; kind: MediaKind; name: string; slot: string; uploading?: boolean; error?: string; preview?: string };

const MAX_FILES = 6;
const MAX_BYTES = 11 * 1024 * 1024;   // 后端 express.raw limit 是 12mb，留点余量

function kindOf(file: File): MediaKind | null {
  if (/^image\//.test(file.type)) return 'image';
  if (/^video\//.test(file.type)) return 'video';
  if (/\.(png|jpe?g|webp|gif|avif)$/i.test(file.name)) return 'image';
  if (/\.(mp4|mov|webm|m4v)$/i.test(file.name)) return 'video';
  return null;
}

/** 通知外部：当前有几个附件、都启用了哪些 slot（左侧据此变灰） */
function broadcast(items: Item[]) {
  try {
    const ready = items.filter((i) => !i.uploading && !i.error);
    window.dispatchEvent(new CustomEvent('prompt-uploads:change', {
      detail: { count: ready.length, slots: ready.map((i) => i.slot), items: ready.map((i) => ({ url: i.url, kind: i.kind, slot: i.slot })) },
    }));
  } catch { /* ignore */ }
}

/** 取当前模型已经占用的 slot，避免和左侧撞车 */
function takenSlots(): Set<string> {
  const map = (window as unknown as { __referenceInputs?: Record<string, string> }).__referenceInputs || {};
  return new Set(Object.keys(map));
}

/** 给下一个文件挑一个空闲 slot：image_url / image_url_2 … 或 video_url / video_url_2 … */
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
  const [items, setItems] = useState<Item[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const addBtnRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  // 互斥：右侧有货 → 左侧变灰；左侧有货 → 右侧变灰
  useReferenceExclusivity(block);

  useEffect(() => { broadcast(items); }, [items]);

  const uploadOne = useCallback(async (file: File, slot: string) => {
    const kind = kindOf(file);
    if (!kind) return;
    const id = `f${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
    const preview = URL.createObjectURL(file);
    const tooBig = file.size > MAX_BYTES;

    setItems((prev) => (prev.length >= MAX_FILES ? prev : [...prev, {
      id, url: '', preview, kind, name: file.name, slot,
      uploading: !tooBig, error: tooBig ? '超过 11MB' : undefined,
    }]));
    if (tooBig) return;

    try {
      const fd = new FormData();
      fd.append('file', file, file.name);
      const res = await fetch('/api/video/upload', { method: 'POST', body: fd, credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) throw new Error(data?.error || `HTTP ${res.status}`);

      // 写进全局池子，提交时 GenerateFlow 会读
      window.__referenceInputs = window.__referenceInputs || {};
      window.__referenceInputs[slot] = data.url;

      /* 上传成功后把 preview 换成服务端的 dataURL。
         之前这里保留 blob: URL 又在 finally 里 revoke，缩略图就变成
         "Failed to load" 的破图 —— 用户截图里那个裂图就是这个。 */
      setItems((prev) => prev.map((it) => (it.id === id
        ? { ...it, url: data.url, preview: data.url, uploading: false }
        : it)));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, uploading: false, error: msg.slice(0, 30) } : it)));
    } finally {
      /* 只回收本地预览的 blob，不碰 dataURL */
      setTimeout(() => { try { URL.revokeObjectURL(preview); } catch { /* ignore */ } }, 0);
    }
  }, []);

  const addFiles = useCallback((files: FileList | File[] | null) => {
    if (!files) return;
    const used = new Set<string>([...takenSlots(), ...itemsRef.current.map((i) => i.slot)]);
    for (const f of Array.from(files)) {
      const kind = kindOf(f);
      if (!kind) continue;
      const slot = pickSlot(kind, used);
      used.add(slot);
      void uploadOne(f, slot);
    }
  }, [uploadOne]);

  const remove = useCallback((id: string) => {
    const it = itemsRef.current.find((x) => x.id === id);
    if (it && window.__referenceInputs) delete window.__referenceInputs[it.slot];
    setItems((prev) => prev.filter((x) => x.id !== id));
  }, []);

  /** 提交成功后清空：附件、参考池、输入框内容一起清。
   *  GenerateFlow 在拿到 generation 后派发 generate-submitted。 */
  const clearAll = useCallback(() => {
    for (const it of itemsRef.current) {
      if (window.__referenceInputs) delete window.__referenceInputs[it.slot];
    }
    setItems([]);
    const ta = document.querySelector(`[data-block="${block}"] .generate-prompt-textarea`) as HTMLElement | null;
    if (ta) {
      ta.textContent = '';
      ta.classList.add('rich-empty');
      try {
        // 有些实现监听 input 事件同步字数/按钮状态
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      } catch { /* ignore */ }
    }
  }, [block]);

  useEffect(() => {
    const onSubmitted = () => clearAll();
    window.addEventListener('generate-submitted', onSubmitted);
    return () => window.removeEventListener('generate-submitted', onSubmitted);
  }, [clearAll]);

  /** 把组件挂到提示词框里：插在可编辑区之前 = 输入框上方 */
  useEffect(() => {
    const box = document.querySelector(`[data-block="${block}"] .generate-prompt-box`);
    const host = hostRef.current;
    if (!box || !host) return;
    const ta = box.querySelector('.generate-prompt-textarea');
    if (!ta) return;
    if (host.parentElement !== box) box.insertBefore(host, ta);
  }, [block]);

  /** + 按钮挂到侧栏右上角（布局响应式，锚点用侧栏而不是某一行） */
  useEffect(() => {
    const panel = document.querySelector('.generate-side-panel') as HTMLElement | null;
    const btn = addBtnRef.current;
    if (!panel || !btn) return;
    // 绝对定位需要一个定位祖先
    if (getComputedStyle(panel).position === 'static') panel.style.position = 'relative';
    if (btn.parentElement !== panel) panel.appendChild(btn);
  }, []);

  /** 拖拽 + 粘贴：绑在整块 prompt 区和可编辑区上 */
  useEffect(() => {
    const sec = document.querySelector(`[data-block="${block}"]`) as HTMLElement | null;
    const ta = sec?.querySelector('.generate-prompt-textarea') as HTMLElement | null;
    if (!sec || !ta) {
      // 排查用：把失败原因挂在 window 上，方便在控制台看
      (window as unknown as Record<string, unknown>).__promptUploadsBindError =
        !sec ? 'prompt 区不存在' : '可编辑区不存在';
      return;
    }
    sec.dataset.uploadsBound = '1';

    let depth = 0;
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      depth += 1;
      setDragOver(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragOver(false);
    };
    const onDrop = (e: DragEvent) => {
      depth = 0;
      setDragOver(false);
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      e.stopPropagation();
      addFiles(e.dataTransfer.files);
    };
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (!files.length) return;   // 纯文字粘贴不拦
      e.preventDefault();
      addFiles(files);
    };

    sec.addEventListener('dragenter', onDragEnter);
    sec.addEventListener('dragover', onDragOver);
    sec.addEventListener('dragleave', onDragLeave);
    sec.addEventListener('drop', onDrop);
    ta.addEventListener('paste', onPaste);
    return () => {
      sec.removeEventListener('dragenter', onDragEnter);
      sec.removeEventListener('dragover', onDragOver);
      sec.removeEventListener('dragleave', onDragLeave);
      sec.removeEventListener('drop', onDrop);
      ta.removeEventListener('paste', onPaste);
    };
  }, [block, addFiles]);

  /** 拖拽高亮：直接改 .generate-prompt-box 的 data-drop */
  useEffect(() => {
    const box = document.querySelector(`[data-block="${block}"] .generate-prompt-box`) as HTMLElement | null;
    if (!box) return;
    if (dragOver) box.setAttribute('data-drop', '1');
    else box.removeAttribute('data-drop');
  }, [dragOver, block]);

  return (
    <>
      <style>{`
        .prompt-uploads{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 8px}
        .prompt-uploads:empty{display:none}
        .prompt-uploads__item{position:relative;width:58px;height:58px;border-radius:8px;overflow:hidden;
          border:1px solid var(--border-subtle,#2a3340);background:var(--bg-secondary,#11161f);flex:0 0 auto}
        .prompt-uploads__item img,.prompt-uploads__item video{width:100%;height:100%;object-fit:cover;display:block}
        .prompt-uploads__item[data-uploading="1"]{opacity:.5}
        .prompt-uploads__item[data-error="1"]{border-color:#f87171}
        .prompt-uploads__badge{position:absolute;left:0;right:0;bottom:0;padding:1px 3px;font-size:9px;line-height:1.35;
          color:#fff;background:rgba(0,0,0,.65);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .prompt-uploads__x{position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:50%;border:0;padding:0;
          display:flex;align-items:center;justify-content:center;cursor:pointer;background:rgba(0,0,0,.7);color:#fff;font-size:11px;line-height:1}
        .prompt-uploads__x:hover{background:var(--accent-pink,#ff58ae)}
        .generate-prompt-box[data-drop="1"]{outline:2px dashed var(--accent-pink,#ff58ae);outline-offset:-3px;border-radius:12px}
        .generate-reference-grid[data-disabled="1"]{opacity:.35;pointer-events:none;filter:grayscale(1);position:relative}
        .generate-reference-grid[data-disabled="1"]::after{
          content:'已使用输入框附件，清空后可用';position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
          font-size:11px;color:var(--text-muted,#8a8d94);pointer-events:none}
        [data-prompt-uploads][data-off="1"]{opacity:.35;pointer-events:none}
        /* 右上角 + 按钮。侧栏是响应式的，锚定侧栏右上而不是某一行 */
        .prompt-uploads__add{position:absolute;top:10px;right:10px;z-index:5;
          width:34px;height:34px;border-radius:10px;padding:0;cursor:pointer;
          display:flex;align-items:center;justify-content:center;
          border:1px solid var(--border-subtle,#2f3540);background:var(--bg-secondary,#151a22);
          color:var(--text-secondary,#9aa0aa);transition:color .15s,border-color .15s,background .15s}
        .prompt-uploads__add:hover{color:var(--accent-pink,#ff58ae);border-color:var(--accent-pink,#ff58ae);
          background:color-mix(in srgb,var(--accent-pink,#ff58ae) 10%,transparent)}
        .prompt-uploads__add:active{transform:scale(.95)}
      `}</style>

      <div className="prompt-uploads" ref={hostRef} data-prompt-uploads="1">
        {items.map((it) => (
          <div
            className="prompt-uploads__item"
            key={it.id}
            data-uploading={it.uploading ? '1' : '0'}
            data-error={it.error ? '1' : '0'}
            title={it.error || it.name}
          >
            {it.kind === 'video' ? (
              <video src={it.preview || it.url} muted playsInline preload="metadata" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={it.preview || it.url} alt={it.name} />
            )}
            {it.uploading ? <span className="prompt-uploads__badge">上传中…</span> : null}
            {it.error ? <span className="prompt-uploads__badge">{it.error}</span> : null}
            {!it.uploading && !it.error ? (
              <button type="button" className="prompt-uploads__x" onClick={() => remove(it.id)} aria-label="移除">×</button>
            ) : null}
          </div>
        ))}
      </div>

      {/* 右上角的 + 按钮：不想拖拽的话点它选文件。
          布局是响应式的（宽屏模型/数量/比例挤成一行，窄屏纵向堆叠），
          所以用绝对定位固定在侧栏右上角，不依赖任何一行的具体结构。 */}
      <button
        type="button"
        className="prompt-uploads__add"
        ref={addBtnRef}
        onClick={() => inputRef.current?.click()}
        aria-label="上传图片或视频"
        title="上传图片或视频（也可以直接拖进来或 Ctrl+V）"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14" />
          <path d="M12 5v14" />
        </svg>
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        /* 标记独占：ReferenceUploads 会接管所有 input[type=file]，
           它假设每个 input 都在 <label> 里，否则 fallback 到 parentElement
           画一个 position:absolute;inset:0 的缩略图 —— 会把整个页面铺满。
           加这个标记让它跳过我们。 */
        data-prompt-attach="1"
        onChange={(e) => { addFiles(e.target.files); e.currentTarget.value = ''; }}
      />
    </>
  );
}

/**
 * 互斥：左边放了素材 → 这里禁用；这里有素材 → 左边禁用。
 * 和 PromptUploads 配对使用，挂在同一页即可。
 */
export function useReferenceExclusivity(block = 'prompt') {
  useEffect(() => {
    const grid = document.querySelector('.generate-reference-grid') as HTMLElement | null;
    if (!grid) return;

    let rightCount = 0;
    const leftFilled = () => grid.querySelectorAll('[data-ref-thumb], img, video').length > 0;

    const sync = () => {
      const left = leftFilled();
      // 只在值真的变了才写，避免和 MutationObserver 互相触发
      const want = rightCount > 0 ? '1' : null;
      if (want) { if (grid.getAttribute('data-disabled') !== '1') grid.setAttribute('data-disabled', '1'); }
      else if (grid.hasAttribute('data-disabled')) grid.removeAttribute('data-disabled');

      const host = document.querySelector(`[data-block="${block}"] [data-prompt-uploads]`) as HTMLElement | null;
      if (host) {
        const off = left && rightCount === 0;
        if (off) { if (host.getAttribute('data-off') !== '1') host.setAttribute('data-off', '1'); }
        else if (host.hasAttribute('data-off')) host.removeAttribute('data-off');
      }
    };

    const onRight = (e: Event) => {
      rightCount = Number((e as CustomEvent<{ count: number }>).detail?.count || 0);
      sync();
    };

    window.addEventListener('prompt-uploads:change', onRight);
    /* 只盯子节点增减（左侧槽位被填/清空），不盯 attributes ——
       sync() 自己会改 grid 的 data-disabled，监听属性就成了自激死循环。 */
    const mo = new MutationObserver(sync);
    mo.observe(grid, { childList: true, subtree: true });
    sync();

    return () => {
      window.removeEventListener('prompt-uploads:change', onRight);
      mo.disconnect();
      grid.removeAttribute('data-disabled');
    };
  }, [block]);
}
