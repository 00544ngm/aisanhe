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

function normalizeKey(url: string): string {
  return String(url || '').trim().split('#')[0];
}

export async function saveSourceRefs(genUrl: string, refs: string[], modeLabel?: string): Promise<void> {
  const key = normalizeKey(genUrl);
  const clean = Array.from(new Set((refs || []).map((r) => String(r || '').trim()).filter(Boolean))).slice(0, 6);
  const label = String(modeLabel || '').trim() || undefined;
  if (!key || (!clean.length && !label)) return;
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
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const row = req.result as RefRow | undefined;
        resolve({
          refs: Array.isArray(row?.refs) ? row.refs : [],
          modeLabel: row?.modeLabel,
        });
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
          if (r?.url && r?.modeLabel) out[r.url] = r.modeLabel;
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
