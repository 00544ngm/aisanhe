'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/help` 的客服会话状态（**等价实现**）。
 *
 * 页面底部原来只有静态文案「联系我们的支持团队，通常在 24 小时内回复
 * （右下角「在线客服」可直接发消息）」，但后端 `GET /api/support` 一直有数据：
 *   `{ conversation, messages }` —— 当前用户的客服会话与最近消息。
 *
 * 这里在静态文案下方补一个真实状态条：
 *   - 未登录 → 提示登录后可发起会话
 *   - 还没会话 → 「发起咨询」按钮（POST /api/support/messages）
 *   - 已有会话 → 显示状态、消息数、最后一条时间，并可展开最近 3 条
 */
type Msg = {
  id: string;
  senderType?: string;
  sender_type?: string;
  content?: string;
  message?: string;
  createdAt?: string;
  created_at?: string;
};

type Conv = { id: string; status?: string; createdAt?: string; created_at?: string } | null;

export function HelpSupportStatus({ loggedIn = false }: { loggedIn?: boolean }) {
  const router = useRouter();
  const [conv, setConv] = React.useState<Conv>(null);
  const [msgs, setMsgs] = React.useState<Msg[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!loggedIn) return;
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch('/api/support');
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setConv(data.conversation ?? null);
      setMsgs(Array.isArray(data.messages) ? data.messages : []);
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [loggedIn]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch('/api/support/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setDraft('');
      await load();
      setOpen(true);
      router.refresh();
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const fmt = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  if (!loggedIn) {
    return (
      <div data-help-support="guest" style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-muted,#9aa6b2)' }}>
        登录后可以在这里查看你的咨询记录。
      </div>
    );
  }

  if (loading && !conv) {
    return (
      <div data-help-support="loading" style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-muted,#9aa6b2)' }}>
        正在加载咨询记录…
      </div>
    );
  }

  const recent = msgs.slice(-3);
  const statusText = conv ? (conv.status === 'open' ? '进行中' : conv.status || '已建立') : '暂无会话';

  return (
    <div data-help-support="ready" style={{ marginTop: 12, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12.5 }}>
        <span style={{ color: 'var(--text-secondary,#c9d1d9)' }}>
          咨询状态：<strong>{statusText}</strong>
        </span>
        {conv ? (
          <>
            <span style={{ color: 'var(--text-muted,#9aa6b2)' }}>{msgs.length} 条消息</span>
            {msgs.length > 0 && (
              <span style={{ color: 'var(--text-muted,#9aa6b2)' }}>
                最近 {fmt(msgs[msgs.length - 1]?.createdAt || msgs[msgs.length - 1]?.created_at)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              style={{ padding: '3px 10px', borderRadius: 7, border: '1px solid var(--border-subtle,#2a3340)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12 }}
            >
              {open ? '收起' : '展开'}
            </button>
          </>
        ) : null}
      </div>

      {open && recent.length > 0 && (
        <div style={{ display: 'grid', gap: 6 }}>
          {recent.map((m) => {
            const mine = (m.senderType || m.sender_type) === 'user';
            return (
              <div
                key={m.id}
                data-help-msg={m.id}
                style={{
                  padding: '7px 10px', borderRadius: 8, fontSize: 12.5, lineHeight: 1.55,
                  background: mine ? 'var(--accent,#4f8cff)' + '22' : 'var(--overlay-2,#1b222c)',
                  border: '1px solid var(--border-subtle,#2a3340)',
                  justifySelf: mine ? 'end' : 'start', maxWidth: '82%',
                }}
              >
                <span style={{ fontSize: 11, opacity: 0.65, marginRight: 6 }}>{mine ? '我' : '客服'}</span>
                {m.content || m.message || ''}
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send();
          }}
          placeholder="直接在这里发一条咨询…"
          style={{ flex: 1, height: 34, padding: '0 12px', borderRadius: 8, border: '1px solid var(--border-subtle,#2a3340)', background: 'transparent', color: 'inherit', fontSize: 12.5 }}
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={busy || !draft.trim()}
          style={{
            height: 34, padding: '0 16px', borderRadius: 8, border: 0,
            background: 'var(--accent,#4f8cff)', color: '#fff', fontSize: 12.5,
            cursor: busy || !draft.trim() ? 'not-allowed' : 'pointer',
            opacity: busy || !draft.trim() ? 0.5 : 1,
          }}
        >
          {busy ? '发送中…' : '发送'}
        </button>
      </div>

      {err ? <div style={{ fontSize: 12.5, color: '#ff8787' }}>{err}</div> : null}
    </div>
  );
}
