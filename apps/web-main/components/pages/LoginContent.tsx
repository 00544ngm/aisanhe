// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_login.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
/* eslint-disable */
import * as React from 'react';

export function LoginContent({ userName = '', userEmail = '' }: { userName?: string; userEmail?: string }) {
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
                      <button type="button" aria-label="创建项目" style={{ width: "28px", height: "28px", borderRadius: "6px", border: "1px solid var(--border)", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--text-secondary)" }}>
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
                  <style dangerouslySetInnerHTML={{ __html: "\n@keyframes text-morph-rotate-_r_2_ {\n  0% {\n    opacity: 0;\n    filter: blur(20px);\n    transform: translate(-50%, -50%) scale(0.8);\n  }\n  14.2857% {\n    opacity: 1;\n    filter: blur(0);\n    transform: translate(-50%, -50%) scale(1);\n  }\n  50.0000% {\n    opacity: 1;\n    filter: blur(0);\n    transform: translate(-50%, -50%) scale(1);\n  }\n  64.2857%, 100% {\n    opacity: 0;\n    filter: blur(20px);\n    transform: translate(-50%, -50%) scale(1.2);\n  }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .text-morph-word-_r_2_ {\n    animation: none !important;\n    opacity: 0 !important;\n    filter: none !important;\n    transform: translate(-50%, -50%) scale(1) !important;\n  }\n\n  .text-morph-first-_r_2_ {\n    opacity: 1 !important;\n  }\n}\n" }} />
                  <svg aria-hidden="true" focusable="false" style={{ position: "absolute", width: "0px", height: "0px", pointerEvents: "none" }}>
                    <defs>
                      <filter id="text-morph-filter-_r_2_">
                        <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 25 -9" result="goo"></feColorMatrix>
                        <feComposite in="SourceGraphic" in2="goo" operator="atop"></feComposite>
                      </filter>
                    </defs>
                  </svg>
                  <h1 aria-label={`早上好，${userName || '创作者'}。今天想创作点什么？`} style={{ position: "relative", width: "100%", height: "67px", margin: "0px 0px 22px", display: "flex", justifyContent: "center", alignItems: "center", overflow: "hidden", userSelect: "none", color: "var(--text-primary)", fontSize: "clamp(22px, 2vw, 26px)", fontWeight: 600, lineHeight: 1.2, letterSpacing: "-0.01em" }}>
                    <span aria-hidden="true" style={{ position: "relative", display: "inline-flex", justifyContent: "center", alignItems: "center", minHeight: "1.2em", filter: "url(\"#text-morph-filter-_r_2_\")" }}>
                      <span style={{ visibility: "hidden", display: "inline-block", whiteSpace: "nowrap" }}>早上好，{userName || '创作者'}</span>
                      <span className="text-morph-word-_r_2_ text-morph-first-_r_2_" style={{ position: "absolute", top: "50%", left: "50%", opacity: 0, whiteSpace: "nowrap", animation: "5.6s ease-in-out 0s infinite normal none running text-morph-rotate-_r_2_", willChange: "opacity, filter, transform" }}>早上好，{userName || '创作者'}</span>
                      <span className="text-morph-word-_r_2_" style={{ position: "absolute", top: "50%", left: "50%", opacity: 0, whiteSpace: "nowrap", animation: "5.6s ease-in-out 2.8s infinite normal none running text-morph-rotate-_r_2_", willChange: "opacity, filter, transform" }}>今天想创作点什么？</span>
                    </span>
                  </h1>
                  <div className="workspace-hero-deck is-demo" role="link" tabIndex={0} aria-label="前往生成视频页面 →" style={{ maxWidth: "680px", margin: "0px auto", display: "flex", flexDirection: "column", gap: "12px", height: "320px", padding: "14px", borderRadius: "16px", background: "var(--bg-elevated)", textAlign: "left" }}>
                    <span className="wp-hero-demo-badge">演示</span>
                    <div className="wp-seg">
                      <label>
                        <input type="radio" value="video" checked readOnly tabIndex={-1} name="wp-hero-gentype" />
                        <span>视频</span>
                      </label>
                      <label>
                        <input type="radio" value="image" readOnly tabIndex={-1} name="wp-hero-gentype" />
                        <span>图片</span>
                      </label>
                      <span className="wp-seg-slider" aria-hidden="true"></span>
                    </div>
                    <div className="workspace-hero-well" aria-hidden="true">
                      <textarea readOnly tabIndex={-1} rows={2} placeholder="霓虹笼罩的赛博朋克夜城，细雨飘落，湿漉的街面倒映着斑|" style={{ width: "100%", resize: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", outline: "none", background: "transparent", fontSize: "15px", lineHeight: 1.5, color: "var(--text-primary)", fontFamily: "inherit", flex: "1 1 0%", minHeight: "52px", padding: "10px 12px" }}></textarea>
                    </div>
                    <div aria-hidden="true" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "12px" }}>
                      <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                        <div className="wp-hero-models">
                          <span className="wp-hero-models-label">模型</span>
                          <span className="wp-hero-model-trigger">
                            <span className="wp-hero-model-name">Mnimax H3 敏感渠道8分-3毛/s</span>
                            <span className="wp-hero-model-price">3.2 元宝</span>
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
                          <button type="button" tabIndex={-1} className="wp-cta-btn">前往生成视频页面 →</button>
                          <div className="wp-cta-overlay" aria-hidden="true">前往生成视频页面 →</div>
                          <span className="wp-cta-label" aria-hidden="true">前往生成视频页面 →</span>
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
                      <button type="button" className="workspace-news-row">
                        <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="var(--accent-pink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-megaphone" aria-hidden="true" style={{ flexShrink: 0, marginTop: "3px" }}>
                          <path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"></path>
                          <path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"></path>
                          <path d="M8 6v8"></path>
                        </svg>
                        <div style={{ minWidth: "0px" }}>
                          <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>渠道通知</div>
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>wan3  按条计算的  晚上12点刷新额度</div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "5px" }}>2026年10月14日 19:51:33</div>
                        </div>
                      </button>
                      <button type="button" className="workspace-news-row">
                        <img alt="新增功能" src="/news/video-upscale.png" style={{ width: "56px", height: "56px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />
                        <div style={{ minWidth: "0px" }}>
                          <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>新增功能</div>
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>新增一个功能  
视频增强提升画质和帧率   
720-4k   帧率24/60帧  
还有风格选择  场景选择</div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "5px" }}>2026年10月14日 19:45:10</div>
                        </div>
                      </button>
                      <button type="button" className="workspace-news-row">
                        <img alt="wan3备用路线" src="/news/wan3-backup.png" style={{ width: "56px", height: "56px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />
                        <div style={{ minWidth: "0px" }}>
                          <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>wan3备用路线</div>
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>新上一个备用路线  Wan3线路1  生成很快  不卡单</div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "5px" }}>2026年10月13日 17:59:04</div>
                        </div>
                      </button>
                      <button type="button" className="workspace-news-row">
                        <img alt="快速渠道wan3" src="/news/wan3-fast.png" style={{ width: "56px", height: "56px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />
                        <div style={{ minWidth: "0px" }}>
                          <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>快速渠道wan3</div>
                          <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "2px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>新增一个wan3渠道  生成速度很快很快  5分钟左右出视频  720/1080一口价</div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "5px" }}>2026年10月12日 21:45:59</div>
                        </div>
                      </button>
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
                <div aria-hidden="true" style={{ position: "relative", width: "100%", height: "600px", borderRadius: "14px", boxSizing: "border-box", overflow: "hidden", touchAction: "none", userSelect: "none", cursor: "grab" }}>
                  <div style={{ position: "absolute", top: "12px", left: "0px", width: "100%", height: "924px", boxSizing: "border-box", willChange: "transform" }}>
                    <div style={{ position: "absolute", left: "0px", top: "0px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【标注/参考说明】如待修改图或参考图中存在红圈、箭头、矩形框、画笔或文字标注，请重点修改被标注的位置；未标注区域尽量保持不变。\n\n【局部修改要求】\n请基于这张图进行局部修改，保持产品主体不变，仅按我的新要求调整画面，只保留人物和背景\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/2071a7df6add6a91d4fdaa71423f317a059777b1286c1c2970f0d18105cdcc7d.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 1, transform: "scale(1)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>640×640</span>
                    </div>
                    <div style={{ position: "absolute", left: "234px", top: "0px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【标注/参考说明】如待修改图或参考图中存在红圈、箭头、矩形框、画笔或文字标注，请重点修改被标注的位置；未标注区域尽量保持不变。\n\n【局部修改要求】\n请基于这张图进行局部修改，保持产品主体不变，仅按我的新要求调整画面，文字和小都不要\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/4c7dcc06558f26c499e8adf2344824cd53f0a21b8498909a3b58aa682e69bb9c.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 1, transform: "scale(1)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>640×640</span>
                    </div>
                    <div style={{ position: "absolute", left: "468px", top: "0px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【不可覆盖的图生图规则】\n【对象完整保留：最高保护边界】\n0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。\n产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。\n【营销信息完整保留：与对象同级的最高保护边界】\n先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。\n逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。\n如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。\n只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。\n所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。\n所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n1. 必须把上传的参考图作为唯一产品身份来源。严格保持产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。\n2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。\n4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。\n【图片差异化：轻微差异（兼容原细微差异化）】\n必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。\n变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。\n【用户补充要求】\n图片数量： 张 上架平台：沃尔玛 图片来源：竞品图片 需求：生成之前先深度分析竞品图片卖点。根据我的提供的图片数量，生成  张为 Walmart 电商风格图片 另外1，和竞品图片要有一定的差异化，产品主体材质不变。 2，去除图片上的品牌词。3.不要改变商品的尺寸数据.4.生成的图片需要高清 ；5.产品主体、材质、颜色、配件数量和原有尺寸数据保持不变，改排版和字体颜色即可 涉及的人物也修改一下 （白色人种）\n用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/637d39bf15c66389432070c61052709a07a62162abe5e5b5bd262a20268900ad.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 1, transform: "scale(1)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>640×640</span>
                    </div>
                    <div style={{ position: "absolute", left: "0px", top: "234px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【不可覆盖的图生图规则】\n【对象完整保留：最高保护边界】\n0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。\n产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。\n【营销信息完整保留：与对象同级的最高保护边界】\n先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。\n逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。\n如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。\n只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。\n所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。\n所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n1. 必须把上传的参考图作为唯一产品身份来源。严格保持产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。\n2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。\n4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。\n【图片差异化：轻微差异（兼容原细微差异化）】\n必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。\n变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。\n【用户补充要求】\n图片数量： 张 上架平台：沃尔玛 图片来源：竞品图片 需求：生成之前先深度分析竞品图片卖点。根据我的提供的图片数量，生成  张为 Walmart 电商风格图片 另外1，和竞品图片要有一定的差异化，产品主体材质不变。 2，去除图片上的品牌词。3.不要改变商品的尺寸数据.4.生成的图片需要高清 ；5.产品主体、材质、颜色、配件数量和原有尺寸数据保持不变，改排版和字体颜色即可 涉及的人物也修改一下 （白色人种）\n用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/788c66b1ddd1c7a9dd10d2f056fac0329d9ca98601fe9a2508272c94675edfaa.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 1, transform: "scale(1)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>640×640</span>
                    </div>
                    <div style={{ position: "absolute", left: "234px", top: "234px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【不可覆盖的图生图规则】\n【对象完整保留：最高保护边界】\n0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。\n产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。\n【营销信息完整保留：与对象同级的最高保护边界】\n先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。\n逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。\n如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。\n只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。\n所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。\n所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n1. 必须把上传的参考图作为唯一产品身份来源。严格保持产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。\n2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。\n4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。\n【图片差异化：轻微差异（兼容原细微差异化）】\n必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。\n变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。\n【用户补充要求】\n图片数量： 张 上架平台：沃尔玛 图片来源：竞品图片 需求：生成之前先深度分析竞品图片卖点。根据我的提供的图片数量，生成  张为 Walmart 电商风格图片 另外1，和竞品图片要有一定的差异化，产品主体材质不变。 2，去除图片上的品牌词。3.不要改变商品的尺寸数据.4.生成的图片需要高清 ；5.产品主体、材质、颜色、配件数量和原有尺寸数据保持不变，改排版和字体颜色即可 涉及的人物也修改一下 （白色人种）\n用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/a05cef23fb7eba7bf7fcbd284f2cede061a9bc1f7e7c2b4c652df351b7dd09ae.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 1, transform: "scale(1)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>640×640</span>
                    </div>
                    <div style={{ position: "absolute", left: "468px", top: "234px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【不可覆盖的图生图规则】\n【对象完整保留：最高保护边界】\n0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。\n产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。\n【营销信息完整保留：与对象同级的最高保护边界】\n先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。\n逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。\n如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。\n只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。\n所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。\n所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n1. 必须把上传的参考图作为唯一产品身份来源。严格保持产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。\n2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。\n4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。\n【图片差异化：轻微差异（兼容原细微差异化）】\n必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。\n变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。\n【用户补充要求】\n图片数量： 张 上架平台：沃尔玛 图片来源：竞品图片 需求：生成之前先深度分析竞品图片卖点。根据我的提供的图片数量，生成  张为 Walmart 电商风格图片 另外1，和竞品图片要有一定的差异化，产品主体材质不变。 2，去除图片上的品牌词。3.不要改变商品的尺寸数据.4.生成的图片需要高清 ；5.产品主体、材质、颜色、配件数量和原有尺寸数据保持不变，改排版和字体颜色即可 涉及的人物也修改一下 （白色人种）\n用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/a459dde5e29a59dcd1fba846a500b09006926f3e35791fb4c7530d2505e492b1.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 1, transform: "scale(1)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>640×640</span>
                    </div>
                    <div style={{ position: "absolute", left: "0px", top: "468px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【不可覆盖的图生图规则】\n【对象完整保留：最高保护边界】\n0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。\n产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。\n【营销信息完整保留：与对象同级的最高保护边界】\n先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。\n逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。\n如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。\n只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。\n所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。\n所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n1. 必须把上传的参考图作为唯一产品身份来源。严格保持产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。\n2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。\n4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。\n【图片差异化：轻微差异（兼容原细微差异化）】\n必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。\n变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。\n【用户补充要求】\n图片数量： 张 上架平台：沃尔玛 图片来源：竞品图片 需求：生成之前先深度分析竞品图片卖点。根据我的提供的图片数量，生成  张为 Walmart 电商风格图片 另外1，和竞品图片要有一定的差异化，产品主体材质不变。 2，去除图片上的品牌词。3.不要改变商品的尺寸数据.4.生成的图片需要高清 ；5.产品主体、材质、颜色、配件数量和原有尺寸数据保持不变，改排版和字体颜色即可 涉及的人物也修改一下 （白色人种）\n用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/b00db7a4fbc426d28ef81fd516c2b2d64919eb9fab3c0fa3e3270f5d3d8d303c.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 0, transform: "scale(1.04)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>1:1</span>
                    </div>
                    <div style={{ position: "absolute", left: "234px", top: "468px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【不可覆盖的图生图规则】\n【对象完整保留：最高保护边界】\n0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。\n产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。\n【营销信息完整保留：与对象同级的最高保护边界】\n先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。\n逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。\n如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。\n只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。\n所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。\n所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n1. 必须把上传的参考图作为唯一产品身份来源。严格保持产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。\n2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。\n4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。\n【图片差异化：轻微差异（兼容原细微差异化）】\n必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。\n变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。\n【用户补充要求】\n图片数量： 张 上架平台：沃尔玛 图片来源：竞品图片 需求：生成之前先深度分析竞品图片卖点。根据我的提供的图片数量，生成  张为 Walmart 电商风格图片 另外1，和竞品图片要有一定的差异化，产品主体材质不变。 2，去除图片上的品牌词。3.不要改变商品的尺寸数据.4.生成的图片需要高清 ；5.产品主体、材质、颜色、配件数量和原有尺寸数据保持不变，改排版和字体颜色即可 涉及的人物也修改一下 （白色人种）\n用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/e15d1a5bc9c43bfa038570019302c03717225991c6554b45b29024e886196624.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 0, transform: "scale(1.04)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>1:1</span>
                    </div>
                    <div style={{ position: "absolute", left: "468px", top: "468px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【不可覆盖的图生图规则】\n【对象完整保留：最高保护边界】\n0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。\n产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。\n【营销信息完整保留：与对象同级的最高保护边界】\n先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。\n逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。\n如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。\n只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。\n所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。\n所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n1. 必须把上传的参考图作为唯一产品身份来源。严格保持产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。\n2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。\n4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。\n【图片差异化：轻微差异（兼容原细微差异化）】\n必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。\n变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。\n【用户补充要求】\n图片数量： 张 上架平台：沃尔玛 图片来源：竞品图片 需求：生成之前先深度分析竞品图片卖点。根据我的提供的图片数量，生成  张为 Walmart 电商风格图片 另外1，和竞品图片要有一定的差异化，产品主体材质不变。 2，去除图片上的品牌词。3.不要改变商品的尺寸数据.4.生成的图片需要高清 ；5.产品主体、材质、颜色、配件数量和原有尺寸数据保持不变，改排版和字体颜色即可 涉及的人物也修改一下 （白色人种）\n用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/f6a85c43dc61747c80d8c35de7ef79b5e7bf7cee4d0abfc69259951916dfc36b.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 0, transform: "scale(1.04)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>1:1</span>
                    </div>
                    <div style={{ position: "absolute", left: "0px", top: "702px", width: "222px", height: "222px", overflow: "hidden", borderRadius: "15px", backgroundColor: "var(--bg-card-hover)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                      <img className="work-tile-image" alt="【硬性约束】严格保留输入参考图中产品主体的形状、结构、颜色、材质、品牌标识与比例。\n仅允许优化背景、构图、光照、卖点表达、装饰元素。禁止替换主体、禁止重新生成主体、禁止添加无关物体或人物。\n\n【正向描述】\n【不可覆盖的图生图规则】\n【对象完整保留：最高保护边界】\n0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。\n产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。\n【营销信息完整保留：与对象同级的最高保护边界】\n先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。\n逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。\n如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。\n只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。\n所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。\n所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n1. 必须把上传的参考图作为唯一产品身份来源。严格保持产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。\n2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。\n3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。\n4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。\n【图片差异化：轻微差异（兼容原细微差异化）】\n必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。\n变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。\n【用户补充要求】\n图片数量： 张 上架平台：沃尔玛 图片来源：竞品图片 需求：生成之前先深度分析竞品图片卖点。根据我的提供的图片数量，生成  张为 Walmart 电商风格图片 另外1，和竞品图片要有一定的差异化，产品主体材质不变。 2，去除图片上的品牌词。3.不要改变商品的尺寸数据.4.生成的图片需要高清 ；5.产品主体、材质、颜色、配件数量和原有尺寸数据保持不变，改排版和字体颜色即可 涉及的人物也修改一下 （白色人种）\n用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。\n\n【禁止出现】品牌 Logo、水印、文字、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。" draggable="false" loading="lazy" decoding="async" src="/media-cache/fbafbc7cf7995404f9afdeb5c38a3d31da66baa41c0a8f63da7305410a177c15.png" style={{ position: "absolute", inset: "0px", width: "100%", height: "100%", objectFit: "cover", display: "block", zIndex: 1, opacity: 0, transform: "scale(1.04)", pointerEvents: "none", userSelect: "none", willChange: "opacity, transform" }} />
                      <span style={{ position: "absolute", top: "6px", right: "6px", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 600, lineHeight: "14px", pointerEvents: "none" }}>照片</span>
                      <span style={{ position: "absolute", bottom: "6px", left: "6px", maxWidth: "calc(100% - 12px)", zIndex: 2, padding: "2px 6px", borderRadius: "6px", background: "rgba(0, 0, 0, 0.62)", color: "rgb(255, 255, 255)", fontSize: "10px", fontWeight: 500, lineHeight: "14px", letterSpacing: "0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>1:1</span>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
