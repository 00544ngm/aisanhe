'use client';

import * as React from 'react';

/**
 * 模型 id → 好读的名字。
 *
 * 数据库里 `generations.model` 存的是内部 id（`wp_6b4279201440`、`image-2`），
 * 界面直接把 id 印出来对用户毫无意义，也把内部编号暴露在外面。
 * 这里拉一次模型目录做映射，统一提供 `useModelLabel()`。
 */

let cache: Map<string, string> | null = null;
let inflight: Promise<Map<string, string>> | null = null;

/** 去掉名字尾巴上的内部 id，例如 "GPT Image 2 Pro (wp_6b4279201440)" → "GPT Image 2 Pro" */
export function cleanModelName(raw: string): string {
  return String(raw || '')
    .replace(/\s*[（(]\s*[a-z0-9][a-z0-9._-]{1,40}\s*[)）]\s*$/i, '')
    .trim();
}

/** 看起来像内部 id 的串：wp_xxxxxxxxxxxx / image-3 / video-8 … */
function looksLikeId(value: string): boolean {
  return /^wp_[0-9a-z]{6,}$/i.test(value) || /^(image|video|audio)-\d+$/i.test(value);
}

export async function loadModelLabels(): Promise<Map<string, string>> {
  if (cache) return cache;
  if (!inflight) {
    inflight = (async () => {
      try {
        const res = await fetch('/api/generate/models', { credentials: 'include' });
        const data = res.ok ? await res.json() : null;
        const map = new Map<string, string>();
        for (const m of (data?.models ?? []) as Array<Record<string, unknown>>) {
          const id = String(m.id ?? '');
          if (id) map.set(id, cleanModelName(String(m.name || id)));
        }
        cache = map;
        return map;
      } catch {
        cache = new Map();
        return cache;
      } finally {
        inflight = null;
      }
    })();
  }
  return inflight;
}

export function useModelLabel(): (id?: string | null) => string {
  const [map, setMap] = React.useState<Map<string, string> | null>(cache);

  React.useEffect(() => {
    if (map) return;
    let alive = true;
    void loadModelLabels().then((loaded) => {
      if (alive) setMap(loaded);
    });
    return () => {
      alive = false;
    };
  }, [map]);

  return React.useCallback(
    (id?: string | null) => {
      if (!id) return '';
      const hit = map?.get(id);
      if (hit) return hit;
      // 目录里查不到：形如内部 id 的一律显示中性文案，别把编号印给用户
      return looksLikeId(id) ? '未知模型' : cleanModelName(id);
    },
    [map],
  );
}
