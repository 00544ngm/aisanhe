// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_chat.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
/* eslint-disable */
import * as React from 'react';

/** 把会话按最近活动时间分成「今天 / 昨天 / 7 天内 / 30 天内 / 更早」五档（对齐线上的 .chat-conv-group） */
function groupConversations<T extends { id: string; updatedAt?: string | null; createdAt?: string | null }>(
  list: T[],
): Array<[string, T[]]> {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today0 = startOfDay(now);
  const dayMs = 86400_000;
  const buckets: Array<[string, T[]]> = [
    ['今天', []],
    ['昨天', []],
    ['7 天内', []],
    ['30 天内', []],
    ['更早', []],
  ];
  for (const c of list) {
    const raw = c.updatedAt || c.createdAt || '';
    const ts = raw ? new Date(raw).getTime() : NaN;
    if (!Number.isFinite(ts)) {
      buckets[4][1].push(c);
      continue;
    }
    const d0 = startOfDay(new Date(ts));
    if (d0 >= today0) buckets[0][1].push(c);
    else if (d0 >= today0 - dayMs) buckets[1][1].push(c);
    else if (d0 >= today0 - 7 * dayMs) buckets[2][1].push(c);
    else if (d0 >= today0 - 30 * dayMs) buckets[3][1].push(c);
    else buckets[4][1].push(c);
  }
  return buckets.filter(([, v]) => v.length > 0);
}

function attachmentsOf(meta?: string | null): Array<{ url: string; name: string }> {
  if (!meta) return [];
  try {
    const value = JSON.parse(meta);
    return Array.isArray(value?.attachments) ? value.attachments : [];
  } catch {
    return [];
  }
}

