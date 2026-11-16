/**
 * 打开登录界面的统一入口。
 *
 * 历史：这里原来是「有弹窗宿主就就地弹层，没有就退回 /login 页面」——
 * 于是首页因为挂了 AuthModal 宿主，点头部的「登录 / 注册」永远是弹窗，
 * 改 /login 页面的样式根本看不出来。
 *
 * 现在统一成**只有一个登录界面：/login 页面**（左表单 + 右视频）。
 * 不再有任何就地弹层，入口只负责跳转。
 */
export type AuthTab = 'login' | 'register';

/** @deprecated 仅保留给可能的旧引用，不再有监听方 */
export const OPEN_AUTH_EVENT = 'wangpai:open-auth';

declare global {
  interface Window {
    /** @deprecated 弹窗已是历史实现 */
    __wangpaiAuthModalMounted?: boolean;
  }
}

export function openAuth(tab: AuthTab = 'login') {
  if (typeof window === 'undefined') return;
  window.location.href = tab === 'register' ? '/login?tab=register' : '/login';
}
