'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useLang } from '@/lib/lang';
import {  shellLabel } from '@/lib/shell-labels';
import { FlightCoin } from './FlightCoin';
import { ReuseDock } from '@/components/pages/ReuseDock';
import { showToast } from '@/components/app/Toast';
import {
  LucideBell,
  LucideBuilding2,
  LucideCircuitNodes,
  LucideClapperboard,
  LucideFolder,
  LucideFolderOpen,
  LucideGift,
  LucideHdBadge,
  LucideHouse,
  LucideImage,
  LucideKeyRound,
  LucideLayoutDashboard,
  LucideMessageCircle,
  LucideLayoutGrid,
  LucideMic,
  LucidePalette,
  LucidePanelLeftClose,
  LucidePanelLeft,
  LucidePlus,
  LucideShieldCheck,
  LucideTerminalWindow,
  type IconProps,
} from '@/components/lucide';

/* ------------------------------------------------------------------ *
 * Navigation model (taken from the captured sidebar of the live app).
 * ------------------------------------------------------------------ */

type NavItem = {
  label: string;
  href: string;
  Icon: React.ComponentType<IconProps>;
  match?: (pathname: string, search: string) => boolean;
};

const PRIMARY: NavItem[] = [
  { label: '首页', href: '/workspace', Icon: LucideHouse },
  { label: '我的资产', href: '/assets', Icon: LucideFolder },
  { label: '社区', href: '/explore', Icon: LucideTerminalWindow, match: (p) => p === '/explore' || p.startsWith('/explore/') },
  { label: '我的项目', href: '/history', Icon: LucideFolderOpen },
];

const SECONDARY: NavItem[] = [
  { label: '全部工具', href: '/tools', Icon: LucideLayoutDashboard },
  { label: '邀请奖励', href: '/referral', Icon: LucideGift },
  { label: 'API 接入', href: '/api-access', Icon: LucideKeyRound },
  { label: '模型中心', href: '/models', Icon: LucideShieldCheck, match: (p) => p === '/models' || p.startsWith('/models/') },
  { label: '企业团队', href: '/team', Icon: LucideBuilding2 },
];

const PINNED: NavItem[] = [
  { label: '电商', href: '/ecommerce', Icon: LucideLayoutGrid, match: (p) => p === '/ecommerce' || p.startsWith('/ecommerce/') },
  { label: '无限画布', href: '/canvas', Icon: LucideCircuitNodes },
  // tool= 存在时说明是某个子工具（超分/白膜…），不能再算"视频生成"——否则父项与子项会同时高亮
  { label: '视频生成', href: '/generate?type=video', Icon: LucideClapperboard, match: (p, s) => p === '/generate' && s.includes('type=video') && !s.includes('tool=') },
  { label: '视频超分', href: '/generate?type=video&tool=upscale', Icon: LucideHdBadge, match: (p, s) => p === '/generate' && s.includes('tool=upscale') && !s.includes('tool=depth') },
  { label: '视频转白膜', href: '/generate?type=video&tool=depth', Icon: LucideHdBadge, match: (p, s) => p === '/generate' && s.includes('tool=depth') },
  { label: '图像生成', href: '/generate?type=image', Icon: LucideImage, match: (p, s) => p === '/generate' && s.includes('type=image') },
  { label: 'AI 助手', href: '/chat', Icon: LucideMessageCircle },
  { label: '语音生成', href: '/generate?type=audio', Icon: LucideMic, match: (p, s) => p === '/generate' && s.includes('type=audio') },
];

const ROW_STYLE: React.CSSProperties = {
  position: 'relative',
  overflow: 'hidden',
  isolation: 'isolate',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  height: 32,
  flex: '0 0 auto',
  padding: '0 12px',
  justifyContent: 'flex-start',
  borderRadius: 8,
  color: 'var(--text-primary)',
  textDecoration: 'none',
  fontSize: 13,
  fontWeight: 500,
  background: 'transparent',
  cursor: 'pointer',
  width: '100%',
  border: 'none',
  textAlign: 'left',
  fontFamily: 'inherit',
};

