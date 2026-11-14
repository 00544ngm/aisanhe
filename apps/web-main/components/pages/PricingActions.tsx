'use client';
import { askConfirm } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/pricing` 的两个动作弹窗（**等价实现**）。
 *
 * 页面上两个按钮一直是死的，但后端接口齐全：
 *   - 「兑换码」→ `POST /api/redeem {code}` → `{amount, balance}`
 *                （400 无效 / 429 频率限制）
 *   - 「充值记录」→ `GET /api/payments/orders` → `{orders, summary}`
 *   - 每条待支付订单可 `POST /api/payments/orders/:id/pay`（本地模拟收银台）
 *     或 `POST /api/payments/orders/:id/cancel`
 *
 * 线上真实收银台会跳微信/支付宝；复刻版后端返回 `wangpai://checkout/<id>`，
 * 这里用一个确认框模拟「支付完成」，不接真实支付渠道。
 */
type Order = {
  id: string;
  price?: number;
  coins?: number;
  credits?: number;
  method?: string | null;
  status?: string;
  createdAt?: string;
  createdAtLabel?: string;
  paidAt?: string | null;
};

type Summary = { count?: number; paidCount?: number; paidAmount?: number; coinsBought?: number };

const STATUS_TEXT: Record<string, { label: string; color: string }> = {
  pending: { label: '待支付', color: '#f59e0b' },
  paid: { label: '已支付', color: '#22c55e' },
  cancelled: { label: '已取消', color: '#94a3b8' },
  expired: { label: '已过期', color: '#94a3b8' },
};

