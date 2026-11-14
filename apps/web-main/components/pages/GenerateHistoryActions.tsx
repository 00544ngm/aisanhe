'use client';

import * as React from 'react';
import { askText, notify } from '@/lib/dialog';

/**
 * 作品格子上的零散交互：复制任务 ID / 下载 / 再次生成 / 展开提示词 / 收藏筛选 / 回到顶部。
 *
 * tab 切换、选择与删除已经交给 GenerateCreations（真数据渲染），这里不再接管，
 * 否则两套逻辑会互相覆盖：旧的「我的模板」还会把用户踢到 /explore/prompts。
 */
export function GenerateHistoryActions() {
  React.useEffect(() => {
    const main = document.querySelector('main.app-shell-main');
    if (!main) return;
    const grid = () => main.querySelector<HTMLElement>('.generate-creations-tilegrid');
    const tiles = () => [...main.querySelectorAll<HTMLElement>('.generate-creation-tile')];
    const idOf = (tile: HTMLElement) => tile.querySelector('.generate-creation-taskid')?.textContent?.match(/c[a-z0-9]{10,}/i)?.[0] || '';
    const mediaOf = (tile: HTMLElement) => tile.querySelector<HTMLImageElement>('img')?.src || tile.querySelector<HTMLVideoElement>('video')?.src || '';
    let mode: 'all' | 'favorite' | 'expired' = 'all';
    let query = '';
    let favoriteIds = new Set<string>();
    let favoriteLoaded = false;

    const apply = () => {
      let visible = 0;
      for (const tile of tiles()) {
        const text = (tile.textContent || '').toLowerCase();
        const modeOk = mode === 'all' || (mode === 'favorite' && favoriteIds.has(idOf(tile))) || (mode === 'expired' && /已过期|expired/i.test(text));
        const queryOk = !query || text.includes(query);
        const show = modeOk && queryOk;
        tile.style.display = show ? '' : 'none';
        if (show) visible += 1;
      }
      let empty = main.querySelector<HTMLElement>('[data-generate-history-empty]');
      if (!visible && !empty) {
        empty = document.createElement('div');
        empty.dataset.generateHistoryEmpty = '1';
        empty.style.cssText = 'grid-column:1/-1;padding:36px;text-align:center;color:var(--text-muted,#999);font-size:13px';
        empty.textContent = mode === 'favorite' ? '没有收藏的作品' : mode === 'expired' ? '没有已到期作品' : '没有匹配的作品';
        grid()?.appendChild(empty);
      }
      if (empty) {
        empty.style.display = visible ? 'none' : '';
        empty.textContent = mode === 'favorite' ? '没有收藏的作品' : mode === 'expired' ? '没有已到期作品' : '没有匹配的作品';
      }
    };

    const ensureFavorites = async () => {
      if (favoriteLoaded) return;
      const res = await fetch('/api/user/history?limit=100');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      favoriteIds = new Set((data.generations || []).filter((g: { id: string; isFavorite?: boolean }) => g.isFavorite).map((g: { id: string }) => g.id));
      favoriteLoaded = true;
    };


    const copyTaskId = async (id: string) => {
      if (!id) return;
      const textarea = document.createElement('textarea');
      textarea.value = id;
      textarea.readOnly = true;
      textarea.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(textarea);
      textarea.select();
      let copied = false;
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      textarea.remove();
      if (copied) await notify('任务 ID 已复制');
      else await askText('手动复制任务 ID', id);
    };

    const onClick = async (event: Event) => {
      const el = event.target as HTMLElement;
      const tile = el.closest('.generate-creation-tile') as HTMLElement | null;

      if (el.closest('.generate-toolbar-fav')) {
        event.preventDefault();
        try {
          await ensureFavorites();
          mode = mode === 'favorite' ? 'all' : 'favorite';
          el.closest('.generate-toolbar-fav')?.setAttribute('aria-pressed', String(mode === 'favorite'));
          apply();
        } catch (error) {
          await notify(`收藏筛选失败：${error instanceof Error ? error.message : String(error)}`);
        }
        return;
      }

      if (el.closest('.generate-toolbar-backtotop')) {
        event.preventDefault();
        main.querySelector('.generate-main-scroll-area')?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }


      if (tile && el.closest('.generate-creation-download')) {
        event.preventDefault();
        const media = mediaOf(tile);
        if (media) {
          const a = document.createElement('a');
          a.href = media;
          a.download = `${idOf(tile) || 'generation'}${media.split('?')[0].match(/\.[a-z0-9]+$/i)?.[0] || ''}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        return;
      }

      if (tile && el.closest('.generate-creation-regen')) {
        event.preventDefault();
        const prompt = tile.querySelector('.generate-creation-prompt')?.textContent || '';
        const input = main.querySelector<HTMLElement>('[aria-label="提示词"][contenteditable="true"]');
        if (input) {
          input.textContent = prompt;
          input.classList.remove('rich-empty');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.focus();
          main.querySelector('.generate-control-section[data-block="prompt"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }

      if (tile && el.closest('.generate-creation-refthumb')) {
        event.preventDefault();
        const url = mediaOf(tile);
        if (url) window.open(url, '_blank', 'noopener');
        return;
      }

      // 其它位置（作品图片本体）不再新开裸文件标签页：GenerateCreations 会在站内弹预览层。

      if (tile && el.closest('.generate-creation-prompt')) {
        event.preventDefault();
        const prompt = tile.querySelector<HTMLElement>('.generate-creation-prompt');
        if (prompt) {
          const expanded = prompt.dataset.expanded === 'true';
          prompt.dataset.expanded = String(!expanded);
          prompt.style.maxHeight = expanded ? '' : 'none';
          prompt.style.overflow = expanded ? '' : 'visible';
          prompt.title = expanded ? '点击展开全文' : '点击收起全文';
        }
        return;
      }
    };

    const onCopy = (event: Event) => {
      const button = (event.target as HTMLElement).closest('.generate-creation-taskid button') as HTMLButtonElement | null;
      if (!button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void copyTaskId((button.textContent || '').trim());
    };
    window.addEventListener('click', onCopy, true);
    main.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('click', onCopy, true);
      main.removeEventListener('click', onClick, true);
      document.querySelector('[data-generate-selection-bar]')?.remove();
      document.querySelector('[data-generate-search]')?.remove();
    };
  }, []);
  return null;
}
