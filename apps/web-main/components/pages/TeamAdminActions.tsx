'use client';
import { askText, askConfirm } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/team` 的组织管理员操作（**等价实现**）。
 *
 * 后端 `team.js` 里这些接口一直存在，但页面上没有入口：
 *   - `POST /api/team/applications/:id/review` `{action:'approve'|'reject'}`  审核加入申请
 *   - `POST /api/team/managed-members` `{name,email,password}`              代建受管成员
 *   - `POST /api/team/managed-members/:id/reset-password` `{password?}`      重置受管成员密码
 *   - `DELETE /api/team/managed-members/:id`                                 移除受管成员
 *
 * 线上这些面板只在组织管理员账号下出现，我们没抓到它的 DOM，因此按等价业务逻辑
 * 放在 `/team` 的管理区块里，只有 `isOrgAdmin` 会渲染（服务端已判定）。
 */
export function TeamAdminActions() {
  const router = useRouter();

  const msg = (text: string, ok = true) => {
    const el = document.querySelector<HTMLElement>('[data-team-msg]');
    if (el) {
      el.textContent = text;
      el.style.color = ok ? 'var(--text-secondary)' : '#ff8787';
    }
  };

  React.useEffect(() => {
    let busy = false;

    const call = async (path: string, method: string, body?: unknown) => {
      const res = await fetch(path, {
        method,
        headers: body === undefined ? undefined : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      return data;
    };

    const onClick = async (e: Event) => {
      const btn = (e.target as HTMLElement).closest('[data-team-admin]') as HTMLElement | null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      if (busy) return;

      const op = btn.getAttribute('data-team-admin') || '';
      const id = btn.getAttribute('data-id') || '';

      busy = true;
      try {
        if (op === 'approve-app' || op === 'reject-app') {
          if (!id) return;
          await call(`/api/team/applications/${id}/review`, 'POST', {
            action: op === 'approve-app' ? 'approve' : 'reject',
          });
          router.refresh();
          return;
        }

        if (op === 'team-redeem') {
          const code = (document.getElementById('team-redeem-code') as HTMLInputElement | null)?.value.trim() ?? '';
          if (!code) return msg('请输入兑换码', false);
          const r = await call('/api/team/redeem', 'POST', { code });
          msg(`兑换成功，团队 +${(r as any)?.amount ?? '?'} 积分`);
          router.refresh();
          return;
        }

        if (op === 'create-managed') {
          const name = (document.getElementById('managed-name') as HTMLInputElement | null)?.value.trim() ?? '';
          const email = (document.getElementById('managed-email') as HTMLInputElement | null)?.value.trim() ?? '';
          const password = (document.getElementById('managed-password') as HTMLInputElement | null)?.value ?? '';
          if (!name || !email || !password) return msg('姓名、邮箱、初始密码都要填', false);
          if (password.length < 8) return msg('初始密码至少 8 位', false);
          await call('/api/team/managed-members', 'POST', { name, email, password });
          msg(`已创建受管成员 ${email}`);
          router.refresh();
          return;
        }

        if (op === 'reset-managed') {
          if (!id) return;
          const pw = await askText('为该受管成员设置新密码（至少 8 位，留空则自动生成）', '');
          if (pw === null) return;
          if (pw && pw.length < 8) return msg('密码至少 8 位', false);
          const r = await call(`/api/team/managed-members/${id}/reset-password`, 'POST', pw ? { password: pw } : {});
          const shown = (r as any)?.password;
          msg(shown ? `新密码：${shown}（请转告该成员）` : '已重置密码');
          return;
        }

        if (op === 'remove-managed') {
          if (!id) return;
          const name = btn.getAttribute('data-name') || '该成员';
          if (!await askConfirm(`把受管成员「${name}」从团队移除？`)) return;
          await call(`/api/team/managed-members/${id}`, 'DELETE');
          msg('已移除');
          router.refresh();
        }
      } catch (err: any) {
        msg(`操作失败：${err?.message || err}`, false);
      } finally {
        busy = false;
      }
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);

  return null;
}
