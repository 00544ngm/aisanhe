'use client';

import * as React from 'react';

/**
 * 统一的「刷新保留」持久化 Hook（支持 string[] 或任意可序列化图片项数组）
 */
export function useKeepRefs<T>(
  scopeKey: string,
  items: T[],
  setItems: (next: T[]) => void,
  maxItems = 8,
  shared?: { flagScope: string; keep?: boolean },
): { keep: boolean; toggle: () => void } {
  const flagKey = `wangpai.keepRefs.${shared?.flagScope || scopeKey}`;
  const dataKey = `wangpai.savedRefs.${scopeKey}`;
  const [localKeep, setLocalKeep] = React.useState(false);
  const keep = shared?.keep !== undefined ? shared.keep : localKeep;
  const hydratedRef = React.useRef(false);

  React.useEffect(() => {
    hydratedRef.current = false;
    try {
      const on = window.localStorage.getItem(flagKey) === '1';
      setLocalKeep(on);
      if (on) {
        const raw = window.sessionStorage.getItem(dataKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) {
            setItems(parsed.slice(0, maxItems) as T[]);
          }
        }
      }
    } catch { /* ignore */ }
    hydratedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, flagKey]);

  React.useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      if (keep) {
        window.sessionStorage.setItem(dataKey, JSON.stringify(items.slice(0, maxItems)));
      } else {
        window.sessionStorage.removeItem(dataKey);
      }
    } catch { /* ignore */ }
  }, [keep, items, dataKey, maxItems]);

  const toggle = React.useCallback(() => {
    setLocalKeep((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(flagKey, next ? '1' : '0');
        if (!next) window.sessionStorage.removeItem(dataKey);
      } catch { /* ignore */ }
      return next;
    });
  }, [flagKey, dataKey]);

  return { keep, toggle };
}

export function KeepRefsPill({ keep, onToggle }: { keep: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="wp-keep-refs-pill"
      data-on={keep ? '1' : '0'}
      onClick={onToggle}
      title="开启后，刷新页面或生成后保留已上传的图片"
    >
      <i aria-hidden="true" />
      <span>刷新保留</span>
    </button>
  );
}
