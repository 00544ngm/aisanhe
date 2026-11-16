// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_workspace.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
/* eslint-disable */
import * as React from 'react';
import { MosaicImage } from '@/components/ui/MosaicImage';
import { MediaThumb } from '@/components/pages/MediaThumb';

export function WorkspaceContent({
  userName = '',
  userEmail = '',
  recent = [],
  projects = [],
  news = [],
  hero = null,
}: {
  userName?: string;
  userEmail?: string;
  recent?: Array<{ id: string; title?: string; thumbUrl?: string | null; resultUrl?: string | null; kind?: string; badge?: string }>;
  projects?: Array<{ id: string; name?: string; count?: number }>;
  news?: Array<{ id: string; title?: string; body?: string; image?: string | null; createdAt?: string }>;
  hero?: { prompt?: string; model?: string; price?: string; cta?: string } | null;
}) {
  const heroPrompt = hero?.prompt || '身穿迷你宇航';
  const heroModel = hero?.model || '官方特价minimax h3 2k画质 1.9r';
  const heroPrice = hero?.price || '19 币';
  const heroCta = hero?.cta || '前往生成视频页面 →';
  const fallbackNews = [
    { id: 'f1', title: '渠道通知', body: 'wan3 按条计算的 晚上12点刷新额度', image: null, createdAt: '2026-10-14T19:51:33' },
    { id: 'f2', title: '新增功能', body: '新增一个功能 视频增强提升画质和帧率 720-4k 帧率24/60帧 还有风格选择 场景选择', image: '/news/video-upscale.png', createdAt: '2026-10-14T19:45:10' },
    { id: 'f3', title: 'wan3备用路线', body: '新上一个备用路线 Wan3线路1 生成很快 不卡单', image: '/news/wan3-backup.png', createdAt: '2026-10-13T17:59:04' },
    { id: 'f4', title: '快速渠道wan3', body: '新增一个wan3渠道 生成速度很快很快 5分钟左右出视频 720/1080一口价', image: '/news/wan3-fast.png', createdAt: '2026-10-12T21:45:59' },
  ];
  const newsItems = (news.length ? news : fallbackNews).slice(0, 6);
  const newsDate = (v?: string) => {
    const d = new Date(String(v || ''));
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  return (
    <>
      <div className="assets-shell">
        <div className="assets-work-main assets-work-standalone workspace-work-main">
          <div className="assets-scroll-area">
            <div className="workspace-content-stack" style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
              <div className="workspace-command-grid">
                <div className="workspace-command-side">
                  <div className="workspace-side-card" style={{ background: "var(--bg-card)", borderRadius: "14px", padding: "24px", display: "flex", flexDirection: "column", height: "320px" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
                      <a href="/history" style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "var(--text-primary)", textDecoration: "none", fontSize: "14px", fontWeight: 600 }}>
                        <span aria-hidden="true" style={{ width: "3px", height: "13px", borderRadius: "2px", background: "var(--accent-pink)", flexShrink: 0 }}></span>
                        我的项目
                        <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true">
                          <path d="m9 18 6-6-6-6"></path>
                        </svg>
                      </a>
                      <button type="button" data-workspace-new-project="1" aria-label="创建项目" style={{ width: "28px", height: "28px", borderRadius: "6px", border: "1px solid var(--border)", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--text-secondary)" }}>
                        <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                          <path d="M5 12h14"></path>
                          <path d="M12 5v14"></path>
                        </svg>
                      </button>
                    </div>
                    <div className="slim-scroll workspace-projects-list">
                      <a href="/history" style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 6px", borderRadius: "8px", color: "var(--text-primary)", textDecoration: "none", fontSize: "14px" }}>
                        <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="#ff58ae" stroke="#ff58ae" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-square" aria-hidden="true">
                          <rect width={18} height={18} x="3" y="3" rx="2"></rect>
                        </svg>
                        <span style={{ flex: "1 1 0%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>个人</span>
                        <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-lock" aria-hidden="true">
                          <rect width={18} height={11} x="3" y="11" rx="2" ry="2"></rect>
                          <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                        </svg>
                      </a>
                      {projects.map((pj) => (
                        <a key={pj.id} href={`/history?project=${pj.id}`} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 6px", borderRadius: "8px", color: "var(--text-primary)", textDecoration: "none" }}>
                          <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#4f8cff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                          </svg>
                          <span style={{ flex: "1 1 0%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pj.name || '未命名项目'}</span>
                          {typeof pj.count === 'number' ? (
                            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{pj.count}</span>
                          ) : null}
                        </a>
                      ))}
                      {projects.length === 0 ? (
                        <div style={{ padding: "8px 6px", fontSize: "12px", color: "var(--text-muted)" }}>还没有项目，点右上角 + 创建。</div>
                      ) : null}
                    </div>
                    <button type="button" style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 6px", borderRadius: "8px", color: "var(--text-primary)", textDecoration: "none", fontSize: "14px", background: "transparent", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", cursor: "pointer", width: "100%", textAlign: "left", fontFamily: "inherit" }}>
                      <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="rgb(80, 80, 220)" stroke="rgb(80, 80, 220)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-square" aria-hidden="true">
                        <rect width={18} height={18} x="3" y="3" rx="2"></rect>
                      </svg>
                      <span style={{ flex: "1 1 0%" }}>团队项目</span>
                      <span style={{ padding: "2px 8px", borderRadius: "10px", background: "var(--accent-pink)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.4px" }}>升级</span>
                      <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-users" aria-hidden="true">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
                        <path d="M16 3.128a4 4 0 0 1 0 7.744"></path>
                        <path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>
                        <circle cx="9" cy="7" r="4"></circle>
                      </svg>
                    </button>
                  </div>
                </div>
                <section style={{ textAlign: "center", padding: "28px 16px 0px" }}>
                  <style dangerouslySetInnerHTML={{ __html: "\n@keyframes text-morph-rotate-_r_0_ {\n  0% {\n    opacity: 0;\n    filter: blur(20px);\n    transform: translate(-50%, -50%) scale(0.8);\n  }\n  14.2857% {\n    opacity: 1;\n    filter: blur(0);\n    transform: translate(-50%, -50%) scale(1);\n  }\n  50.0000% {\n    opacity: 1;\n    filter: blur(0);\n    transform: translate(-50%, -50%) scale(1);\n  }\n  64.2857%, 100% {\n    opacity: 0;\n    filter: blur(20px);\n    transform: translate(-50%, -50%) scale(1.2);\n  }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .text-morph-word-_r_0_ {\n    animation: none !important;\n    opacity: 0 !important;\n    filter: none !important;\n    transform: translate(-50%, -50%) scale(1) !important;\n  }\n\n  .text-morph-first-_r_0_ {\n    opacity: 1 !important;\n  }\n}\n" }} />
                  <svg aria-hidden="true" focusable="false" style={{ position: "absolute", width: "0px", height: "0px", pointerEvents: "none" }}>
                    <defs>
                      <filter id="text-morph-filter-_r_0_">
                        <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 25 -9" result="goo"></feColorMatrix>
                        <feComposite in="SourceGraphic" in2="goo" operator="atop"></feComposite>
                      </filter>
                    </defs>
                  </svg>
                  <h1 aria-label={`早上好，${userName || '创作者'}。今天想创作点什么？`} style={{ position: "relative", width: "100%", height: "67px", margin: "0px 0px 22px", display: "flex", justifyContent: "center", alignItems: "center", overflow: "hidden", userSelect: "none", color: "var(--text-primary)", fontSize: "clamp(22px, 2vw, 26px)", fontWeight: 600, lineHeight: 1.2, letterSpacing: "-0.01em" }}>
                    <span aria-hidden="true" style={{ position: "relative", display: "inline-flex", justifyContent: "center", alignItems: "center", minHeight: "1.2em", filter: "url(\"#text-morph-filter-_r_0_\")" }}>
                      <span style={{ visibility: "hidden", display: "inline-block", whiteSpace: "nowrap" }}>早上好，{userName || '创作者'}</span>
                      <span className="text-morph-word-_r_0_ text-morph-first-_r_0_" style={{ position: "absolute", top: "50%", left: "50%", opacity: 0, whiteSpace: "nowrap", animation: "5.6s ease-in-out 0s infinite normal none running text-morph-rotate-_r_0_", willChange: "opacity, filter, transform" }}>早上好，{userName || '创作者'}</span>
                      <span className="text-morph-word-_r_0_" style={{ position: "absolute", top: "50%", left: "50%", opacity: 0, whiteSpace: "nowrap", animation: "5.6s ease-in-out 2.8s infinite normal none running text-morph-rotate-_r_0_", willChange: "opacity, filter, transform" }}>今天想创作点什么？</span>
                    </span>
                  </h1>
                  <div className="workspace-hero-deck is-demo" role="link" tabIndex={0} aria-label={heroCta} style={{ maxWidth: "680px", margin: "0px auto", display: "flex", flexDirection: "column", gap: "12px", height: "320px", padding: "14px", borderRadius: "16px", background: "var(--bg-elevated)", textAlign: "left" }}>
                    <span className="wp-hero-demo-badge">演示</span>
                    <div className="wp-seg">
                      <label>
                        <input type="radio" value="video" checked readOnly name="wp-hero-gentype" />
                        <span>视频</span>
                      </label>
                      <label>
                        <input type="radio" value="image" readOnly name="wp-hero-gentype" />
                        <span>图片</span>
                      </label>
                      <span className="wp-seg-slider" aria-hidden="true"></span>
                    </div>
                    <div className="workspace-hero-well" aria-hidden="true">
                      <textarea readOnly tabIndex={-1} rows={2} placeholder={heroPrompt} defaultValue={heroPrompt} style={{ width: "100%", resize: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", outline: "none", background: "transparent", fontSize: "15px", lineHeight: 1.5, color: "var(--text-primary)", fontFamily: "inherit", flex: "1 1 0%", minHeight: "52px", padding: "10px 12px" }}></textarea>
                    </div>
                    <div aria-hidden="true" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "12px" }}>
                      <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                        <div className="wp-hero-models">
                          <span className="wp-hero-models-label">模型</span>
                          <span className="wp-hero-model-trigger">
                            <span className="wp-hero-model-name">{heroModel}</span>
                            <span className="wp-hero-model-price">{heroPrice}</span>
                          </span>
                        </div>
                      </div>
                      <div className="wp-cta-frame">
                        <div className="wp-cta">
                          <div className="wp-cta-light"></div>
                          <div className="wp-cta-layer" style={{ animationDelay: "0s", animationDuration: "25s" }}></div>
                          <div className="wp-cta-layer" style={{ animationDelay: "0.15s", animationDuration: "15.9s" }}></div>
                          <div className="wp-cta-layer" style={{ animationDelay: "0.53s", animationDuration: "26.4s" }}></div>
                          <div className="wp-cta-layer" style={{ animationDelay: "0.45s", animationDuration: "17.8s" }}></div>
                          <div className="wp-cta-layer" style={{ animationDelay: "1.6s", animationDuration: "19.2s" }}></div>
                          <div className="wp-cta-layer" style={{ animationDelay: "1.6s", animationDuration: "29.2s" }}></div>
                          <div className="wp-cta-layer" style={{ animationDelay: "1.6s", animationDuration: "20.2s" }}></div>
                          <button type="button" tabIndex={-1} className="wp-cta-btn">{heroCta}</button>
                          <div className="wp-cta-overlay" aria-hidden="true">{heroCta}</div>
                          <span className="wp-cta-label" aria-hidden="true">{heroCta}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="wp-hero-demo-caption">演示动画 · 点击进入创作页生成</p>
                </section>
                <div className="workspace-command-side">
                  <section className="workspace-side-card" style={{ background: "var(--bg-card)", borderRadius: "14px", padding: "24px", height: "320px", display: "flex", flexDirection: "column" }}>
                    <h2 style={{ display: "flex", alignItems: "center", gap: "8px", margin: "0px 0px 16px", fontSize: "14px", fontWeight: 600, color: "var(--text-primary)" }}>
                      <span aria-hidden="true" style={{ width: "3px", height: "13px", borderRadius: "2px", background: "var(--accent-pink)", flexShrink: 0 }}></span>
                      最新动态
                    </h2>
                    <div className="slim-scroll workspace-news-list">
                      {newsItems.map((n) => (
                        <button key={n.id} type="button" className="workspace-news-row">
                          {n.image ? (
                            <img alt={n.title || ''} src={n.image} style={{ width: "56px", height: "56px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />
                          ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="var(--accent-pink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-megaphone" aria-hidden="true" style={{ flexShrink: 0, marginTop: "3px" }}>
                              <path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"></path>
                              <path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"></path>
                              <path d="M8 6v8"></path>
                            </svg>
                          )}
                          <div style={{ minWidth: "0px" }}>
                            <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>{n.title}</div>
                            <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{n.body}</div>
                            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "5px" }}>{newsDate(n.createdAt)}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
              <section>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "4px" }}>
                  <a href="/assets" style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "var(--text-primary)", textDecoration: "none", fontSize: "16px", fontWeight: 600 }}>
                    <span aria-hidden="true" style={{ width: "3px", height: "14px", borderRadius: "2px", background: "var(--accent-pink)", flexShrink: 0 }}></span>
                    最近作品
                    <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true">
                      <path d="m9 18 6-6-6-6"></path>
                    </svg>
                  </a>
                  <a href="/assets" style={{ fontSize: "12.5px", color: "var(--text-secondary)", textDecoration: "none" }}>查看全部</a>
                </div>
                {recent.length ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 222px))", gap: "12px", marginTop: "12px" }}>
                    {recent.map((it, i) => {
                      /* 视频记录不能当图片渲染：后端从来没生成过 thumbUrl，
                         src 会落到 resultUrl（.mp4），<img> 无法解码视频 → 整块黑。
                         统一交给 MediaThumb（客户端组件）按类型分流：
                         它会给 <video> 加 preload=metadata + #t=0.1 画出首帧。
                         注意这里必须是客户端组件 —— 本文件是服务端组件，
                         直接写 <video onMouseEnter=...> 会报 "Event handlers cannot be passed"。 */
                      const media = it.thumbUrl || it.resultUrl || '';
                      return (
                        <div key={it.id || `recent-${i}`} style={{ position: "relative", width: "100%", aspectRatio: "1 / 1", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                          <MediaThumb className="work-tile-image" alt={it.title || ""} src={media} kind={it.kind} />
                          <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>{it.kind || "作品"}</span>
                          <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>{it.badge || ""}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ marginTop: "12px", padding: "32px 20px", borderRadius: "14px", border: "1px dashed var(--border)", color: "var(--text-secondary)", fontSize: "13px", textAlign: "center" }}>
                    还没有作品，去生成页做第一张吧。
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
