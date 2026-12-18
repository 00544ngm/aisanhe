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
      x.style.cssText = 'position:absolute!important;top:3px!important;right:3px!important;width:16px!important;height:16px!important;min-width:16px!important;min-height:0!important;max-height:16px!important;box-sizing:border-box!important;border-radius:50%!important;border:none!important;background:rgba(15,18,24,.76)!important;color:#fff!important;font-size:11px!important;line-height:16px!important;padding:0!important;margin:0!important;cursor:pointer!important;display:flex!important;align-items:center!important;justify-content:center!important';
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
        syncDynamicGrids();
      });
      wrap.appendChild(x);
      slot.appendChild(wrap);
    };

    const PLUS_SVG =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
    const TRASH_SVG =
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>';

    // 侧栏斜卡片悬停展开浮层（挂在 body 上 fixed 定位，绝不被侧栏 overflow 裁切）
    let activePopover: HTMLDivElement | null = null;
    let activePopoverGrid: HTMLElement | null = null;
    let closePopoverTimer: number | null = null;
    let hoverPreviewEl: HTMLDivElement | null = null;

    const hideHoverPreview = () => {
      if (hoverPreviewEl) {
        hoverPreviewEl.remove();
        hoverPreviewEl = null;
      }
    };

    const showHoverPreview = (src: string, anchor: HTMLElement) => {
      const rect = anchor.getBoundingClientRect();
      const size = 240;
      const left = Math.max(10, Math.min(rect.left, window.innerWidth - size - 12));
      const preferTop = rect.top - size - 12;
      const top = preferTop >= 10 ? preferTop : Math.min(window.innerHeight - size - 12, rect.bottom + 12);
      if (!hoverPreviewEl) {
        hoverPreviewEl = document.createElement('div');
        hoverPreviewEl.className = 'wp-tilt-hover-preview';
        document.body.appendChild(hoverPreviewEl);
      }
      hoverPreviewEl.style.left = `${Math.round(left)}px`;
      hoverPreviewEl.style.top = `${Math.round(top)}px`;
      hoverPreviewEl.innerHTML = '';
      const img = document.createElement('img');
      img.src = src;
      img.alt = '参考图预览';
      hoverPreviewEl.appendChild(img);
    };

    const cancelClosePopover = () => {
      if (closePopoverTimer !== null) {
        window.clearTimeout(closePopoverTimer);
        closePopoverTimer = null;
      }
    };

    const closePopover = () => {
      cancelClosePopover();
      hideHoverPreview();
      if (activePopover) {
        activePopover.remove();
        activePopover = null;
        activePopoverGrid = null;
      }
    };

    const scheduleClosePopover = () => {
      cancelClosePopover();
      closePopoverTimer = window.setTimeout(() => closePopover(), 130);
    };

    const triggerGridUpload = (grid: HTMLElement) => {
      const inputs = Array.from(grid.querySelectorAll<HTMLInputElement>('input[type="file"]'));
      const empty = inputs.find((inp) => !inp.closest('label')?.querySelector('[data-ref-thumb]'));
      (empty || inputs[0])?.click();
    };

    const clearGrid = (grid: HTMLElement) => {
      grid.querySelectorAll<HTMLElement>('[data-ref-thumb]').forEach((el) => {
        const url = el.dataset.refThumb || '';
        el.remove();
        if (url) {
          window.__referenceUrls = (window.__referenceUrls || []).filter((u) => u !== url);
          for (const k of Object.keys(window.__referenceInputs || {})) {
            if (window.__referenceInputs![k] === url) delete window.__referenceInputs![k];
          }
        }
      });
      grid.querySelectorAll<SVGElement>('.generate-reference-tile svg').forEach((svg) => {
        svg.style.display = '';
      });
      const anyInput = grid.querySelector<HTMLInputElement>('input[type="file"]');
      if (anyInput) updateCount(anyInput);
      closePopover();
      try {
        window.dispatchEvent(new CustomEvent('prompt-uploads:change', { detail: { count: 0, slots: [] } }));
      } catch { /* ignore */ }
      syncDynamicGrids();
    };

    const collectGridThumbs = (grid: HTMLElement) => {
      const thumbs = Array.from(grid.querySelectorAll<HTMLElement>('[data-ref-thumb]'));
      return thumbs.map((el) => {
        const img = el.querySelector<HTMLImageElement>('img');
        const url = img?.src || el.dataset.refThumb || '';
        const input = el.closest('label')?.querySelector<HTMLInputElement>('input[type="file"]') || null;
        return { el, url, input };
      }).filter((t) => Boolean(t.url));
    };

    const openPopoverForGrid = (grid: HTMLElement, dock: HTMLElement) => {
      cancelClosePopover();
      const entries = collectGridThumbs(grid);
      if (!entries.length) {
        closePopover();
        return;
      }
      const r = dock.getBoundingClientRect();
      const dockWidth = Math.max(200, Math.round(r.width));
      const allInputs = Array.from(grid.querySelectorAll<HTMLInputElement>('input[type="file"]'));
      const canAdd = entries.length < allInputs.length;
      const thumbsW = entries.length * 48 + Math.max(0, entries.length - 1) * 8 + 4;
      const actionsNormalW = canAdd ? 119 : 63;
      const isCompact = 16 + thumbsW + actionsNormalW > dockWidth;

      if (!activePopover) {
        activePopover = document.createElement('div');
        activePopover.className = 'wp-tilt-popover';
        activePopover.addEventListener('mouseenter', cancelClosePopover);
        activePopover.addEventListener('mouseleave', scheduleClosePopover);
        document.body.appendChild(activePopover);
      }
      activePopoverGrid = grid;
      activePopover.dataset.compact = isCompact ? '1' : '0';
      activePopover.style.left = `${Math.max(8, Math.round(r.left))}px`;
      activePopover.style.top = `${Math.round(r.top + r.height / 2)}px`;
      activePopover.style.maxWidth = `${dockWidth}px`;
      activePopover.style.width = isCompact ? `${dockWidth}px` : '';
      while (activePopover.firstChild) activePopover.removeChild(activePopover.firstChild);

      const leftNav = document.createElement('button');
      leftNav.type = 'button';
      leftNav.className = 'wp-tilt-pop-nav';
      leftNav.title = '向左滑动';
      leftNav.setAttribute('aria-label', '向左滑动');
      leftNav.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>';
      leftNav.style.display = 'none';

      const rightNav = document.createElement('button');
      rightNav.type = 'button';
      rightNav.className = 'wp-tilt-pop-nav';
      rightNav.title = '向右滑动';
      rightNav.setAttribute('aria-label', '向右滑动');
      rightNav.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>';
      rightNav.style.display = 'none';

      const track = document.createElement('div');
      track.className = 'wp-tilt-pop-track';

      const syncNav = () => {
        leftNav.style.display = track.scrollLeft > 2 ? '' : 'none';
        rightNav.style.display = track.scrollLeft + track.clientWidth < track.scrollWidth - 2 ? '' : 'none';
      };

      leftNav.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        track.scrollBy({ left: -140, behavior: 'smooth' });
      });
      rightNav.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        track.scrollBy({ left: 140, behavior: 'smooth' });
      });
      track.addEventListener('scroll', syncNav);
      track.addEventListener('wheel', (e) => {
        if (track.scrollWidth <= track.clientWidth) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          track.scrollLeft += e.deltaY;
          syncNav();
        }
      }, { passive: false });

      for (const entry of entries) {
        const item = document.createElement('div');
        item.className = 'wp-tilt-pop-thumb';
        const img = document.createElement('img');
        img.src = entry.url;
        img.alt = '参考图';
        img.style.cursor = 'zoom-in';
        img.addEventListener('mouseenter', () => showHoverPreview(entry.url, img));
        img.addEventListener('mouseleave', hideHoverPreview);
        item.appendChild(img);

        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'wp-tilt-pop-x';
        x.textContent = '×';
        x.title = '移除';
        x.setAttribute('aria-label', '移除参考图');
        x.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const rawUrl = entry.el.dataset.refThumb || entry.url;
          const slotEl = entry.el.parentElement;
          entry.el.remove();
          const icon = slotEl?.querySelector('svg');
          if (icon) (icon as SVGElement).style.display = '';
          window.__referenceUrls = (window.__referenceUrls || []).filter((u) => u !== rawUrl);
          for (const k of Object.keys(window.__referenceInputs || {})) {
            if (window.__referenceInputs![k] === rawUrl) delete window.__referenceInputs![k];
          }
          if (entry.input) updateCount(entry.input);
          syncDynamicGrids();
          if (collectGridThumbs(grid).length > 0) openPopoverForGrid(grid, dock);
          else closePopover();
        });
        item.appendChild(x);
        track.appendChild(item);
      }

      const actions = document.createElement('div');
      actions.className = 'wp-tilt-pop-actions';

      if (canAdd) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'wp-tilt-pop-btn';
        addBtn.title = '继续添加参考图';
        addBtn.setAttribute('aria-label', '继续添加参考图');
        addBtn.innerHTML = PLUS_SVG;
        addBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          triggerGridUpload(grid);
        });
        actions.appendChild(addBtn);
      }

      const clrBtn = document.createElement('button');
      clrBtn.type = 'button';
      clrBtn.className = 'wp-tilt-pop-btn wp-tilt-pop-btn--clear';
      clrBtn.title = '清空全部参考图';
      clrBtn.setAttribute('aria-label', '清空全部参考图');
      clrBtn.innerHTML = TRASH_SVG;
      clrBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        clearGrid(grid);
      });
      actions.appendChild(clrBtn);

      activePopover.appendChild(leftNav);
      activePopover.appendChild(track);
      activePopover.appendChild(rightNav);
      activePopover.appendChild(actions);
      window.requestAnimationFrame(syncNav);
    };

    const KEEP_REFS_KEY = 'wangpai.keepRefs.generate';
    const SAVED_REFS_KEY = 'wangpai.savedRefs.generate';
    const isKeepRefsOn = () => {
      try { return window.localStorage.getItem(KEEP_REFS_KEY) === '1'; } catch { return false; }
    };
    const persistCurrentRefs = () => {
      try {
        if (!isKeepRefsOn()) {
          window.localStorage.removeItem(SAVED_REFS_KEY);
          return;
        }
        const urls = Object.values(window.__referenceInputs || {}).filter((u) => typeof u === 'string' && /^https?:|^\/|^data:/.test(u));
        window.localStorage.setItem(SAVED_REFS_KEY, JSON.stringify(urls.slice(0, 8)));
      } catch { /* ignore */ }
    };

    let syncingGrid = false;
    let restoredOnce = false;
    const syncDynamicGrids = () => {
      if (syncingGrid) return;
      syncingGrid = true;
      try {
        const grids = Array.from(document.querySelectorAll<HTMLElement>('.generate-reference-grid'));
        for (const grid of grids) {
          if (grid.closest('.ec-page, .ec-left')) continue;
          if (grid.getAttribute('data-tilt-ref') !== '1') grid.setAttribute('data-tilt-ref', '1');

          const section = grid.closest('section');
          const navs = section?.querySelector<HTMLElement>('.generate-reference-navs');
          if (navs && navs.style.display !== 'none') navs.style.display = 'none';

          // 在「参考图片」标题旁注入「刷新保留」小开关
          const metaRow = section?.querySelector<HTMLElement>('.generate-reference-meta');
          if (metaRow && !metaRow.querySelector('.wp-keep-refs-pill')) {
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'wp-keep-refs-pill';
            pill.dataset.on = isKeepRefsOn() ? '1' : '0';
            pill.title = '开启后，生成或刷新页面时保留已上传的参考图';
            pill.innerHTML = '<i aria-hidden="true"></i><span>刷新保留</span>';
            pill.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              const next = !isKeepRefsOn();
              try { window.localStorage.setItem(KEEP_REFS_KEY, next ? '1' : '0'); } catch { /* ignore */ }
              document.querySelectorAll<HTMLElement>('.wp-keep-refs-pill').forEach((el) => {
                if (!el.closest('.ec-page, .ec-left')) el.dataset.on = next ? '1' : '0';
              });
              persistCurrentRefs();
            });
            metaRow.prepend(pill);
          }

          // 首次挂载时若开启了「刷新保留」，自动恢复上次保留的参考图
          if (!restoredOnce && isKeepRefsOn() && !grid.querySelector('[data-ref-thumb]')) {
            restoredOnce = true;
            try {
              const raw = window.localStorage.getItem(SAVED_REFS_KEY);
              const saved = raw ? JSON.parse(raw) : [];
              if (Array.isArray(saved) && saved.length) {
                const inputs = Array.from(grid.querySelectorAll<HTMLInputElement>('input[type="file"]'));
                saved.slice(0, inputs.length).forEach((url: unknown, idx: number) => {
                  if (typeof url !== 'string' || !url) return;
                  const inp = inputs[idx];
                  if (!inp) return;
                  renderThumbs(inp, url);
                  const slot = inp.closest('[data-ref-slot-kind]')?.getAttribute('data-ref-slot-kind')
                    || (idx === 0 ? 'image_url' : `image_url_${idx + 1}`);
                  window.__referenceInputs![slot] = url;
                  window.__referenceUrls!.push(url);
                  updateCount(inp);
                });
              }
            } catch { /* ignore */ }
          }

          let dock = grid.querySelector<HTMLElement>(':scope > .wp-tilt-dock');
          if (!dock) {
            dock = document.createElement('div');
            dock.className = 'wp-tilt-dock';
            dock.addEventListener('click', (e) => {
              if (dock!.dataset.inline === '1') return;
              e.preventDefault();
              triggerGridUpload(grid);
            });
            dock.addEventListener('mouseenter', () => {
              if (dock!.dataset.inline === '1') return;
              openPopoverForGrid(grid, dock!);
            });
            dock.addEventListener('mouseleave', () => {
              if (dock!.dataset.inline === '1') return;
              scheduleClosePopover();
            });
            dock.addEventListener('dragover', (e) => {
              if (!e.dataTransfer?.types?.includes('Files')) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              dock!.setAttribute('data-drop', '1');
            });
            dock.addEventListener('dragleave', () => dock!.removeAttribute('data-drop'));
            dock.addEventListener('drop', (e) => {
              e.preventDefault();
              dock!.removeAttribute('data-drop');
              const dropped = Array.from(e.dataTransfer?.files || []);
              if (!dropped.length) return;
              const allInputs = Array.from(grid.querySelectorAll<HTMLInputElement>('input[type="file"]'));
              const emptyInputs = allInputs.filter((inp) => !inp.closest('label')?.querySelector('[data-ref-thumb]'));
              const targets = emptyInputs.length ? emptyInputs : allInputs;
              void Promise.all(dropped.slice(0, targets.length).map((f, idx) => uploadToInput(targets[idx], f)));
            });
            grid.appendChild(dock);
          }

          const entries = collectGridThumbs(grid);
          const sig = entries.map((e) => e.url).join('|');
          if (dock.dataset.sig !== sig) {
            dock.dataset.sig = sig;
            dock.dataset.hasItems = entries.length > 0 ? '1' : '0';
            while (dock.firstChild) dock.removeChild(dock.firstChild);

            const dockW = Math.max(200, Math.round(dock.clientWidth || dock.getBoundingClientRect().width || 260));
            const allInputs = Array.from(grid.querySelectorAll<HTMLInputElement>('input[type="file"]'));
            const maxSlots = allInputs.length;
            const canAdd = entries.length < maxSlots;
            const thumbsW = entries.length * 46 + Math.max(0, entries.length - 1) * 6 + 4;
            const actionsNormalW = canAdd ? 106 : 54;
            const isFull = entries.length > 0 && ((maxSlots >= 3 && entries.length >= maxSlots) || 14 + thumbsW + actionsNormalW > dockW);

            if (!isFull) {
              dock.dataset.inline = '0';
              dock.dataset.compact = '0';
              const card = document.createElement('button');
              card.type = 'button';
              card.className = 'wp-tilt-card';
              card.title = entries.length > 0 ? '悬停查看 / 管理参考图，点击添加' : '上传参考图片（支持多选或拖拽）';
              card.setAttribute('aria-label', '上传参考图片');
              card.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                triggerGridUpload(grid);
              });

              if (entries.length > 0) {
                const latest = entries[entries.length - 1];
                const media = document.createElement('span');
                media.className = 'wp-tilt-card__media';
                const img = document.createElement('img');
                img.src = latest.url;
                img.alt = '参考图';
                media.appendChild(img);
                card.appendChild(media);

                const plusBadge = document.createElement('span');
                plusBadge.className = 'wp-tilt-card__plus';
                plusBadge.setAttribute('aria-hidden', 'true');
                plusBadge.textContent = '+';
                card.appendChild(plusBadge);

                if (entries.length > 1) {
                  const cnt = document.createElement('span');
                  cnt.className = 'wp-tilt-card__count';
                  cnt.setAttribute('aria-hidden', 'true');
                  cnt.textContent = String(entries.length);
                  card.appendChild(cnt);
                }
              } else {
                card.innerHTML = PLUS_SVG;
              }
              dock.appendChild(card);

              if (activePopoverGrid === grid) {
                if (entries.length > 0) openPopoverForGrid(grid, dock);
                else closePopover();
              }
            } else {
              dock.dataset.inline = '1';
              dock.dataset.compact = '1';
              if (activePopoverGrid === grid) closePopover();

              const leftNav = document.createElement('button');
              leftNav.type = 'button';
              leftNav.className = 'wp-tilt-pop-nav';
              leftNav.title = '向左滑动';
              leftNav.setAttribute('aria-label', '向左滑动');
              leftNav.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>';
              leftNav.style.display = 'none';

              const rightNav = document.createElement('button');
              rightNav.type = 'button';
              rightNav.className = 'wp-tilt-pop-nav';
              rightNav.title = '向右滑动';
              rightNav.setAttribute('aria-label', '向右滑动');
              rightNav.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>';
              rightNav.style.display = 'none';

              const track = document.createElement('div');
              track.className = 'wp-tilt-pop-track';

              const syncNav = () => {
                leftNav.style.display = track.scrollLeft > 2 ? '' : 'none';
                rightNav.style.display = track.scrollLeft + track.clientWidth < track.scrollWidth - 2 ? '' : 'none';
              };

              leftNav.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                track.scrollBy({ left: -140, behavior: 'smooth' });
              });
              rightNav.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                track.scrollBy({ left: 140, behavior: 'smooth' });
              });
              track.addEventListener('scroll', syncNav);
              track.addEventListener('wheel', (e) => {
                if (track.scrollWidth <= track.clientWidth) return;
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                  e.preventDefault();
                  track.scrollLeft += e.deltaY;
                  syncNav();
                }
              }, { passive: false });

              for (const entry of entries) {
                const item = document.createElement('div');
                item.className = 'wp-tilt-pop-thumb';
                const img = document.createElement('img');
                img.src = entry.url;
                img.alt = '参考图';
                img.style.cursor = 'zoom-in';
                img.addEventListener('mouseenter', () => showHoverPreview(entry.url, img));
                img.addEventListener('mouseleave', hideHoverPreview);
                item.appendChild(img);

                const x = document.createElement('button');
                x.type = 'button';
                x.className = 'wp-tilt-pop-x';
                x.textContent = '×';
                x.title = '移除';
                x.setAttribute('aria-label', '移除参考图');
                x.addEventListener('click', (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  hideHoverPreview();
                  const rawUrl = entry.el.dataset.refThumb || entry.url;
                  const slotEl = entry.el.parentElement;
                  entry.el.remove();
                  const icon = slotEl?.querySelector('svg');
                  if (icon) (icon as SVGElement).style.display = '';
                  window.__referenceUrls = (window.__referenceUrls || []).filter((u) => u !== rawUrl);
                  for (const k of Object.keys(window.__referenceInputs || {})) {
                    if (window.__referenceInputs![k] === rawUrl) delete window.__referenceInputs![k];
                  }
                  if (entry.input) updateCount(entry.input);
                  syncDynamicGrids();
                });
                item.appendChild(x);
                track.appendChild(item);
              }

              const actions = document.createElement('div');
              actions.className = 'wp-tilt-pop-actions';

              if (canAdd) {
                const addBtn = document.createElement('button');
                addBtn.type = 'button';
                addBtn.className = 'wp-tilt-pop-btn';
                addBtn.title = '继续添加参考图';
                addBtn.setAttribute('aria-label', '继续添加参考图');
                addBtn.innerHTML = PLUS_SVG;
                addBtn.addEventListener('click', (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  triggerGridUpload(grid);
                });
                actions.appendChild(addBtn);
              }

              const clrBtn = document.createElement('button');
              clrBtn.type = 'button';
              clrBtn.className = 'wp-tilt-pop-btn wp-tilt-pop-btn--clear';
              clrBtn.title = '清空全部参考图';
              clrBtn.setAttribute('aria-label', '清空全部参考图');
              clrBtn.innerHTML = TRASH_SVG;
              clrBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                hideHoverPreview();
                clearGrid(grid);
              });
              actions.appendChild(clrBtn);

              dock.appendChild(leftNav);
              dock.appendChild(track);
              dock.appendChild(rightNav);
              dock.appendChild(actions);
              window.requestAnimationFrame(syncNav);
            }
          }
        }
      } finally {
        syncingGrid = false;
      }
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
        const scale = Math.min(1, 1280 / edge);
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
          const out = await toJpeg(bitmap, 0.9);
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
        const scale = Math.min(1, 1280 / edge);
        if (scale === 1 && file.size < 260 * 1024) {
          bitmap.close?.();
          return file;
        }
        const out = await toJpeg(bitmap, 0.85);
        bitmap.close?.();
        if (!out || out.size >= file.size) return file;
        return out;
      } catch {
        return file;
      }
    };

    let pendingUploads = 0;

    const uploadToInput = async (targetInput: HTMLInputElement, file: File) => {
      const isImage = file.type.startsWith('image/');
      const localUrl = isImage ? URL.createObjectURL(file) : '';
      // 先立即显示本地预览，不等网络
      renderThumbs(targetInput, localUrl || file.name);
      updateCount(targetInput);
      syncDynamicGrids();
      const thumb = targetInput.closest('label')?.querySelector('[data-ref-thumb]') as HTMLElement | null;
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
          return;
        }
        thumb.dataset.refThumb = data.url;
        const img = thumb.querySelector('img');
        if (img) img.src = data.url;
        if (localUrl) URL.revokeObjectURL(localUrl);
        window.__referenceUrls!.push(data.url);
        let slot = targetInput.closest('[data-ref-slot-kind]')?.getAttribute('data-ref-slot-kind');
        if (!slot) {
          const acc = targetInput.accept || '';
          const kind = acc.includes('video') ? 'video_url' : acc.includes('audio') ? 'audio_url' : '';
          if (kind) {
            const peers = Array.from(
              document.querySelectorAll<HTMLInputElement>(`input[type="file"][accept*="${kind === 'video_url' ? 'video' : 'audio'}"]`),
            );
            const idx = peers.indexOf(targetInput);
            if (idx >= 0 && idx < 3) slot = idx === 0 ? kind : `${kind}_${idx + 1}`;
          }
        }
        if (slot) window.__referenceInputs![slot] = data.url;
        persistCurrentRefs();
      } catch (err: any) {
        if (thumb?.isConnected) {
          thumb.remove();
          const icon = targetInput.closest('label')?.querySelector('svg');
          if (icon) (icon as SVGElement).style.display = '';
          updateCount(targetInput);
          syncDynamicGrids();
        }
        if (localUrl) URL.revokeObjectURL(localUrl);
        await notify(`参考文件上传失败：${err?.message || err}`);
      } finally {
        pendingUploads = Math.max(0, pendingUploads - 1);
      }
    };

    const onChange = async (input: HTMLInputElement) => {
      const files = Array.from(input.files || []);
      input.value = '';
      if (!files.length) return;
      const grid = input.closest('.generate-reference-grid');
      if (grid && files.length > 1) {
        // 多选时把文件依次分配给当前 grid 中空闲的槽位，不再互相覆盖
        const allInputs = Array.from(grid.querySelectorAll<HTMLInputElement>('input[type="file"]'));
        const emptyInputs = allInputs.filter((inp) => !inp.closest('label')?.querySelector('[data-ref-thumb]'));
        const targets = [
          input,
          ...emptyInputs.filter((inp) => inp !== input),
        ];
        await Promise.all(
          files.slice(0, targets.length).map((f, idx) => uploadToInput(targets[idx], f)),
        );
        return;
      }
      await uploadToInput(input, files[0]);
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
      syncDynamicGrids();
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
      syncDynamicGrids();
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
    const onSubmitted = () => {
      if (isKeepRefsOn()) {
        persistCurrentRefs();
        return;
      }
      clearAllSlots();
    };
    const onResetEvent = () => syncDynamicGrids();
    window.addEventListener('generate-submitted', onSubmitted);
    window.addEventListener('reference-uploads:reset', onResetEvent);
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

    const onAnyScroll = (e: Event) => {
      if (!activePopover && !hoverPreviewEl) return;
      const target = e.target as HTMLElement | null;
      if (target && activePopover && activePopover.contains(target)) return;
      closePopover();
    };
    const onResizeClose = () => {
      if (activePopover || hoverPreviewEl) closePopover();
    };
    window.addEventListener('scroll', onAnyScroll, true);
    window.addEventListener('resize', onResizeClose);
    document.addEventListener('click', resetOnTab, true);

    return () => {
      closePopover();
      mo.disconnect();
      window.removeEventListener('scroll', onAnyScroll, true);
      window.removeEventListener('resize', onResizeClose);
      document.removeEventListener('click', guardSubmit, true);
      document.removeEventListener('click', resetOnTab, true);
      window.removeEventListener('generate-submitted', onSubmitted);
      window.removeEventListener('reference-uploads:reset', onResetEvent);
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
