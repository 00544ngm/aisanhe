'use client';

import { AppFrame } from '@/components/app/AppFrame';
import { UserMenu } from '@/components/app/UserMenu';

/**
 * Layout for the re-implemented application routes.
 *
 * The live product wraps every logged-in page in the same shell: a fixed
 * sidebar (SidebarNavFrame), a sticky context topbar with the coin balance and
 * avatar, and the app-shell-main scroll container. AppFrame reproduces that
 * shell in React so the sidebar, theme switch and collapse behaviour work.
 *
 * Routes that have not been converted yet are still served from the captured
 * renders via the beforeFiles rewrites in next.config.mjs and never reach this
 * layout.
 */
export default function AppGroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppFrame>
      {children}
            <UserMenu />
    </AppFrame>
  );
}
