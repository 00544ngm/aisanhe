'use client';

import type { SuitePlanItem } from './suitePrompts';

export type PlanHistoryScope = 'imitate' | 'detail_set' | 'material_set';

export type SavedPlanRecord = {
  id: string;
  scope: PlanHistoryScope;
  title: string;
  createdAt: number;
  productImages: string[];
  plans: SuitePlanItem[];
  ratio?: string;
  size?: string;
  perPlanCount?: number;
};

const DB_NAME = 'wangpai_plan_history_v1';
const STORE_NAME = 'plans';
const MAX_PER_SCOPE = 20;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('scope', 'scope', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listPlanHistory(scope: PlanHistoryScope): Promise<SavedPlanRecord[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const idx = tx.objectStore(STORE_NAME).index('scope');
      const req = idx.getAll(scope);
      req.onsuccess = () => {
        const rows = (Array.isArray(req.result) ? req.result : []) as SavedPlanRecord[];
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function savePlanHistory(record: SavedPlanRecord): Promise<SavedPlanRecord[]> {
  const db = await openDb();
  if (!db) return [];
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  const all = await listPlanHistory(record.scope);
  if (all.length > MAX_PER_SCOPE) {
    const stale = all.slice(MAX_PER_SCOPE);
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const item of stale) store.delete(item.id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    return all.slice(0, MAX_PER_SCOPE);
  }
  return all;
}

export async function deletePlanHistory(id: string, scope: PlanHistoryScope): Promise<SavedPlanRecord[]> {
  const db = await openDb();
  if (!db) return [];
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  return listPlanHistory(scope);
}

export function formatPlanTime(ts: number): string {
  try {
    const d = new Date(ts);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}`;
  } catch {
    return '';
  }
}
