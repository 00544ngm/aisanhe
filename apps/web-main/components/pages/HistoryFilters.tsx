'use client';

import * as React from 'react';

/**
 * Filter state machine for 我的项目 (`/history`).
 *
 * The live page has a `role="tablist"` kind filter (全部 / 个人 / 团队) next to a
 * search field, and shows an empty panel when nothing matches. Clicking 团队 on
 * the live account renders only that panel (`recon/captures/d_history_team.html`),
 * because the account owns no team projects.
 *
 * This wires:
 *   - the kind filter → `is-active` + `aria-selected`, filtering the project
 *     cards (every captured card belongs to 个人; the 团队 tab shows the empty
 *     panel, exactly as the live page did);
 *   - the search field → case-insensitive title filter, same as the live field;
 *   - the URL (`?kind=personal|team&q=`) so a filtered view is linkable.
 */
type Kind = 'all' | 'personal' | 'team';

const KIND_BY_LABEL: Record<string, Kind> = {
  全部: 'all',
  个人: 'personal',
  团队: 'team',
};

export function HistoryFilters() {
  React.useEffect(() => {
    const tablist = document.querySelector<HTMLElement>('.projects-work-kind-filter');
    const grid = document.querySelector<HTMLElement>('.projects-work-card-grid');
    if (!tablist || !grid || tablist.dataset.wired === '1') return;
    tablist.dataset.wired = '1';

    const buttons = Array.from(tablist.querySelectorAll<HTMLButtonElement>('button[role="tab"]'));
    const empty = document.querySelector<HTMLElement>('.projects-work-empty-panel');
    const search = document.querySelector<HTMLInputElement>('.projects-work-toolbar-search input');

    const cards = Array.from(grid.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && !el.classList.contains('projects-work-new-card'),
    );
    // the captured projects are the account's own; none is a team project
    cards.forEach((card) => {
      card.dataset.kind = card.dataset.kind ?? 'personal';
    });

    let kind: Kind = 'all';
    let query = '';

    const apply = () => {
      let visible = 0;
      for (const card of cards) {
        const cardKind = (card.dataset.kind ?? 'personal') as Kind;
        const matchesKind = kind === 'all' || cardKind === kind;
        const title = (card.textContent ?? '').toLowerCase();
        const matchesQuery = !query || title.includes(query);
        const show = matchesKind && matchesQuery;
        card.hidden = !show;
        if (show) visible++;
      }
      if (empty) empty.hidden = visible > 0;
    };

    const syncUrl = () => {
      const url = new URL(window.location.href);
      if (kind === 'all') url.searchParams.delete('kind');
      else url.searchParams.set('kind', kind);
      if (query) url.searchParams.set('q', query);
      else url.searchParams.delete('q');
      window.history.replaceState(null, '', url.toString());
    };

    const onTabClick = (button: HTMLButtonElement) => () => {
      kind = KIND_BY_LABEL[button.textContent?.trim() ?? ''] ?? 'all';
      buttons.forEach((btn) => {
        const active = btn === button;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      apply();
      syncUrl();
    };

    const handlers = buttons.map((button) => {
      const handler = onTabClick(button);
      button.addEventListener('click', handler);
      return { button, handler };
    });

    const onSearch = () => {
      query = (search?.value ?? '').trim().toLowerCase();
      apply();
      syncUrl();
    };
    search?.addEventListener('input', onSearch);

    const params = new URL(window.location.href).searchParams;
    const initialKind = (params.get('kind') as Kind | null) ?? 'all';
    const initialButton = buttons.find((b) => KIND_BY_LABEL[b.textContent?.trim() ?? ''] === initialKind);
    if (initialButton) initialButton.click();
    if (search && params.get('q')) {
      search.value = params.get('q') as string;
      onSearch();
    }

    return () => {
      handlers.forEach(({ button, handler }) => button.removeEventListener('click', handler));
      search?.removeEventListener('input', onSearch);
      tablist.removeAttribute('data-wired');
    };
  }, []);

  return null;
}
