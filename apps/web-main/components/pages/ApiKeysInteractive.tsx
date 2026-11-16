'use client';
import { askConfirm, notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * API-key state machine for 接入 (`/api-access`).
 *
 * Captured behaviour (`recon/captures/d_apiaccess_newkey.html`): pressing
 * 创建 API Key flips `aria-expanded` to true and reveals the inline form; the
 * form's 确认创建 button stays disabled until a name is typed; 取消 dismisses it.
 *
 * The create request itself was never observable, so it goes to the replica's
 * own `/api/keys` stub and the resulting key is rendered as a new table row
 * cloned from the captured row markup.
 */
export function ApiKeysInteractive() {
  const router = useRouter();

  // 撤销密钥（DELETE /api/keys/:id → 软删 revoked_at）
  React.useEffect(() => {
    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-key-action="revoke"]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const id = btn.getAttribute('data-key-id');
      const name = btn.getAttribute('data-key-name') || '这个 Key';
      if (!id) return;
      if (!await askConfirm(`撤销「${name}」？撤销后用它发起的调用会全部失败。`)) return;
      btn.setAttribute('disabled', 'true');
      try {
        const res = await fetch(`/api/keys/${id}`, { method: 'DELETE' });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        window.location.reload();
      } catch (err: any) {
        btn.removeAttribute('disabled');
        await notify(`撤销失败：${err?.message || err}`);
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  React.useEffect(() => {
    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-key-action]') as HTMLElement | null;
      if (!btn) return;
      const action = btn.dataset.keyAction;
      if (action === 'revoke') return;
      e.preventDefault();
      if (action === 'refresh') {
        router.refresh();
        return;
      }
      const id = btn.dataset.keyId || '';
      const input = btn.closest('tr')?.querySelector<HTMLInputElement>('input[aria-label="Key 值"]');
      const secret = id ? sessionStorage.getItem(`wangpai.apikey.secret.${id}`) : null;
      if (action === 'view' && input) {
        const showFull = input.dataset.full !== 'true';
        if (showFull) {
          const masked = input.dataset.masked || input.value;
          input.dataset.masked = masked;
          input.value = secret || masked;
          input.dataset.full = 'true';
          if (!secret) await notify('完整 Key 只在创建时返回；当前仅保留掩码。');
        } else {
          input.value = input.dataset.masked || input.value;
          input.dataset.full = 'false';
        }
        return;
      }
      if (action === 'copy') {
        const value = secret || input?.value || '';
        if (!value) return;
        await navigator.clipboard.writeText(value);
        await notify(secret ? '完整 Key 已复制' : '已复制当前显示的 Key；完整 Key 仅在创建时可获取。');
      }
    };
    const onSubmit = async (e: Event) => {
      const form = (e.target as HTMLElement).closest('form[data-key-limits]') as HTMLFormElement | null;
      if (!form) return;
      e.preventDefault();
      const id = form.dataset.keyLimits;
      const data = new FormData(form);
      try {
        const res = await fetch(`/api/keys/${id}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            minuteCap: String(data.get('minuteCap') || '') || null,
            dailyCap: String(data.get('dailyCap') || '') || null,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
        await notify('使用限制已保存');
        router.refresh();
      } catch (err: any) {
        await notify(`保存失败：${err?.message || err}`);
      }
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
    };
  }, [router]);

  React.useEffect(() => {
    /* 原来用 .page_createKey__0nYtE 这种 CSS Modules 哈希类名当锚点 —
       哈希随构建变、类名一换整段就 return，表现就是「创建 API Key」点了没反应。
       改成从 aria-controls 这个语义属性反找容器，稳定得多；哈希选择器只留作兜底。 */
    const trigger0 =
      document.querySelector<HTMLButtonElement>('button[aria-controls="create-api-key-form"]')
      ?? document.querySelector<HTMLButtonElement>('[class*=createKey] button');
    if (!trigger0) return;
    const root = trigger0.closest<HTMLElement>('[class*=createKey]') ?? trigger0.parentElement ?? document.body;
    if (root.dataset.wired === '1') return;
    root.dataset.wired = '1';

    const trigger = trigger0;
    const form =
      root.querySelector<HTMLFormElement>('#create-api-key-form')
      ?? (document.getElementById('create-api-key-form') as HTMLFormElement | null);
    const input = form?.querySelector<HTMLInputElement>('input:not([type=hidden]):not([type=checkbox])');
    const submit =
      form?.querySelector<HTMLButtonElement>('button[type="submit"]')
      ?? Array.from(form?.querySelectorAll<HTMLButtonElement>('button') ?? []).find((btn) =>
        /创建|生成|确定|保存/.test(btn.textContent ?? ''),
      );
    const cancel = Array.from(form?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
      (btn) => btn !== submit,
    );
    // 这几个是纯展示元素，拿不到就用空处理，不要因为找不到整段 return（那会让按钮彻底失效）
    const table = document.querySelector<HTMLTableSectionElement>('table tbody');
    const count = document.querySelector<HTMLElement>('[class*=count]');
    const template = table?.querySelector<HTMLTableRowElement>('tr');

    if (!form || !trigger) return;

    const setOpen = (open: boolean) => {
      trigger.setAttribute('aria-expanded', String(open));
      form.hidden = !open;
      if (!open && input) input.value = '';
      if (submit) submit.disabled = true;
    };

    const onTrigger = () => setOpen(form.hidden);
    trigger.addEventListener('click', onTrigger);

    const onInput = () => {
      if (submit) submit.disabled = !(input?.value ?? '').trim();
    };
    input?.addEventListener('input', onInput);

    const onCancel = () => setOpen(false);
    cancel?.addEventListener('click', onCancel);

    const onSubmit = async (event: Event) => {
      event.preventDefault();
      const name = (input?.value ?? '').trim();
      if (!name || !table) return;
      if (submit) submit.disabled = true;
      try {
        const res = await fetch('/api/keys', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        const data = (await res.json()) as { key?: { id: string; masked: string; secret: string; createdAt: string } };
        if (!res.ok || !data.key) throw new Error('create failed');
        sessionStorage.setItem(`wangpai.apikey.secret.${data.key.id}`, data.key.secret);

        // clone the captured row so the new entry keeps the page's own markup
        const row = template ? (template.cloneNode(true) as HTMLTableRowElement) : null;
        if (row) {
          const nameCell = row.querySelector('td, th');
          if (nameCell) nameCell.textContent = name;
          const cells = Array.from(row.querySelectorAll('td, th'));
          if (cells[1]) {
            const code = cells[1].querySelector('code');
            if (code) code.textContent = data.key.masked;
            else cells[1].textContent = data.key.masked;
          }
          if (cells[3]) cells[3].textContent = new Date(data.key.createdAt).toLocaleString('zh-CN');
          row.dataset.created = 'true';
          table.insertBefore(row, table.firstChild);
        }
        if (count) count.textContent = String(Number(count.textContent ?? '0') + 1);
        setOpen(false);
        router.refresh();   // 重新拉服务端渲染的真实列表

      } catch {
        if (submit) submit.disabled = false;
      }
    };
    form.addEventListener('submit', onSubmit);

    return () => {
      trigger.removeEventListener('click', onTrigger);
      input?.removeEventListener('input', onInput);
      cancel?.removeEventListener('click', onCancel);
      form.removeEventListener('submit', onSubmit);
      root.removeAttribute('data-wired');
    };
  }, [router]);

  return null;
}