export function PricingActions() {
  const router = useRouter();
  const [mode, setMode] = React.useState<null | 'redeem' | 'orders'>(null);
  const [code, setCode] = React.useState('');
  const [msg, setMsg] = React.useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [orders, setOrders] = React.useState<Order[] | null>(null);
  const [summary, setSummary] = React.useState<Summary | null>(null);

  const loadOrders = React.useCallback(async () => {
    setOrders(null);
    try {
      const res = await fetch('/api/payments/orders');
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setOrders(data.orders ?? []);
      setSummary(data.summary ?? null);
    } catch (e: any) {
      setMsg({ text: `加载失败：${e?.message || e}`, ok: false });
      setOrders([]);
    }
  }, []);

  React.useEffect(() => {
    const onClick = (e: Event) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-redeem-open]')) {
        e.preventDefault();
        setMode('redeem');
        setMsg(null);
        return;
      }
      if (t.closest('[data-orders-open]')) {
        e.preventDefault();
        setMode('orders');
        setMsg(null);
        void loadOrders();
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [loadOrders]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const doRedeem = async () => {
    const c = code.trim();
    if (!c) return setMsg({ text: '请输入兑换码', ok: false });
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/redeem', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: c }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      const coins = Math.round((Number(data.balance) / 10) * 10) / 10;
      setMsg({ text: `兑换成功，+${data.amount} 积分（当前余额 ${coins} 元宝）`, ok: true });
      setCode('');
      router.refresh();
    } catch (e: any) {
      setMsg({ text: `兑换失败：${e?.message || e}`, ok: false });
    } finally {
      setBusy(false);
    }
  };

  const payOrder = async (id: string) => {
    if (!await askConfirm('已完成扫码付款？提交后等待管理员核对到账。')) return;
    try {
      const res = await fetch(`/api/payments/orders/${id}/claim`, { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setMsg({ text: '已提交，管理员核对账单后自动加元宝', ok: true });
      await loadOrders();
      router.refresh();
    } catch (e: any) {
      setMsg({ text: `提交失败：${e?.message || e}`, ok: false });
    }
  };

  const cancelOrder = async (id: string) => {
    if (!await askConfirm('取消这笔订单？')) return;
    try {
      const res = await fetch(`/api/payments/orders/${id}/cancel`, { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await loadOrders();
    } catch (e: any) {
      setMsg({ text: `取消失败：${e?.message || e}`, ok: false });
    }
  };

  if (!mode) return null;

  return (
    <div
      role="dialog"
      aria-label={mode === 'redeem' ? '兑换码' : '充值记录'}
      onClick={() => setMode(null)}
      style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: mode === 'orders' ? 'min(720px, 94vw)' : 'min(460px, 94vw)',
          maxHeight: '82vh', display: 'flex', flexDirection: 'column',
          background: 'var(--bg-primary,#0d1117)', borderRadius: 14,
          border: '1px solid var(--border-subtle,#2a3340)', overflow: 'hidden',
        }}
      >
        <header style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderBottom: '1px solid var(--border-subtle,#2a3340)' }}>
          <strong style={{ fontSize: 15, flex: 1 }}>{mode === 'redeem' ? '兑换码' : '充值记录'}</strong>
          <button
            type="button"
            onClick={() => setMode(null)}
            style={{ padding: '5px 12px', borderRadius: 8, border: '1px solid var(--border-subtle,#2a3340)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12.5 }}
          >
            关闭
          </button>
        </header>

        <div style={{ overflow: 'auto', padding: 16, display: 'grid', gap: 12 }}>
          {mode === 'redeem' ? (
            <>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted,#9aa6b2)', lineHeight: 1.6 }}>
                输入兑换码后积分会立即到账。同一个码不能重复兑换。
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  value={code}
                  autoFocus
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void doRedeem();
                  }}
                  placeholder="例如 WPAN-XXXX-XXXXXX"
                  style={{ flex: 1, height: 38, padding: '0 12px', borderRadius: 9, border: '1px solid var(--border-subtle,#2a3340)', background: 'transparent', color: 'inherit', fontSize: 13 }}
                />
                <button
                  type="button"
                  onClick={() => void doRedeem()}
                  disabled={busy}
                  style={{ height: 38, padding: '0 18px', borderRadius: 9, border: 0, background: 'var(--accent,#4f8cff)', color: '#fff', fontSize: 13, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.6 : 1 }}
                >
                  兑换
                </button>
              </div>
              {msg ? (
                <div style={{ fontSize: 12.5, color: msg.ok ? '#22c55e' : '#ff8787', lineHeight: 1.6 }}>{msg.text}</div>
              ) : null}
            </>
          ) : (
            <>
              {summary ? (
                <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--text-muted,#9aa6b2)' }}>
                  <span>订单 {summary.count ?? 0} 笔</span>
                  <span>已支付 {summary.paidCount ?? 0} 笔</span>
                  <span>累计 ¥{summary.paidAmount ?? 0}</span>
                  <span>累计获得 {summary.coinsBought ?? 0} 元宝</span>
                </div>
              ) : null}

              {orders === null ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted,#9aa6b2)', padding: 20, textAlign: 'center' }}>加载中…</div>
              ) : orders.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted,#9aa6b2)', padding: 20, textAlign: 'center' }}>还没有充值订单。</div>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {orders.map((o) => {
                    const st = STATUS_TEXT[String(o.status)] ?? { label: String(o.status), color: '#94a3b8' };
                    return (
                      <div
                        key={o.id}
                        data-order-id={o.id}
                        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: '1px solid var(--border-subtle,#2a3340)', borderRadius: 10, fontSize: 12.5 }}
                      >
                        <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 68 }}>¥{o.price ?? 0}</span>
                        <span style={{ color: 'var(--text-secondary,#c9d1d9)', minWidth: 92 }}>{o.coins ?? 0} 元宝</span>
                        <span style={{ color: st.color, minWidth: 56 }}>{st.label}</span>
                        <span style={{ color: 'var(--text-muted,#9aa6b2)', flex: 1, fontSize: 11.5 }}>
                          {o.method || '未选渠道'} · {String(o.createdAt || o.createdAtLabel || '').slice(0, 19).replace('T', ' ')}
                        </span>
                        {o.status === 'pending' ? (
                          <>
                            <button type="button" onClick={() => void payOrder(o.id)} style={{ padding: '3px 10px', borderRadius: 6, border: 0, background: 'var(--accent,#4f8cff)', color: '#fff', fontSize: 11.5, cursor: 'pointer' }}>
                              我已完成付款
                            </button>
                            <button type="button" onClick={() => void cancelOrder(o.id)} style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid #7a2e2e', background: 'transparent', color: '#ff8787', fontSize: 11.5, cursor: 'pointer' }}>
                              取消
                            </button>
                          </>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}

              {msg ? <div style={{ fontSize: 12.5, color: msg.ok ? '#22c55e' : '#ff8787' }}>{msg.text}</div> : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
