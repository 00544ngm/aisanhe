'use client';

import { useEffect, useState } from 'react';

type LoginRow = { ip: string; ua: string; ok: boolean; reason: string | null; at: string };

/** 账号安全：登录记录 + 退出所有设备（挂在 /settings 底部） */
export function SettingsSecurity({ initialLogins = [] }: { initialLogins?: LoginRow[] }) {
  const [rows, setRows] = useState<LoginRow[]>(initialLogins);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let alive = true;
    fetch('/api/user/security/logins', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { logins: [] }))
      .then((d) => { if (alive) setRows(Array.isArray(d.logins) ? d.logins : []); })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, []);

  const logoutAll = async () => {
    if (busy) return;
    if (!window.confirm('退出所有设备？当前浏览器也需要重新登录。')) return;
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/user/security/logout-all', { method: 'POST', credentials: 'include' });
      if (!r.ok) throw new Error('failed');
      setMsg('已退出所有设备，正在跳转…');
      // 退出后回首页（登录是首页上的弹窗，不该把用户直接丢到表单页）
      setTimeout(() => { window.location.href = '/'; }, 800);
    } catch {
      setMsg('操作失败，请稍后再试');
      setBusy(false);
    }
  };

  const fmt = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('zh-CN', { hour12: false });
  };

  return (
    <section
      data-settings-security="1"
      style={{
        margin: '8px 8px 24px 4px',
        padding: 18,
        borderRadius: 16,
        background: 'var(--bg-primary, #fff)',
        border: '1px solid var(--border-color, #ececf1)',
        color: 'var(--text-primary, #17181c)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>登录与设备</div>
          <div style={{ marginTop: 4, fontSize: 12, color: 'var(--text-secondary, #8b8f98)' }}>
            最近 12 条登录记录；发现陌生设备请立即改密码并退出所有设备。
          </div>
        </div>
        <button
          type="button"
          onClick={logoutAll}
          disabled={busy}
          data-security="logout-all"
          style={{
            height: 34, padding: '0 14px', borderRadius: 8, cursor: busy ? 'default' : 'pointer',
            border: '1px solid #f0c2d6', background: '#fff', color: '#c2185b', fontSize: 12.5, fontWeight: 600,
          }}
        >
          {busy ? '处理中…' : '退出所有设备'}
        </button>
      </div>

      <div style={{ marginTop: 12, fontSize: 12.5 }}>
        {rows.length === 0 ? (
          <div style={{ color: 'var(--text-secondary, #8b8f98)' }}>暂无登录记录（本次升级后开始记录）。</div>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            {rows.map((x, i) => (
              <div
                key={`${x.at}-${i}`}
                style={{
                  display: 'grid', gridTemplateColumns: '150px 130px 1fr', gap: 10,
                  padding: '8px 10px', borderRadius: 8, background: 'var(--bg-card-hover, #fafafb)',
                  fontSize: 12,
                }}
              >
                <span style={{ color: x.ok ? '#1a8f4c' : '#c62828' }}>{x.ok ? '成功' : '失败'} · {fmt(x.at)}</span>
                <span style={{ color: 'var(--text-secondary, #8b8f98)' }}>{x.ip || '—'}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={x.ua}>
                  {x.ua || '—'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      {msg && <div style={{ marginTop: 10, fontSize: 12, color: '#c2185b' }}>{msg}</div>}
    </section>
  );
}
