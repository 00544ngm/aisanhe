// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: main_blogzh.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';
import type { CmsBlogContent } from '@/lib/cms';

export function BlogZhContent({ content }: { content?: CmsBlogContent }) {
  const posts = Array.isArray(content?.posts) ? content.posts.filter((post) => typeof post?.title === 'string' && typeof post?.body === 'string') : [];
  return (
    <>
      <div hidden>
      </div>
      <header style={{ position: "sticky", top: 0, zIndex: 20, background: "var(--bg-card)", borderBottom: "1px solid var(--overlay-8)", backdropFilter: "saturate(180%) blur(8px)", WebkitBackdropFilter: "saturate(180%) blur(8px)" }}>
        <div style={{ maxWidth: "1120px", margin: "0 auto", padding: "0 24px", height: "60px", display: "flex", alignItems: "center", gap: "14px" }}>
          <a style={{ display: "flex", alignItems: "center", gap: "10px", textDecoration: "none", color: "var(--text-primary)" }} href="/blog/zh">
            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "30px", height: "30px", borderRadius: "8px", background: "#111", flexShrink: 0 }}>
              <img alt="" loading="lazy" width={20} height={20} decoding="async" data-nimg="1" style={{ color: "transparent", display: "block" }} srcSet="/logo.png 1x, /logo.png 2x" src="/logo.png" />
            </span>
            <span style={{ fontSize: "17px", fontWeight: 800, letterSpacing: "-0.01em" }}>SanHe AI</span>
            <span style={{ fontSize: "13px", color: "var(--text-muted)", borderLeft: "1px solid var(--overlay-8)", paddingLeft: "10px" }}>博客</span>
          </a>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "6px" }}>
            <a style={{ fontSize: "13px", color: "var(--text-secondary)", textDecoration: "none", padding: "6px 10px", borderRadius: "8px" }} href="/blog">EN</a>
            <a href="/workspace" style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", textDecoration: "none", border: "1px solid var(--overlay-12)", borderRadius: "8px", padding: "8px 14px" }}>进入工作台</a>
          </div>
        </div>
      </header>
      <main style={{ background: "var(--bg-void)", minHeight: "60vh" }}>
        <div style={{ maxWidth: "760px", margin: "0 auto", padding: "56px 24px 96px" }}>
          <header style={{ marginBottom: "8px" }}>
            <h1 style={{ fontSize: "34px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "10px" }}>{content?.title || '博客'}</h1>
            <p style={{ fontSize: "16px", color: "var(--text-secondary)", lineHeight: 1.7 }}>{content?.description || '关于 AI 视频创作、提示词技巧与平台动态的文章。'}</p>
          </header>
          <div>
            {posts.length ? posts.map((post, index) => <article key={`${post.title}-${index}`} style={{ padding: "28px 0", borderBottom: "1px solid var(--overlay-8)" }}>
              {post.publishedAt ? <time style={{ fontSize: 12, color: "var(--text-muted)" }}>{post.publishedAt}</time> : null}
              <h2 style={{ fontSize: 22, color: "var(--text-primary)" }}>{post.title}</h2>
              {post.excerpt ? <p style={{ color: "var(--text-secondary)" }}>{post.excerpt}</p> : null}
              <p style={{ color: "var(--text-secondary)", lineHeight: 1.8, whiteSpace: "pre-wrap" }}>{post.body}</p>
            </article>) : <p style={{ color: "var(--text-muted)", padding: "40px 0" }}>还没有文章。</p>}
          </div>
        </div>
      </main>
      <footer className="bg-[#101010] text-white">
        <div className="mx-auto max-w-screen-xl px-5 py-14 sm:px-10 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.2fr_3fr]">
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <img alt="" loading="lazy" width={40} height={40} decoding="async" data-nimg="1" className="size-10 rounded-xl object-contain" style={{ color: "transparent" }} srcSet="/logo.png 1x, /logo.png 2x" src="/logo.png" />
                <span className="text-xl font-extrabold tracking-tight text-white">SanHe AI</span>
              </div>
              <p className="max-w-sm text-sm leading-[1.6] text-white/70">SanHe AI是面向创作者和团队的 AI 视频生成平台，让想象更快变成作品。</p>
              <div className="relative w-fit">
                <button type="button" aria-label="选择页脚语言" aria-haspopup="listbox" aria-expanded="false" className="inline-flex w-fit items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-white/80 hover:bg-white/5">
                  <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4">
                    <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.92 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.99 7.99 0 0 1 5.08 16zm2.95-8H5.08a7.99 7.99 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"></path>
                  </svg>
                  中文
                  <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-3 transition-transform">
                    <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z"></path>
                  </svg>
                </button>
              </div>
            </div>
            <nav className="grid grid-cols-2 gap-8 sm:grid-cols-4">
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-bold text-white">产品</h3>
                <ul className="flex flex-col gap-2">
                  <li>
                    <a href="/workspace" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">工作台</a>
                  </li>
                  <li>
                    <a href="/generate" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">AI 视频生成</a>
                  </li>
                  <li>
                    <a href="/assets" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">素材库</a>
                  </li>
                  <li>
                    <a href="/tools" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">创作工具</a>
                  </li>
                  <li>
                    <a href="/explore" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">探索作品</a>
                  </li>
                  <li>
                    <a href="/api-access" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">API 接入申请</a>
                  </li>
                  <li>
                    <a href="/api-docs" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">API 文档</a>
                  </li>
                </ul>
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-bold text-white">开始使用</h3>
                <ul className="flex flex-col gap-2">
                  <li>
                    <a href="/login" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">登录</a>
                  </li>
                  <li>
                    <a href="/login?tab=register" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">注册</a>
                  </li>
                  <li>
                    <a href="/pricing" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">价格</a>
                  </li>
                  <li>
                    <a href="/help" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">帮助中心</a>
                  </li>
                  <li>
                    <a href="/history" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">历史记录</a>
                  </li>
                  <li>
                    <a href="/settings" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">账号设置</a>
                  </li>
                </ul>
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-bold text-white">公司</h3>
                <ul className="flex flex-col gap-2">
                  <li>
                    <a href="/about" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">关于我们</a>
                  </li>
                  <li>
                    <a href="/blog" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">技术博客</a>
                  </li>
                  <li>
                    <a href="/api-docs" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">开放平台</a>
                  </li>
                  <li>
                    <a href="/api-access" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">API 接入</a>
                  </li>
                  <li>
                    <a href="/console" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">控制台</a>
                  </li>
                </ul>
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-bold text-white">资源</h3>
                <ul className="flex flex-col gap-2">
                  <li>
                    <a href="/explore" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">创意案例</a>
                  </li>
                  <li>
                    <a href="/workspace" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">画布</a>
                  </li>
                  <li>
                    <a href="/tools" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">全部工具</a>
                  </li>
                  <li>
                    <a href="/help" className="inline-flex items-center gap-2 text-xs text-white/65 hover:text-white">支持</a>
                  </li>
                </ul>
              </div>
            </nav>
          </div>
          <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
            <span>
              ©
              2026
              SanHe AI
              .
              保留所有权利。
            </span>
            <span>让想象，动起来</span>
          </div>
        </div>
      </footer>
      <div style={{ position: "fixed", top: "28px", left: "50%", transform: "translateX(-50%)", zIndex: 9999, display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", pointerEvents: "none", width: "max-content", maxWidth: "calc(100vw - 32px)" }}></div>
      </>
  );
}
