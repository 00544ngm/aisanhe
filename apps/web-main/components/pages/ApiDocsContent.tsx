// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_api-docs.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';
import type { CmsTextContent } from '@/lib/cms';

const DEFAULT_QUICKSTART = `import requests

API_KEY = "wp_live_xxxxxxxxxxxxxxxx"

response = requests.post(
    "https://sanhe.example/api/v1/generations",
    headers={"Authorization": f"Bearer {API_KEY}"},
    json={
        "modelId": "wp_3fa9c1d2b4e6",
        "inputs": {
            "prompt": "A cinematic sunset over a futuristic city",
            "duration": "5",
            "aspect_ratio": "16:9"
        }
    }
)

print(response.json())`;

export function ApiDocsContent({ header, quickstart }: { header?: CmsTextContent; quickstart?: CmsTextContent }) {
  const example = typeof quickstart?.quickstart === 'string' ? quickstart.quickstart : DEFAULT_QUICKSTART;
  return (
    <>
      <div style={{ maxWidth: "900px", margin: "0px auto", padding: "40px 32px" }}>
        <div style={{ marginBottom: "40px" }}>
          <h1 style={{ fontSize: "24px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "6px" }}>{header?.title || 'API 文档'}</h1>
          <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>{header?.description || '将SanHe AI 生成能力集成到你的应用中'}</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginBottom: "40px" }}>
          <div style={{ padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)" }}>
            <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-zap" aria-hidden="true" style={{ color: "var(--text-muted)", marginBottom: "10px" }}>
              <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"></path>
            </svg>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "4px" }}>速率限制</div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.4 }}>按 Key 计，不分套餐等级：提交 100 次/分钟、查询 120 次/分钟</div>
          </div>
          <div style={{ padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)" }}>
            <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-shield" aria-hidden="true" style={{ color: "var(--text-muted)", marginBottom: "10px" }}>
              <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path>
            </svg>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "4px" }}>身份验证</div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.4 }}>请求头中通过 API Key 传入 Bearer Token</div>
          </div>
          <div style={{ padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)" }}>
            <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-clock" aria-hidden="true" style={{ color: "var(--text-muted)", marginBottom: "10px" }}>
              <circle cx="12" cy="12" r="10"></circle>
              <path d="M12 6v6l4 2"></path>
            </svg>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "4px" }}>Webhooks</div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.4 }}>生成完成后的异步回调通知</div>
          </div>
        </div>
        <section style={{ marginBottom: "40px" }}>
          <h2 style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "1px" }}>自有 API · OpenAI 兼容</h2>
          <p style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "16px", lineHeight: 1.6 }}>
            与站内 <code style={{ fontFamily: "monospace" }}>/api/v1</code> 生成接口并行的一套网关：只暴露别名（如 <code style={{ fontFamily: "monospace" }}>sanhe-chat-pro</code>），上游模型名与成本不外泄；按元宝实时扣费，每个 Key 可设每日调用上限。
          </p>
          <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid var(--overlay-6)", marginBottom: "12px" }}>
            {[
              ["GET", "/v1/models", "列出可用别名与价格（成本不外露）"],
              ["POST", "/v1/chat/completions", "对话补全，支持 stream:true（SSE）"],
              ["POST", "/v1/images/generations", "图像任务（异步，返回 202）"],
              ["POST", "/v1/videos/generations", "视频任务（异步，按秒计费）"],
              ["GET", "/v1/tasks/:id", "查询任务状态与结果链接"],
            ].map(([m, path, desc], i, all) => (
              <div key={path} style={{ display: "flex", alignItems: "center", gap: "16px", padding: "12px 20px", borderBottom: i === all.length - 1 ? "none" : "1px solid var(--overlay-4)", background: "rgba(255, 255, 255, 0.01)" }}>
                <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "4px", fontFamily: "monospace", letterSpacing: "0.5px", background: m === "POST" ? "rgba(80, 200, 120, 0.1)" : "rgba(100, 160, 255, 0.1)", color: m === "POST" ? "rgb(80, 200, 120)" : "rgb(100, 160, 255)", border: `1px solid ${m === "POST" ? "rgba(80, 200, 120, 0.2)" : "rgba(100, 160, 255, 0.2)"}` }}>{m}</span>
                <code style={{ fontSize: "13px", color: "var(--text-primary)", fontFamily: "monospace", flex: "1 1 0%" }}>{path}</code>
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{desc}</span>
              </div>
            ))}
          </div>
          <pre style={{ margin: 0, padding: "16px 18px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)", fontSize: "12px", lineHeight: 1.7, color: "var(--text-secondary)", overflowX: "auto", fontFamily: "monospace" }}>{`curl https://sanhe.example/v1/chat/completions \\
  -H "Authorization: Bearer wp_live_xxx" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"sanhe-chat-pro","messages":[{"role":"user","content":"你好"}]}'`}</pre>
          <p style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "10px", lineHeight: 1.6 }}>
            计费：对话按 token（售价 = 元宝/1K），图像按张、视频按秒；返回体带 <code style={{ fontFamily: "monospace" }}>credits</code> 字段，响应头 <code style={{ fontFamily: "monospace" }}>x-sanhe-charged</code> 为本次扣费。超出每日上限返回 <code style={{ fontFamily: "monospace" }}>429 daily_cap_exceeded</code>，余额不足返回 <code style={{ fontFamily: "monospace" }}>402 insufficient_credits</code>。
          </p>
        </section>
        <section style={{ marginBottom: "40px" }}>
          <h2 style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "16px", textTransform: "uppercase", letterSpacing: "1px" }}>接口</h2>
          <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid var(--overlay-6)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 20px", borderBottom: "1px solid var(--overlay-4)", background: "rgba(255, 255, 255, 0.01)" }}>
              <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "4px", background: "rgba(80, 200, 120, 0.1)", color: "rgb(80, 200, 120)", border: "1px solid rgba(80, 200, 120, 0.2)", letterSpacing: "0.5px", fontFamily: "monospace" }}>POST</span>
              <code style={{ fontSize: "13px", color: "var(--text-primary)", fontFamily: "monospace", flex: "1 1 0%" }}>/api/v1/generations</code>
              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>创建新的生成任务</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 20px", borderBottom: "1px solid var(--overlay-4)", background: "rgba(255, 255, 255, 0.01)" }}>
              <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "4px", background: "rgba(100, 160, 255, 0.1)", color: "rgb(100, 160, 255)", border: "1px solid rgba(100, 160, 255, 0.2)", letterSpacing: "0.5px", fontFamily: "monospace" }}>GET</span>
              <code style={{ fontSize: "13px", color: "var(--text-primary)", fontFamily: "monospace", flex: "1 1 0%" }}>/api/v1/generations/:id</code>
              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>获取生成状态与结果</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 20px", borderBottom: "1px solid var(--overlay-4)", background: "rgba(255, 255, 255, 0.01)" }}>
              <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "4px", background: "rgba(100, 160, 255, 0.1)", color: "rgb(100, 160, 255)", border: "1px solid rgba(100, 160, 255, 0.2)", letterSpacing: "0.5px", fontFamily: "monospace" }}>GET</span>
              <code style={{ fontSize: "13px", color: "var(--text-primary)", fontFamily: "monospace", flex: "1 1 0%" }}>/api/v1/generations</code>
              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>查看全部生成历史</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 20px", borderBottom: "1px solid var(--overlay-4)", background: "rgba(255, 255, 255, 0.01)" }}>
              <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "4px", background: "rgba(100, 160, 255, 0.1)", color: "rgb(100, 160, 255)", border: "1px solid rgba(100, 160, 255, 0.2)", letterSpacing: "0.5px", fontFamily: "monospace" }}>GET</span>
              <code style={{ fontSize: "13px", color: "var(--text-primary)", fontFamily: "monospace", flex: "1 1 0%" }}>/api/v1/credits</code>
              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>查询剩余元宝</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 20px", borderBottomWidth: "medium", borderBottomStyle: "none", borderBottomColor: "currentcolor", background: "rgba(255, 255, 255, 0.01)" }}>
              <span style={{ fontSize: "10px", fontWeight: 700, padding: "3px 8px", borderRadius: "4px", background: "rgba(80, 200, 120, 0.1)", color: "rgb(80, 200, 120)", border: "1px solid rgba(80, 200, 120, 0.2)", letterSpacing: "0.5px", fontFamily: "monospace" }}>POST</span>
              <code style={{ fontSize: "13px", color: "var(--text-primary)", fontFamily: "monospace", flex: "1 1 0%" }}>/api/v1/uploads</code>
              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>上传参考图片</span>
            </div>
          </div>
        </section>
        <section>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
            <h2 style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "1px" }}>快速开始</h2>
            <button style={{ display: "flex", alignItems: "center", gap: "6px", padding: "6px 14px", borderRadius: "6px", background: "var(--overlay-4)", border: "1px solid var(--overlay-8)", color: "var(--text-muted)", fontSize: "12px", cursor: "pointer", transition: "0.2s" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-copy" aria-hidden="true">
                <rect width={14} height={14} x="8" y="8" rx="2" ry="2"></rect>
                <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>
              </svg>
              复制
            </button>
          </div>
          <div style={{ padding: "20px", borderRadius: "12px", background: "var(--overlay-2)", border: "1px solid var(--overlay-6)", fontFamily: "monospace", fontSize: "13px", lineHeight: 1.7, color: "var(--text-secondary)", whiteSpace: "pre-wrap", overflow: "auto" }}>{example}</div>
        </section>
      </div>
    </>
  );
}
