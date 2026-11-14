/**
 * 打开登录弹层的小协议。
 *
 * 为什么用事件而不是全局状态：SiteHeader 是 client 组件，但它既出现在首页，
 * 也可能出现在没有弹层宿主的页面上。这里统一走：
 *   1. 宿主（AuthModal）挂载时把 `__wangpaiAuthModalMounted` 置 true；
 *   2. 入口调用 `openAuth(tab)`：有宿主就发事件就地弹层，没有宿主就退回 `/login` 页面。
 *
 * 这样"外面登录"不需要把整站改成弹层，深链与中间件跳转仍然有独立页面兜底。
 */
export type AuthTab = 'login' | 'register';

export const OPEN_AUTH_EVENT = 'wangpai:open-auth';

declare global {
  interface Window {
    __wangpaiAuthModalMounted?: boolean;
  }
}

export function openAuth(tab: AuthTab = 'login') {
  if (typeof window === 'undefined') return;
  if (window.__wangpaiAuthModalMounted) {
    window.dispatchEvent(new CustomEvent(OPEN_AUTH_EVENT, { detail: { tab } }));
    return;
  }
  window.location.href = tab === 'register' ? '/login?tab=register' : '/login';
}
