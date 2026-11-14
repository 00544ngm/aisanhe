/**
 * Layout for pages that bring their own chrome.
 *
 * The blog ships its own sticky header and footer (captured with the page) and
 * has no application sidebar, so it must not be wrapped in the app shell or the
 * marketing layout.
 */
export default function StandaloneLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
