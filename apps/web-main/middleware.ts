import { NextResponse, type NextRequest } from 'next/server';

/**
 * 登录门。
 *
 * 之前 `app/(app)/layout.tsx` 是纯客户端外壳（只渲染 AppFrame + UserMenu），
 * 从不读会话，所以**未登录可以直接打开工作台**：
 *
 *   匿名 curl /workspace /admin /team /history /settings → 全部 200
 *
 * 数据层还有兜底（每个 API 都 requireAuth，匿名一律 401），所以泄露的只是
 * 页面骨架而不是真实数据；但 `/admin`、`/team` 这类页面本就不该匿名可见。
 *
 * 这里做两层判断：
 *   1. 连 `wangpai_token` cookie 都没有 → 直接跳 `/login`（零成本，挡掉绝大多数）
 *   2. 有 cookie 也向后端 `/api/auth/session` 核实一次，过期/伪造的 token
 *      拿不到 user 同样跳 `/login`（本地一跳 1~3ms）
 *
 * 后端不可达时**放行**：把「锁在门外」的风险留给页面里的 API 401 兜底，
 * 比因为 api 挂了导致整站登录页打转要好。
 *
 * 公开路由（about / explore / help / pricing / referral / api-docs / console /
 * login / blog / 首页）不在 PROTECTED 里，不受影响。
 */
const PROTECTED = [
  '/admin',
  '/api-access',
  '/assets',
  '/canvas',
  '/chat',
  '/ecommerce',
  '/generate',
  '/history',
  '/settings',
  '/team',
  '/tools',
  '/workspace',
];

const COOKIE_NAME = 'wangpai_token';
const API_BACKEND = process.env.API_BACKEND || 'http://127.0.0.1:3200';

function loginRedirect(req: NextRequest) {
  const rawHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim();
  const rawProto = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim();
  const isLocal = !rawHost || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);
  const base = rawHost ? `${rawProto || (isLocal ? 'http' : 'https')}://${rawHost}` : req.url;
  const url = new URL('/login', base);
  // 带上来源，登录成功后 LoginForm 仍固定去 /workspace，这里只是留个可回跳的线索
  url.searchParams.set('from', req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const cookie = req.headers.get('cookie') || '';
  if (!cookie.includes(`${COOKIE_NAME}=`)) return loginRedirect(req);

  try {
    const res = await fetch(`${API_BACKEND}/api/auth/session`, {
      headers: { cookie },
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as { user?: unknown };
    if (!data?.user) return loginRedirect(req);
  } catch {
    // 后端不可达：放行，交给页面内 API 的 401 兜底
  }
  return NextResponse.next();
}

export const config = {
  // 只匹配受保护前缀，静态资源与公开页不进这里
  matcher: ['/admin/:path*', '/api-access/:path*', '/assets/:path*', '/canvas/:path*', '/chat/:path*', '/ecommerce/:path*', '/generate/:path*', '/history/:path*', '/settings/:path*', '/team/:path*', '/tools/:path*', '/workspace/:path*'],
};
