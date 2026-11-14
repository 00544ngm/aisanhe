'use client';

import * as React from 'react';
import Link from 'next/link';
import { useLang } from '@/lib/lang';
import { safeCmsLinks, type CmsFooterContent } from '@/lib/cms';
import { ChevronDown, Globe } from './icons';

export function SiteFooter({ content }: { content?: CmsFooterContent }) {
  const { lang, setLang, d } = useLang();
  const f = {
    ...d.footer,
    rightsName: String(d.footer.rightsName),
    description: String(d.footer.description),
    tagline: String(d.footer.tagline),
    allRightsReserved: String(d.footer.allRightsReserved),
    columns: d.footer.columns.map((column) => ({ heading: String(column.heading), links: column.links.map((link) => ({ label: String(link.label), href: String(link.href) })) })),
  };
  if (lang !== 'English' && content) {
    if (typeof content.rightsName === 'string') f.rightsName = content.rightsName;
    if (typeof content.description === 'string') f.description = content.description;
    if (typeof content.tagline === 'string') f.tagline = content.tagline;
    if (typeof content.allRightsReserved === 'string') f.allRightsReserved = content.allRightsReserved;
    const columns = Array.isArray(content.columns)
      ? content.columns.filter((column) => typeof column?.heading === 'string').map((column) => ({ heading: column.heading, links: safeCmsLinks(column.links) }))
      : [];
    if (columns.length) f.columns = columns;
  }
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <footer className="bg-[#101010] text-white">
      <div className="mx-auto max-w-screen-xl px-5 py-14 sm:px-10 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.2fr_3fr]">
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-3">
              {}
              <img
                alt=""
                loading="lazy"
                width={40}
                height={40}
                className="size-10 rounded-xl object-contain"
                src="/logo.png"
                style={{ color: 'transparent' }}
              />
              <span className="text-xl font-extrabold tracking-tight text-white">{f.rightsName}</span>
            </div>
            <p
              // Live measurements (recon/compare_type.mjs): 中文 14px/22.4px,
              // English 12px/20px — the footer tagline shrinks for Latin text.
              className={`max-w-sm text-white/70 ${lang === 'English' ? 'text-[12px] leading-[20px]' : 'text-sm leading-[1.6]'}`}
            >
              {f.description}
            </p>
            <div className="relative w-fit" ref={ref}>
              <button
                type="button"
                aria-label={f.languageLabel}
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className="inline-flex w-fit items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-white/80 hover:bg-white/5"
              >
                <Globe className="size-4" />
                {lang}
                <ChevronDown className="size-3 transition-transform" style={{ transform: open ? 'rotate(180deg)' : undefined }} />
              </button>
              {open ? (
                <div
                  role="listbox"
                  aria-label={f.languageLabel}
                  className="absolute bottom-full left-0 z-20 mb-2 w-40 overflow-hidden rounded-xl border border-white/15 bg-[#181818] p-1 shadow-2xl"
                >
                  {(['English', '中文'] as const).map((option) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={lang === option}
                      key={option}
                      onClick={() => {
                        setLang(option);
                        setOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-white/80 hover:bg-white/10 hover:text-white"
                    >
                      <span>{option}</span>
                      {lang === option ? <span className="h-1.5 w-1.5 rounded-full bg-[#ff58ae]" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <nav className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {f.columns.map((column) => (
              <div className="flex flex-col gap-3" key={column.heading}>
                <h3 className="text-sm font-bold text-white">{column.heading}</h3>
                <ul className="flex flex-col gap-2">
                  {column.links.map((link) => (
                    <li key={`${column.heading}-${link.label}`}>
                      <Link
                        href={link.href}
                        className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {f.rightsName}. {f.allRightsReserved}
          </span>
          <span>{f.tagline}</span>
        </div>
      </div>
    </footer>
  );
}
