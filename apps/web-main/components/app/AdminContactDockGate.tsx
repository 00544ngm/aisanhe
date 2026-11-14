'use client';

/**
 * Route gate for the floating contact dock.
 *
 * The official canvas editor is a full-bleed surface: its bodyText has no
 * "在线客服 / 客服在线" entry. Locally the dock is mounted globally in
 * app/layout.tsx, so it leaks onto /canvas. Gate it by pathname instead of
 * removing it everywhere (every other page still needs it).
 */
import { usePathname } from 'next/navigation';
import { AdminContactDock } from '@/components/AdminContactDock';

export function AdminContactDockGate() {
  const pathname = usePathname() || '';
  if (pathname.startsWith('/canvas')) return null;
  return <AdminContactDock />;
}
