'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { AppSidebar, AppTopbar, type ThemeChoice } from './AppShell';
import { SiteAnnouncement } from './SiteAnnouncement';
import { MasonryRelayout } from './MasonryRelayout';
import { TOPBAR_TITLES_EN } from '@/lib/shell-labels';
import { useLang } from '@/lib/lang';
import { ToastHost } from './Toast';
import { PageI18n } from './PageI18n';
import { RouteFeedback } from './RouteFeedback';

/** Topbar context titles, read from the captured topbars of each route. */
const TITLES: Record<string, string> = {
  '/pricing': '币',
  '/assets': '我的资产',
  '/explore': '社区',
  '/explore/prompts': '社区',
  '/tools': '全部工具',
  '/history': '我的项目',
  '/workspace': '工作台',
  '/generate': '生成',
  '/canvas': '无限画布',
  '/help': '帮助中心',
  '/about': '关于我们',
  '/blog': '博客',
  '/api-access': 'API 接入',
  '/models': '模型中心',
  '/api-docs': 'API 文档',
  '/console': '控制台',
  '/settings': '账号设置',
  '/team': '企业团队',
  '/referral': '邀请奖励',
  '/chat': 'AI 助手',
};

const THEME_KEY = 'wangpai.theme';
const SIDEBAR_KEY = 'wangpai.sidebar';
/** The live layouts collapse to a top bar below this width. */
const MOBILE_QUERY = '(max-width: 767px)';

function useMediaQuery(query: string) {
  const [matches, setMatches] = React.useState(false);
  React.useEffect(() => {
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/**
 * Application frame: sidebar + sticky topbar + scrollable main.
 *
 * Mirrors the shell that wraps every logged-in route on the live site
 * (`SidebarNavFrame` + `app-shell-main`).
 *   - desktop: fixed sidebar (collapsible, persisted in `wangpai.sidebar`) and a
 *     sticky context topbar offset by the sidebar width;
 *   - ≤767px: the sidebar is replaced by the compact bar the site uses on
 *     phones (menu button + brand + coin + avatar) with the main area at full
 *     width, and the same sidebar slides in as a drawer.
 * The theme switch offers the site's three options and writes `wangpai.theme`.
 */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { lang } = useLang();
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [collapsed, setCollapsed] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<ThemeChoice>('light');
  // 侧栏 `left: 8` + 宽度（68 / 208）+ 右侧 8px 间隙，main 与顶栏必须吃同一个值，
  // 否则收起后内容会滑到侧栏下面。
  const sidebarWidth = collapsed ? 84 : 224;

  React.useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_KEY) === 'collapsed') setCollapsed(true);
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') setTheme(saved);
    } catch {
      /* ignore */
    }
  }, []);

  React.useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  const applyTheme = React.useCallback((next: ThemeChoice) => {
    setTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
      const resolved =
        next === 'system'
          ? window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
          : next;
      document.documentElement.dataset.theme = resolved;
    } catch {
      /* ignore */
    }
  }, []);

  const toggleCollapsed = React.useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? 'collapsed' : 'expanded');
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // The topbar context title follows the language like the live shell
  // (recon/en_shell_titles.json).
  const title =
    lang === 'English'
      ? TOPBAR_TITLES_EN[pathname] ?? TITLES[pathname] ?? 'Sanhe AI'
      : TITLES[pathname] ?? 'SanHe AI';

  // 线上「无限画布」的编辑器（/canvas/<id>）是**全屏**的：没有左侧导航栏，也没有
  // 56px 的 sticky 顶栏 —— 它自带一条「← 我的空间 > 标题 / AI 对话 / 运行全图 / 币」。
  // 其它页面（含 /canvas 列表）仍然走常规 app shell。
  const isCanvasEditor = /^\/canvas\/[^/]+\/?$/.test(pathname);

  // 画布是**永远深色**的：官方不管用户选浅色还是深色主题，
  // `/canvas/<id>` 都是 #0b0e12 的黑底铺满整个视口（画布拖底），
  // 之前用 `var(--bg-void)` 在 light 主题下变成 #fff，四周一圈白边。
  if (isCanvasEditor) {
    return (
      <>
        <style>{`html,body{background:#0b0e12 !important;color-scheme:dark} body{overflow:hidden}`}</style>
        <main
          className="app-shell-main"
          data-canvas-fullscreen="1"
          style={{
            marginLeft: 0,
            minHeight: '100vh',
            height: '100vh',
            background: '#0b0e12',
            color: 'var(--mag-text, #d7dee8)',
            display: 'grid',
            overflow: 'hidden',
          }}
        >
          {children}
        </main>
        <PageI18n />
        <ToastHost />
      </>
    );
  }

  if (isMobile) {
    return (
      <>
        <AppTopbar title={title} sidebarWidth={0} mobile onOpenMenu={() => setDrawerOpen(true)} />
        <main
          className="app-shell-main"
          style={{ marginLeft: 0, minHeight: 'calc(100vh - 56px)', background: 'var(--bg-void)' }}
        >
          <div key={pathname} className="app-page-enter">{children}</div>
        </main>
        {drawerOpen ? (
          <div
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false);
            }}
            style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(0,0,0,.45)' }}
          >
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'auto' }}>
              <AppSidebar
                collapsed={false}
                onToggleCollapsed={() => setDrawerOpen(false)}
                theme={theme}
                onThemeChange={applyTheme}
              />
            </div>
          </div>
        ) : null}
        <MasonryRelayout />
        <PageI18n />
        <ToastHost />
        <SiteAnnouncement />
        <RouteFeedback />
      </>
    );
  }

  return (
    <>
      <AppSidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} theme={theme} onThemeChange={applyTheme} />
      <AppTopbar title={title} sidebarWidth={sidebarWidth} />
      <main
        className="app-shell-main"
        style={{
          marginLeft: sidebarWidth,
          minHeight: 'calc(100vh - 56px)',
          background: 'var(--bg-void)',
          transition: 'margin-left 180ms ease',
        }}
      >
        <div key={pathname} className="app-page-enter">{children}</div>
      </main>
      <MasonryRelayout />
        <PageI18n />
        <ToastHost />
        <SiteAnnouncement />
        <RouteFeedback />
    </>
  );
}
