// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_tools.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';
import type { CmsTextContent } from '@/lib/cms';

type CatalogModel = {
  id: string;
  name?: string;
  capabilities?: string[];
  outputTypes?: string[];
  priceCredits?: number;
};

export function ToolsContent({ models = [], content }: { models?: CatalogModel[]; content?: CmsTextContent }) {
  return (
    <>
      <div style={{ maxWidth: "1100px", margin: "0px auto", padding: "40px 32px" }}>
        <div style={{ marginBottom: "40px" }}>
          <h1 style={{ fontSize: "24px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "6px" }}>{content?.title || '全部工具'}</h1>
          <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>{content?.description || '探索我们完整的 AI 创意工具套件'}</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "36px" }}>
          <section>
            <div style={{ marginBottom: "16px" }}>
              <h2 style={{ fontSize: "15px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "4px" }}>视频生成</h2>
              <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>从文字描述创作精彩视频</p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
              <button type="button" style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "pointer", opacity: 1, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-video" aria-hidden="true" style={{ color: "var(--text-secondary)" }}>
                    <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"></path>
                    <rect x="2" y="6" width={14} height={12} rx="2"></rect>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>文生视频</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>根据描述生成视频</div>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true" style={{ color: "rgb(60, 66, 75)", flexShrink: 0 }}>
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </button>
              <button type="button" style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "pointer", opacity: 1, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-camera" aria-hidden="true" style={{ color: "var(--text-secondary)" }}>
                    <path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"></path>
                    <circle cx="12" cy="13" r="3"></circle>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>图生视频</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>将静态图片动态化</div>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true" style={{ color: "rgb(60, 66, 75)", flexShrink: 0 }}>
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </button>
              <button type="button" style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "pointer", opacity: 1, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-sparkles" aria-hidden="true" style={{ color: "var(--text-secondary)" }}>
                    <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"></path>
                    <path d="M20 2v4"></path>
                    <path d="M22 4h-4"></path>
                    <circle cx="4" cy="20" r="2"></circle>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>全能模型</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>一站式多模态生成</div>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true" style={{ color: "rgb(60, 66, 75)", flexShrink: 0 }}>
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </button>
            </div>
          </section>
          <section>
            <div style={{ marginBottom: "16px" }}>
              <h2 style={{ fontSize: "15px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "4px" }}>图像生成</h2>
              <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>用 AI 生成和编辑图像</p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
              <button type="button" style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "pointer", opacity: 1, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-image" aria-hidden="true" style={{ color: "var(--text-secondary)" }}>
                    <rect width={18} height={18} x="3" y="3" rx="2" ry="2"></rect>
                    <circle cx="9" cy="9" r="2"></circle>
                    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>文生图像</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>根据文字创建图像</div>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true" style={{ color: "rgb(60, 66, 75)", flexShrink: 0 }}>
                  <path d="M5 12h14"></path>
                  <path d="m12 5 7 7-7 7"></path>
                </svg>
              </button>
              <button type="button" disabled style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "default", opacity: 0.45, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-wand-sparkles" aria-hidden="true" style={{ color: "rgb(60, 66, 75)" }}>
                    <path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"></path>
                    <path d="m14 7 3 3"></path>
                    <path d="M5 6v4"></path>
                    <path d="M19 14v4"></path>
                    <path d="M10 2v2"></path>
                    <path d="M7 8H3"></path>
                    <path d="M21 16h-4"></path>
                    <path d="M11 3H9"></path>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>图像编辑</span>
                    <span style={{ fontSize: "9px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "var(--overlay-6)", color: "rgb(120, 126, 135)", border: "1px solid var(--overlay-8)", letterSpacing: "0.8px" }}>即将上线</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>AI 驱动的图片编辑</div>
                </div>
              </button>
              <button type="button" disabled style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "default", opacity: 0.45, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-layers" aria-hidden="true" style={{ color: "rgb(60, 66, 75)" }}>
                    <path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"></path>
                    <path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"></path>
                    <path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"></path>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>风格迁移</span>
                    <span style={{ fontSize: "9px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "var(--overlay-6)", color: "rgb(120, 126, 135)", border: "1px solid var(--overlay-8)", letterSpacing: "0.8px" }}>即将上线</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>为图像应用艺术风格</div>
                </div>
              </button>
            </div>
          </section>
          <section>
            <div style={{ marginBottom: "16px" }}>
              <h2 style={{ fontSize: "15px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "4px" }}>音频与文字</h2>
              <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>AI 驱动的音频与文字工具</p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
              <button type="button" disabled style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "default", opacity: 0.45, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-mic" aria-hidden="true" style={{ color: "rgb(60, 66, 75)" }}>
                    <path d="M12 19v3"></path>
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                    <rect x="9" y="2" width={6} height={13} rx="3"></rect>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>声音克隆</span>
                    <span style={{ fontSize: "9px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "var(--overlay-6)", color: "rgb(120, 126, 135)", border: "1px solid var(--overlay-8)", letterSpacing: "0.8px" }}>即将上线</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>克隆并合成人声</div>
                </div>
              </button>
              <button type="button" disabled style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "default", opacity: 0.45, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-music" aria-hidden="true" style={{ color: "rgb(60, 66, 75)" }}>
                    <path d="M9 18V5l12-2v13"></path>
                    <circle cx="6" cy="18" r="3"></circle>
                    <circle cx="18" cy="16" r="3"></circle>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>音效生成</span>
                    <span style={{ fontSize: "9px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "var(--overlay-6)", color: "rgb(120, 126, 135)", border: "1px solid var(--overlay-8)", letterSpacing: "0.8px" }}>即将上线</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>根据文字生成环境音效</div>
                </div>
              </button>
              <button type="button" disabled style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "default", opacity: 0.45, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-type" aria-hidden="true" style={{ color: "rgb(60, 66, 75)" }}>
                    <path d="M12 4v16"></path>
                    <path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2"></path>
                    <path d="M9 20h6"></path>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>AI 文案</span>
                    <span style={{ fontSize: "9px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "var(--overlay-6)", color: "rgb(120, 126, 135)", border: "1px solid var(--overlay-8)", letterSpacing: "0.8px" }}>即将上线</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>生成营销文案</div>
                </div>
              </button>
            </div>
          </section>
          <section>
            <div style={{ marginBottom: "16px" }}>
              <h2 style={{ fontSize: "15px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "4px" }}>后期制作</h2>
              <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>精修和打磨你的创作内容</p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
              <button type="button" disabled style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "default", opacity: 0.45, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-scissors" aria-hidden="true" style={{ color: "rgb(60, 66, 75)" }}>
                    <circle cx="6" cy="6" r="3"></circle>
                    <path d="M8.12 8.12 12 12"></path>
                    <path d="M20 4 8.12 15.88"></path>
                    <circle cx="6" cy="18" r="3"></circle>
                    <path d="M14.8 14.8 20 20"></path>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>智能剪辑</span>
                    <span style={{ fontSize: "9px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "var(--overlay-6)", color: "rgb(120, 126, 135)", border: "1px solid var(--overlay-8)", letterSpacing: "0.8px" }}>即将上线</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>AI 辅助视频剪辑</div>
                </div>
              </button>
              <button type="button" disabled style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "default", opacity: 0.45, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-wand-sparkles" aria-hidden="true" style={{ color: "rgb(60, 66, 75)" }}>
                    <path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"></path>
                    <path d="m14 7 3 3"></path>
                    <path d="M5 6v4"></path>
                    <path d="M19 14v4"></path>
                    <path d="M10 2v2"></path>
                    <path d="M7 8H3"></path>
                    <path d="M21 16h-4"></path>
                    <path d="M11 3H9"></path>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>背景移除</span>
                    <span style={{ fontSize: "9px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "var(--overlay-6)", color: "rgb(120, 126, 135)", border: "1px solid var(--overlay-8)", letterSpacing: "0.8px" }}>即将上线</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>一键去除背景</div>
                </div>
              </button>
              <button type="button" disabled style={{ width: "100%", padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-4)", cursor: "default", opacity: 0.45, transition: "0.2s", display: "flex", alignItems: "center", gap: "14px", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--overlay-4)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-sparkles" aria-hidden="true" style={{ color: "rgb(60, 66, 75)" }}>
                    <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"></path>
                    <path d="M20 2v4"></path>
                    <path d="M22 4h-4"></path>
                    <circle cx="4" cy="20" r="2"></circle>
                  </svg>
                </div>
                <div style={{ flex: "1 1 0%", minWidth: "0px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)" }}>超分辨率</span>
                    <span style={{ fontSize: "9px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "var(--overlay-6)", color: "rgb(120, 126, 135)", border: "1px solid var(--overlay-8)", letterSpacing: "0.8px" }}>即将上线</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgb(80, 86, 95)", marginTop: "2px" }}>画质提升至 4K</div>
                </div>
              </button>
            </div>
          </section>
          <section>
            <div style={{ marginBottom: "16px" }}>
              <h2 style={{ fontSize: "15px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "4px" }}>
                全部模型（{models.length}）
              </h2>
              <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                实时模型目录 · 价格为积分（10 积分 = 1 元宝）
              </p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "10px" }}>
              {models.map((m) => (
                <a
                  key={m.id}
                  href={`/generate?tool=&intent=${encodeURIComponent((m.capabilities ?? [])[0] ?? "")}`}
                  data-model-id={m.id}
                  style={{
                    display: "grid", gap: "4px", padding: "14px", borderRadius: "10px",
                    background: "var(--overlay-2)", border: "1px solid var(--overlay-6)",
                    textDecoration: "none", color: "inherit",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "13.5px", fontWeight: 500, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {m.name || m.id}
                    </span>
                    <span style={{ fontSize: "12px", fontVariantNumeric: "tabular-nums", color: "var(--text-secondary)" }}>
                      {m.priceCredits ?? "—"}
                    </span>
                  </div>
                  <span style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                    {(m.capabilities ?? []).join(" · ")}
                  </span>
                </a>
              ))}
              {models.length === 0 && (
                <div style={{ gridColumn: "1 / -1", fontSize: 13, color: "var(--text-muted)", padding: "16px 0" }}>
                  模型目录暂时不可用。
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
