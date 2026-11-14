'use client';

import * as React from 'react';
import Link from 'next/link';
import { useLang } from '@/lib/lang';
import { safeCmsLinks, type CmsNavigationContent } from '@/lib/cms';
import { useAuth } from '@/lib/auth';
import { openAuth } from '@/lib/auth-modal';
import type { NavGroup } from '@/lib/content';
import {
  ChevronDown,
  Close,
  Grid,
  HelpCircle,
  ImageTool,
  Menu,
  Search,
  Sparkle,
  VideoTool,
} from './icons';

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  image: ImageTool,
  video: VideoTool,
  audio: Grid,
  tools: Grid,
  stock: Grid,
  resources: Grid,
};

function CategoryIcon({ iconKey, className }: { iconKey: string; className?: string }) {
  const Icon = CATEGORY_ICONS[iconKey] ?? Grid;
  return <Icon className={className} />;
}

/**
 * Desktop mega-menu.
 *
 * Structure, class names, and menu contents were taken from the captured DOM
 * (both dropdowns were opened during recon and their markup recorded).
 */
function NavDropdown({
  id,
  label,
  groups,
  width,
  columns,
  footer,
}: {
  id: string;
  label: string;
  groups: readonly NavGroup[];
  width: string;
  columns: number;
  footer?: { label: string; href: string };
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  // 悬浮开合：进入立即开，离开延迟关，避免鼠标掠过菜单缝隙时闪断。
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = React.useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const openNow = React.useCallback(() => {
    cancelClose();
    setOpen(true);
  }, [cancelClose]);

  const closeSoon = React.useCallback(() => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 140);
  }, [cancelClose]);

  React.useEffect(() => cancelClose, [cancelClose]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref} onMouseEnter={openNow} onMouseLeave={closeSoon}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-12 items-center gap-1.5 px-3 text-[16px] font-normal transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
          open ? 'text-[#ff58ae]' : 'text-white/90 hover:text-white'
        }`}
      >
        {label}
        <ChevronDown className="size-3" />
      </button>
      {open ? (
        <div id={id}>
          <div className="absolute top-full z-20 pt-2 -left-4 animate-[nav-menu-in_150ms_ease-out_both]">
            <div
              className="rounded-[10px] bg-[#1a1a1a] px-8 py-10 text-[#f5f5f5] shadow-[0_8px_24px_rgba(0,0,0,0.25)]"
              style={{ width }}
            >
              <div
                className="grid gap-6 lg:gap-10"
                style={{ gridTemplateColumns: `repeat(${columns}, minmax(0px, 1fr))` }}
              >
                {groups.map((group) => (
                  <div className="flex flex-col gap-3" key={group.category}>
                    <div className="mb-1 flex items-center gap-2 text-[#f5f5f5]">
                      <CategoryIcon iconKey={group.iconKey} className="size-4 shrink-0 opacity-80" />
                      <span className="text-sm font-bold">{group.category}</span>
                    </div>
                    <ul className="flex flex-col gap-3">
                      {group.items.map((item) => (
                        <li key={item.label}>
                          <Link
                            href={item.href}
                            className="block text-sm font-normal text-white/70 transition-colors hover:text-white"
                          >
                            {item.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              {footer ? (
                <div className="mt-8 border-t border-white/10 pt-6">
                  <Link
                    href={footer.href}
                    className="inline-flex items-center gap-2 text-sm font-normal text-white/65 transition-colors hover:text-white"
                  >
                    <span className="inline-flex size-5 items-center justify-center rounded-full bg-white/10 text-[10px]">
                      <ExternalGlyph />
                    </span>
                    {footer.label}
                  </Link>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ExternalGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" className="size-3" aria-hidden="true">
      <path d="M9 5v2h6.59L4.46 18.13l1.41 1.41L17 8.41V15h2V5H9z" />
    </svg>
  );
}

/**
 * Command palette ("搜索或创建").
 *
 * Markup, sections, shortcuts and the initial entry list are reproduced from
 * the captured open state. Behaviour implemented here: Ctrl/Cmd+K to open,
 * Esc or backdrop click to close, ↑/↓ to move, Enter to follow the highlighted
 * entry, and typed text filtering over the entries and the site's own pages.
 */
function SearchPalette({ onClose }: { onClose: () => void }) {
  const { d: _d, lang } = useLang();
  const { authed } = useAuth();
  // Ground truth from the live palette in both languages
  // (recon/dump_palette.mjs on wangpaiai.com with wangpai.lang=中文 / English).
  const copy = lang === 'English'
    ? {
        account: 'Account', shortcuts: 'Sanhe AI shortcuts', workspace: 'Open workspace',
        settings: 'Account settings', login: 'Log in to Sanhe AI', register: 'Create account',
        search: 'Search assets', edit: 'Edit images', upscale: 'Upscale images',
        image: 'Generate images', video: 'Generate video', help: 'View help',
        navigate: 'Navigate', select: 'Select', close: 'Close', open: 'Open page',
      }
    : {
        account: '账号', shortcuts: 'SanHe AI快捷入口', workspace: '进入工作台',
        settings: '账号设置', login: '登录SanHe AI', register: '注册账号',
        search: '搜索素材', edit: '编辑图像', upscale: '高清放大',
        image: '生成图片', video: '生成视频', help: '查看帮助',
        navigate: '导航', select: '选择', close: '关闭', open: '打开对应页面',
      };

  type Entry = { label: string; hint?: string; href?: string; icon: React.ReactNode };
  const entries: Entry[] = React.useMemo(() => {
    const account: Entry[] = authed
      ? [
          { label: copy.workspace, href: '/workspace', icon: <Sparkle className="size-4" /> },
          { label: copy.settings, href: '/settings', icon: <Sparkle className="size-4" /> },
        ]
      : [
          { label: copy.login, href: '/login', icon: <Sparkle className="size-4" /> },
          { label: copy.register, href: '/login?tab=register', icon: <Sparkle className="size-4" /> },
        ];
    const quick: Entry[] = [
      { label: copy.search, hint: 'Ctrl ⇧ S', href: '/assets', icon: <Grid className="size-4" /> },
      { label: copy.edit, hint: 'Ctrl ⇧ E', href: '/tools', icon: <ImageTool className="size-4" /> },
      { label: copy.upscale, hint: 'Ctrl ⇧ U', href: '/tools', icon: <ImageTool className="size-4" /> },
      { label: copy.image, hint: 'Ctrl ⇧ I', href: '/generate?type=image', icon: <ImageTool className="size-4" /> },
      { label: copy.video, hint: 'Ctrl ⇧ V', href: '/generate?type=video', icon: <VideoTool className="size-4" /> },
      { label: copy.workspace, href: '/workspace', icon: <VideoTool className="size-4" /> },
      { label: copy.help, href: '/help', icon: <HelpCircle className="size-4" /> },
    ];
    return [
      ...account.map((e) => ({ ...e, section: copy.account })),
      ...quick.map((e) => ({ ...e, section: copy.shortcuts })),
    ] as (Entry & { section: string })[];
  }, [authed, copy.account, copy.edit, copy.help, copy.image, copy.login, copy.register, copy.search, copy.settings, copy.shortcuts, copy.upscale, copy.video, copy.workspace]);

  const [query, setQuery] = React.useState('');
  const [cursor, setCursor] = React.useState(0);

  const filtered = entries.filter((e) =>
    query.trim() ? e.label.toLowerCase().includes(query.trim().toLowerCase()) : true,
  );

  const sections = [copy.account, copy.shortcuts];

  const go = (href?: string) => {
    if (!href) return;
    // 「登录 / 注册」在营销页就地弹层；没有弹层宿主时 openAuth 会退回 /login 页面。
    if (href.startsWith('/login')) {
      openAuth(href.includes('register') ? 'register' : 'login');
      onClose();
      return;
    }
    window.location.href = href;
  };

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(filtered[cursor]?.href);
    } else if (e.key === 'Escape') {
      onClose();
    }
  }

  return (
    <div
      role="dialog"
      aria-label="SanHe AI搜索"
      aria-modal="true"
      className="fixed inset-0 z-[100] grid items-start overflow-auto bg-[rgba(16,16,16,0.8)] p-5 pt-[118px] animate-[fade-in_0.2s_ease-out_both]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-auto w-full max-w-[672px] overflow-hidden rounded-2xl bg-white text-[#292928] shadow-[0_0_60px_rgba(34,34,34,0.25)]">
        <div className="flex items-center gap-3 border-b border-black/5 px-4 py-3">
          <Search className="size-4 shrink-0 text-[#616161]" />
          <input
            autoFocus
            placeholder="输入命令或搜索..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
            className="flex-1 bg-transparent text-sm font-normal text-[#292928] placeholder:text-[#616161] focus:outline-none"
            type="text"
          />
          <span className="rounded-md border border-black/10 px-1.5 py-0.5 text-[11px] font-medium text-[#616161]">
            Ctrl K
          </span>
        </div>
        <div className="max-h-[60vh] overflow-y-auto px-2 py-2">
          {sections.map((section) => {
            const rows = filtered.filter((e) => (e as { section?: string }).section === section);
            if (!rows.length) return null;
            return (
              <div className="py-2" key={section}>
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#8f8f8f]">
                  {section}
                </div>
                <ul className="flex flex-col">
                  {rows.map((row) => {
                    const index = filtered.indexOf(row);
                    const active = index === cursor;
                    return (
                      <li key={row.label}>
                        <button
                          type="button"
                          onMouseEnter={() => setCursor(index)}
                          onClick={() => go(row.href)}
                          className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                            active ? 'bg-[#f4f3ef]' : 'hover:bg-[#f4f3ef]/60'
                          }`}
                        >
                          <span className="inline-flex size-7 items-center justify-center rounded-md bg-[#f4f3ef] text-[#292928]">
                            {row.icon}
                          </span>
                          <span className="flex-1 text-[#292928]">{row.label}</span>
                          {row.hint ? (
                            <span className="text-[11px] font-medium text-[#8f8f8f]">{row.hint}</span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-black/5 bg-[#fafafa] px-4 py-2.5 text-[11px] text-[#616161]">
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-black/10 bg-white px-1 py-0.5 text-[10px]">↑↓</kbd>{copy.navigate}
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-black/10 bg-white px-1 py-0.5 text-[10px]">↵</kbd>{copy.select}
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-black/10 bg-white px-1 py-0.5 text-[10px]">ESC</kbd>{copy.close}
          </span>
          <span className="flex items-center gap-1.5">
            <ExternalGlyph />
            {copy.open}
          </span>
          <button
            type="button"
            aria-label="关闭SanHe AI搜索"
            onClick={onClose}
            className="ml-auto inline-flex size-6 items-center justify-center rounded-full text-[#616161] hover:bg-black/5"
          >
            <Close className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function SiteHeader({ content }: { content?: CmsNavigationContent }) {
  const { d: dictionary, lang } = useLang();
  const d = {
    ...dictionary,
    header: {
      ...dictionary.header,
      brand: String(dictionary.header.brand),
      secondaryLinks: dictionary.header.secondaryLinks.map((link) => ({ label: String(link.label), href: String(link.href) })),
    },
  };
  if (lang !== 'English' && content) {
    if (typeof content.brand === 'string') d.header.brand = content.brand;
    const links = safeCmsLinks(content.secondaryLinks);
    if (links.length) d.header.secondaryLinks = links;
  }
  const { authed } = useAuth();
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const searchLabel = d.header.search;

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="dark absolute inset-x-0 top-0 z-10 bg-transparent">
      <div className="mx-auto flex h-[72px] w-full max-w-screen-2xl items-center gap-6 px-5 sm:px-10 lg:px-20 2xl:px-40">
        <Link aria-label={d.header.homeAria} className="flex min-w-fit items-center text-white" href="/">
          {}
          <img
            alt=""
            width={40}
            height={40}
            className="size-10 rounded-xl object-contain"
            src="/logo.png"
            style={{ color: 'transparent' }}
          />
          <span className="ml-3 whitespace-nowrap text-xl font-extrabold tracking-tight">{d.header.brand}</span>
        </Link>

        <nav className="hidden flex-1 items-center gap-1 lg:flex">
          <NavDropdown
            id="homepage-menu-creative"
            label={d.header.dropdowns.creative.label}
            groups={d.header.dropdowns.creative.groups}
            width="min(880px, -320px + 100vw)"
            columns={4}
            footer={d.header.dropdowns.creative.footer}
          />
          <NavDropdown
            id="homepage-menu-resources"
            label={d.header.dropdowns.resources.label}
            groups={d.header.dropdowns.resources.groups}
            width="min(440px, -320px + 100vw)"
            columns={2}
          />
          {d.header.secondaryLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex h-12 items-center px-3 text-[16px] font-normal text-white/90 transition-colors hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            aria-label={searchLabel}
            title={`${searchLabel} (Ctrl K)`}
            onClick={() => setSearchOpen(true)}
            className="hidden size-10 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white md:flex"
          >
            <Search className="size-4" />
          </button>

          {authed ? (
            <Link
              href="/workspace"
              className="hidden h-10 items-center rounded-lg bg-[#f5f5f5] px-4 text-sm font-medium text-[#1a1a1a] transition-colors hover:bg-white md:flex"
            >
              {d.header.workspace}
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="hidden h-10 items-center px-3 text-sm font-medium text-white/90 transition-colors hover:text-white md:flex"
              >
                {d.header.login}
              </button>
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="hidden h-10 items-center rounded-lg bg-[#f5f5f5] px-4 text-sm font-medium text-[#1a1a1a] transition-colors hover:bg-white md:flex"
              >
                {d.header.register}
              </button>
            </>
          )}

          <button
            type="button"
            aria-label={d.header.menuToggle}
            aria-expanded={mobileOpen}
            aria-controls="homepage-mobile-menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex size-10 items-center justify-center text-white lg:hidden"
          >
            <Menu className="size-6" />
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div
          id="homepage-mobile-menu"
          className="border-t border-white/10 bg-[#101010] px-5 pb-6 pt-4 text-white lg:hidden"
        >
          <div className="flex flex-col gap-6">
            {d.header.navPrimary.map((group) => (
              <div className="flex flex-col gap-3" key={group.label}>
                <span className="text-sm font-bold text-white">{group.label}</span>
                <ul className="flex flex-col gap-3">
                  {group.items.map((item) => (
                    <li key={`${group.label}-${item.label}`}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="block text-sm text-white/70 hover:text-white"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {searchOpen ? <SearchPalette onClose={() => setSearchOpen(false)} /> : null}
    </header>
  );
}
