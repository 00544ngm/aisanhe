'use client';

const DB_NAME = 'wangpai_source_refs_v1';
const STORE_NAME = 'refs';
const MAX_ENTRIES = 200;

type RefRow = {
  url: string;
  refs: string[];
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

function normalizeKey(url: string): string {
  return String(url || '').trim().split('#')[0];
}

export async function saveSourceRefs(genUrl: string, refs: string[]): Promise<void> {
  const key = normalizeKey(genUrl);
  const clean = Array.from(new Set((refs || []).map((r) => String(r || '').trim()).filter(Boolean))).slice(0, 6);
  if (!key || !clean.length) return;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ url: key, refs: clean, updatedAt: Date.now() } satisfies RefRow);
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

export async function loadSourceRefs(genUrl: string): Promise<string[]> {
  const key = normalizeKey(genUrl);
  if (!key) return [];
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const row = req.result as RefRow | undefined;
        resolve(Array.isArray(row?.refs) ? row.refs : []);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}