function NavRow({ item, active, collapsed = false, soft = false }: { item: NavItem; active: boolean; collapsed?: boolean; soft?: boolean }) {
  const { Icon } = item;
  const { lang } = useLang();
  const router = useRouter();
  const t = (label: string) => shellLabel(label, lang);
  const warm = () => router.prefetch(item.href);
  /* 语音生成目前没有任何可用模型（音频上游还没接），点进去只会看到空目录。
     这里统一拦截，给一句明确的话，而不是让用户进到一个空白页。 */
  const blockAudio = item.href.includes('type=audio');
  const onLinkClick = (e: React.MouseEvent) => {
    if (!blockAudio) return;
    e.preventDefault();
    showToast('语音生成模型尚未开放，敬请期待');
  };
  return (
    <Link
      href={item.href}
      prefetch={false}
      onClick={onLinkClick}
      onMouseEnter={warm}
      onFocus={warm}
      aria-label={t(item.label)}
      title={collapsed ? t(item.label) : undefined}
      aria-current={active ? 'page' : undefined}
      className={`SidebarNavigationLink_link___8BIT SidebarNavFrame_row__zKCep${active && soft ? ' sidebar-soft-active' : ''}`}
      style={{
        ...ROW_STYLE,
        ...(collapsed ? { width: 44, height: 30, padding: 0, gap: 0, justifyContent: 'center' } : null),
        ...(active && soft
          ? { background: '#fff0f7', border: '1px solid #ffd6e9', color: '#b0005c' }
          : active
          ? { background: 'var(--bg-card-hover)' }
          : null),
      }}
    >
      {active && !soft ? (
        <>
          <span aria-hidden="true" className="SidebarNavFrame_activeRipple__kNx0C SidebarNavFrame_activeRippleLeft__C2Hfc" />
          <span aria-hidden="true" className="SidebarNavFrame_activeRipple__kNx0C SidebarNavFrame_activeRippleRight__mWOoX" />
          <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 7, bottom: 7, width: 3, borderRadius: 3, background: 'var(--sidebar-active-fg)' }} />
        </>
      ) : null}
      <Icon width={16} height={16} style={{ flexShrink: 0 }} />
      {collapsed ? null : <span style={{ whiteSpace: 'nowrap' }}>{t(item.label)}</span>}
      <span aria-hidden="true" className="SidebarNavigationLink_progressTrack___fKwR">
        <span className="SidebarNavigationLink_progressBar__P63hq" />
      </span>
      <span role="status" aria-live="polite" aria-atomic="true" className="SidebarNavigationLink_status__p5Opf" />
    </Link>
  );
}

function IconButton({
  label,
  title,
  active,
  onClick,
  children,
}: {
  label: string;
  title: string;
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      onClick={onClick}
      style={{
        position: 'relative',
        width: 32,
        height: 32,
        borderRadius: 8,
        border: '1px solid var(--border-subtle)',
        background: active ? 'var(--bg-card-hover)' : 'transparent',
        color: 'var(--text-secondary)',
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        flexShrink: 0,
      }}
    >
      {children}
    </button>
  );
}

export type ThemeChoice = 'light' | 'dark' | 'system';

/**
 * Application sidebar (`SidebarNavFrame` + `SidebarNavigationLink`).
 *
 * Every row, href, icon and inline style below was read off the captured
 * sidebar; only the collapse behaviour and the theme listbox are re-implemented
 * from observed affordances (the capture shows the collapsed/expanded triggers
 * and the theme button, not the opened menus).
 */
