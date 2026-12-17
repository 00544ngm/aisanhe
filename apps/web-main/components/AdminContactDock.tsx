'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

type ContactSettings = {
  settings: {
    wechat: { id: string; qrUrl: string; note: string };
    telegram: { username: string; url: string; note: string };
    chat: { online: boolean; offlineMessage: string };
  } | null;
};

/**
 * Contact dock (`AdminContactDock`).
 *
 * Structure and class names come from the captured markup plus the site's own
 * CSS module (`31d985d86074b950.css`), which defines the collapsed channel list
 * (`channelsCollapsed`), the launcher pill (`toggle` / `toggleExpanded`), the
 * channel tooltips (`tooltipOpen`, `detailContent`, `qrCode`, `contactLine`) and
 * the chat panel classes.
 *
 * Behaviour: the dock starts collapsed with only the launcher pill visible; the
 * pill expands the channel list (微信 / Telegram / 在线客服); the 微信 and
 * Telegram channels open their captured detail tooltips, and 在线客服 opens the
 * chat panel. Channel data is read from the site's own `/api/contact-settings`.
 */
export function AdminContactDock() {
  const [data, setData] = React.useState<ContactSettings | null>(null);
  const [expanded, setExpanded] = React.useState(false);
  const [wechatOpen, setWechatOpen] = React.useState(false);

  /* Next.js 开发模式会往 body 里插一个空的 <nextjs-portal>（0x0、无内容），
     它的 pointer-events 是 auto，正好压在右下角悬浮球的位置上，
     真实鼠标点击全被它接走 —— 表现就是"客服按钮怎么点都没反应"。
     CSS 选不中它的 shadow 宿主，只能在 JS 里贴个内联样式。
     生产构建没有这个元素，跑不到这段。 */
  React.useEffect(() => {
    const neutralize = () => {
      document.querySelectorAll('nextjs-portal').forEach((el) => {
        const node = el as HTMLElement;
        const shadowEmpty = !node.shadowRoot || node.shadowRoot.childNodes.length === 0;
        if (!node.textContent?.trim() && shadowEmpty) {
          node.style.pointerEvents = 'none';
        }
      });
    };
    neutralize();
    const timer = window.setInterval(neutralize, 1500);
    return () => window.clearInterval(timer);
  }, []);
  const [telegramOpen, setTelegramOpen] = React.useState(false);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const [feedbackState, setFeedbackState] = React.useState<'idle' | 'sent' | 'failed'>('idle');
  const [feedbackShots, setFeedbackShots] = React.useState<File[]>([]);
  const [feedbackBusy, setFeedbackBusy] = React.useState(false);
  // 在线客服：真实会话（GET /api/support → messages / POST /api/support/messages）
  type SupportMessage = { id: string; senderType: string; body: string; createdAt?: string };
  const [messages, setMessages] = React.useState<SupportMessage[]>([]);
  const [chatInput, setChatInput] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [chatError, setChatError] = React.useState<string | null>(null);
  // The live site does not render the dock on the compact layout: the mobile
  // captures contain no `admin-contact*` / 联系管理员 markup at all
  // (recon/captures/mb_*.html), while every 1440 capture does.
  const [wideLayout, setWideLayout] = React.useState(true);
  const [pos, setPos] = React.useState<{ x: number; y: number } | null>(null);
  const dragRef = React.useRef<{
    startX: number; startY: number; origX: number; origY: number; moved: boolean;
    /** dock 现在就是 56×56 的小球盒子，夹取按它自身尺寸算，碰四壁即止 */
    btnW: number; btnH: number;
  } | null>(null);
  const ref = React.useRef<HTMLElement>(null);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => { setMounted(true); }, []);

  // 画布帮助菜单等其它模块可以通过事件直接打开「意见反馈」
  React.useEffect(() => {
    const openFeedback = () => {
      setExpanded(false);
      setWechatOpen(false);
      setTelegramOpen(false);
      setChatOpen(false);
      setFeedbackState('idle');
      setFeedbackOpen(true);
    };
    window.addEventListener('wangpai:feedback', openFeedback);
    return () => window.removeEventListener('wangpai:feedback', openFeedback);
  }, []);

  // 窗口变小时把小球的坐标收回到视口内，避免存到屏幕外再也点不到
  React.useEffect(() => {
    const onResize = () => {
      setPos((prev) => {
        if (!prev) return prev;
        const size = 56;
        const x = Math.min(Math.max(8, prev.x), window.innerWidth - size - 8);
        const y = Math.min(Math.max(8, prev.y), window.innerHeight - size - 8);
        return x === prev.x && y === prev.y ? prev : { x: Math.round(x), y: Math.round(y) };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem('wangpai.contactDockPos');
      if (raw) {
        const parsed = JSON.parse(raw) as { x?: number; y?: number };
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') setPos({ x: parsed.x, y: parsed.y });
      }
    } catch { /* 忽略损坏的本地位置 */ }
  }, []);

  const onDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    const el = ref.current;
    if (!el) return;
    // 第一次拖动时把「right/bottom 锚点」转成「left/top 坐标」，之后全程用坐标移动
    const rect = el.getBoundingClientRect();
    const originX = pos ? pos.x : rect.left;
    const originY = pos ? pos.y : rect.top;
    if (!pos) setPos({ x: Math.round(originX), y: Math.round(originY) });
    dragRef.current = {
      startX: event.clientX, startY: event.clientY, origX: originX, origY: originY, moved: false,
      btnW: rect.width || 56, btnH: rect.height || 56,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onDragMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag.moved = true;
    const pad = 8;
    // 小球自身碰四壁就停，不越过左右上下边界（也不再随位置翻转展开方向）
    const x = Math.min(Math.max(pad, drag.origX + dx), window.innerWidth - drag.btnW - pad);
    const y = Math.min(Math.max(pad, drag.origY + dy), window.innerHeight - drag.btnH - pad);
    setPos({ x: Math.round(x), y: Math.round(y) });
  };

  const onDragEnd = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (drag?.moved) {
      setPos((prev) => {
        if (prev) {
          try { localStorage.setItem('wangpai.contactDockPos', JSON.stringify(prev)); } catch { /* 忽略存储失败 */ }
        }
        return prev;
      });
    }
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    window.setTimeout(() => { dragRef.current = null; }, 0);
  };

  React.useEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)');
    const apply = () => setWideLayout(wide.matches);
    apply();
    wide.addEventListener('change', apply);
    return () => wide.removeEventListener('change', apply);
  }, []);

  React.useEffect(() => {
    if (!wideLayout) return;
    let alive = true;
    fetch('/api/contact-settings')
      .then((r) => r.json())
      .then((json) => {
        if (alive) setData(json);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const loadSupport = React.useCallback(async () => {
    try {
      const res = await fetch('/api/support');
      if (!res.ok) return;
      const json = (await res.json()) as { messages?: SupportMessage[] };
      setMessages(json.messages ?? []);
    } catch { /* 未登录时静默 */ }
  }, []);

  React.useEffect(() => {
    if (!chatOpen) return;
    setChatError(null);
    void loadSupport();
    // 客服回复不会推送：窗口开着时每 6 秒拉一次，避免用户以为「发了没人理」。
    const timer = window.setInterval(() => {
      void loadSupport();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [chatOpen, loadSupport]);

  const sendSupport = async () => {
    const text = chatInput.trim();
    if (!text || sending) return;
    setSending(true);
    setChatError(null);
    try {
      const res = await fetch('/api/support/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setChatInput('');
      await loadSupport();
    } catch (e: any) {
      setChatError(e?.message || '发送失败');
    } finally {
      setSending(false);
    }
  };

  React.useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setExpanded(false);
        setWechatOpen(false);
        setTelegramOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const settings = data?.settings;
  const online = settings?.chat?.online ?? true;

  if (!wideLayout) return null;

  const dock = (
    <aside
      className="AdminContactDock_dock__UetVN wp-contact-dock"
      aria-label="联系管理员"
      ref={ref}
      style={pos ? { left: `${pos.x}px`, top: `${pos.y}px`, right: 'auto', bottom: 'auto' } : undefined}
    >
      <span className="sr-only" role="status" />
      <div className={`wp-contact-wrap ${chatOpen ? 'AdminContactDock_containerHidden__3c2Lw' : ''}`}>
        {expanded ? (
          <div id="admin-contact-channels" className="wp-glass-pop wp-contact-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              className="wp-contact-item"
              onClick={() => {
                setExpanded(false);
                setWechatOpen(false);
                setTelegramOpen(false);
                setChatOpen((v) => !v);
              }}
            >
              <span className="wp-contact-item__left">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>在线客服</span>
              </span>
              <span className="wp-contact-item__tag" data-online={online ? '1' : '0'}>
                {online ? '在线' : '离线'}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="wp-contact-item"
              data-active={wechatOpen ? '1' : '0'}
              onClick={() => {
                setWechatOpen((v) => !v);
                setTelegramOpen(false);
              }}
            >
              <span className="wp-contact-item__left">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                </svg>
                <span>微信客服</span>
              </span>
              <span className="wp-contact-item__sub">{wechatOpen ? '收起' : '扫码'}</span>
            </button>

            {wechatOpen && settings ? (
              <div className="wp-contact-detail">
                {settings.wechat.qrUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="wp-contact-qr" src={settings.wechat.qrUrl} alt="微信二维码" width={120} height={120} />
                ) : null}
                {settings.wechat.id ? <div className="wp-contact-line">{settings.wechat.id}</div> : null}
                {settings.wechat.note ? <div className="wp-contact-note">{settings.wechat.note}</div> : null}
              </div>
            ) : null}

            <button
              type="button"
              role="menuitem"
              className="wp-contact-item"
              data-active={telegramOpen ? '1' : '0'}
              onClick={() => {
                setTelegramOpen((v) => !v);
                setWechatOpen(false);
              }}
            >
              <span className="wp-contact-item__left">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" />
                </svg>
                <span>Telegram</span>
              </span>
              <span className="wp-contact-item__sub">联系</span>
            </button>

            {telegramOpen && settings ? (
              <div className="wp-contact-detail">
                <a className="wp-contact-link" href={settings.telegram.url} target="_blank" rel="noreferrer">
                  @{settings.telegram.username}
                </a>
              </div>
            ) : null}

            <button
              type="button"
              role="menuitem"
              className="wp-contact-item"
              onClick={() => {
                setExpanded(false);
                setWechatOpen(false);
                setTelegramOpen(false);
                setFeedbackState('idle');
                setFeedbackOpen(true);
              }}
            >
              <span className="wp-contact-item__left">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
                  <path d="M9 18h6" /><path d="M10 22h4" />
                </svg>
                <span>意见反馈</span>
              </span>
            </button>
          </div>
        ) : null}

        <button
          type="button"
          aria-label="展开联系方式"
          aria-expanded={expanded}
          aria-controls="admin-contact-channels"
          title="联系客服 / 意见反馈（可拖动）"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
          onClick={(event) => {
            const wasDrag = dragRef.current?.moved === true;
            dragRef.current = null;
            if (wasDrag) {
              event.preventDefault();
              return;
            }
            setExpanded((v) => !v);
          }}
          className="wp-contact-fab"
          data-open={expanded ? '1' : '0'}
        >
          {expanded ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" /><path d="m6 6 12 12" />
            </svg>
          ) : (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
            </svg>
          )}
          <span className="wp-contact-fab__dot" data-online={online ? '1' : '0'} aria-hidden="true" />
        </button>

      </div>

      {chatOpen ? (
        <div id="admin-contact-chat-window" role="dialog" aria-label="在线客服" className="AdminContactDock_chatPanel__Z4tFs">
          <button
            type="button"
            aria-label="关闭在线客服"
            onClick={() => setChatOpen(false)}
            className="AdminContactDock_chatWindowClose__APgl_"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" className="AdminContactDock_chatWindowCloseIcon__L448p">
              <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
          <div className="AdminContactDock_chatPanelHeader__Id51i">
            <strong>在线客服</strong>
            <span className={`AdminContactDock_${online ? 'onlineDot' : 'offlineDot'}__fallback`}>
              {online ? '客服在线' : '客服离线'}
            </span>
          </div>
          <div className="AdminContactDock_chatMessages__w_VWk">
            <div className="AdminContactDock_chatWelcome__q41jP">
              {settings?.chat?.offlineMessage || '如需充值请联系管理员。'}
            </div>
            {messages.map((m) => (
              <div
                key={m.id}
                data-support-msg={m.senderType}
                style={{
                  margin: '6px 0',
                  padding: '7px 10px',
                  borderRadius: 10,
                  fontSize: 12.5,
                  lineHeight: 1.6,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  alignSelf: m.senderType === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '86%',
                  background: m.senderType === 'user' ? 'var(--accent,#4f8cff)' : 'var(--overlay-2,#1b222c)',
                  color: m.senderType === 'user' ? '#fff' : 'inherit',
                }}
              >
                {m.body}
              </div>
            ))}
            {chatError ? (
              <div style={{ fontSize: 11.5, color: '#ff6b6b', marginTop: 4 }}>{chatError}</div>
            ) : null}
          </div>
          <div className="AdminContactDock_chatComposer__PDTCX">
            <input
              placeholder="输入消息..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendSupport();
                }
              }}
            />
            <button type="button" onClick={() => void sendSupport()} disabled={sending || !chatInput.trim()}>
              {sending ? '发送中' : '发送'}
            </button>
          </div>
        </div>
      ) : null}

      {/*
        意见反馈 dialog. The live window is created lazily and is not in any
        capture, so its markup here is an inferred stand-in (documented in
        docs/differences.md); it submits to the local /api/feedback stub.
      */}
      {feedbackOpen ? (
        <div
          id="admin-contact-feedback-window"
          role="dialog"
          aria-label="意见反馈"
          className="AdminContactDock_chatPanel__Z4tFs"
          style={{ padding: 16, width: 320, display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong style={{ fontSize: 14 }}>意见反馈</strong>
            <button type="button" aria-label="关闭意见反馈" onClick={() => setFeedbackOpen(false)} className="AdminContactDock_chatWindowClose__APgl_">
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
          {feedbackState === 'sent' ? (
            <div role="status" style={{ marginBottom: 8, padding: '6px 8px', borderRadius: 6, background: 'var(--overlay-6, rgba(0,0,0,.05))', fontSize: 12, color: 'var(--text-secondary)' }}>
              已提交，我们会尽快处理。
            </div>
          ) : null}
          {feedbackState === 'failed' ? (
            <div role="status" style={{ marginBottom: 8, padding: '6px 8px', borderRadius: 6, background: 'rgba(217,59,74,.1)', fontSize: 12, color: 'var(--danger, #d93b4a)' }}>
              提交失败，请稍后再试。
            </div>
          ) : null}
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (feedbackBusy) return;
              const form = event.currentTarget;
              const body = new FormData(form);
              const message = String(body.get('message') ?? '').trim();
              const contact = String(body.get('email') ?? '').trim();
              setFeedbackBusy(true);
              setFeedbackState('idle');
              try {
                const attachments: string[] = [];
                for (const file of feedbackShots) {
                  // 后端 /api/feedback/upload 收裸二进制（不是 multipart），
                  // 文件名走 ?name=，返回 { id, url }；提交反馈时传 attachments: [id]。
                  const up = await fetch(
                    `/api/feedback/upload?name=${encodeURIComponent(file.name)}`,
                    {
                      method: 'POST',
                      headers: { 'content-type': file.type || 'application/octet-stream' },
                      body: file,
                    },
                  );
                  if (!up.ok) throw new Error('upload failed');
                  const { id } = await up.json();
                  if (typeof id === 'string') attachments.push(id);
                }
                const res = await fetch('/api/feedback', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({
                    category: '其他',
                    content: message,
                    contact,
                    attachments,
                  }),
                });
                setFeedbackState(res.ok ? 'sent' : 'failed');
                if (res.ok) {
                  setFeedbackShots([]);
                  form.reset();
                }
              } catch {
                setFeedbackState('failed');
              } finally {
                setFeedbackBusy(false);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              联系方式（选填）
              <input
                name="email"
                type="text"
                placeholder="邮箱或微信号"
                style={{ height: 32, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-card)', color: 'var(--text-primary)', padding: '0 8px', fontSize: 13 }}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              反馈内容
              <textarea
                name="message"
                required
                rows={4}
                placeholder="说说遇到的问题或想要的功能"
                style={{ borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-card)', color: 'var(--text-primary)', padding: 8, fontSize: 13, resize: 'vertical' }}
              />
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>截图（选填，最多 3 张）</span>
                <label
                  style={{ cursor: 'pointer', color: 'var(--accent-pink, #ff58ae)', fontWeight: 600 }}
                >
                  添加截图
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    hidden
                    onChange={(event) => {
                      const picked = Array.from(event.target.files ?? []).filter((f) => f.type.startsWith('image/') && f.size <= 5 * 1024 * 1024);
                      setFeedbackShots((prev) => [...prev, ...picked].slice(0, 3));
                      event.target.value = '';
                    }}
                  />
                </label>
              </div>
              {feedbackShots.length ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {feedbackShots.map((file, index) => (
                    <span
                      key={`${file.name}-${index}`}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', padding: '2px 6px', borderRadius: 6, background: 'var(--overlay-6, rgba(0,0,0,.05))' }}
                    >
                      <span style={{ maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span>
                      <button
                        type="button"
                        aria-label={`移除 ${file.name}`}
                        onClick={() => setFeedbackShots((prev) => prev.filter((_, i) => i !== index))}
                        style={{ border: 0, background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', padding: 0, lineHeight: 1 }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={feedbackBusy}
              style={{ height: 34, borderRadius: 8, border: 0, background: 'var(--accent-pink, #ff58ae)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: feedbackBusy ? 'wait' : 'pointer', opacity: feedbackBusy ? 0.7 : 1 }}
            >
              {feedbackBusy ? '提交中…' : '提交'}
            </button>
          </form>
        </div>
      ) : null}
    </aside>
  );

  // 挂到 body：页面里存在带 transform 的祖先，会把 position:fixed 变成
  // 相对该祖先定位，导致小球只能在内容区里挪动、下不去。portal 后四边都按视口计算。
  return mounted ? createPortal(dock, document.body) : dock;
}

function ChatBubble() {
  return (
    <svg className="AdminContactDock_chatBubble__HVUIP" viewBox="0 0 24 24" fill="none" focusable="false">
      <path
        fill="currentColor"
        d="M12 3C6.9 3 3 6.4 3 10.4c0 2.2 1.08 4.14 2.86 5.46.28.2.45.53.45.88v2.35c0 .58.65.92 1.13.59l2.66-1.85c.24-.17.53-.24.81-.2.68.08 1.38.12 2.09.12 5.1 0 9-3.4 9-7.5S17.1 3 12 3Z"
      />
      <circle cx="8.4" cy="10.4" r="1.3" fill="#ffffff" />
      <circle cx="12" cy="10.4" r="1.3" fill="#ffffff" />
      <circle cx="15.6" cy="10.4" r="1.3" fill="#ffffff" />
    </svg>
  );
}
