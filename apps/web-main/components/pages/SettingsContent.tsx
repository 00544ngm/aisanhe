// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: main_settings2.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
/* eslint-disable */
import * as React from 'react';

export function SettingsContent({
  userName = '',
  userEmail = '',
  userAvatar = '',
  phone = '',
  isManagedMember = false,
}: {
  userName?: string;
  userEmail?: string;
  userAvatar?: string;
  phone?: string;
  isManagedMember?: boolean;
}) {
  return (
    <>
      <div style={{ display: "flex", flexDirection: "row", gap: "4px", height: "calc(-56px + 100vh)", minHeight: "0px", overflow: "hidden", padding: "16px 8px 8px 4px", background: "var(--bg-card-hover)", color: "var(--text-primary)", boxSizing: "border-box" }}>
        <aside aria-label="Settings navigation" style={{ width: "224px", flex: "0 0 224px", height: "100%", margin: "0px", padding: "16px", borderRadius: "16px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", background: "var(--bg-primary)", boxSizing: "border-box", overflowY: "auto" }}>
          <div style={{ marginBottom: "14px" }}>
            <div style={{ height: "22px", fontSize: "12px", color: "var(--text-secondary)" }}>账号</div>
            <button type="button" role="menuitem" style={{ width: "100%", height: "32px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", borderRadius: "8px", background: "var(--bg-card-hover)", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "10px", padding: "4px 12px", fontSize: "12px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-user-round" aria-hidden="true">
                <circle cx="12" cy="8" r="5"></circle>
                <path d="M20 21a8 8 0 0 0-16 0"></path>
              </svg>
              <span>个人资料</span>
            </button>
            <button type="button" role="menuitem" style={{ width: "100%", height: "32px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", borderRadius: "8px", background: "transparent", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "10px", padding: "4px 12px", fontSize: "12px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-download" aria-hidden="true">
                <path d="M12 15V3"></path>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <path d="m7 10 5 5 5-5"></path>
              </svg>
              <span>素材下载</span>
            </button>
            <button type="button" role="menuitem" style={{ width: "100%", height: "32px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", borderRadius: "8px", background: "transparent", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "10px", padding: "4px 12px", fontSize: "12px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-folder-open" aria-hidden="true">
                <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"></path>
              </svg>
              <span>素材收藏</span>
            </button>
            <button type="button" role="menuitem" style={{ width: "100%", height: "32px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", borderRadius: "8px", background: "transparent", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "10px", padding: "4px 12px", fontSize: "12px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-user-plus" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <line x1="19" x2="19" y1="8" y2="14"></line>
                <line x1="22" x2="16" y1="11" y2="11"></line>
              </svg>
              <span>关注</span>
            </button>
            <button type="button" role="menuitem" style={{ width: "100%", height: "32px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", borderRadius: "8px", background: "transparent", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "10px", padding: "4px 12px", fontSize: "12px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-credit-card" aria-hidden="true">
                <rect width={20} height={14} x="2" y="5" rx="2"></rect>
                <line x1="2" x2="22" y1="10" y2="10"></line>
              </svg>
              <span>币</span>
            </button>
            <button type="button" role="menuitem" style={{ width: "100%", height: "32px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", borderRadius: "8px", background: "transparent", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "10px", padding: "4px 12px", fontSize: "12px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-shield" aria-hidden="true">
                <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path>
              </svg>
              <span>数据与隐私</span>
            </button>
          </div>
        </aside>
        <main style={{ flex: "1 1 0%", minWidth: "0px", height: "100%", padding: "20px 24px 32px", borderRadius: "16px", background: "var(--bg-primary)", overflowY: "auto", boxSizing: "border-box" }}>
          <div style={{ maxWidth: "1024px" }}>
            <h1 style={{ margin: "0px", fontSize: "18px", lineHeight: "27px", fontWeight: 400 }}>个人资料</h1>
            <section style={{ paddingTop: "28px", paddingBottom: "36px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ fontSize: "14px", lineHeight: "22px", fontWeight: 500, color: "var(--text-primary)" }}>头像</div>
              <button type="button" aria-label="更换头像" style={{ position: "relative", width: "64px", height: "64px", marginTop: "10px", borderRadius: "50%", overflow: "hidden", padding: "0px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", background: "var(--bg-card-hover)", cursor: "pointer", color: "var(--text-primary)" }}>
                <img alt={userName || "用户头像"} loading="lazy" width={64} height={64} decoding="async" data-nimg="1" src={userAvatar || "/avatars/defaults/2.png"} style={{ color: "transparent", width: "100%", height: "100%", objectFit: "cover" }} />
                <span aria-hidden="true" style={{ position: "absolute", inset: "0px", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0, 0, 0, 0.45)", color: "rgb(255, 255, 255)", opacity: 0, transition: "opacity 0.15s" }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-pencil" aria-hidden="true">
                    <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"></path>
                    <path d="m15 5 4 4"></path>
                  </svg>
                </span>
              </button>
              <div style={{ display: "grid", gap: "16px", marginTop: "22px", width: "320px" }}>
                <label style={{ display: "grid", gap: "7px", fontSize: "14px", lineHeight: "22px", fontWeight: 500, color: "var(--text-primary)" }}>
                  <span>姓名</span>
                  <input aria-label="姓名" defaultValue={userName} style={{ width: "100%", height: "40px", borderRadius: "8px", border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)", padding: "0px 12px", fontSize: "14px", fontFamily: "inherit", outline: "none", boxSizing: "border-box" }} />
                </label>
                <label style={{ display: "grid", gap: "7px", fontSize: "14px", lineHeight: "22px", fontWeight: 500, color: "var(--text-primary)" }}>
                  <span>用户名</span>
                  <input aria-label="用户名" readOnly defaultValue={userEmail} style={{ width: "100%", height: "40px", borderRadius: "8px", border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)", padding: "0px 12px", fontSize: "14px", fontFamily: "inherit", outline: "none", boxSizing: "border-box" }} />
                </label>
                <label style={{ display: "grid", gap: "7px", fontSize: "14px", lineHeight: "22px", fontWeight: 500, color: "var(--text-primary)" }}>
                  <span>邮箱</span>
                  <input aria-label="邮箱" readOnly defaultValue={userEmail} style={{ width: "100%", height: "40px", borderRadius: "8px", border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)", padding: "0px 12px", fontSize: "14px", fontFamily: "inherit", outline: "none", boxSizing: "border-box" }} />
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    type="button"
                    data-settings-action="save-profile"
                    id="settings-save-profile"
                    style={{ height: 34, padding: "0 18px", borderRadius: 8, border: "1px solid var(--accent-pink,#ff58ae)", background: "var(--accent-pink,#ff58ae)", color: "#fff", fontSize: 13, cursor: "pointer" }}
                  >
                    保存资料
                  </button>
                  <button
                    type="button"
                    data-settings-action="export-data"
                    id="settings-export-data"
                    style={{ height: 34, padding: "0 18px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)", fontSize: 13, cursor: "pointer" }}
                  >
                    导出数据
                  </button>
                  <span data-settings-msg style={{ fontSize: 12, color: "var(--text-secondary)" }}></span>
                </div>
              </div>
            </section>
            <section style={{ padding: "36px 0px", borderBottom: "1px solid var(--border-subtle)" }}>
              <h2 style={{ margin: "0px", fontSize: "18px", lineHeight: "22px", fontWeight: 400 }}>系统偏好</h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", marginTop: "18px" }}>
                <div style={{ position: "relative", width: "302px" }}>
                  <div style={{ fontSize: "14px", lineHeight: "22px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "7px" }}>语言</div>
                  <button type="button" aria-haspopup="listbox" aria-expanded="false" style={{ width: "302px", height: "40px", borderRadius: "8px", border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0px 12px 0px 16px", fontSize: "12px", fontWeight: 500, fontFamily: "inherit", cursor: "pointer" }}>
                    <span>中文</span>
                    <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-down" aria-hidden="true">
                      <path d="m6 9 6 6 6-6"></path>
                    </svg>
                  </button>
                </div>
                <div style={{ position: "relative", width: "302px" }}>
                  <div style={{ fontSize: "14px", lineHeight: "22px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "7px" }}>主题</div>
                  <button type="button" aria-haspopup="listbox" aria-expanded="false" style={{ width: "302px", height: "40px", borderRadius: "8px", border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0px 12px 0px 16px", fontSize: "12px", fontWeight: 500, fontFamily: "inherit", cursor: "pointer" }}>
                    <span data-theme-label="1">系统</span>
                    <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-down" aria-hidden="true">
                      <path d="m6 9 6 6 6-6"></path>
                    </svg>
                  </button>
                </div>
              </div>
            </section>
            <section style={{ padding: "36px 0px", borderBottom: "1px solid var(--border-subtle)" }}>
              <h2 style={{ margin: "0px", fontSize: "18px", lineHeight: "22px", fontWeight: 400 }}>安全</h2>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "24px", paddingTop: "18px" }}>
                <div>
                  <h3 style={{ margin: "0px", fontSize: "14px", lineHeight: "22px", fontWeight: 500, display: "inline-flex", alignItems: "center", gap: "8px" }}>密码</h3>
                  <p style={{ margin: "5px 0px 0px", maxWidth: "840px", fontSize: "14px", lineHeight: "22px", color: "var(--text-secondary)" }}>{isManagedMember ? '账号由团队管理员托管，密码由管理员设置；需要重置请联系你的团队管理员。' : '点击下方按钮修改密码。按照提示操作即可完成更新。'}</p>
                </div>
                {isManagedMember ? null : (
                <button type="button" style={{ height: "32px", padding: "0px 16px", borderRadius: "8px", border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)", fontSize: "12px", fontWeight: 500, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" }}>设置新密码</button>
                  )}
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "24px", paddingTop: "18px" }}>
                <div style={{ maxWidth: "760px" }}>
                  <h3 style={{ margin: "0px", fontSize: "14px", lineHeight: "22px", fontWeight: 500, display: "inline-flex", alignItems: "center", gap: "8px" }}>两步验证</h3>
                  <p style={{ margin: "5px 0px 0px", maxWidth: "840px", fontSize: "14px", lineHeight: "22px", color: "var(--text-secondary)" }}>双重验证需要先配置登录验证流程才能在此账户上启用。</p>
                </div>
                <button type="button" aria-label="双重验证" style={{ position: "relative", width: "40px", height: "20px", borderRadius: "999px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", background: "var(--bg-card-hover)", boxShadow: "inset 0 0 0 1px var(--border-subtle)", cursor: "pointer" }}>
                  <span style={{ position: "absolute", top: "2px", left: "2px", width: "16px", height: "16px", borderRadius: "50%", background: "var(--bg-primary)", boxShadow: "0 1px 4px var(--overlay-20)", transition: "left 120ms" }}></span>
                </button>
              </div>
            </section>
            <section style={{ padding: "36px 0px", borderBottom: "1px solid var(--border-subtle)" }}>
              <h2 style={{ margin: "0px", fontSize: "18px", lineHeight: "22px", fontWeight: 400 }}>已连接账户</h2>
              <p style={{ margin: "5px 0px 0px", maxWidth: "840px", fontSize: "14px", lineHeight: "22px", color: "var(--text-secondary)" }}>管理与你的账号绑定的社交账号，方便快速登录。</p>
              <div style={{ marginTop: "24px", border: "1px solid var(--border-subtle)", borderRadius: "8px", overflow: "hidden" }}>
                <div style={{ minHeight: "52px", display: "flex", alignItems: "center", gap: "12px", padding: "0px 16px", borderBottom: "1px solid var(--border-subtle)", fontSize: "14px", boxSizing: "border-box" }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-earth" aria-hidden="true">
                    <path d="M21.54 15H17a2 2 0 0 0-2 2v4.54"></path>
                    <path d="M7 3.34V5a3 3 0 0 0 3 3a2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17"></path>
                    <path d="M11 21.95V18a2 2 0 0 0-2-2a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05"></path>
                    <circle cx="12" cy="12" r="10"></circle>
                  </svg>
                  <span style={{ width: "90px" }}>Google</span>
                  <span style={{ flex: "1 1 0%", color: "var(--text-secondary)" }}>Google OAuth 暂未配置</span>
                  <button type="button" style={{ height: "32px", padding: "0px 16px", borderRadius: "8px", border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)", fontSize: "12px", fontWeight: 500, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" }}>配置</button>
                </div>
              </div>
            </section>
            <section style={{ padding: "36px 0px", borderBottom: "1px solid var(--border-subtle)" }}>
              <h2 style={{ margin: "0px", fontSize: "18px", lineHeight: "22px", fontWeight: 400 }}>通知</h2>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "24px", paddingTop: "18px" }}>
                <div>
                  <h3 style={{ margin: "0px", fontSize: "14px", lineHeight: "22px", fontWeight: 500, display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-bell" aria-hidden="true">
                      <path d="M10.268 21a2 2 0 0 0 3.464 0"></path>
                      <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"></path>
                    </svg>
                    邮件订阅
                  </h3>
                  <p style={{ margin: "5px 0px 0px", maxWidth: "840px", fontSize: "14px", lineHeight: "22px", color: "var(--text-secondary)" }}>接收来自SanHe AI 的新闻通讯、优惠活动及产品动态。</p>
                </div>
                <button type="button" aria-label="新闻通讯" style={{ position: "relative", width: "40px", height: "20px", borderRadius: "999px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", background: "rgb(82, 103, 246)", boxShadow: "inset 0 0 0 1px var(--border-subtle)", cursor: "pointer" }}>
                  <span style={{ position: "absolute", top: "2px", left: "22px", width: "16px", height: "16px", borderRadius: "50%", background: "var(--bg-primary)", boxShadow: "0 1px 4px var(--overlay-20)", transition: "left 120ms" }}></span>
                </button>
              </div>
            </section>
            <section style={{ padding: "36px 0px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <h2 style={{ margin: "0px", fontSize: "18px", lineHeight: "22px", fontWeight: 400 }}>会话与设备</h2>
                <span style={{ padding: "2px 8px", borderRadius: "999px", background: "rgba(82, 103, 246, 0.12)", color: "rgb(82, 103, 246)", fontSize: "12px", fontWeight: 700 }}>1/3 台设备</span>
              </div>
              <p style={{ margin: "5px 0px 0px", maxWidth: "840px", fontSize: "14px", lineHeight: "22px", color: "var(--text-secondary)" }}>出于安全考虑，每个账号最多可绑定三台设备。</p>
              <div style={{ marginTop: "24px", border: "1px solid var(--border-subtle)", borderRadius: "8px", overflow: "hidden" }}>
                <div style={{ minHeight: "52px", display: "flex", alignItems: "center", gap: "12px", padding: "0px 16px", borderBottom: "1px solid var(--border-subtle)", fontSize: "14px", boxSizing: "border-box", fontWeight: 600, color: "var(--text-secondary)" }}>
                  <span style={{ width: "220px" }}>系统</span>
                  <span style={{ width: "220px" }}>浏览器</span>
                  <span style={{ width: "260px" }}>位置</span>
                  <span style={{ flex: "1 1 0%" }}>最近登录</span>
                </div>
                <div style={{ minHeight: "52px", display: "flex", alignItems: "center", gap: "12px", padding: "0px 16px", borderBottom: "1px solid var(--border-subtle)", fontSize: "14px", boxSizing: "border-box" }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-laptop" aria-hidden="true">
                    <path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z"></path>
                    <path d="M20.054 15.987H3.946"></path>
                  </svg>
                  <span style={{ width: "192px" }}>Windows 10</span>
                  <span style={{ width: "220px" }}>Chrome</span>
                  <span style={{ width: "260px" }}>199.168.137.144</span>
                  <span style={{ flex: "1 1 0%" }}>本设备</span>
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>
    </>
  );
}
