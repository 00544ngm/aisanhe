'use client';


import * as React from 'react';

/**
 * Purchase-flow state machine for the coin top-up page.
 *
 * The page body is converted from the captured DOM, so the interaction layer
 * drives those captured nodes instead of re-rendering them:
 *   - tier buttons (`.pricing_amountStop__giTj1`, `aria-label="¥10 · 100 Flight Coins"`)
 *   - the custom-amount field (`#custom-recharge`, ¥10–¥5,000, integers only)
 *   - the payment-method radios (`name="recharge-pay-method"`)
 *   - the order summary (`本次补给` / `充值后余额` / `支付方式`) and the pay button
 *
 * Every value it writes is computed the same way the live page does: the balance
 * comes from the session (562.6 Flight Coins) and the summary shows
 * balance + top-up with one decimal.
 */
type Tier = { price: number; coins: number };

const MIN_AMOUNT = 10;
const MAX_AMOUNT = 5000;

function parseTier(label: string | null): Tier | null {
  if (!label) return null;
  const m = /[¥￥]\s*([\d,]+)\s*[·•]\s*([\d,]+)\s*(?:Flight Coins|Coins|元宝)?/.exec(label);
  if (!m) return null;
  return { price: Number(m[1].replace(/,/g, '')), coins: Number(m[2].replace(/,/g, '')) };
}

