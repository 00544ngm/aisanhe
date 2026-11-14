import { ApiDocsV1Content } from '@/components/pages/ApiDocsV1Content';
import { ApiDocsV1Interactive } from '@/components/pages/ApiDocsV1Interactive';

/**
 * /api/v1/docs
 *
 * The public partner-API documentation page. It is a standalone hand-written
 * page on the live site (no application shell), so it lives in the
 * `(standalone)` route group like /blog.
 *
 * Content converted from the captured DOM (`recon/captures/apidocs_v1.html`);
 * the page's own stylesheet is `apidocs-v1.css` (captured from its <head>).
 *
 * The live page ships an inline scrollspy script that toggles .active on the nav
 * links, but the site's own Content-Security-Policy allows only 'self' and
 * nonce'd scripts, and that inline tag carries no nonce — so on the live page the
 * script never executes and no nav item is ever highlighted. Verified on
 * 2026-10: 17 nav links, `.active` count 0, plus the CSP header on this URL
 * (`script-src 'self' 'nonce-…'`). The replica therefore omits the effect, which
 * is what the page actually does.
 *
 * The two sibling resources are served verbatim from public/:
 *   /api/v1/docs.md          (text/markdown, 36 KB)
 *   /api/v1/docs/playground  (single-file HTML download, 35 KB)
 */
export default function Page() {
  return (
    <>
      <ApiDocsV1Content />
      <ApiDocsV1Interactive />
    </>
  );
}
