'use client';
import { askText } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/referral`（邀请登机牌）的交互接线。
 *
 * 页面标记由 ReferralContent 用真实数据服务端渲染，这里负责：
 *   - 勾选「同意返利规则」才能点「申请签发」→ POST /api/referral/apply
 *   - 已签发后「复制邀请链接」/「换个样式」→ 复制 + POST /api/referral/style
 *   - 「算一算能拿多少」两个滑杆实时算返利（好友数 × 每人每月用掉 × 返利率），
 *     结果写回原来的翻牌结构（.referral_flaps / .sr-only），保持视觉一致
 *
 * 线上这一域的响应不可观测，接口按等价业务逻辑实现。
 */
export function ReferralInteractive() {
  const router = useRouter();

  React.useEffect(() => {
    const consent = document.getElementById('referral-apply-consent') as HTMLInputElement | null;
    const submit = document.getElementById('referral-apply-submit') as HTMLButtonElement | null;
    const note = document.getElementById('referral-apply-note') as HTMLTextAreaElement | null;
    const msg = document.getElementById('referral-apply-msg');
    const copyBtn = document.getElementById('referral-copy');
    const styleBtn = document.getElementById('referral-style');
    const friends = document.getElementById('referral-calc-friends') as HTMLInputElement | null;
    const spend = document.getElementById('referral-calc-spend') as HTMLInputElement | null;
    let busy = false;

    const say = (text: string, ok = true) => {
      if (!msg) return;
      msg.textContent = text;
      msg.style.color = ok ? 'rgb(159,220,178)' : '#f85149';
    };

    // ---- 同意勾选控制提交按钮 ----
    const syncConsent = () => {
      if (submit) submit.disabled = !(consent?.checked ?? false);
    };
    syncConsent();
    consent?.addEventListener('change', syncConsent);

    // ---- 提交申请 ----
    const onApply = async (e: Event) => {
      e.preventDefault();
      if (busy) return;
      if (!consent?.checked) return say('请先阅读并同意返利规则', false);
      busy = true;
      if (submit) submit.disabled = true;
      say('提交中…');
      try {
        const res = await fetch('/api/referral/apply', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ agree: true, shareIntent: (note?.value ?? '').trim() || undefined }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        say('申请已提交，等待审核');
        router.refresh();
      } catch (err: any) {
        say(`提交失败：${err?.message || err}`, false);
        if (submit) submit.disabled = false;
      } finally {
        busy = false;
      }
    };
    submit?.addEventListener('click', onApply);

    // ---- 复制邀请链接 ----
    const onCopy = async (e: Event) => {
      e.preventDefault();
      const el = document.getElementById('referral-link');
      const link = (el?.textContent ?? '').trim();
      if (!link) return;
      try {
        await navigator.clipboard.writeText(link);
        (copyBtn as HTMLButtonElement).textContent = '已复制 ✓';
        setTimeout(() => {
          if (copyBtn) (copyBtn as HTMLButtonElement).textContent = '复制邀请链接';
        }, 1600);
      } catch {
        await askText('手动复制邀请链接', link);
      }
    };
    copyBtn?.addEventListener('click', onCopy);

    // ---- 换个样式 ----
    const onStyle = async (e: Event) => {
      e.preventDefault();
      const order = ['a', 'b', 'c'];
      const current = (styleBtn?.dataset.style as string) || 'a';
      const next = order[(order.indexOf(current) + 1) % order.length];
      if (styleBtn) styleBtn.dataset.style = next;
      try {
        await fetch('/api/referral/style', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ style: next }),
        });
        const poster = document.querySelector<HTMLElement>('.referral_poster__b8Ez_');
        if (poster) {
          poster.classList.remove('referral_posterPink__LcarL');
          if (next === 'b') poster.classList.add('referral_posterBlue__x', 'referral_posterPink__LcarL');
        }
        router.refresh();
      } catch {
        /* 样式不影响主流程 */
      }
    };
    styleBtn?.addEventListener('click', onStyle);

    // ---- 返利计算器（好友数 × 每人每月用掉 × 2%）----
    const RATE = Number(document.querySelector<HTMLElement>('[data-referral-rate]')?.dataset.referralRate || 2);
    const recalc = () => {
      if (!friends || !spend) return;
      const f = Number(friends.value || 0);
      const s = Number(spend.value || 0);
      const total = Math.round((f * s * RATE) / 100);
      const out = document.querySelector<HTMLElement>('.referral_calcOut__eQy7r');
      if (!out) return;
      const sr = out.querySelector<HTMLElement>('.sr-only');
      if (sr) sr.textContent = String(total);
      const flaps = out.querySelector<HTMLElement>('.referral_flaps__t6qOK');
      if (flaps) {
        const digits = String(total).split('');
        while (flaps.children.length > digits.length) flaps.removeChild(flaps.lastChild as Node);
        while (flaps.children.length < digits.length) {
          const s2 = document.createElement('span');
          s2.className = 'referral_fc__x2WXU  referral_flip__cGrH_';
          flaps.appendChild(s2);
        }
        digits.forEach((d, i) => {
          const node = flaps.children[i] as HTMLElement;
          if (node && node.textContent !== d) node.textContent = d;
        });
      }
      // 两个 label 上的数值提示
      const labels = document.querySelectorAll('.referral_calc__OfRk_ label b');
      if (labels[0]) labels[0].textContent = `${f} 位`;
      if (labels[1]) labels[1].textContent = `${s.toLocaleString('en-US')} 元宝`;
    };
    friends?.addEventListener('input', recalc);
    spend?.addEventListener('input', recalc);
    recalc();

    return () => {
      consent?.removeEventListener('change', syncConsent);
      submit?.removeEventListener('click', onApply);
      copyBtn?.removeEventListener('click', onCopy);
      styleBtn?.removeEventListener('click', onStyle);
      friends?.removeEventListener('input', recalc);
      spend?.removeEventListener('input', recalc);
    };
  }, [router]);

  return null;
}
