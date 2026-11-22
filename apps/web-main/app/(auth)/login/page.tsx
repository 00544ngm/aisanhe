import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/pages/LoginForm';
import { LoginIntroGate } from '@/components/pages/LoginIntroGate';
import { resolveSession } from '@/lib/server-data';

/**
 * /login —— 独立登录页（无应用壳）
 *
 * 布局：左右分栏
 *   左：深色面板，返回链接 + 品牌 + 表单 + 条款
 *   右：首页同款视频（hero-1）当背景，弱化遮罩，纯视觉
 * 窄屏（<860px）隐藏右栏，只留表单 —— 视频在手机上既费流量又没意义。
 *
 * 已登录访客仍然直接送工作台（与线上一致）。
 * 强制动态渲染 + `Cache-Control: no-store`（见 next.config.mjs），避免登录页 HTML 被缓存。
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '登录 · SanHe AI',
  description: '登录或注册 SanHe AI 账号。',
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; auth?: string }>;
}) {
  const cookieStore = await cookies();
  const session = await resolveSession(cookieStore.toString());
  if (session.user) redirect('/workspace');

  /* 首页点「注册」会带 ?tab=register 过来（见 lib/auth-modal.ts 的 openAuth）。
     兼容一下老的 ?auth=register 写法，外部链接可能还在用。 */
  const sp = (await searchParams) ?? {};
  const wantRegister = sp.tab === 'register' || sp.auth === 'register';

  return (
    <main className="login-split">
      {/* 首页 → 登录页 的过渡：先播点亮动画，再露出表单 */}
      <LoginIntroGate />
      {/* ---------------- 左：表单 ---------------- */}
      <section className="login-split__pane">
        <Link href="/" className="login-split__back" aria-label="返回首页">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
          返回首页
        </Link>

        <div className="login-split__body">
          {/* 品牌：固定 SANHE AI。这里以前是抓取站点留下的名字，容易串到别的品牌上。 */}
          <Link href="/" className="login-split__brand" aria-label="SanHe AI 首页">
            <span className="login-split__mark" aria-hidden="true">三</span>
            <span>SANHE AI</span>
          </Link>

          <div className="login-split__intro">
            <h1>登录后开始创作</h1>
            <p>一句话生成视频与图片，作品和记录都留在同一个工作台</p>
          </div>

          <LoginForm variant="page" initialTab={wantRegister ? 'register' : 'login'} />

          <div className="login-split__legal">
            继续即表示同意本站服务条款与隐私政策 ·{' '}
            <Link href="/">先随便逛逛</Link>
          </div>
        </div>

        <div className="login-split__foot">© 2025-2026 SANHE AI · 保留所有权利</div>
      </section>

      {/* ---------------- 右：视频 ---------------- */}
      <aside className="login-split__visual" aria-hidden="true">
        <video
          className="login-split__video"
          src="/api/landing-video/hero-1?inline=1"
          poster="/media/hero/hero-1-poster.webp"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
        />
        <span className="login-split__veil" />
      </aside>
    </main>
  );
}
