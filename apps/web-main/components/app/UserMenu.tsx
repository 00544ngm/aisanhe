'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';

/**
 * 右上角头像的下拉菜单（**等价实现**）。
 *
 * 线上有：点右上角头像会弹出一个菜单（个人信息 / 资产 / 项目 / 邀请 / API / 退出…）。
 * 复刻版的头像按钮有 `aria-haspopup="menu"` 和 `aria-expanded`，但 **expanded 写死 false、
 * 点了没有任何反应**。
 *
 * 这里用 DOM 注入的方式挂一个菜单：
 *   - 点头像 → 在按钮下方弹出
 *   - 点空白处 / Esc → 关闭
 *   - 菜单项走站内路由；「退出登录」调 POST /api/auth/logout
 *   - `isAdmin` 时多出「平台管理台」一项
 */
type Item = { label: string; href?: string; action?: 'logout'; adminOnly?: boolean; danger?: boolean };

const ITEMS: Item[] = [
  { label: '个人信息', href: '/settings' },
  { label: '我的资产', href: '/assets' },
  { label: '我的项目', href: '/history' },
  { label: '邀请奖励', href: '/referral' },
  { label: 'API 接入', href: '/api-access' },
  { label: '平台管理台', href: '/admin', adminOnly: true },
  { label: '退出登录', action: 'logout', danger: true },
];

export function UserMenu() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [userName, setUserName] = React.useState('');
  const [userEmail, setUserEmail] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  // 拉一次会话，判断是否管理员（决定是否显示管理台入口）
  React.useEffect(() => {
    let alive = true;
    fetch('/api/auth/session')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d?.user) return;
        setIsAdmin(!!d.user.isAdmin);
        setUserName(d.user.name || '');
        setUserEmail(d.user.email || '');
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  React.useEffect(() => {
    const onClick = (e: Event) => {
      const t = e.target as HTMLElement;
      // 只认顶栏那个头像按钮（带 data-user-menu-trigger）。
      // 早前按「任意含 img 的 button」兜底，会把设置页的「更换头像」也当成菜单触发器，
      // 导致点头像弹出用户菜单、选不了新头像。
      const trigger = t.closest('button[data-user-menu-trigger]') as HTMLElement | null;
      if (trigger) {
        e.preventDefault();
        e.stopPropagation();
        setAnchor(trigger);
        setOpen((v) => !v);
        trigger.setAttribute('aria-expanded', String(!open));
        return;
      }
      // 点菜单外关闭
      if (open && !t.closest('[data-user-menu]')) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const logout = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      /* 即使失败也回首页 */
    } finally {
      setBusy(false);
      /* 退出后回首页，不是登录页。
         登录/注册是首页上的弹窗（点按钮才出现），退出时把用户丢到登录页
         等于在他还没决定要重新登录的时候就先逼他看表单。 */
      window.location.href = '/';
    }
  };

  /* 定位：以「触发按钮」为锚点，而不是以视口右边缘为锚点。
   *
   * 原来是 `right: window.innerWidth - rect.right` —— 看起来是把菜单右边缘对齐到按钮右边缘，
   * 但这个差值一旦因为布局（居中容器、侧栏宽度、滚动条）而偏大，菜单就被推到左边一大截；
   * 反过来按钮贴近屏幕边缘时又会被 Math.max(8, …) 钳到贴边，和按钮之间出现明显空档。
   * 实测截图上菜单整体偏左、和头像按钮脱节。
   *
   * 现在改成算 left：
   *   1) 让菜单右边缘与按钮右边缘重合（标准下拉行为）；
   *   2) 左右各留 8px 视口安全边；
   *   3) 竖直方向：默认贴按钮下方 8px，靠底时向上翻，避免被裁掉。
   */
  const MENU_W = 224;
  const GAP = 8;
  const [pos, setPos] = React.useState<{ left: number; top: number } | null>(null);

  React.useLayoutEffect(() => {
    if (!open || !anchor) { setPos(null); return; }
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const el = document.querySelector<HTMLElement>('[data-user-menu]');
      const h = el?.offsetHeight || 320;
      const maxLeft = Math.max(GAP, window.innerWidth - MENU_W - GAP);
      const left = Math.min(Math.max(GAP, rect.right - MENU_W), maxLeft);
      let top = rect.bottom + GAP;
      if (top + h > window.innerHeight - GAP) {
        const above = rect.top - GAP - h;
        top = above >= GAP ? above : Math.max(GAP, window.innerHeight - h - GAP);
      }
      setPos({ left, top });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchor, userName, isAdmin]);   // 名字/管理台项变化会改高度，重新摆一次

  if (!open || !anchor) return null;

  /* 必须挂到 document.body —— 否则 position:fixed 会失效。
   *
   * 实测：菜单 CSS 写的是 left:1336px / top:56px，但 getBoundingClientRect()
   * 返回 left:1560 / top:112，正好平移了 (224, 56)。
   * 224px 就是左侧栏宽度（--sidebar-w），说明顶栏祖先链上有 transform（或 filter /
   * will-change），它把 fixed 的包含块从「视口」改成了「这个祖先」，
   * 于是菜单整体偏到右边、还溢出屏幕 —— 就是用户截图里那个错位。
   *
   * Portal 到 body 之后，fixed 重新相对视口，算出来的坐标就是最终坐标。
   * SSR 阶段没有 document，所以等挂载后再渲染。 */
  const menu = (
    <div
      data-user-menu="1"
      role="menu"
      aria-label="用户菜单"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        left: pos?.left ?? 0,
        top: pos?.top ?? 0,
        /* 首次测量前先藏起来，避免在错误位置闪一下 */
        visibility: pos ? 'visible' : 'hidden',
        zIndex: 3000,
        width: MENU_W,
        background: 'var(--bg-elevated, #1b222c)',
        border: '1px solid var(--border-subtle, #2a3340)',
        borderRadius: 12, boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
        padding: 6, display: 'grid', gap: 2,
        boxSizing: 'border-box',
      }}
    >
      {/* 头部：头像 + 名字 + 邮箱 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px 10px', borderBottom: '1px solid var(--border-subtle, #2a3340)', marginBottom: 4 }}>
        <img
          alt=""
          src={anchor.querySelector('img')?.getAttribute('src') || '/avatars/defaults/2.png'}
          width={32}
          height={32}
          style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
        />
        <div style={{ minWidth: 0, display: 'grid', gap: 1 }}>
          <strong style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userName || '—'}</strong>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted, #9aa6b2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userEmail}</span>
        </div>
      </div>

      {ITEMS.filter((it) => !it.adminOnly || isAdmin).map((it) => (
        <button
          key={it.label}
          type="button"
          role="menuitem"
          data-user-menu-item={it.label}
          onClick={() => {
            setOpen(false);
            if (it.action === 'logout') void logout();
            else if (it.href) router.push(it.href);
          }}
          style={{
            display: 'flex', alignItems: 'center', gap: 8, width: '100%',
            padding: '8px 10px', borderRadius: 8, border: 0, cursor: 'pointer',
            background: 'transparent', textAlign: 'left', fontSize: 13,
            color: it.danger ? '#ff8787' : 'inherit',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'var(--bg-card-hover, #232b36)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'transparent';
          }}
        >
          {it.label}
        </button>
      ))}
    </div>
  );

  // 挂到 body：脱离顶栏祖先的 transform 包含块
  return typeof document === 'undefined' ? menu : createPortal(menu, document.body);
}
