'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { askConfirm, notify } from '@/lib/dialog';

/**
 * `/pricing` 的充值结算（**等价实现**）。
 *
 * 页面上 UI 是完整的 —— 6 个档位按钮、2 个支付方式 radio、自定义金额输入、
 * 「实付金额」、支付方式摘要、「确认支付」按钮 —— **但没有任何 JS**：
 * 档位点了不选中、选支付方式不更新摘要、支付按钮永远 `disabled`。
 *
 * 后端 4 个接口也一直没被调用：
 *   `POST /api/payments/orders {price, coins, method}` → `{order, checkoutUrl}`
 *   `POST /api/payments/orders/:id/pay`               → `{order, balance, balanceCoins}`
 *   `POST /api/payments/orders/:id/cancel`
 *   `GET  /api/payments/orders`                       → `{orders, summary}`
 *
 * 汇率（从档位 aria-label 与后端 `credits = coins * 10` 推出）：
 *   `1 元 = 10 元宝`，`1 元宝 = 10 积分`。
 *
 * 真实收银台需要微信/支付宝商户号；复刻版走本地模拟支付（后端写库、不加真实扣款）。
 */
const COINS_PER_YUAN = 10;
const MIN_PRICE = 10;
const MAX_PRICE = 5000;

const METHOD_TEXT: Record<string, string> = { wechat: '微信支付', alipay: '支付宝' };

