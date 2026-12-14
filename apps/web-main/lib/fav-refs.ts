'use client';

/**
 * 常用底图 / 快捷参考素材库（本地持久化，方便高频 SKU 底图 1 秒复用，无需反复从硬盘翻图重传）。
 */

export type FavRefItem = {
  url: string;
  label: string;
  addedAt: number;
};

const KEY = 'wangpai.fav.refs.v1';
const MAX_ITEMS = 24;

export function loadFavRefs(): FavRefItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x.url === 'string' && x.url.trim())
      .slice(0, MAX_ITEMS)
      .map((x) => ({
        url: String(x.url),
        label: String(x.label || '').slice(0, 32),
        addedAt: Number(x.addedAt || Date.now()),
      }));
  } catch {
    return [];
  }
}

function saveFavRefs(list: FavRefItem[]): FavRefItem[] {
  const trimmed = list.slice(0, MAX_ITEMS);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new CustomEvent('wangpai:fav-refs-change'));
  } catch {
    /* ignore */
  }
  return trimmed;
}

export function addFavRef(url: string, label = ''): { added: boolean; list: FavRefItem[] } {
  const clean = String(url || '').trim();
  if (!clean) return { added: false, list: loadFavRefs() };
  const current = loadFavRefs();
  if (current.some((x) => x.url === clean)) {
    return { added: false, list: current };
  }
  const next = [{ url: clean, label: label.trim().slice(0, 32) || '常用底图', addedAt: Date.now() }, ...current];
  return { added: true, list: saveFavRefs(next) };
}

export function removeFavRef(url: string): FavRefItem[] {
  const current = loadFavRefs();
  return saveFavRefs(current.filter((x) => x.url !== url));
}
