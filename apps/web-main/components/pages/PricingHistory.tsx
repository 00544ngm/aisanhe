'use client';

import * as React from 'react';

/**
 * `/pricing` 的兑换记录（**等价实现**）。
 *
 * 后端 `GET /api/redeem/history` 一直没被前端调用（兑换码兑换本身在 `/pricing`
 * 有入口，但兑换过一次之后看不到记录）。这里在充值页底部挂一个「最近兑换」区块，
 * 客户端自己拉数据，不需要改页面的服务端取数。
 */
type Item = {
  id: string;
  code?: string;
  amount?: number;
  created_at?: string;
  createdAt?: string;
  target_org_id?: string | null;
};

export function PricingHistory() {
  const [items, setItems] = React.useState<Item[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    // 先看有没有登录：未登录时直接请求 /api/redeem/history 会拿到 401，
    // 而浏览器对 401 的 console 报错是 JS 拦不住的（fetch 不会 throw，
    // 但 network 面板与控制台仍会记一条 Failed to load resource）。
    // 所以未登录就干脆不发这个请求。
    (async () => {
      const session = await fetch('/api/auth/session')
        .then((r) => r.json())
        .catch(() => null);
      if (!alive) return;
      if (!session?.user) {
        setItems([]);
        return;
      }
      try {
        const res = await fetch('/api/redeem/history');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (alive) setItems(data.items ?? []);
      } catch (e) {
        if (alive) setErr(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (err || items === null) return null;
  if (items.length === 0) return null;

  const fmt = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  return (
    <section
      aria-label="兑换记录"
      style={{
        maxWidth: 1100, margin: '24px auto 40px', padding: '0 32px',
        display: 'grid', gap: 10,
      }}
    >
      <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>最近兑换（{items.length}）</h2>
      <div style={{ display: 'grid', gap: 6 }}>
        {items.map((it) => (
          <div
            key={it.id}
            data-redeem-code={it.code || ''}
            style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '9px 12px',
              border: '1px solid var(--border-subtle, #2a3340)', borderRadius: 10, fontSize: 13,
            }}
          >
            <code style={{ flex: 1, fontSize: 12.5 }}>{it.code || '—'}</code>
            <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-secondary, #9aa6b2)' }}>
              +{it.amount ?? 0} 积分
            </span>
            {it.target_org_id ? (
              <span style={{ fontSize: 11.5, color: 'var(--text-muted, #9aa6b2)' }}>团队</span>
            ) : null}
            <span style={{ fontSize: 11.5, color: 'var(--text-muted, #9aa6b2)' }}>
              {fmt(it.created_at || it.createdAt)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
