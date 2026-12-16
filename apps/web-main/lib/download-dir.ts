'use client';

/**
 * 浏览器默认保存文件夹管理（基于 File System Access API + IndexedDB 持久化句柄）。
 * Chrome / Edge 选一次文件夹后，后续单张/批量下载直接静默写入该文件夹；
 * Safari / Firefox 等不支持的浏览器自动降级回普通下载。
 */

type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
};

const DB_NAME = 'sanhe_fs_prefs';
const STORE_NAME = 'handles';
const HANDLE_KEY = 'default_download_dir';

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key: string): Promise<DirHandle | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as DirHandle) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbSet(key: string, val: DirHandle): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

function notifyDirChange(name: string) {
  try {
    window.dispatchEvent(new CustomEvent('wangpai:download-dir-change', { detail: { name } }));
  } catch { /* ignore */ }
}

export async function getSavedDownloadDirName(): Promise<string> {
  if (!supportsDirectoryPicker()) return '';
  const handle = await idbGet(HANDLE_KEY);
  return handle?.name || '';
}

export async function pickDefaultDownloadDir(): Promise<string | null> {
  if (!supportsDirectoryPicker()) return null;
  try {
    const picker = (window as unknown as {
      showDirectoryPicker: (opts?: { id?: string; mode?: 'read' | 'readwrite' }) => Promise<DirHandle>;
    }).showDirectoryPicker;
    const handle = await picker({ id: 'sanhe-downloads', mode: 'readwrite' });
    await idbSet(HANDLE_KEY, handle);
    notifyDirChange(handle.name || '已选文件夹');
    return handle.name || '已选文件夹';
  } catch {
    // 用户点了取消
    return null;
  }
}

export async function clearDefaultDownloadDir(): Promise<void> {
  await idbDelete(HANDLE_KEY);
  notifyDirChange('');
}

async function resolveUniqueName(dir: DirHandle, rawFileName: string): Promise<string> {
  const dot = rawFileName.lastIndexOf('.');
  const base = dot > 0 ? rawFileName.slice(0, dot) : rawFileName;
  const ext = dot > 0 ? rawFileName.slice(dot) : '';

  let candidate = rawFileName;
  for (let i = 2; i <= 999; i++) {
    try {
      await dir.getFileHandle(candidate, { create: false });
      // 文件已存在 → 自动编号防覆盖
      candidate = `${base}_${i}${ext}`;
    } catch {
      return candidate;
    }
  }
  return `${base}_${Date.now()}${ext}`;
}

export async function writeBlobToSavedDir(
  blob: Blob,
  fileName: string,
): Promise<{ written: true; dirName: string; fileName: string } | { written: false }> {
  if (!supportsDirectoryPicker()) return { written: false };
  const handle = await idbGet(HANDLE_KEY);
  if (!handle) return { written: false };

  try {
    let perm: string = 'granted';
    if (typeof handle.queryPermission === 'function') {
      perm = await handle.queryPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted' && typeof handle.requestPermission === 'function') {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted') return { written: false };

    const finalName = await resolveUniqueName(handle, fileName);
    const fileHandle = await handle.getFileHandle(finalName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return { written: true, dirName: handle.name || '默认文件夹', fileName: finalName };
  } catch {
    return { written: false };
  }
}
