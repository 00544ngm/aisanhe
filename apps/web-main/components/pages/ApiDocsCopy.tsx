'use client';

import * as React from 'react';
import { useLang } from '@/lib/lang';

/**
 * The api-docs "复制 / Copy" button, recovered from the site's chunk
 * (`recon/js_all/app__api-docs__page-7f6397014cd3090d.js`):
 *
 *   const [copied, setCopied] = useState(false);
 *   <button onClick={() => { navigator.clipboard.writeText(text); setCopied(true);
 *                            setTimeout(() => setCopied(false), 2000); }}
 *           style={{ color: copied ? 'rgb(80,200,120)' : 'var(--text-muted)' }}>
 *     {copied ? <><Check size={12}/> 已复制</> : <><Copy size={12}/> 复制</>}
 *   </button>
 *
 * It sits next to the quick-start code sample; the text to copy is that sample.
 */
export function ApiDocsCopy() {
  const { lang } = useLang();
  const copyLabel = lang === 'English' ? 'Copy' : '复制';
  const copiedLabel = lang === 'English' ? 'Copied' : '已复制';

  React.useEffect(() => {
    const main = document.querySelector('main.app-shell-main');
    if (!main) return;

    const button = [...main.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => (b.textContent ?? '').trim().startsWith(copyLabel) || (b.textContent ?? '').trim().startsWith('复制'),
    );
    if (!button) return;

    const codeOf = () => {
      const container = button.closest('div')?.parentElement ?? main;
      const pre = container.querySelector('pre, code');
      return (pre?.textContent ?? '').replace(/^\s+/, '');
    };

    let timer: ReturnType<typeof setTimeout> | null = null;
    const onClick = async () => {
      const text = codeOf();
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // clipboard can be blocked in headless contexts; the label still flips,
        // exactly like the site does after calling writeText
      }
      button.style.color = 'rgb(80, 200, 120)';
      button.dataset.copied = 'true';
      const label = button.querySelector('span') ?? button;
      label.textContent = ` ${copiedLabel}`;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        button.style.color = 'var(--text-muted)';
        button.dataset.copied = 'false';
        (button.querySelector('span') ?? button).textContent = ` ${copyLabel}`;
      }, 2000);
    };

    button.addEventListener('click', onClick);
    return () => {
      button.removeEventListener('click', onClick);
      if (timer) clearTimeout(timer);
    };
  }, [copyLabel, copiedLabel]);

  return null;
}
