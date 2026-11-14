'use client';

import * as React from 'react';
import { LoginForm } from '@/components/pages/LoginForm';
import { OPEN_AUTH_EVENT, type AuthTab } from '@/lib/auth-modal';

/**
 * 营销页上的登录弹层宿主（挂在 `app/(marketing)/layout.tsx`）。
 *
 * 行为：
 *   - 头部「登录 / 注册」按钮不再跳页，就地弹出这张卡片；
 *   - 打开时锁滚动、Esc 或点遮罩关闭；
 *   - 直接访问 `/?auth=login`（或 `?auth=register`）也会自动弹出，方便分享与回跳。
 */
export function AuthModal() {
  const [tab, setTab] = React.useState<AuthTab | null>(null);

  React.useEffect(() => {
    window.__wangpaiAuthModalMounted = true;
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ tab?: AuthTab }>).detail;
      setTab(detail?.tab === 'register' ? 'register' : 'login');
    };
    window.addEventListener(OPEN_AUTH_EVENT, onOpen);

    const wanted = new URL(window.location.href).searchParams.get('auth');
    if (wanted === 'login' || wanted === 'register') setTab(wanted);

    return () => {
      window.removeEventListener(OPEN_AUTH_EVENT, onOpen);
      window.__wangpaiAuthModalMounted = false;
    };
  }, []);

  React.useEffect(() => {
    if (!tab) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTab(null);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [tab]);

  if (!tab) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tab === 'register' ? '注册账号' : '登录'}
      data-testid="marketing-auth-modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setTab(null);
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'rgba(8, 8, 10, 0.62)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
    >
      <LoginForm variant="modal" initialTab={tab} onClose={() => setTab(null)} />
    </div>
  );
}
