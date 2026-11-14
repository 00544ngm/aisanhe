'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLang } from '@/lib/lang';
import { Cookie } from './icons';

const DISMISS_KEY = 'wangpai.cookieNotice';

/**
 * Essential-cookie notice.
 *
 * Markup is reproduced verbatim from the captured DOM (the banner is rendered
 * by `CookieBanner` in the site layout). "知道了" stores the acknowledgement so
 * the notice stays dismissed, matching the site's "only essential cookies"
 * behaviour.
 */
export function CookieBanner() {
  const { d } = useLang();
  const pathname = usePathname();
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISS_KEY) !== '1') setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  // 电商是全屏工作区，提示条会压住画布右下角，这里不展示
  if (pathname?.startsWith('/ecommerce')) return null;
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label={d.cookie.aria}
      className="fixed inset-x-4 bottom-4 z-[2147483645] animate-[rise_0.45s_cubic-bezier(0.2,0.7,0.2,1)_both] sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[396px]"
    >
      <div className="rounded-2xl border border-black/10 bg-white/90 p-5 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.28)] backdrop-blur-xl">
        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f4f3ef] text-[#292928]"
            aria-hidden="true"
          >
            <Cookie className="size-[18px]" />
          </span>
          <p className="text-[13px] leading-[1.55] text-[#4a4a48]">
            {d.cookie.text}{' '}
            <Link
              href="/help"
              className="font-medium text-[#292928] underline decoration-black/30 underline-offset-2 transition-colors hover:decoration-black"
            >
              {d.cookie.policy}
            </Link>
            .
          </p>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setVisible(false);
              try {
                window.localStorage.setItem(DISMISS_KEY, '1');
              } catch {
                /* ignore */
              }
            }}
            className="rounded-full bg-[#292928] px-6 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-black"
          >
            {d.cookie.accept}
          </button>
        </div>
      </div>
    </div>
  );
}