export function PricingCheckout() {
  const router = useRouter();
  const [price, setPrice] = React.useState<number>(100);
  const [method, setMethod] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [pending, setPending] = React.useState<{ id: string; price: number; coins: number; method: string } | null>(null);
  const [payCfg, setPayCfg] = React.useState<any>(null);
  const [claimed, setClaimed] = React.useState(false);

  const coins = Math.round(price * COINS_PER_YUAN);

  /** 同步结算区 DOM（这些节点在静态快照里） */
  const sync = React.useCallback(() => {
    const totalEl = document.querySelector<HTMLElement>('.pricing_total__oXafN');
    if (totalEl) totalEl.textContent = `¥${price.toFixed(2)}`;

    const sumMethod = document.querySelector<HTMLElement>('.pricing_summaryMethod__KOSuA');
    const hint = document.querySelector<HTMLElement>('.pricing_payHint__foAOK');
    if (sumMethod) {
      sumMethod.textContent = method ? METHOD_TEXT[method] : '请选择支付方式';
      sumMethod.dataset.selected = String(!!method);
    }
    if (hint) hint.textContent = method ? `将使用${METHOD_TEXT[method]}` : '请选择支付方式';

    const payBtn = document.querySelector<HTMLButtonElement>('.pricing_payButton__Uc5p_');
    const valid = !!method && price >= MIN_PRICE && price <= MAX_PRICE;
    if (payBtn) {
      payBtn.disabled = !valid;
      payBtn.dataset.payReady = String(valid);
    }

    // 档位选中态
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('.pricing_amountStop__giTj1'))) {
      const label = b.getAttribute('aria-label') || '';
      const m = label.match(/¥\s*([\d,]+)/);
      const p = m ? Number(m[1].replace(/,/g, '')) : NaN;
      const on = p === price;
      b.dataset.selected = String(on);
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('is-active', on);
    }

    // 支付方式选中态
    for (const lbl of Array.from(document.querySelectorAll<HTMLElement>('.pricing_methodOption__LeZGl'))) {
      const input = lbl.querySelector<HTMLInputElement>('input[type="radio"]');
      const on = !!input && input.value === method;
      lbl.dataset.selected = String(on);
      if (input) input.checked = on;
    }
  }, [price, method]);

  React.useEffect(() => {
    sync();
  }, [sync]);

  // 档位 / 支付方式 / 自定义金额 / 支付按钮
  React.useEffect(() => {
    const onClick = async (e: Event) => {
      const t = e.target as HTMLElement;

      // 档位
      const stop = t.closest('.pricing_amountStop__giTj1') as HTMLElement | null;
      if (stop) {
        e.preventDefault();
        const label = stop.getAttribute('aria-label') || '';
        const m = label.match(/¥\s*([\d,]+)/);
        if (m) {
          setPrice(Number(m[1].replace(/,/g, '')));
          const custom = document.getElementById('custom-recharge') as HTMLInputElement | null;
          if (custom) custom.value = '';
        }
        return;
      }

      // 支付方式（点 label 或 radio）
      const opt = t.closest('.pricing_methodOption__LeZGl') as HTMLElement | null;
      if (opt) {
        const input = opt.querySelector<HTMLInputElement>('input[type="radio"]');
        if (input) {
          e.preventDefault();
          setMethod(input.value);
        }
        return;
      }

      // 确认支付
      if (t.closest('.pricing_payButton__Uc5p_')) {
        e.preventDefault();
        if (busy) return;
        if (!method) {
          await notify('请先选择支付方式');
          return;
        }
        if (price < MIN_PRICE || price > MAX_PRICE) {
          await notify(`充值金额需在 ¥${MIN_PRICE} – ¥${MAX_PRICE} 之间`);
          return;
        }
        if (!(await askConfirm(`确认下单 ¥${price.toFixed(2)} 购买 ${coins} 元宝？下一步会展示收款码，扫码付款后点「我已完成付款」。`, '去付款'))) return;

        setBusy(true);
        try {
          const created = await fetch('/api/payments/orders', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ price, coins, method }),
          });
          const cj = (await created.json().catch(() => ({}))) as any;
          if (!created.ok) throw new Error(cj?.error || `HTTP ${created.status}`);
          const order = cj?.order;
          if (!order?.id) throw new Error('下单失败：缺少订单号');

          const cfg = await fetch('/api/payments/methods').then((x) => x.json()).catch(() => null);
          setPayCfg(cfg);
          setClaimed(false);
          setPending({ id: order.id, price: order.price ?? price, coins: order.coins ?? coins, method: method as string });
        } catch (err: any) {
          await notify(`下单失败：${err?.message || err}`);
        } finally {
          setBusy(false);
        }
      }
    };

    const onInput = (e: Event) => {
      const el = e.target as HTMLInputElement;
      if (el.id !== 'custom-recharge') return;
      const digits = el.value.replace(/[^\d]/g, '').slice(0, 4);
      if (digits !== el.value) el.value = digits;
      const n = Number(digits);
      if (Number.isFinite(n) && n > 0) setPrice(n);
    };

    document.addEventListener('click', onClick, true);
    document.addEventListener('input', onInput, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('input', onInput, true);
    };
  }, [busy, coins, method, price, router]);

  // 已提交付款：轮询订单状态，管理员确认后自动到账
  React.useEffect(() => {
    if (!pending || !claimed) return;
    let stopped = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/payments/orders/${pending.id}`, { cache: 'no-store' });
        const j = (await r.json().catch(() => ({}))) as any;
        if (stopped) return;
        if (j?.order?.status === 'paid') {
          stopped = true;
          setPending(null);
          setClaimed(false);
          void notify(`已到账：+${pending.coins} 元宝`);
          router.refresh();
        } else if (j?.order?.status === 'cancelled') {
          stopped = true;
          setPending(null);
          setClaimed(false);
          void notify('该订单已被取消');
        }
      } catch { /* 下一轮再试 */ }
    };
    const timer = setInterval(tick, 3000);
    tick();
    return () => { stopped = true; clearInterval(timer); };
  }, [pending, claimed, router]);

  const qr = payCfg?.[pending?.method || '']?.qrUrl as string | undefined;
  const closePending = async () => {
    if (pending) {
      await fetch(`/api/payments/orders/${pending.id}/cancel`, { method: 'POST' }).catch(() => null);
    }
    setPending(null);
    setClaimed(false);
  };
  const claimPaid = async () => {
    if (!pending) return;
    const r = await fetch(`/api/payments/orders/${pending.id}/claim`, { method: 'POST' });
    const j = (await r.json().catch(() => ({}))) as any;
    if (!r.ok) { void notify(j?.error || `提交失败（HTTP ${r.status}）`); return; }
    setClaimed(true);
  };

  if (!pending) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9500, background: 'rgba(17,17,20,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      role="dialog" aria-modal="true">
      <div style={{ width: 380, maxWidth: '100%', background: '#fff', borderRadius: 16, padding: 22, boxShadow: '0 24px 60px rgba(16,16,20,.24)' }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: '#17171c' }}>
          {pending.method === 'alipay' ? '支付宝扫码支付' : '微信扫码支付'}
        </div>
        <div style={{ marginTop: 6, fontSize: 13, color: '#6b6b76' }}>
          应付 <b style={{ color: '#d1006e' }}>¥{Number(pending.price).toFixed(2)}</b>
          ，到账 {pending.coins} 元宝
        </div>
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center', background: '#fafafb', borderRadius: 12, padding: 14, minHeight: 180 }}>
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="收款码" style={{ width: 220, height: 220, objectFit: 'contain' }} />
          ) : (
            <div style={{ alignSelf: 'center', color: '#9a9aa5', fontSize: 13, textAlign: 'center' }}>
              管理员尚未上传收款码<br />请稍后再试或联系客服
            </div>
          )}
        </div>
        <div style={{ marginTop: 12, fontSize: 12, color: '#8a8a95', lineHeight: 1.6 }}>
          {payCfg?.note || '扫码付款后点击「我已完成付款」，管理员核对到账后自动加元宝。'}
        </div>
        {claimed && (
          <div style={{ marginTop: 10, fontSize: 13, color: '#1a8f4c' }}>已提交，正在等待管理员确认到账…</div>
        )}
        <div style={{ marginTop: 16, display: 'flex', gap: 10 }}>
          <button type="button" onClick={closePending}
            style={{ flex: 1, height: 40, borderRadius: 10, border: '1px solid #e3e4e8', background: '#fff', color: '#444', cursor: 'pointer' }}>
            取消订单
          </button>
          <button type="button" onClick={claimPaid} disabled={claimed}
            style={{ flex: 1.4, height: 40, borderRadius: 10, border: 0, background: claimed ? '#f3c6dc' : '#e6007a', color: '#fff', fontWeight: 600, cursor: claimed ? 'default' : 'pointer' }}>
            {claimed ? '等待确认…' : '我已完成付款'}
          </button>
        </div>
      </div>
    </div>
  );
}