/** 行内格式：**粗体** 与 `代码`，其余按纯文本渲染（不做 HTML 注入）。 */
function inlineNodes(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).filter((p) => p !== '');
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={`${keyPrefix}-b-${i}`} style={{ fontWeight: 650 }}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={`${keyPrefix}-c-${i}`} style={{ padding: '1px 5px', borderRadius: 5, background: '#eef0f4', fontSize: 13 }}>
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${i}`}>{part}</React.Fragment>;
  });
}

/** 轻量排版：空行分段、- / • 与 1. 列表，其余按段落。 */
function richBlocks(text: string): React.ReactNode[] {
  const blocks: React.ReactNode[] = [];
  const lines = text.split(/\r?\n/);
  let items: string[] = [];
  let ordered = false;

  const flush = () => {
    if (items.length === 0) return;
    const body = items.map((item, i) => (
      <li key={`li-${blocks.length}-${i}`} style={{ margin: '2px 0', lineHeight: 1.75 }}>
        {inlineNodes(item, `li-${blocks.length}-${i}`)}
      </li>
    ));
    blocks.push(
      ordered ? (
        <ol key={`list-${blocks.length}`} style={{ margin: 0, paddingLeft: 20 }}>{body}</ol>
      ) : (
        <ul key={`list-${blocks.length}`} style={{ margin: 0, paddingLeft: 20 }}>{body}</ul>
      ),
    );
    items = [];
  };

  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    if (line.trim() === '') {
      flush();
      blocks.push(<div key={`gap-${index}`} style={{ height: 2 }} />);
      return;
    }
    const bullet = line.match(/^\s*[-•]\s+(.*)$/);
    if (bullet) {
      if (ordered) flush();
      ordered = false;
      items.push(bullet[1]);
      return;
    }
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (numbered) {
      if (!ordered) flush();
      ordered = true;
      items.push(numbered[1]);
      return;
    }
    flush();
    blocks.push(
      <p key={`p-${index}`} style={{ margin: 0, lineHeight: 1.8 }}>
        {inlineNodes(line, `p-${index}`)}
      </p>,
    );
  });
  flush();
  return blocks;
}

function timeLabel(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

export function ChatContent({
  userName = '',
  userEmail = '',
  conversations = [],
  active = null,
  messages = [],
}: {
  userName?: string;
  userEmail?: string;
  conversations?: Array<{ id: string; title?: string; messageCount?: number; lastMessage?: string | null; updatedAt?: string }>;
  active?: { id: string; title?: string } | null;
  messages?: Array<{ id: string; role: string; content: string; meta?: string | null; createdAt?: string }>;
}) {
  return (
    <>
      <div className="chat-shell chat_shell__Gks9K">
        <aside id="chat-conversations" className="chat-sidebar" aria-label="对话">
          <div className="chat-sidebar-head">
            <h2 className="chat-sidebar-title">对话</h2>
          </div>
          <button type="button" className="chat-new-btn" id="chat-new" data-chat-action="new">
            <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
              <path d="M5 12h14"></path>
              <path d="M12 5v14"></path>
            </svg>
            新建对话
          </button>
          <label className="chat-search">
            <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-search" aria-hidden="true">
              <path d="m21 21-4.34-4.34"></path>
              <circle cx="11" cy="11" r="8"></circle>
            </svg>
            <input placeholder="搜索对话" aria-label="搜索对话" type="search" defaultValue="" />
          </label>
          <div className="chat-conv-list">
            {conversations.length === 0 ? (
              <div className="chat-conv-empty">还没有会话</div>
            ) : (
              // 线上按「今天 / 昨天 / 7 天内 / 30 天内 / 更早」分组（.chat-conv-group + 组标题）
              groupConversations(conversations).map(([label, list]) => (
                <div className="chat-conv-group" key={label} data-conv-group={label}>
                  <div
                    className="chat-conv-group-head"
                    style={{ fontSize: 11, fontWeight: 600, opacity: 0.55, padding: '8px 10px 4px', letterSpacing: '0.02em' }}
                  >
                    {label}
                  </div>
                  {list.map((c) => (
                    <div
                      key={c.id}
                      className={`chat-conv-item${active?.id === c.id ? ' is-active' : ''}`}
                      data-conv-id={c.id}
                      data-conv-title={c.title || '新对话'}
                      style={{
                        position: 'relative', display: 'grid', width: '100%', borderRadius: 8,
                        background: active?.id === c.id ? 'var(--bg-card-hover, #1e1e1e)' : 'transparent',
                      }}
                    >
                      <a
                        href={`/chat?c=${c.id}`}
                        className="chat-conv-open"
                        style={{
                          display: 'grid', gap: 2, width: '100%', textAlign: 'left', padding: '8px 30px 8px 10px',
                          border: 0, background: 'transparent', borderRadius: 8, cursor: 'pointer', color: 'inherit',
                          fontSize: 13, textDecoration: 'none',
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title || '新对话'}</span>
                        <span style={{ fontSize: 11, opacity: 0.6 }}>{c.messageCount ?? 0} 条 · {String(c.lastMessage ?? '').slice(0, 22)}</span>
                      </a>
                      <button
                        type="button"
                        className="chat-conv-del"
                        data-conv-delete={c.id}
                        aria-label={`删除对话：${c.title || '新对话'}`}
                        title="删除对话"
                        style={{
                          position: 'absolute', right: 4, top: 6, width: 24, height: 24, display: 'grid', placeItems: 'center',
                          border: 0, borderRadius: 6, background: 'transparent', color: 'inherit', opacity: 0.5,
                          cursor: 'pointer', padding: 0,
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6h18"></path>
                          <path d="M8 6V4h8v2"></path>
                          <path d="M19 6l-1 14H6L5 6"></path>
                          <path d="M10 11v6"></path>
                          <path d="M14 11v6"></path>
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </aside>
        <main className="chat-main">
          <header className="chat-thread-head">
            <button type="button" className="chat-icon-btn" data-chat-collapse="1" aria-label="收起对话列表" aria-controls="chat-conversations" aria-expanded="true">
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-panel-left-close" aria-hidden="true">
                <rect width={18} height={18} x="3" y="3" rx="2"></rect>
                <path d="M9 3v18"></path>
                <path d="m16 15-3-3 3-3"></path>
              </svg>
            </button>
            <div className="chat-thread-head-copy">
              <div className="chat-thread-title" title={active?.title || '新对话'}>{active?.title || '新对话'}</div>
            </div>
          </header>
          <div className="chat_conversationBody__vqCxY chat_welcomeBody__LuYO9">
            <div className="chat_threadArea__0StVR">
              <div className="chat-thread">
                {active && messages.length > 0 ? (
                  <div data-chat-list="1" style={{ display: 'grid', gap: 22, width: '100%', paddingTop: 4 }}>
                    {messages.map((m) => {
                      const mine = m.role === 'user';
                      const files = attachmentsOf(m.meta);
                      const who = mine ? (userName || '我') : 'AI 助手';
                      const when = timeLabel(m.createdAt);
                      return (
                        <div
                          key={m.id}
                          data-role={m.role}
                          style={{ display: 'flex', gap: 10, alignItems: 'flex-start', justifyContent: mine ? 'flex-end' : 'flex-start' }}
                        >
                          {!mine ? (
                            <div
                              aria-hidden="true"
                              style={{
                                flex: '0 0 auto', width: 30, height: 30, borderRadius: '50%',
                                display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, color: '#fff',
                                background: 'linear-gradient(135deg, #ff58ae, #8b5cf6)',
                              }}
                            >
                              AI
                            </div>
                          ) : null}
                          <div style={{ display: 'grid', gap: 6, maxWidth: 'min(660px, 78%)', minWidth: 0 }}>
                            <div
                              style={{
                                display: 'flex', gap: 8, alignItems: 'baseline',
                                justifyContent: mine ? 'flex-end' : 'flex-start',
                                fontSize: 12, color: '#8b8f98',
                              }}
                            >
                              <span style={{ fontWeight: 600, color: '#5f636b' }}>{who}</span>
                              {when ? <span>{when}</span> : null}
                            </div>
                            <div
                              data-chat-bubble="1"
                              style={{
                                display: 'grid', gap: 8, padding: '11px 15px', fontSize: 14, color: '#1f2126',
                                wordBreak: 'break-word',
                                /* 显式给行高：不写的话会继承外层，字体加载前后行高会跳，
                                   最后一行正好被气泡底边切掉（截图就是这个现象） */
                                lineHeight: 1.8,
                                /* 气泡高度由内容撑开，永远不要裁内容 */
                                overflow: 'visible',
                                borderRadius: mine ? '14px 14px 4px 14px' : '4px 14px 14px 14px',
                                background: mine ? '#ffe9f4' : '#f6f7f9',
                                border: mine ? '1px solid #ffd0e6' : '1px solid #eceef2',
                                boxShadow: '0 1px 2px rgba(16, 24, 40, .04)',
                              }}
                            >
                              {richBlocks(m.content)}
                              {files.length > 0 ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                  {files.map((file) => (
                                    <img
                                      key={file.url}
                                      src={file.url}
                                      alt={file.name}
                                      style={{ width: 150, height: 150, objectFit: 'cover', borderRadius: 10 }}
                                    />
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                          {mine ? (
                            <div
                              aria-hidden="true"
                              style={{
                                flex: '0 0 auto', width: 30, height: 30, borderRadius: '50%',
                                display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700,
                                color: '#5f636b', background: '#f1f2f5', border: '1px solid #e6e8ec',
                              }}
                            >
                              {who.slice(0, 1)}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                <div className="chat_welcomeHeading__hI5mr">
                  <span className="chat_welcomeIcon__wq4pu" aria-hidden="true">
                    <span className="ModelBrandIcon_icon__4q9VB" aria-hidden="true" style={{ width: "28px", height: "28px", maskImage: "url(\"/icons/chat-models/xai.svg\")" }}></span>
                  </span>
                  <h2 className="chat_welcomeTitle__z8iIX">早上好，{userName || '创作者'}</h2>
                </div>
                )}
              </div>
            </div>
            <div className="chat-composer" style={{ paddingTop: 22 }}>
              <div className="chat-composer-card">
                <div className="chat-composer-box">
                  <div id="chat-input" className="generate-prompt-textarea rich-prompt rich-empty" role="textbox" aria-multiline="true" aria-label="提示词" data-placeholder="向 grok-4.7-build-fast 提问…" contentEditable="true" spellCheck="false"></div>
                </div>
                <div className="chat-composer-toolbar">
                  <div className="chat-composer-toolbar-left">
                    <input accept="image/*" multiple hidden type="file" />
                    <button type="button" className="chat_toolsButton__D2_51" aria-label="更多工具" title="更多工具" aria-haspopup="dialog" aria-expanded="false">
                      <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                        <path d="M5 12h14"></path>
                        <path d="M12 5v14"></path>
                      </svg>
                    </button>
                    <div className="chat-model-picker">
                      <button type="button" className="chat-model-btn" aria-haspopup="dialog" aria-expanded="false" aria-label="选择模型">
                        <span className="ModelBrandIcon_icon__4q9VB ModelBrandIcon_row__ztxvV" aria-hidden="true" style={{ width: "16px", height: "16px", maskImage: "url(\"/icons/chat-models/xai.svg\")" }}></span>
                        <span className="chat-model-name">grok-4.7-build-fast</span>
                        <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-down" aria-hidden="true">
                          <path d="m6 9 6 6 6-6"></path>
                        </svg>
                      </button>
                    </div>
                    <button type="button" className="chat_resourceButton__oOswm" aria-label="MCP 服务器" aria-haspopup="dialog" aria-expanded="false" title="MCP 服务器">
                      <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plug" aria-hidden="true">
                        <path d="M12 22v-5"></path>
                        <path d="M15 8V2"></path>
                        <path d="M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z"></path>
                        <path d="M9 8V2"></path>
                      </svg>
                      <span>MCP 服务器</span>
                      <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-down" aria-hidden="true">
                        <path d="m6 9 6 6 6-6"></path>
                      </svg>
                    </button>
                    <button type="button" className="chat_resourceButton__oOswm" aria-label="技能" aria-haspopup="dialog" aria-expanded="false" title="技能">
                      <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-scroll-text" aria-hidden="true">
                        <path d="M15 12h-5"></path>
                        <path d="M15 8h-5"></path>
                        <path d="M19 17V5a2 2 0 0 0-2-2H4"></path>
                        <path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"></path>
                      </svg>
                      <span>技能</span>
                      <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-down" aria-hidden="true">
                        <path d="m6 9 6 6 6-6"></path>
                      </svg>
                    </button>
                  </div>
                  <div className="chat_toolbarRight__xJdB0">
                    <button type="button" className="chat_contextButton__a1fgH" aria-label="上下文用量: 剩余 ≈1M / 总量 1M; 已用 ≈0 (0%)" title="上下文用量: 剩余 ≈1M / 总量 1M; 已用 ≈0 (0%)" aria-haspopup="dialog" aria-expanded="false">
                      <svg viewBox="0 0 32 32" width={28} height={28} aria-hidden="true">
                        <circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="3"></circle>
                        <circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray="75.4" strokeDashoffset="75.4" transform="rotate(-90 16 16)"></circle>
                      </svg>
                      <span className="chat_contextInline__o11aZ" aria-hidden="true">
                        <span className="chat_contextInlineCaption__VKcNG">剩余 / 总量</span>
                        <span className="chat_contextInlineValue__1IVJq">
                          ≈1M
                          <span>/ 1M</span>
                        </span>
                      </span>
                    </button>
                    <button type="button" className="chat-send-btn" aria-label="发送" id="chat-send" data-chat-action="send">
                      <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-up" aria-hidden="true">
                        <path d="m5 12 7-7 7 7"></path>
                        <path d="M12 19V5"></path>
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
              <p className="chat-disclaimer">AI 也会说错。重要信息请再核对。</p>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}
