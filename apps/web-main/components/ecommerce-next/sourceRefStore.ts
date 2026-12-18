'use client';

const DB_NAME = 'wangpai_source_refs_v1';
const STORE_NAME = 'refs';
const MAX_ENTRIES = 200;

type RefRow = {
  url: string;
  refs: string[];
  modeLabel?: string;
  updatedAt: number;
};

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'url' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function normalizeSourceKey(url: string): string {
  return String(url || '')
    .trim()
    .replace(/^https?:\/\/[^/]+/i, '')
    .split('#')[0]
    .split('?')[0];
}

function normalizeKey(url: string): string {
  return normalizeSourceKey(url);
}

/** 同步到服务端留存 7 天（静默失败不阻塞主流程） */
function syncCompareMetaToServer(genUrl: string, refs: string[], modeLabel?: string): void {
  if (typeof window === 'undefined') return;
  try {
    void fetch('/api/ecomm/compare-meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        resultUrl: genUrl,
        refs: refs.slice(0, 6),
        modeLabel: modeLabel || undefined,
      }),
    }).catch(() => {});
  } catch { /* ignore */ }
}

export async function saveSourceRefs(genUrl: string, refs: string[], modeLabel?: string): Promise<void> {
  const key = normalizeKey(genUrl);
  const clean = Array.from(new Set((refs || []).map((r) => String(r || '').trim()).filter(Boolean))).slice(0, 6);
  const label = String(modeLabel || '').trim() || undefined;
  if (!key || (!clean.length && !label)) return;
  syncCompareMetaToServer(key, clean, label);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(key);
      getReq.onsuccess = () => {
        const existing = getReq.result as RefRow | undefined;
        store.put({
          url: key,
          refs: clean.length ? clean : existing?.refs || [],
          modeLabel: label || existing?.modeLabel,
          updatedAt: Date.now(),
        } satisfies RefRow);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  // 定期清理最旧记录，避免无限膨胀
  try {
    const all = await new Promise<RefRow[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as RefRow[]) : []);
      req.onerror = () => resolve([]);
    });
    if (all.length > MAX_ENTRIES) {
      all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const stale = all.slice(MAX_ENTRIES);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const row of stale) store.delete(row.url);
    }
  } catch { /* ignore */ }
}

export async function loadSourceMeta(genUrl: string): Promise<{ refs: string[]; modeLabel?: string }> {
  const key = normalizeKey(genUrl);
  if (!key) return { refs: [] };
  const db = await openDb();
  if (!db) return { refs: [] };
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const row = req.result as RefRow | undefined;
        if (row && (row.refs?.length || row.modeLabel)) {
          return resolve({
            refs: Array.isArray(row.refs) ? row.refs : [],
            modeLabel: row.modeLabel,
          });
        }
        // 兼容旧版带 ?sig= 签名存下来的 IndexedDB 记录，按去签名路径回溯匹配
        const allReq = store.getAll();
        allReq.onsuccess = () => {
          const all = Array.isArray(allReq.result) ? (allReq.result as RefRow[]) : [];
          const hit = all.find((r) => normalizeKey(r?.url) === key && (r?.refs?.length || r?.modeLabel));
          resolve({
            refs: Array.isArray(hit?.refs) ? hit!.refs : [],
            modeLabel: hit?.modeLabel,
          });
        };
        allReq.onerror = () => resolve({ refs: [] });
      };
      req.onerror = () => resolve({ refs: [] });
    } catch {
      resolve({ refs: [] });
    }
  });
}

export async function loadAllModeLabels(): Promise<Record<string, string>> {
  const db = await openDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const out: Record<string, string> = {};
        const rows = Array.isArray(req.result) ? (req.result as RefRow[]) : [];
        for (const r of rows) {
          const k = normalizeKey(r?.url);
          if (k && r?.modeLabel) out[k] = r.modeLabel;
        }
        resolve(out);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function loadSourceRefs(genUrl: string): Promise<string[]> {
  const meta = await loadSourceMeta(genUrl);
  return meta.refs;
}
