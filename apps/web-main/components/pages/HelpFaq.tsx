'use client';

import * as React from 'react';
import { useLang } from '@/lib/lang';
import HELP_FAQ from '@/data/help-faq.json';
import type { CmsFaqItem } from '@/lib/cms';

/**
 * The help page's FAQ accordion, recovered from the site's chunk
 * (`recon/js_all/app__help__page-4da03f36e7e5f06a.js`):
 *
 *   const [open, setOpen] = useState(null);
 *   <div style={{ background: open === i ? 'var(--overlay-2)' : 'rgba(255,255,255,0.01)', … }}>
 *     <button onClick={() => setOpen(open === i ? null : i)}>
 *       {faq.q}
 *       <ChevronRight style={{ transform: open === i ? 'rotate(90deg)' : 'rotate(0deg)' }} />
 *     </button>
 *     {open === i && <div style={{ padding: '0 20px 16px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>{faq.a}</div>}
 *   </div>
 *
 * The answers only exist while an item is open, so they are not in the capture:
 * they come from the site's own dictionary (`recon/extract_help_faq.py` →
 * `data/help-faq.json`, 6 items per language).
 */
type Faq = { q: string; a: string };

const DATA = HELP_FAQ as { en: Faq[]; zh: Faq[] };

export function HelpFaq({ publishedItems = [] }: { publishedItems?: CmsFaqItem[] }) {
  const { lang } = useLang();
  const items = lang === 'English' ? DATA.en : (publishedItems.length ? publishedItems : DATA.zh);

  React.useEffect(() => {
    const main = document.querySelector('main.app-shell-main');
    if (!main) return;

    // the FAQ rows: a wrapper div containing a single <button> whose text is the
    // question, inside the section that lists all of them
    const buttons = [...main.querySelectorAll<HTMLButtonElement>('button')];
    const rows = buttons
      .map((button) => ({ button, wrapper: button.parentElement }))
      .filter((r): r is { button: HTMLButtonElement; wrapper: HTMLElement } => !!r.wrapper && items.some((f) => r.button.textContent?.includes(f.q)));

    const cleanups: (() => void)[] = [];
    rows.forEach(({ button, wrapper }, index) => {
      const answer = document.createElement('div');
      answer.style.cssText = 'padding: 0 20px 16px; font-size: 13px; color: var(--text-muted); line-height: 1.6;';

      let open = false;
      const apply = () => {
        wrapper.style.background = open ? 'var(--overlay-2)' : 'rgba(255,255,255,0.01)';
        const chevron = button.querySelector('svg');
        if (chevron) (chevron as SVGElement).style.transform = open ? 'rotate(90deg)' : 'rotate(0deg)';
        if (open) {
          answer.textContent = items[index]?.a ?? '';
          if (!answer.isConnected) wrapper.appendChild(answer);
        } else if (answer.isConnected) {
          answer.remove();
        }
      };

      const onClick = () => {
        open = !open;
        // the site keeps at most one item open
        rows.forEach((other, otherIndex) => {
          if (otherIndex !== index && other.wrapper.dataset.faqOpen === 'true') {
            other.wrapper.dataset.faqOpen = 'false';
            other.wrapper.style.background = 'rgba(255,255,255,0.01)';
            const c = other.button.querySelector('svg');
            if (c) (c as SVGElement).style.transform = 'rotate(0deg)';
            other.wrapper.querySelector('[data-faq-answer]')?.remove();
          }
        });
        wrapper.dataset.faqOpen = String(open);
        answer.dataset.faqAnswer = '1';
        apply();
      };

      wrapper.dataset.faqOpen = 'false';
      wrapper.style.background = 'rgba(255,255,255,0.01)';
      button.addEventListener('click', onClick);
      cleanups.push(() => {
        button.removeEventListener('click', onClick);
        answer.remove();
      });
    });

    return () => cleanups.forEach((c) => c());
  }, [items]);

  return null;
}
