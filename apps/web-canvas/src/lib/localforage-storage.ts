import localforage from "localforage";
import type { StateStorage } from "zustand/middleware";

localforage.config({
    name: "infinite-canvas",
    storeName: "app_state",
});

/**
 * IndexedDB 的 open 请求在无痕模式 / 存储配额受限 / 某些浏览器策略下会**永久挂起**，
 * 既不 resolve 也不 reject。此时 zustand persist 的 onRehydrateStorage 永不回调，
 * store 的 hydrated 一直是 false —— 画布页的「新建」按钮保持 disabled，点不动。
 *
 * 这里加超时竞速：超过 REHYDRATE_TIMEOUT_MS 就放弃 IndexedDB，回落 localStorage。
 */
const REHYDRATE_TIMEOUT_MS = 2000;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
    ]);
}

export const localForageStorage: StateStorage = {
    getItem: async (name) => {
        if (typeof window === "undefined") return null;
        try {
            const value = await withTimeout(localforage.getItem<string>(name), REHYDRATE_TIMEOUT_MS, null);
            // IndexedDB 超时或空值 → 再试 localStorage（旧版本/降级场景）
            return value || window.localStorage.getItem(name);
        } catch {
            return window.localStorage.getItem(name);
        }
    },
    setItem: async (name, value) => {
        if (typeof window === "undefined") return;
        try {
            await withTimeout(localforage.setItem(name, value), REHYDRATE_TIMEOUT_MS, undefined);
        } catch {
            window.localStorage.setItem(name, value);
        }
    },
    removeItem: async (name) => {
        if (typeof window === "undefined") return;
        try {
            await withTimeout(localforage.removeItem(name), REHYDRATE_TIMEOUT_MS, undefined);
        } catch {
            window.localStorage.removeItem(name);
        }
    },
};
