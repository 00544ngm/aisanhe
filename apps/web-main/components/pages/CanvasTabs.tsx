'use client';

import * as React from 'react';

/**
 * Tab state machine for 无限画布 (`/canvas`).
 *
 * The live page keeps one scroll area and swaps its content between 我的空间 /
 * 已分享 / 模板; the two non-default tabs render empty panels, which were
 * captured after clicking each tab
 * (`recon/captures/d_canvas_shared.html`, `d_canvas_templates.html`).
 *
 * This wires the captured tab buttons (`spaces_tab__Fqsat` inside
 * `spaces_tabs__vlzI8`) to the views rendered by CanvasContent
 * (`[data-space-view]`), keeps the active pill in sync, and mirrors the choice
 * in the URL (`?tab=`) so a tab can be linked to directly.
 */
const TABS: Array<{ key: string; view: string }> = [
  { key: 'spaces', view: 'spaces' },
  { key: 'shared', view: 'shared' },
  { key: 'templates', view: 'templates' },
];

export function CanvasTabs() {
  React.useEffect(() => {
    const tablist = document.querySelector('.spaces_tabs__vlzI8');
    if (!tablist || tablist.getAttribute('data-wired') === '1') return;
    tablist.setAttribute('data-wired', '1');

    const buttons = Array.from(tablist.querySelectorAll<HTMLButtonElement>('.spaces_tab__Fqsat'));
    const views = Array.from(document.querySelectorAll<HTMLElement>('[data-space-view]'));
    if (!buttons.length || !views.length) return;

    const show = (key: string, sync = true) => {
      views.forEach((view) => {
        view.hidden = view.dataset.spaceView !== key;
      });
      buttons.forEach((btn, index) => {
        const target = TABS[index]?.key ?? TABS[0].key;
        const active = target === key;
        btn.classList.toggle('spaces_tabActive__cFG3g', active);
        btn.setAttribute('aria-selected', String(active));
      });
      if (sync) {
        const url = new URL(window.location.href);
        if (key === 'spaces') url.searchParams.delete('tab');
        else url.searchParams.set('tab', key);
        window.history.replaceState(null, '', url.toString());
      }
    };

    const onClick = (index: number) => () => show(TABS[index]?.key ?? 'spaces');
    const handlers = buttons.map((btn, index) => {
      const handler = onClick(index);
      btn.addEventListener('click', handler);
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(index === 0));
      return { btn, handler };
    });

    const initial = new URL(window.location.href).searchParams.get('tab');
    show(TABS.some((t) => t.key === initial) ? (initial as string) : 'spaces', false);

    return () => {
      handlers.forEach(({ btn, handler }) => btn.removeEventListener('click', handler));
      tablist.removeAttribute('data-wired');
    };
  }, []);

  return null;
}
