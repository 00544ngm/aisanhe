'use client';
import { notify } from '@/lib/dialog';

import * as React from 'react';

/** 上传参考图片、视频和音频，并按槽位写入对应模型输入字段。 */
declare global {
  interface Window {
    __referenceUrls?: string[];
    __referenceInputs?: Record<string, string>;
  }
}

export function ReferenceUploads() {
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    window.__referenceUrls = window.__referenceUrls || [];
    window.__referenceInputs = window.__referenceInputs || {};

    const wired: Array<{
      input: HTMLInputElement;
      handler: (e: Event) => void;
      label: HTMLLabelElement | null;
      labelHandler: ((e: Event) => void) | null;
    }> = [];

    const renderThumbs = (input: HTMLInputElement, url: string) => {
      const slot = (input.closest('label') as HTMLElement | null) || input.parentElement;
      if (!slot) return;
      slot.querySelectorAll('[data-ref-thumb]').forEach((n) => n.remove());
      slot.style.position = 'relative';
      const icon = slot.querySelector('svg');
      if (icon) (icon as SVGElement).style.display = 'none';

      const wrap = document.createElement('div');
      wrap.dataset.refThumb = url;
      wrap.style.cssText = 'position:absolute;inset:0;border-radius:8px;overflow:hidden;background:#f3f4f6';

      if (input.accept.includes('image')) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = '参考图';
        img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
        wrap.appendChild(img);
      } else {
        const name = document.createElement('span');
        name.textContent = url.split('/').pop() || url;
        name.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:4px;font-size:9px;line-height:1.2;text-align:center;color:#555;word-break:break-all';
        wrap.appendChild(name);
      }

      const x = document.createElement('button');
      x.type = 'button';
      x.setAttribute('aria-label', '移除参考图');
      x.textContent = '×';
      x.style.cssText = 'position:absolute!important;top:3px!important;right:3px!important;width:16px!important;height:16px!important;min-width:16px!important;min-height:0!important;max-height:16px!important;box-sizing:border-box!important;border-radius:50%!important;border:none!important;background:rgba(17,17,17,.55)!important;color:#fff!important;font-size:11px!important;line-height:16px!important;padding:0!important;margin:0!important;cursor:pointer!important;display:flex!important;align-items:center!important;justify-content:center!important';
      const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
      x.addEventListener('mousedown', stop);
      x.addEventListener('click', (e) => {
        stop(e);
        wrap.remove();
        if (icon) (icon as SVGElement).style.display = '';
        window.__referenceUrls = (window.__referenceUrls || []).filter((u) => u !== url);
        for (const k of Object.keys(window.__referenceInputs || {})) {
          if (window.__referenceInputs![k] === url) delete window.__referenceInputs![k];
        }
        updateCount(input);
      });
      wrap.appendChild(x);
      slot.appendChild(wrap);
    };

    const updateCount = (input: HTMLInputElement) => {
      const section = input.closest('section');
      if (!section) return;
      const countEl = section.querySelector<HTMLElement>('.generate-reference-count');
      if (!countEl) return;

      /* 视频页的「参考视频 / 音频」是一行两段计数（"视频数/10 · 音频数/10"），
         这两组在同一个 <section> 里。原来直接数整个 section 的缩略图，
         于是传 2 个视频会显示成 3/10 —— 把音频的也算进视频了。这里按分组各数各的。 */
      const group = input.closest('[data-reference-media-group]');
      if (group) {
        const countIn = (kind: string) =>
          section.querySelectorAll(`[data-reference-media-group="${kind}"] [data-ref-thumb]`).length;
        const maxOf = (kind: string) => {
          const g = section.querySelector(`[data-reference-media-group="${kind}"]`);
          return g ? g.querySelectorAll('input[type="file"]').length || 10 : 10;
        };
        countEl.textContent = `${countIn('video')}/${maxOf('video')} · ${countIn('audio')}/${maxOf('audio')}`;
        return;
      }

      const grid = input.closest('.generate-reference-grid') || section;
      const current = countEl.textContent || '';
      const max = (current.split('/')[1] || '').trim() || '4';
      countEl.textContent = `${grid.querySelectorAll('[data-ref-thumb]').length}/${max}`;
    };

    /** 浏览器端先压到 1600px、JPEG 0.86，手机上动辄 5MB 的原图不必原样上传 */
    const UPLOADABLE = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    // 这些扩展名后端不认（魔数嗅探会 415），必须先转成 JPEG。
    // 注意不能只看 file.type：部分系统给 .heic 的 type 是空字符串，只看 type 会漏过去。
    const CONVERT_EXT = ['heic', 'heif', 'avif', 'bmp', 'tif', 'tiff', 'jfif'];
    const compress = async (file: File): Promise<File> => {
      const extOf = ((file.name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
      const isConvertExt = CONVERT_EXT.includes(extOf);
      // 完全不是图片（视频/音频）→ 原样上传，走后端视频/音频分支
      if (!file.type.startsWith('image/') && !isConvertExt) return file;
      if (file.type === 'image/gif') return file;

      const needsConvert = isConvertExt || !UPLOADABLE.includes(file.type);

      /* 相册里选出来的 HEIC / AVIF / BMP / TIFF：后端只收 png/jpg/webp/gif 的魔数，
         直接传必然 415「unsupported mime type」。这里先用浏览器解码再转成 JPEG：
           - Safari 能解 HEIC、Chrome 能解 AVIF → 转码成功，用户无感
           - Chrome 解不了 HEIC → 明确告诉用户换 JPG/PNG，而不是丢一句 HTTP 415 */
      const toJpeg = async (bitmap: ImageBitmap, quality: number) => {
        const edge = Math.max(bitmap.width, bitmap.height);
        const scale = Math.min(1, 1600 / edge);
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        // 透明底（PNG/AVIF 常见）铺白，否则转 JPEG 会变黑
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        return blob ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : null;
      };

      if (needsConvert) {
        let bitmap: ImageBitmap | null = null;
        try {
          bitmap = await createImageBitmap(file);
          const out = await toJpeg(bitmap, 0.92);
          if (out) return out;
        } catch {
          throw new Error(`这个格式（${file.type || '未知'}）浏览器解不了，请先转成 JPG 或 PNG 再上传`);
        } finally {
          bitmap?.close?.();
        }
        throw new Error('图片转码失败，请换一张 JPG/PNG 试试');
      }

      try {
        const bitmap = await createImageBitmap(file);
        const edge = Math.max(bitmap.width, bitmap.height);
        const scale = Math.min(1, 1600 / edge);
        if (scale === 1 && file.size < 700 * 1024) {
          bitmap.close?.();
          return file;
        }
        const out = await toJpeg(bitmap, 0.86);
        bitmap.close?.();
        if (!out || out.size >= file.size) return file;
        return out;
      } catch {
        return file;
      }
    };

    let pendingUploads = 0;

    const onChange = async (input: HTMLInputElement) => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      for (const file of files) {
        const isImage = file.type.startsWith('image/');
        const localUrl = isImage ? URL.createObjectURL(file) : '';
        // 先立即显示本地预览，不等网络
        renderThumbs(input, localUrl || file.name);
        updateCount(input);
        const thumb = input.closest('label')?.querySelector('[data-ref-thumb]') as HTMLElement | null;
        const badge = document.createElement('span');
        badge.textContent = '上传中';
        badge.style.cssText = 'position:absolute;left:3px;bottom:3px;padding:1px 5px;border-radius:6px;background:rgba(17,17,17,.62);color:#fff;font-size:9px;line-height:14px;pointer-events:none';
        thumb?.appendChild(badge);
        pendingUploads += 1;
        try {
          const body = await compress(file);
          const res = await fetch(`/api/upload?purpose=reference&name=${encodeURIComponent(body.name || file.name)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body,
          });
          const data = (await res.json().catch(() => ({}))) as any;
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
          badge.remove();
          // 上传期间用户可能已经叉掉，别再写回全局
          if (!thumb || !thumb.isConnected) {
            if (localUrl) URL.revokeObjectURL(localUrl);
            continue;
          }
          thumb.dataset.refThumb = data.url;
          const img = thumb.querySelector('img');
          if (img) img.src = data.url;
          if (localUrl) URL.revokeObjectURL(localUrl);
          window.__referenceUrls!.push(data.url);
          /* 槽位键：图片槽位自带 data-ref-slot-kind（image_url / image_url_2 …），
             但视频、音频槽位没有这个属性 —— 结果上传成功的参考视频/音频永远进不了
             window.__referenceInputs，生成时被静默丢掉（模型其实支持 video_url / audio_url）。
             这里按 accept + 同类 input 的序号补出键名；模型只定义到第 3 个，多的不映射。 */
          let slot = input.closest('[data-ref-slot-kind]')?.getAttribute('data-ref-slot-kind');
          if (!slot) {
            const acc = input.accept || '';
            const kind = acc.includes('video') ? 'video_url' : acc.includes('audio') ? 'audio_url' : '';
            if (kind) {
              const peers = Array.from(
                document.querySelectorAll<HTMLInputElement>(`input[type="file"][accept*="${kind === 'video_url' ? 'video' : 'audio'}"]`),
              );
              const idx = peers.indexOf(input);
              if (idx >= 0 && idx < 3) slot = idx === 0 ? kind : `${kind}_${idx + 1}`;
            }
          }
          if (slot) window.__referenceInputs![slot] = data.url;
        } catch (err: any) {
          if (thumb?.isConnected) {
            thumb.remove();
            const icon = input.closest('label')?.querySelector('svg');
            if (icon) (icon as SVGElement).style.display = '';
            updateCount(input);
          }
          if (localUrl) URL.revokeObjectURL(localUrl);
          await notify(`参考文件上传失败：${err?.message || err}`);
        } finally {
          pendingUploads = Math.max(0, pendingUploads - 1);
        }
      }
      input.value = '';
    };

    const attach = () => {
      const inputs = Array.from(
        document.querySelectorAll<HTMLInputElement>('input[type="file"][accept*="image"], input[type="file"][accept*="video"], input[type="file"][accept*="audio"]'),
      );
      for (const input of inputs) {
        if (input.dataset.uploadWired === '1') continue;
        // 电商模块自己有上传/预览组件，这里不接管，避免覆盖整块设置区
        if (input.closest('.ec-page, .ec-left')) continue;
        // 提示词框上方的拖拽上传区自己管自己的 input，这里别接管。
        // 它不在 <label> 里，renderThumbs 会 fallback 到 parentElement，
        // 画出一个 position:absolute;inset:0 的缩略图把整页铺满。
        if (input.dataset.promptAttach === '1') continue;
        input.dataset.uploadWired = '1';
        // 放开图片格式限制：部分浏览器/相册导出的 avif、heic 用白名单会直接选不中
        if (input.accept.includes('image') && !input.accept.includes('image/*')) input.accept = 'image/*';
        const handler = () => void onChange(input);
        input.addEventListener('change', handler);
        // 有些浏览器里 file input 的 label 关联会失效（点了没反应），显式补一次 click
        const label = input.closest('label');
        let labelHandler: ((e: Event) => void) | null = null;
        if (label && label.dataset.uploadClickWired !== '1') {
          label.dataset.uploadClickWired = '1';
          labelHandler = (e: Event) => {
            if (e.target === input) return;
            if ((e.target as HTMLElement).closest('[data-ref-thumb]')) return;
            e.preventDefault();
            input.click();
          };
          label.addEventListener('click', labelHandler);
        }
        wired.push({ input, handler, label, labelHandler });
      }
    };

    attach();
    // 某些变体是点开才渲染输入框的，观察一下 DOM 变化
    const mo = new MutationObserver(() => attach());
    mo.observe(document.body, { childList: true, subtree: true });

    // 清空所有参考槽位：缩略图节点、被藏起来的 + 图标、计数、全局池子。
    // 切 tab 和提交成功都要用，抽出来共用。
    const clearAllSlots = () => {
      window.__referenceUrls = [];
      window.__referenceInputs = {};
      document.querySelectorAll('[data-ref-thumb]').forEach((n) => n.remove());
      document.querySelectorAll<SVGElement>('.generate-reference-tile svg, .generate-reference-slot svg').forEach((svg) => {
        svg.style.display = '';
      });
      document.querySelectorAll<HTMLElement>('.generate-reference-count').forEach((el) => {
        const max = (el.textContent || '').split('/')[1] || '4';
        el.textContent = `0/${max.trim()}`;
      });
      document.querySelectorAll<HTMLElement>('.generate-reference-grid').forEach((el) => el.removeAttribute('data-disabled'));
      // 让 PromptUploads 那边重新算一次互斥
      try { window.dispatchEvent(new CustomEvent('prompt-uploads:change', { detail: { count: 0, slots: [] } })); } catch { /* ignore */ }
    };

    // 切换生成模块时，清掉上一页残留的参考图，避免「界面空的、请求却带着旧图」
    const resetOnTab = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('.generate-media-tab, a[href^="/generate"]')) return;
      clearAllSlots();
    };

    /* 提交成功后也清一次。
       用户反馈：点生成后提示词空了，但左侧「参考图片」格子里的图还留着 ——
       看起来像没提交干净，下次生成还会误用同一张。
       这条以前完全没有，只有切 tab 才清。 */
    const onSubmitted = () => clearAllSlots();
    window.addEventListener('generate-submitted', onSubmitted);
    // 参考图还在上传时点击生成：拦一下，避免请求里没有参考图
    const guardSubmit = (event: Event) => {
      if (!pendingUploads) return;
      const target = event.target as HTMLElement | null;
      if (!target?.closest('.generate-submit-button, [data-generate-submit]')) return;
      event.preventDefault();
      event.stopPropagation();
      void notify('参考图上传中，请稍候…');
    };
    document.addEventListener('click', guardSubmit, true);

    document.addEventListener('click', resetOnTab, true);

    return () => {
      mo.disconnect();
      document.removeEventListener('click', guardSubmit, true);
      document.removeEventListener('click', resetOnTab, true);
      window.removeEventListener('generate-submitted', onSubmitted);
      for (const w of wired) {
        w.input.removeEventListener('change', w.handler);
        if (w.labelHandler) w.label?.removeEventListener('click', w.labelHandler);
        /* 关键：必须把标记一起清掉。
           切生成模块（图片↔视频↔音频）时 React 会复用这些 file input 节点，
           标记留着 → 下次挂载的 attach() 看到 uploadWired='1' 直接 continue 跳过绑定，
           元素上就再也没有 change 监听器：点加号、选完文件，什么都不会发生。
           表现就是「第一次能传，切一次模块以后再也传不上」。 */
        delete w.input.dataset.uploadWired;
        if (w.label) delete w.label.dataset.uploadClickWired;
      }
      wired.length = 0;
    };
  }, []);

  return null;
}
