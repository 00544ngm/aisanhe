import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { AuthProvider } from '@/lib/auth';
import { LanguageProvider } from '@/lib/lang';
import { resolveSession } from '@/lib/server-data';
import { CookieBanner } from '@/components/CookieBanner';
import { AdminContactDockGate } from '@/components/app/AdminContactDockGate';
import { UpdateWatcher } from '@/components/app/UpdateWatcher';

export const metadata: Metadata = {
  title: 'SanHe AI - 让想象，动起来 | AI视频生成平台',
  description:
    'SanHe AI是面向创作者和团队的AI视频生成平台，支持文生视频、图生视频、创意分镜、素材管理和团队工作流。',
  keywords: 'SanHe AI,AI视频生成,文生视频,图生视频,AIGC,AI创作,视频生成器',
  openGraph: {
    title: 'SanHe AI - 让想象，动起来',
    description: '用SanHe AI把文字、图片和分镜快速变成电影感视频作品。',
    locale: 'zh_CN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SanHe AI - 让想象，动起来',
    description: '用SanHe AI把文字、图片和分镜快速变成电影感视频作品。',
  },
  icons: {
    icon: [{ url: '/icon', type: 'image/png', sizes: '256x256' }],
    apple: [{ url: '/apple-icon', type: 'image/png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

const THEME_SCRIPT = `(function(){try{var s=localStorage.getItem('wangpai.theme');if(s!=='dark'&&s!=='light')s=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.dataset.theme=s;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const session = await resolveSession(cookieStore.toString());

  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className="__variable_64f856 bg-surface-0 h-full antialiased"
      data-theme="light"
    >
      <body className="min-h-full flex flex-col font-sans" style={{ '--sidebar-w': '224px' } as React.CSSProperties}>
        {/*
          The site's compiled stylesheets are shipped byte-for-byte (they contain
          both the Tailwind v4 utility layer and the CSS-module class names the
          markup relies on). They are loaded as plain stylesheets in the same
          order the original document links them.
        */}
        <link rel="stylesheet" href="/css/4d83b80094d83860.css" precedence="site" />
        <link rel="stylesheet" href="/css/a12984b44b854614.css" precedence="site" />
        <link rel="stylesheet" href="/css/c5ec38335b980c41.css" precedence="site" />
        <link rel="stylesheet" href="/css/31d985d86074b950.css" precedence="site" />
        <link rel="stylesheet" href="/css/a0b7772ab06d2484.css" precedence="site" />
        <link rel="stylesheet" href="/css/aa7024acfad4416a.css" precedence="site" />
        <link rel="stylesheet" href="/css/fb4e3e818e6766da.css" precedence="site" />
        <link rel="stylesheet" href="/css/046d220a3cca0cd9.css" precedence="site" />
        <link rel="stylesheet" href="/css/11270f555a00b52b.css" precedence="site" />
        <link rel="stylesheet" href="/css/2b75a68aea8965db.css" precedence="site" />
        <link rel="stylesheet" href="/css/521f6f51d64891ea.css" precedence="site" />
        <link rel="stylesheet" href="/css/5b128fe11fe5f42d.css" precedence="site" />
        <link rel="stylesheet" href="/css/6799faf3dff0dc65.css" precedence="site" />
        <link rel="stylesheet" href="/css/ae60f691bbe85732.css" precedence="site" />
        <link rel="stylesheet" href="/css/da86e8749fb35483.css" precedence="site" />
        <link rel="stylesheet" href="/css/fc056a68e0a93a18.css" precedence="site" />
        <link rel="stylesheet" href="/replica-overrides.css?v=20261217h" precedence="replica" />
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <LanguageProvider initialLang="中文">
          <AuthProvider initialUser={session.user}>
            {children}
            <CookieBanner />
            <AdminContactDockGate />
            <UpdateWatcher />
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