export function AppSidebar({
  collapsed,
  onToggleCollapsed,
  theme,
  onThemeChange,
}: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  theme: ThemeChoice;
  onThemeChange: (t: ThemeChoice) => void;
}) {
  const { lang } = useLang();
  const { user } = useAuth();
  const t = (label: string) => shellLabel(label, lang);
  const pathname = usePathname() || '/';
  const search = useSearchParams()?.toString() ?? '';
  const [themeOpen, setThemeOpen] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [notifItems, setNotifItems] = React.useState<Array<{ id: number; title: string; body?: string | null; createdAt?: string | null }>>([]);
  const [notifLoading, setNotifLoading] = React.useState(false);

  const openNotifications = React.useCallback(async () => {
    setNotifOpen((wasOpen) => {
      const next = !wasOpen;
      if (next) {
        setNotifLoading(true);
        fetch('/api/site/announcements?limit=6', { credentials: 'same-origin' })
          .then((r) => (r.ok ? r.json() : { items: [] }))
          .then((data) => setNotifItems(Array.isArray(data?.announcements) ? data.announcements : Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : []))
          .catch(() => setNotifItems([]))
          .finally(() => setNotifLoading(false));
      }
      return next;
    });
  }, []);

  React.useEffect(() => {
    if (!createOpen) return;
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('[data-sidebar-create]')) return;
      setCreateOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [createOpen]);

  React.useEffect(() => {
    if (!notifOpen) return;
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('[data-sidebar-notifications]')) return;
      setNotifOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [notifOpen]);

  const isActive = (item: NavItem) => (item.match ? item.match(pathname, search) : pathname === item.href.split('?')[0]);

  return (
    <aside
      aria-label="侧边栏导航"
      className="sidebar-nav SidebarNavFrame_panel___cEZJ"
      style={{
        position: 'fixed',
        left: 8,
        top: 8,
        bottom: 8,
        width: collapsed ? 68 : 208,
        background: 'var(--bg-primary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 16,
        boxShadow: '0 10px 30px var(--overlay-8)',
        display: 'flex',
        flexDirection: 'column',
        padding: collapsed ? '12px 12px' : '16px 20px',
        gap: collapsed ? 2 : 4,
        zIndex: 60,
        transition: 'width 180ms ease, padding 180ms ease',
        cursor: 'w-resize',
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: "aside.sidebar-nav [data-sidebar-scroll]{scrollbar-width:none;-ms-overflow-style:none}aside.sidebar-nav [data-sidebar-scroll]::-webkit-scrollbar{width:0;height:0;display:none}aside.sidebar-nav a.sidebar-soft-active.sidebar-soft-active{background:#fff0f7!important;background-image:none!important;border:1px solid #ffd6e9!important;box-shadow:none!important;color:#b0005c!important;border-radius:10px;}" }} />
      <div style={{ height: 32, display: 'flex', alignItems: 'center', justifyContent: 'flex-start', flexShrink: 0, marginBottom: 16 }}>
        <Link
          aria-label={lang === 'English' ? 'Sanhe AI' : 'SanHe AI'}
          href="/workspace"
          className="SidebarNavigationLink_link___8BIT"
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-start', gap: 10, width: collapsed ? 32 : 142, height: 32, flex: '0 0 auto', textDecoration: 'none', color: 'var(--text-primary)' }}
        >
          <span aria-hidden="true" style={{ width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {}
            <img alt="" className="app-brand-logo" width={32} height={32} style={{ color: 'transparent', width: 32, height: 32, objectFit: 'contain', filter: 'var(--brand-logo-filter)', flexShrink: 0 }} src="/logo.png" />
          </span>
          {!collapsed ? (
            <span aria-hidden="true" style={{ position: 'relative', width: 100, height: 32, display: 'inline-flex', alignItems: 'center', overflow: 'hidden' }}>
              <span className={collapsed ? '' : 'brand-shine-base'} style={{ display: 'inline-flex', alignItems: 'center', fontWeight: 800, fontSize: 17, letterSpacing: '-0.02em', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                {lang === 'English' ? 'Sanhe AI' : 'SanHe AI'}
              </span>
            </span>
          ) : null}
          <span aria-hidden="true" className="SidebarNavigationLink_progressTrack___fKwR">
            <span className="SidebarNavigationLink_progressBar__P63hq" />
          </span>
          <span role="status" aria-live="polite" aria-atomic="true" className="SidebarNavigationLink_status__p5Opf" />
        </Link>
      </div>

      <div style={{ position: 'relative', flexShrink: 0, marginBottom: collapsed ? 12 : 16, display: 'flex', justifyContent: collapsed ? 'center' : 'flex-start' }}>
        {collapsed ? (
          <button
            type="button"
            aria-label={t('创作')}
            title={t('创作')}
            className="sidebar-create-sticker"
            style={{ width: 44, height: 44, borderRadius: 14, display: 'grid', placeItems: 'center', overflow: 'hidden' }}
            onClick={() => { window.location.href = '/workspace'; }}
          >
            <span aria-hidden="true" className="scs-bg" />
            <span aria-hidden="true" style={{ position: 'relative', display: 'inline-flex', color: 'var(--accent-pink-strong, #ff2f92)' }}>
              <LucidePlus width={18} height={18} />
            </span>
          </button>
        ) : (
          <button type="button" aria-haspopup="menu" aria-expanded={createOpen} aria-label={t('创作')} className="sidebar-create-sticker" data-sidebar-create onClick={() => setCreateOpen((v) => !v)}>
            <span aria-hidden="true" className="scs-bg" />
            <span className="scs-wrap">
              <span aria-hidden="true" className="scs-outline" />
              <span className="scs-content">
                <span aria-hidden="true" className="scs-fill" />
                <span aria-hidden="true" className="scs-label">
                  {(lang === 'English' ? ['C', 'r', 'e', 'a', 't', 'e'] : ['创', '作']).map((ch, index) => (
                    <span key={`${ch}-${index}`} data-label={ch} style={{ '--i': index + 1 } as React.CSSProperties}>{ch}</span>
                  ))}
                </span>
                <span aria-hidden="true" className="scs-icon">
                  <LucidePlus width={16} height={16} />
                </span>
              </span>
            </span>
          </button>
        )}
        {createOpen && !collapsed ? (
          <div role="menu" aria-label={t('创作')} data-sidebar-create style={{ position: 'absolute', top: 58, left: 0, zIndex: 60, width: 184, padding: 6, borderRadius: 12, border: '1px solid var(--border-subtle)', background: 'var(--bg-elevated, var(--bg-primary))', boxShadow: '0 14px 34px rgba(0,0,0,.18)' }}>
            {[
              { label: t('图像生成'), href: '/generate?type=image', Icon: LucideImage },
              { label: t('视频生成'), href: '/generate?type=video', Icon: LucideClapperboard },
              { label: t('语音生成'), href: '/generate?type=audio', Icon: LucideMic },
              { label: t('无限画布'), href: '/canvas', Icon: LucideCircuitNodes },
            ].map(({ label, href, Icon }) => (
              <Link
                key={href}
                role="menuitem"
                href={href}
                onClick={(e) => {
                  if (href.includes('type=audio')) {
                    e.preventDefault();
                    showToast('语音生成模型尚未开放，敬请期待');
                    return;
                  }
                  setCreateOpen(false);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: 10, height: 34, padding: '0 10px', borderRadius: 8, color: 'var(--text-primary)', fontSize: 13, textDecoration: 'none' }}
              >
                <Icon width={15} height={15} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div
        data-sidebar-scroll="true"
        style={{ display: 'flex', flexDirection: 'column', gap: collapsed ? 2 : 4, flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', scrollbarWidth: 'none' }}
      >
      {PRIMARY.map((item) => (
        <NavRow key={item.href} item={item} active={isActive(item)} collapsed={collapsed} />
      ))}

      <div data-sidebar-blank="true" style={{ height: 1, background: 'var(--border)', margin: '12px 0 4px' }} />

      {SECONDARY.map((item) => (
        <NavRow key={item.href} item={item} active={isActive(item)} collapsed={collapsed} />
      ))}

      {/* 平台管理台：仅管理员可见（后端 /api/admin/* 也会再拦一次） */}
      {user?.isAdmin ? (
        <NavRow
          item={{ label: '平台管理台', href: '/admin', Icon: LucideShieldCheck }}
          active={pathname === '/admin' || pathname.startsWith('/admin/')}
          collapsed={collapsed}
        />
      ) : null}

      {!collapsed ? (
        <div style={{ marginTop: 12, marginBottom: 4, padding: '0 12px', fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.4px', textTransform: 'uppercase', fontWeight: 600 }}>
          已钉选
        </div>
      ) : null}

      {PINNED.map((item) => (
        <NavRow key={item.href} item={item} active={isActive(item)} collapsed={collapsed} soft />
      ))}

      <div data-sidebar-blank="true" style={{ flex: 1 }} />
      </div>

      <div
        className="sidebar-utility-row"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          flexDirection: collapsed ? 'column' : 'row',
          gap: collapsed ? 4 : 4,
          paddingTop: 8,
          borderTop: collapsed ? 'none' : '1px solid var(--border-subtle)',
          marginTop: 8,
          flexWrap: 'nowrap',
          width: '100%',
        }}
      >
        {collapsed ? null : (<Link
          aria-label="素材库"
          title="素材库"
          href="/assets"
          className="SidebarNavigationLink_link___8BIT"
          style={{ width: 32, height: 32, borderRadius: 8, background: pathname === '/assets' ? 'var(--bg-card-hover)' : 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, textDecoration: 'none' }}
        >
          <LucideImage width={16} height={16} />
        </Link>)}
        {collapsed ? null : (<div data-sidebar-notifications style={{ position: 'relative', width: 32, height: 32, flexShrink: 0 }}>
          <IconButton label="通知" title="通知" active={notifOpen} onClick={openNotifications}>
            <LucideBell width={16} height={16} />
          </IconButton>
          {notifOpen ? (
            <div role="dialog" aria-label="通知" className="wp-glass-pop wp-notif-pop">
              <div className="wp-notif-head">
                <span className="wp-notif-head__title">
                  <LucideBell width={14} height={14} />
                  <span>通知</span>
                  {notifItems.length > 0 ? <em className="wp-notif-head__badge">{notifItems.length}</em> : null}
                </span>
                <button
                  type="button"
                  className="wp-notif-head__close"
                  aria-label="关闭通知"
                  onClick={() => setNotifOpen(false)}
                >
                  ×
                </button>
              </div>
              <div className="wp-notif-body">
                {notifLoading ? (
                  <div className="wp-notif-empty">
                    <span className="wp-notif-empty__text">加载中…</span>
                  </div>
                ) : notifItems.length === 0 ? (
                  <div className="wp-notif-empty">
                    <span className="wp-notif-empty__icon" aria-hidden="true">
                      <LucideBell width={18} height={18} />
                    </span>
                    <span className="wp-notif-empty__text">暂无新通知</span>
                    <span className="wp-notif-empty__sub">系统动态与消息会显示在这里</span>
                  </div>
                ) : notifItems.map((item) => (
                  <div key={item.id} className="wp-notif-item">
                    <div className="wp-notif-item__row">
                      <i className="wp-notif-item__dot" aria-hidden="true" />
                      <span className="wp-notif-item__title">{item.title}</span>
                    </div>
                    {item.body ? <div className="wp-notif-item__desc">{item.body}</div> : null}
                    {item.createdAt ? <div className="wp-notif-item__time">{String(item.createdAt).slice(0, 10)}</div> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>)}
        {collapsed ? null : (<div style={{ position: 'relative', width: 32, height: 32, flexShrink: 0 }}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={themeOpen}
            aria-label="主题"
            title={`${t('主题')}: ${theme === 'light' ? t('浅色') : theme === 'dark' ? t('深色') : t('跟随系统')}`}
            onClick={() => setThemeOpen((v) => !v)}
            style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: themeOpen ? 'var(--bg-card-hover)' : 'transparent', color: themeOpen ? 'var(--text-primary)' : 'var(--text-secondary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
          >
            <LucidePalette width={16} height={16} />
          </button>
          {themeOpen ? (
            <div role="listbox" className="wp-glass-pop wp-theme-pop">
              {([
                ['light', '浅色', (
                  <svg key="i-light" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />
                  </svg>
                )],
                ['dark', '深色', (
                  <svg key="i-dark" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                  </svg>
                )],
                ['system', '跟随系统', (
                  <svg key="i-sys" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8" /><path d="M12 17v4" />
                  </svg>
                )],
              ] as const).map(([value, label, icon]) => (
                <button
                  key={value}
                  type="button"
                  role="option"
                  aria-selected={theme === value}
                  className="wp-theme-opt"
                  data-active={theme === value ? '1' : '0'}
                  onClick={() => {
                    onThemeChange(value);
                    setThemeOpen(false);
                  }}
                >
                  <span className="wp-theme-opt__left">
                    {icon}
                    <span>{t(label)}</span>
                  </span>
                  {theme === value ? (
                    <svg className="wp-theme-opt__check" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>)}
        <IconButton label={t(collapsed ? '展开侧栏' : '收起侧栏')} title={t(collapsed ? '展开侧栏' : '收起侧栏')} active onClick={onToggleCollapsed}>
          {collapsed ? <LucidePanelLeft width={16} height={16} /> : <LucidePanelLeftClose width={16} height={16} />}
        </IconButton>
      </div>
    </aside>
  );
}

/** Sticky context bar (`app-shell-topbar-backdrop` + sticky header). */
export function AppTopbar({
  title,
  sidebarWidth,
  mobile = false,
  onOpenMenu,
}: {
  title: string;
  sidebarWidth: number;
  mobile?: boolean;
  onOpenMenu?: () => void;
}) {
  const { user } = useAuth();
  const { lang } = useLang();
  const t = (label: string) => shellLabel(label, lang);
  const credits = user?.credits ?? 0;
  const name = user?.name ?? '访客';
  // The API reports credits in tenths of a Flight Coin (5626 -> 562.6).
  const creditsText = Number.isFinite(credits) ? (credits / 10).toFixed(1) : '—';

  /**
   * Small screens replace the sidebar with a compact bar: menu button, brand,
   * then the coin balance and the avatar (the captured 390px render has no
   * sidebar at all and `--app-shell-main-ml: 0px`).
   */
  if (mobile) {
    return (
      <header
        style={{ position: 'sticky', top: 0, zIndex: 50, height: 56, display: 'flex', alignItems: 'center', gap: 12, padding: '0 12px', background: 'var(--bg-void)', borderBottom: '1px solid var(--border-subtle)' }}
      >
        <button
          type="button"
          aria-label={t('打开菜单')}
          aria-expanded={false}
          onClick={onOpenMenu}
          style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: 'transparent', color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer' }}
        >
          <LucidePanelLeft width={20} height={20} />
        </button>
        <Link
          href="/workspace"
          aria-label={lang === 'English' ? 'Sanhe AI' : 'SanHe AI'}
          style={{ display: 'flex', alignItems: 'center', gap: 10, width: 142, height: 32, textDecoration: 'none', color: 'var(--text-primary)' }}
        >
          {}
          <span aria-hidden="true" style={{ width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <img
              alt=""
              className="app-brand-logo"
              width={32}
              height={32}
              style={{ color: 'transparent', width: 32, height: 32, objectFit: 'contain', filter: 'var(--brand-logo-filter)' }}
              src="/logo.png"
            />
          </span>
          <span aria-hidden="true" style={{ position: 'relative', width: 100, height: 32, display: 'inline-flex', alignItems: 'center', overflow: 'hidden' }}>
            <span className="brand-shine-base" style={{ display: 'inline-flex', alignItems: 'center', fontWeight: 800, fontSize: 23, letterSpacing: 0, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
              {lang === 'English' ? 'Sanhe AI' : 'SanHe AI'}
            </span>
          </span>
        </Link>
        <div style={{ flex: 1 }} />
        <Link
          className="topbar-pricing-rainbow"
          href="/pricing"
          aria-label={`${creditsText} ${t('币')}, ${t('点击充值')}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--accent-pink)', textDecoration: 'none', fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
        >
          <span data-topup-target="true" style={{ display: 'inline-flex' }}>
            <FlightCoin />
          </span>
          <span>{creditsText}</span>
        </Link>
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            aria-label={name}
            data-user-menu-trigger="1"
            style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--bg-card-hover)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden', padding: 0 }}
          >
            {}
            <img alt={name} width={32} height={32} style={{ color: 'transparent', width: '100%', height: '100%', objectFit: 'cover' }} src={user?.avatar || '/avatars/defaults/2.png'} />
          </button>
        </div>
      </header>
    );
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="app-shell-topbar-backdrop"
        style={{ display: 'var(--app-shell-backdrop-display, block)', position: 'fixed', top: 0, right: 0, height: 56, background: 'var(--bg-void)', zIndex: 49, left: sidebarWidth }}
      />
      <header
        style={{ position: 'sticky', top: 8, left: 0, right: 0, zIndex: 50, height: 48, display: 'flex', alignItems: 'center', marginTop: 8, marginLeft: sidebarWidth, marginRight: 8, padding: '0 16px', gap: 12, background: 'var(--topbar-bg)', border: 'none', borderBottom: 'none', borderRadius: '14px 14px 0 0', boxShadow: 'none' }}
      >
        {/*
          顶栏标题容器。内层两个 span 是给 ProjectSelector 用的：
          - [data-topbar-title] 承接 React 渲染的 title 文本
          - [data-topbar-portal] 是**没有 React children 的叶子节点**，专供 createPortal
          之前 ProjectSelector 直接拿这个 span 当 portal 容器，还 el.textContent = ''
          抹掉 React 管的文本，React 19 会报「Cannot use a ref on a React element as a
          container to createRoot or createPortal if that element also sets children text
          content using React」，严重时整个 /canvas 直接落到 error boundary。
          display:contents 保证这层包装不影响原有排版。
        */}
        <span className="topbar-context-title">
          <span data-topbar-title="" style={{ display: 'contents' }}>{title}</span>
          <span data-topbar-portal="" style={{ display: 'contents' }} />
        </span>
        <div style={{ flex: 1 }} />
        <Link
          className="topbar-pricing-rainbow"
          href="/pricing"
          aria-label={`${creditsText} ${t('币')}, ${t('点击充值')}`}
          style={{ padding: '0 12px', height: 36, display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--accent-pink)', textDecoration: 'none', fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
        >
          <span data-topup-target="true" style={{ display: 'inline-flex' }}>
            <FlightCoin />
          </span>
          <span>{creditsText}</span>
          <span className="topbar-pricing-unit">{t('币')}</span>
          <span className="topbar-topup-hint" aria-hidden="true">{t('点击充值')}</span>
        </Link>
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={false}
            aria-label={name}
            data-user-menu-trigger="1"
            style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--bg-card-hover)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer', overflow: 'hidden', padding: 0 }}
          >
            {}
            <img alt={name} width={32} height={32} loading="lazy" style={{ color: 'transparent', width: '100%', height: '100%', objectFit: 'cover' }} src={user?.avatar || '/avatars/defaults/2.png'} />
          </button>
        </div>
      </header>
      {/* 没有生成工作台的页面（首页/我的项目/我的资产…）：作品预览里的「复用原图 / 用这张图」
          会把素材交给这个底部面板，就地改、就地提交，不跳页。 */}
      <ReuseDock />
    </>
  );
}
