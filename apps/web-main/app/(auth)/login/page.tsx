import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/pages/LoginForm';
import { resolveSession } from '@/lib/server-data';

/**
 * /login —— 独立登录页（无应用壳）
 *
 * 与改造前的区别：
 *   1. 从 `(app)` 分组挪到 `(auth)` 分组，不再渲染 AppFrame 的侧边栏/顶栏；
 *   2. 不再挂 `LoginContent`（那是"登录态下抓的线上工作台 DOM"，对匿名访客是错的背景）；
 *   3. 登录表单居中成卡片，而不是浮在右下角的浮层。
 *
 * 已登录访客仍然直接送工作台（与线上一致）。
 * 强制动态渲染 + `Cache-Control: no-store`（见 next.config.mjs），避免登录页 HTML 被缓存。
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '登录 · SanHe AI',
  description: '登录或注册SanHe AI账号。',
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const cookieStore = await cookies();
  const session = await resolveSession(cookieStore.toString());
  if (session.user) redirect('/workspace');

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 22,
        padding: '48px 20px',
        background:
          'linear-gradient(180deg, rgba(10,12,10,.72), rgba(10,12,10,.86)), url(/media/hero/hero-1-poster.webp) center/cover no-repeat, var(--bg-base, #0b0b0f)',
        color: 'var(--text-primary, #e6e6e6)',
      }}
    >
      <Link
        href="/"
        aria-label="返回首页"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          textDecoration: 'none',
          color: 'inherit',
          fontSize: 20,
          fontWeight: 700,
          letterSpacing: '.5px',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 30,
            height: 30,
            borderRadius: 9,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--accent-pink, #ff58ae)',
            color: '#fff',
            fontSize: 15,
            fontWeight: 800,
          }}
        >
          三
        </span>
        SanHe AI
      </Link>

      <div style={{ textAlign: 'center', lineHeight: 1.6 }}>
        <div style={{ fontSize: 20, fontWeight: 600 }}>登录后开始创作</div>
        <div style={{ fontSize: 13, opacity: 0.6, marginTop: 4 }}>
          一句话生成视频与图片，作品和记录都留在同一个工作台
        </div>
      </div>

      <LoginForm variant="page" />

      <div style={{ fontSize: 12, opacity: 0.5 }}>
        继续即表示同意本站服务条款与隐私政策 ·{' '}
        <Link href="/" style={{ color: 'inherit', textDecoration: 'underline' }}>
          先随便逛逛
        </Link>
      </div>
    </main>
  );
}