function formatCoins(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

export function PricingInteractive({ balance }: { balance: number }) {
  React.useEffect(() => {
    const root = document.querySelector('.pricing_recharge__4ILk1') as HTMLElement | null;
    if (!root || root.dataset.wired === '1') return;
    root.dataset.wired = '1';

    const tiers = Array.from(root.querySelectorAll<HTMLButtonElement>('.pricing_amountStop__giTj1'));
    const marker = root.querySelector<HTMLElement>('.pricing_activeMarker__4W_SI');
    const customStop = root.querySelector<HTMLElement>('.pricing_customStop__dV3Ek');
    const customButton = root.querySelector<HTMLButtonElement>('.pricing_customButton__6yDkW');
    const customInput = root.querySelector<HTMLInputElement>('#custom-recharge');
    const _customError = root.querySelector<HTMLElement>('#custom-recharge-hint, .pricing_customError__none');
    const summaryTopUp = root.querySelectorAll<HTMLElement>('.pricing_orderSummary__ePZbq dd strong');
    const summaryMethod = root.querySelector<HTMLElement>('.pricing_summaryMethod__KOSuA');
    const payButton = root.querySelector<HTMLButtonElement>('.pricing_payButton__Uc5p_');
  const payHint = root.querySelector<HTMLElement>('.pricing_payHint__foAOK');
    const payAmount = root.querySelector<HTMLElement>('.pricing_total__oXafN');
    const radios = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="recharge-pay-method"]'));

    const balanceValue = root.querySelector<HTMLElement>('.pricing_balanceValue__PqoJe strong');
    let selected: Tier | null = null;
    let method: 'wechat' | 'alipay' | null = null;

    const setText = (el: HTMLElement | null | undefined, text: string) => {
      if (el) el.textContent = text;
    };

    const refresh = () => {
      const coins = selected ? selected.coins : 0;
      if (summaryTopUp[0]) {
        const strong = summaryTopUp[0];
        strong.textContent = selected ? `+${formatCoins(coins)}` : '—';
      }
      if (summaryTopUp[1]) {
        summaryTopUp[1].textContent = selected ? formatCoins(balance + coins) : '—';
      }
      setText(summaryMethod, method ? (method === 'wechat' ? '微信支付' : '支付宝') : '请选择支付方式');
      if (summaryMethod) summaryMethod.dataset.selected = String(!!method);
      setText(payHint, method === 'wechat' ? '点击后弹出微信收款码，扫码付款' : method === 'alipay' ? '点击后弹出支付宝收款码，扫码付款' : '请选择支付方式');
      setText(payAmount, selected ? `¥${formatCoins(selected.price)}` : '¥0.00');
      // 真实可用余额（来自 session）
      setText(balanceValue, formatCoins(balance));
      if (payButton) {
        const ready = !!selected && !!method;
        payButton.disabled = !ready;
        payButton.dataset.ready = String(ready);
      }
    };

    const selectTier = (tier: Tier | null, source?: HTMLElement, fromCustom = false) => {
      selected = tier;
      tiers.forEach((btn) => {
        const t = parseTier(btn.getAttribute('aria-label'));
        const isSel = !fromCustom && !!tier && !!t && t.price === tier.price && t.coins === tier.coins;
        btn.dataset.selected = String(isSel);
        btn.setAttribute('aria-pressed', String(isSel));
      });
      if (customStop) {
        const isCustom = fromCustom || !tier;
        customStop.dataset.selected = String(isCustom);
        customButton?.setAttribute('aria-pressed', String(isCustom));
      }
      if (marker && source) {
        const stopX = source.style.getPropertyValue('--stop-x');
        if (stopX) marker.style.left = stopX;
        const rx = source.style.getPropertyValue('--stop-rx');
        if (rx) marker.style.setProperty('--marker-rx', rx);
      }
      refresh();
    };

    const onTierClick = (event: Event) => {
      const btn = event.currentTarget as HTMLButtonElement;
      const tier = parseTier(btn.getAttribute('aria-label'));
      if (!tier) return;
      if (customInput) customInput.value = '';
      selectTier(tier, btn);
    };
    tiers.forEach((btn) => btn.addEventListener('click', onTierClick));

    const onCustomInput = () => {
      if (!customInput) return;
      const raw = customInput.value.replace(/[^\d]/g, '');
      if (raw !== customInput.value) customInput.value = raw;
      const amount = Number(raw);
      const invalid = raw !== '' && (amount < MIN_AMOUNT || amount > MAX_AMOUNT);
      customInput.setAttribute('aria-invalid', String(invalid));
      if (customInput.value === '') {
        selectTier(null);
        return;
      }
      if (invalid) {
        selectTier(null);
        return;
      }
      // the live page converts CNY to coins at the ¥100 = 1,000 tier rate
      selectTier({ price: amount, coins: amount * 10 }, undefined, true);
    };
    customInput?.addEventListener('input', onCustomInput);
    customButton?.addEventListener('click', () => customInput?.focus());

    const onMethodChange = () => {
      method = (radios.find((r) => r.checked)?.value as 'wechat' | 'alipay' | undefined) ?? null;
      radios.forEach((r) => {
        const label = r.closest('label');
        if (label) label.dataset.selected = String(r.checked);
      });
      refresh();
    };
    radios.forEach((r) => r.addEventListener('change', onMethodChange));

    // ---------------------------------------------------------------- 真实下单
    // 线上这里会打开微信/支付宝收银台；复刻版走自己的订单接口：
    //   POST /api/payments/orders（下单）→ POST /api/payments/orders/:id/pay（模拟回调成功并入账）
    const statusEl = root.querySelector<HTMLElement>('.pricing_payStatus__none');
    const say = (text: string, ok = true) => {
      if (!statusEl) return;
      statusEl.textContent = text;
      statusEl.style.color = ok ? '' : '#f85149';
    };

    let payPoll: ReturnType<typeof setInterval> | null = null;

    const onPay = async () => {
      if (!payButton || payButton.disabled || !selected) return;
      const tier = selected;
      const payMethod = (method ?? 'wechat') as 'wechat' | 'alipay';
      payButton.disabled = true;
      say('正在创建订单…');
      try {
        const res = await fetch('/api/payments/orders', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ price: tier.price, coins: tier.coins, method: payMethod }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        const orderId = String(data.order.id);
        say(`订单已创建（¥${formatCoins(tier.price)}）· 请扫码支付`);

        const cfg = (await fetch('/api/payments/methods').then((r) => r.json()).catch(() => null)) as any;
        const qr = cfg?.[payMethod]?.qrUrl as string | undefined;
        const note = String(cfg?.note || '扫码付款后点「我已完成付款」，管理员核对到账后自动加元宝。');

        const overlay = document.createElement('div');
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.style.cssText =
          'position:fixed;inset:0;z-index:9500;background:rgba(17,17,20,.45);display:flex;align-items:center;justify-content:center;padding:20px';
        overlay.innerHTML = `
          <div style="width:380px;max-width:100%;background:#fff;border-radius:16px;padding:22px;box-shadow:0 24px 60px rgba(16,16,20,.24)">
            <div style="font-size:17px;font-weight:700;color:#17171c">${payMethod === 'alipay' ? '支付宝扫码支付' : '微信扫码支付'}</div>
            <div style="margin-top:6px;font-size:13px;color:#6b6b76">应付 <b style="color:#d1006e">¥${formatCoins(tier.price)}</b>，到账 ${tier.coins} 元宝</div>
            <div style="margin-top:16px;display:flex;justify-content:center;background:#fafafb;border-radius:12px;padding:14px;min-height:180px">
              ${qr ? `<img src="${qr}" alt="收款码" style="width:220px;height:220px;object-fit:contain" />` : '<div style="align-self:center;color:#9a9aa5;font-size:13px;text-align:center">管理员尚未上传收款码<br/>请稍后再试或联系客服</div>'}
            </div>
            <div data-note="1" style="margin-top:12px;font-size:12px;color:#8a8a95;line-height:1.6"></div>
            <div data-msg="1" style="margin-top:10px;font-size:13px;color:#1a8f4c;display:none"></div>
            <div style="margin-top:16px;display:flex;gap:10px">
              <button type="button" data-cancel="1" style="flex:1;height:40px;border-radius:10px;border:1px solid #e3e4e8;background:#fff;color:#444;cursor:pointer">取消订单</button>
              <button type="button" data-claim="1" style="flex:1.4;height:40px;border-radius:10px;border:0;background:#e6007a;color:#fff;font-weight:600;cursor:pointer">我已完成付款</button>
            </div>
          </div>`;
        document.body.appendChild(overlay);

        const noteEl = overlay.querySelector<HTMLElement>('[data-note="1"]');
        if (noteEl) noteEl.textContent = note;
        const msg = overlay.querySelector<HTMLElement>('[data-msg="1"]')!;
        const cancelBtn = overlay.querySelector<HTMLButtonElement>('[data-cancel="1"]')!;
        const claimBtn = overlay.querySelector<HTMLButtonElement>('[data-claim="1"]')!;

        const stopPoll = () => {
          if (payPoll) { clearInterval(payPoll); payPoll = null; }
        };
        const close = () => {
          stopPoll();
          overlay.remove();
          payButton.disabled = false;
        };

        cancelBtn.onclick = async () => {
          await fetch(`/api/payments/orders/${orderId}/cancel`, { method: 'POST' }).catch(() => null);
          close();
          say('订单已取消');
        };

        claimBtn.onclick = async () => {
          claimBtn.disabled = true;
          claimBtn.textContent = '等待确认…';
          claimBtn.style.background = '#f3c6dc';
          const r = await fetch(`/api/payments/orders/${orderId}/claim`, { method: 'POST' });
          if (!r.ok) {
            const j = (await r.json().catch(() => ({}))) as any;
            msg.style.display = 'block';
            msg.style.color = '#c62828';
            msg.textContent = j?.error || `提交失败（HTTP ${r.status}）`;
            claimBtn.disabled = false;
            claimBtn.textContent = '我已完成付款';
            claimBtn.style.background = '#e6007a';
            return;
          }
          msg.style.display = 'block';
          msg.style.color = '#1a8f4c';
          msg.textContent = '已提交，正在等待管理员确认到账…';
          stopPoll();
          payPoll = setInterval(async () => {
            try {
              const pr = await fetch(`/api/payments/orders/${orderId}`, { cache: 'no-store' });
              const pj = (await pr.json().catch(() => ({}))) as any;
              if (pj?.order?.status === 'paid') {
                stopPoll();
                msg.textContent = `已到账：+${tier.coins} 元宝`;
                cancelBtn.style.display = 'none';
                claimBtn.disabled = false;
                claimBtn.textContent = '完成';
                claimBtn.style.background = '#1a8f4c';
                claimBtn.onclick = () => window.location.reload();
                setTimeout(() => window.location.reload(), 1500);
              } else if (pj?.order?.status === 'cancelled') {
                stopPoll();
                msg.style.color = '#c62828';
                msg.textContent = '该订单已被取消';
              }
            } catch {
              /* 下一轮再试 */
            }
          }, 3000);
        };
      } catch (err: any) {
        say(`支付失败：${err?.message || err}`, false);
        payButton.disabled = false;
      }
    };
    payButton?.addEventListener('click', onPay);

    // start from the state the capture shows: the ¥100 tier preselected
    const preselect = tiers.find((btn) => btn.getAttribute('aria-pressed') === 'true') ?? tiers[0];
    if (preselect) selectTier(parseTier(preselect.getAttribute('aria-label')), preselect);

    return () => {
      if (payPoll) { clearInterval(payPoll); payPoll = null; }
      tiers.forEach((btn) => btn.removeEventListener('click', onTierClick));
      customInput?.removeEventListener('input', onCustomInput);
      radios.forEach((r) => r.removeEventListener('change', onMethodChange));
      payButton?.removeEventListener('click', onPay);
      root.dataset.wired = '';
    };
  }, [balance]);

  return null;
}
