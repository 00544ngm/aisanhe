// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_help.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';
import type { CmsFaqItem, CmsTextContent } from '@/lib/cms';

const DEFAULT_QUESTIONS = ['如何获取更多元宝？', '生成的视频可以商用吗？', '一次最长可以生成多长的视频？', '生成失败了元宝会退还吗？', '支持哪些图片格式上传？', 'API 调用有速率限制吗？'];

export function HelpContent({ content, faqItems = [] }: { content?: CmsTextContent; faqItems?: CmsFaqItem[] }) {
  const title = content?.title || '帮助中心';
  const description = content?.description || '找到你需要的答案和资源';
  const supportEmail = content?.supportEmail || 'support@wangpaiai.com';
  const questions = faqItems.length ? faqItems.map((item) => item.q) : DEFAULT_QUESTIONS;
  return (
    <>
      <div style={{ maxWidth: "900px", margin: "0px auto", padding: "40px 32px" }}>
        <div style={{ marginBottom: "40px" }}>
          <h1 style={{ fontSize: "24px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "6px" }}>{title}</h1>
          <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>{description}</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px", marginBottom: "40px" }}>
          <a href="/about" style={{ padding: "24px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)", cursor: "pointer", transition: "0.2s", textAlign: "left", color: "inherit" }}>
            <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-book-open" aria-hidden="true" style={{ color: "var(--text-muted)", marginBottom: "12px" }}>
              <path d="M12 7v14"></path>
              <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path>
            </svg>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "4px" }}>新手指南</div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>从零开始学习使用SanHe AI</div>
          </a>
          <a href="/tools" style={{ padding: "24px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)", cursor: "pointer", transition: "0.2s", textAlign: "left", color: "inherit" }}>
            <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-file-text" aria-hidden="true" style={{ color: "var(--text-muted)", marginBottom: "12px" }}>
              <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"></path>
              <path d="M14 2v5a1 1 0 0 0 1 1h5"></path>
              <path d="M10 9H8"></path>
              <path d="M16 13H8"></path>
              <path d="M16 17H8"></path>
            </svg>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "4px" }}>模型文档</div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>Wang 3.0 模型参数详解</div>
          </a>
          <a href="/explore" style={{ padding: "24px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)", cursor: "pointer", transition: "0.2s", textAlign: "left", color: "inherit" }}>
            <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-message-circle" aria-hidden="true" style={{ color: "var(--text-muted)", marginBottom: "12px" }}>
              <path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"></path>
            </svg>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "4px" }}>社区论坛</div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>与其他创作者交流心得</div>
          </a>
        </div>
        <section style={{ marginBottom: "40px" }}>
          <h2 style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "1px" }}>常见问题</h2>
          {faqItems.length ? <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            {questions.map((question) => <div key={question} style={{ borderRadius: "10px", background: "rgba(255, 255, 255, 0.01)", border: "1px solid var(--overlay-4)", overflow: "hidden", transition: "0.2s" }}>
              <button style={{ width: "100%", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", color: "var(--text-primary)", fontSize: "14px", fontWeight: 500, cursor: "pointer", textAlign: "left" }}>
                {question}
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true" style={{ color: "var(--text-muted)", transform: "rotate(0deg)", transition: "transform 0.2s", flexShrink: 0 }}><path d="m9 18 6-6-6-6"></path></svg>
              </button>
            </div>)}
          </div> : null}
          <div style={{ display: faqItems.length ? "none" : "flex", flexDirection: "column", gap: "2px" }}>
            <div style={{ borderRadius: "10px", background: "rgba(255, 255, 255, 0.01)", border: "1px solid var(--overlay-4)", overflow: "hidden", transition: "0.2s" }}>
              <button style={{ width: "100%", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", color: "var(--text-primary)", fontSize: "14px", fontWeight: 500, cursor: "pointer", textAlign: "left" }}>
                如何获取更多元宝？
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true" style={{ color: "var(--text-muted)", transform: "rotate(0deg)", transition: "transform 0.2s", flexShrink: 0 }}>
                  <path d="m9 18 6-6-6-6"></path>
                </svg>
              </button>
            </div>
            <div style={{ borderRadius: "10px", background: "rgba(255, 255, 255, 0.01)", border: "1px solid var(--overlay-4)", overflow: "hidden", transition: "0.2s" }}>
              <button style={{ width: "100%", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", color: "var(--text-primary)", fontSize: "14px", fontWeight: 500, cursor: "pointer", textAlign: "left" }}>
                生成的视频可以商用吗？
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true" style={{ color: "var(--text-muted)", transform: "rotate(0deg)", transition: "transform 0.2s", flexShrink: 0 }}>
                  <path d="m9 18 6-6-6-6"></path>
                </svg>
              </button>
            </div>
            <div style={{ borderRadius: "10px", background: "rgba(255, 255, 255, 0.01)", border: "1px solid var(--overlay-4)", overflow: "hidden", transition: "0.2s" }}>
              <button style={{ width: "100%", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", color: "var(--text-primary)", fontSize: "14px", fontWeight: 500, cursor: "pointer", textAlign: "left" }}>
                一次最长可以生成多长的视频？
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true" style={{ color: "var(--text-muted)", transform: "rotate(0deg)", transition: "transform 0.2s", flexShrink: 0 }}>
                  <path d="m9 18 6-6-6-6"></path>
                </svg>
              </button>
            </div>
            <div style={{ borderRadius: "10px", background: "rgba(255, 255, 255, 0.01)", border: "1px solid var(--overlay-4)", overflow: "hidden", transition: "0.2s" }}>
              <button style={{ width: "100%", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", color: "var(--text-primary)", fontSize: "14px", fontWeight: 500, cursor: "pointer", textAlign: "left" }}>
                生成失败了元宝会退还吗？
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true" style={{ color: "var(--text-muted)", transform: "rotate(0deg)", transition: "transform 0.2s", flexShrink: 0 }}>
                  <path d="m9 18 6-6-6-6"></path>
                </svg>
              </button>
            </div>
            <div style={{ borderRadius: "10px", background: "rgba(255, 255, 255, 0.01)", border: "1px solid var(--overlay-4)", overflow: "hidden", transition: "0.2s" }}>
              <button style={{ width: "100%", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", color: "var(--text-primary)", fontSize: "14px", fontWeight: 500, cursor: "pointer", textAlign: "left" }}>
                支持哪些图片格式上传？
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true" style={{ color: "var(--text-muted)", transform: "rotate(0deg)", transition: "transform 0.2s", flexShrink: 0 }}>
                  <path d="m9 18 6-6-6-6"></path>
                </svg>
              </button>
            </div>
            <div style={{ borderRadius: "10px", background: "rgba(255, 255, 255, 0.01)", border: "1px solid var(--overlay-4)", overflow: "hidden", transition: "0.2s" }}>
              <button style={{ width: "100%", padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", color: "var(--text-primary)", fontSize: "14px", fontWeight: 500, cursor: "pointer", textAlign: "left" }}>
                API 调用有速率限制吗？
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true" style={{ color: "var(--text-muted)", transform: "rotate(0deg)", transition: "transform 0.2s", flexShrink: 0 }}>
                  <path d="m9 18 6-6-6-6"></path>
                </svg>
              </button>
            </div>
          </div>
        </section>
        <section>
          <div style={{ padding: "24px 28px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "4px" }}>还有其他问题？</div>
              <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>联系我们的支持团队，通常在 24 小时内回复（右下角「在线客服」可直接发消息）</div>
            </div>
            <a href={`mailto:${supportEmail}`} style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 20px", borderRadius: "8px", background: "transparent", border: "1px solid var(--overlay-15)", color: "var(--text-primary)", fontSize: "13px", fontWeight: 500, cursor: "pointer", transition: "0.2s", textDecoration: "none" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-mail" aria-hidden="true">
                <path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"></path>
                <rect x="2" y="4" width={20} height={16} rx="2"></rect>
              </svg>
              {supportEmail}
            </a>
          </div>
        </section>
      </div>
    </>
  );
}
