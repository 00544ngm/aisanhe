'use client';

import * as React from 'react';

/**
 * Workspace interactions (`/workspace`).
 *
 * The hero deck is not a form: the live markup is
 * `div.workspace-hero-deck.is-demo[role="link"][tabindex="0"]` whose
 * `aria-label` already reads 「前往生成视频页面 →」, its `.wp-seg` radios are
 * decorative (`.workspace-hero-deck .wp-seg { pointer-events: none }` in the
 * site stylesheet) and the textarea is `readonly aria-hidden`. Clicking it
 * navigates to the generator:
 *
 *   captured: https://wangpaiai.com/generate?type=video&model=wp_eff197dab335
 *   (recon/tasks_workspace.json → d_ws_deck)
 *
 * The replica reproduces the click/keyboard navigation and the `type=video`
 * parameter. The `model=` id is the model the demo animation happened to be
 * showing at crawl time and rotates on a timer, so it is not part of the
 * captured DOM and is left out (documented in README §限制).
 *
 * Clicking 团队项目 was captured too (`d_ws_team`) and changes nothing for this
 * account — no dialog, no navigation, no DOM change — so it stays inert.
 */
export function WorkspaceInteractive() {
  React.useEffect(() => {
    const deck = document.querySelector<HTMLElement>('.workspace-hero-deck');
    if (!deck || deck.dataset.wired === '1') return;
    deck.dataset.wired = '1';

    const go = () => {
      window.location.href = '/generate?type=video';
    };
    const onClick = () => go();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        go();
      }
    };

    deck.addEventListener('click', onClick);
    deck.addEventListener('keydown', onKey);
    deck.setAttribute('role', 'link');
    if (!deck.hasAttribute('tabindex')) deck.setAttribute('tabindex', '0');

    return () => {
      deck.removeEventListener('click', onClick);
      deck.removeEventListener('keydown', onKey);
      deck.removeAttribute('data-wired');
    };
  }, []);

  return null;
}
