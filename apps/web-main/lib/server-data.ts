import { cookies } from 'next/headers';
import type { Session } from './auth';

/**
 * 前端的数据获取层。
 *
 * 原实现是"DOM 快照式复刻"：`resolveSession` 自己解析 cookie、从内存 store 或
 * `data/*.json` 读数据，完全不出网 —— 所以页面显示的一直是快照那一刻的静态内容。
 *
 * 现在改为**调复刻后端**（`API_BACKEND`，默认 http://127.0.0.1:3200），并把浏览器的
 * `wangpai_token` 原样转发，后端会把 session / 联系方式 / 未读数 / 通知都按线上的
 * 响应形状返回。返回结构保持不变，因此所有调用点无需感知数据源变化。
 *
 * 单独调试前端时（`API_PROXY=0`）后端不可达 → 各函数回退到安全的空态。
 */

const API = process.env.API_BACKEND || 'http://127.0.0.1:3200';

export const SESSION_COOKIE = 'wangpai_token';

async function currentCookieHeader(explicit?: string | null): Promise<string> {
  if (explicit) return explicit;
  try {
    const jar = await cookies();
    return jar.toString();
  } catch {
    return '';
  }
}

async function apiGet<T>(path: string, cookieHeader?: string | null): Promise<T | null> {
  try {
    const cookie = await currentCookieHeader(cookieHeader);
    const res = await fetch(API + path, {
      headers: cookie ? { cookie } : {},
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;   // 后端不可达：交给调用方用空态兜底
  }
}

/** 会话：后端 `/api/auth/session` 的形状与本函数返回值一致 */
export async function resolveSession(cookieHeader?: string | null): Promise<Session> {
  const data = await apiGet<Session>('/api/auth/session', cookieHeader);
  return data ?? ({ user: null, clientIp: '127.0.0.1' } as Session);
}

/** 联系方式（客服悬浮窗用） */
export async function contactSettings(): Promise<any> {
  return (await apiGet<any>('/api/contact-settings')) ?? { settings: null };
}

/** 客服未读数 */
export async function supportUnread(): Promise<{ unreadCount: number }> {
  return (await apiGet<{ unreadCount: number }>('/api/support/unread')) ?? { unreadCount: 0 };
}

/** 站内通知 */
export async function notifications(): Promise<{ notifications: any[]; unreadCount: number; readKeys: string[] }> {
  return (
    (await apiGet<{ notifications: any[]; unreadCount: number; readKeys: string[] }>('/api/notifications')) ?? {
      notifications: [],
      unreadCount: 0,
      readKeys: [],
    }
  );
}

/** 供页面直接取任意后端资源（转发 cookie） */
export async function backendGet<T = any>(path: string, cookieHeader?: string | null): Promise<T | null> {
  return apiGet<T>(path, cookieHeader);
}

/** 供 Server Action / Route Handler 转发写请求 */
export async function backendFetch(
  path: string,
  init: { method: string; body?: any; cookieHeader?: string | null } = { method: 'GET' },
): Promise<{ status: number; data: any }> {
  try {
    const cookie = await currentCookieHeader(init.cookieHeader);
    const res = await fetch(API + path, {
      method: init.method,
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: 'no-store',
    });
    const text = await res.text();
    let data: any = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, data };
  } catch (e: any) {
    return { status: 502, data: { error: String(e?.message || e) } };
  }
}
