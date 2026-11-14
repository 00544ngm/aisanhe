// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_about.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';
import type { CmsTextContent } from '@/lib/cms';

export function AboutContent({ content }: { content?: CmsTextContent }) {
  const title = content?.title || '关于SanHe AI';
  const description = content?.description || 'SanHe AI 为需要快速创作、测试并交付视觉素材的团队，打造实用的 AI 媒体工具——不必把每个想法都拖成漫长的制作周期。';
  const summary = content?.summary || '围绕一套简单的运作方式构建：快速生成、清晰审阅，让从创意方向到可用成品的路径尽量短。';
  return (
    <>
      <div style={{ maxWidth: "1080px", margin: "0px auto", padding: "48px 32px 80px" }}>
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "18px", alignItems: "stretch", marginBottom: "34px" }}>
          <div style={{ borderRadius: "8px", border: "1px solid var(--overlay-8)", background: "linear-gradient(135deg, var(--overlay-6), rgba(255,255,255,0.018) 58%, rgba(125,211,252,0.07))", padding: "32px" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", minHeight: "30px", padding: "6px 10px", borderRadius: "8px", border: "1px solid rgba(125, 211, 252, 0.2)", background: "rgba(125, 211, 252, 0.08)", color: "var(--text-secondary)", fontSize: "12px", marginBottom: "18px" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-badge-check" aria-hidden="true">
                <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"></path>
                <path d="m9 12 2 2 4-4"></path>
              </svg>
              产品公司
            </div>
            <h1 style={{ fontSize: "34px", lineHeight: 1.12, fontWeight: 700, color: "var(--text-primary)", marginBottom: "14px" }}>{title}</h1>
            <p style={{ fontSize: "15px", lineHeight: 1.75, color: "rgb(150, 156, 165)", maxWidth: "660px" }}>{description}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "26px" }}>
              <a href="/workspace" style={{ display: "inline-flex", alignItems: "center", gap: "8px", minHeight: "38px", padding: "9px 14px", borderRadius: "8px", background: "var(--text-primary)", color: "rgb(0, 0, 0)", textDecoration: "none", fontSize: "13px", fontWeight: 700 }}>
                开始创作
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true">
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </a>
              <a href="/api-docs" style={{ display: "inline-flex", alignItems: "center", gap: "8px", minHeight: "38px", padding: "9px 14px", borderRadius: "8px", border: "1px solid var(--overlay-12)", color: "var(--text-primary)", textDecoration: "none", fontSize: "13px", fontWeight: 600 }}>
                API 平台
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true">
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </a>
            </div>
          </div>
          <aside style={{ borderRadius: "8px", border: "1px solid var(--overlay-8)", background: "rgba(255, 255, 255, 0.024)", padding: "24px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "20px" }}>
            <div>
              <div style={{ fontSize: "13px", color: "rgb(150, 156, 165)", lineHeight: 1.65 }}>{summary}</div>
            </div>
            <div style={{ display: "grid", gap: "8px" }}>
              <div style={{ borderRadius: "8px", border: "1px solid var(--overlay-6)", background: "rgba(0, 0, 0, 0.24)", padding: "12px 14px" }}>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>核心能力</div>
                <div style={{ fontSize: "13px", color: "var(--text-primary)", lineHeight: 1.45 }}>AI 视频与图像生成</div>
              </div>
              <div style={{ borderRadius: "8px", border: "1px solid var(--overlay-6)", background: "rgba(0, 0, 0, 0.24)", padding: "12px 14px" }}>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>核心用户</div>
                <div style={{ fontSize: "13px", color: "var(--text-primary)", lineHeight: 1.45 }}>创作者、工作室与产品团队</div>
              </div>
              <div style={{ borderRadius: "8px", border: "1px solid var(--overlay-6)", background: "rgba(0, 0, 0, 0.24)", padding: "12px 14px" }}>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>访问入口</div>
                <div style={{ fontSize: "13px", color: "var(--text-primary)", lineHeight: 1.45 }}>网页工作台、API 文档、价格、帮助</div>
              </div>
            </div>
          </aside>
        </section>
        <section style={{ marginBottom: "34px" }}>
          <h2 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "14px" }}>我们提供什么</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: "12px" }}>
            <a href="/workspace" style={{ minHeight: "220px", borderRadius: "8px", border: "1px solid var(--overlay-8)", background: "rgba(255, 255, 255, 0.02)", padding: "22px", color: "inherit", textDecoration: "none", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ width: "38px", height: "38px", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(134, 239, 172, 0.1)", border: "1px solid rgba(134, 239, 172, 0.18)", color: "var(--text-primary)", marginBottom: "16px" }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-clapperboard" aria-hidden="true">
                    <path d="m12.296 3.464 3.02 3.956"></path>
                    <path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z"></path>
                    <path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                    <path d="m6.18 5.276 3.1 3.899"></path>
                  </svg>
                </div>
                <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>创意工作台</div>
                <p style={{ fontSize: "13px", lineHeight: 1.65, color: "rgb(150, 156, 165)" }}>提示词、图像与风格工具，把粗略的视觉方向变成可直接用于制作的画面。</p>
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "var(--text-secondary)", fontSize: "13px", fontWeight: 600, marginTop: "20px" }}>
                进入工作台
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true">
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </span>
            </a>
            <a href="/api-docs" style={{ minHeight: "220px", borderRadius: "8px", border: "1px solid var(--overlay-8)", background: "rgba(255, 255, 255, 0.02)", padding: "22px", color: "inherit", textDecoration: "none", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ width: "38px", height: "38px", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(134, 239, 172, 0.1)", border: "1px solid rgba(134, 239, 172, 0.18)", color: "var(--text-primary)", marginBottom: "16px" }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-code-xml" aria-hidden="true">
                    <path d="m18 16 4-4-4-4"></path>
                    <path d="m6 8-4 4 4 4"></path>
                    <path d="m14.5 4-5 16"></path>
                  </svg>
                </div>
                <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>API 平台</div>
                <p style={{ fontSize: "13px", lineHeight: 1.65, color: "rgb(150, 156, 165)" }}>为需要在自有流程和产品中接入生成能力的团队提供开发者接口。</p>
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "var(--text-secondary)", fontSize: "13px", fontWeight: 600, marginTop: "20px" }}>
                查看 API 文档
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true">
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </span>
            </a>
            <a href="/console" style={{ minHeight: "220px", borderRadius: "8px", border: "1px solid var(--overlay-8)", background: "rgba(255, 255, 255, 0.02)", padding: "22px", color: "inherit", textDecoration: "none", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ width: "38px", height: "38px", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(134, 239, 172, 0.1)", border: "1px solid rgba(134, 239, 172, 0.18)", color: "var(--text-primary)", marginBottom: "16px" }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-blocks" aria-hidden="true">
                    <path d="M10 22V7a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a1 1 0 0 0-1-1H2"></path>
                    <rect x="14" y="2" width={8} height={8} rx="1"></rect>
                  </svg>
                </div>
                <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>工作流控制台</div>
                <p style={{ fontSize: "13px", lineHeight: 1.65, color: "rgb(150, 156, 165)" }}>一个专注的工作区，用于审阅素材、管理历史记录，并从想法走向成品。</p>
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "var(--text-secondary)", fontSize: "13px", fontWeight: 600, marginTop: "20px" }}>
                进入控制台
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true">
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </span>
            </a>
          </div>
        </section>
        <section>
          <h2 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "14px" }}>产品理念</h2>
          <div style={{ display: "grid", gap: "10px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "40px 1fr", gap: "14px", alignItems: "start", borderRadius: "8px", border: "1px solid var(--overlay-6)", background: "rgba(255, 255, 255, 0.016)", padding: "18px" }}>
              <div style={{ width: "40px", height: "40px", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(125, 211, 252, 0.08)", border: "1px solid rgba(125, 211, 252, 0.14)", color: "var(--text-primary)" }}>
                <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-sparkles" aria-hidden="true">
                  <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"></path>
                  <path d="M20 2v4"></path>
                  <path d="M22 4h-4"></path>
                  <circle cx="4" cy="20" r="2"></circle>
                </svg>
              </div>
              <div>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "5px" }}>创作者优先</div>
                <div style={{ fontSize: "13px", lineHeight: 1.65, color: "rgb(150, 156, 165)" }}>界面保持直接、快速，让团队以更少的操作摩擦探索更多视觉方向。</div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "40px 1fr", gap: "14px", alignItems: "start", borderRadius: "8px", border: "1px solid var(--overlay-6)", background: "rgba(255, 255, 255, 0.016)", padding: "18px" }}>
              <div style={{ width: "40px", height: "40px", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(125, 211, 252, 0.08)", border: "1px solid rgba(125, 211, 252, 0.14)", color: "var(--text-primary)" }}>
                <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-shield-check" aria-hidden="true">
                  <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path>
                  <path d="m9 12 2 2 4-4"></path>
                </svg>
              </div>
              <div>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "5px" }}>默认可靠</div>
                <div style={{ fontSize: "13px", lineHeight: 1.65, color: "rgb(150, 156, 165)" }}>路由、素材分发与生成流程都围绕可预期的生产行为来设计。</div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "40px 1fr", gap: "14px", alignItems: "start", borderRadius: "8px", border: "1px solid var(--overlay-6)", background: "rgba(255, 255, 255, 0.016)", padding: "18px" }}>
              <div style={{ width: "40px", height: "40px", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(125, 211, 252, 0.08)", border: "1px solid rgba(125, 211, 252, 0.14)", color: "var(--text-primary)" }}>
                <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-earth" aria-hidden="true">
                  <path d="M21.54 15H17a2 2 0 0 0-2 2v4.54"></path>
                  <path d="M7 3.34V5a3 3 0 0 0 3 3a2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17"></path>
                  <path d="M11 21.95V18a2 2 0 0 0-2-2a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05"></path>
                  <circle cx="12" cy="12" r="10"></circle>
                </svg>
              </div>
              <div>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "5px" }}>面向平台</div>
                <div style={{ fontSize: "13px", lineHeight: 1.65, color: "rgb(150, 156, 165)" }}>产品既服务交互式创作者，也支持构建 AI 媒体功能的开发者。</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
