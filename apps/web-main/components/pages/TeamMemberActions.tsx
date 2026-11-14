'use client';
import { askText, askConfirm, notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/team` 的成员管理交互（**等价实现**）。
 *
 * 后端 `team.js` 早就有 5 个成员管理接口，但页面上的成员列表一直是只读的：
 *   - `PATCH  /api/team/members/:id`             改角色（admin / member）
 *   - `POST   /api/team/members/:id/credit-limit` 设个人额度
 *   - `POST   /api/team/members/:id/password`    重置成员密码
 *   - `DELETE /api/team/members/:id`             移出团队
 *   - `DELETE /api/team/invites/:id`             撤销邀请码
 *
 * 线上这些操作在什么位置我们没抓到（管理面板在组织管理员账号下才可见），
 * 因此按等价业务逻辑把入口放在成员行上，只有组织管理员看得到（服务端已按 isAdmin 渲染）。
 */
export function TeamMemberActions() {
  const router = useRouter();

  React.useEffect(() => {
    let busy = false;

    const post = async (path: string, method: string, body?: unknown) => {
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
      const memberBtn = (e.target as HTMLElement).closest('[data-member-action]') as HTMLElement | null;
      const inviteBtn = (e.target as HTMLElement).closest('[data-invite-action]') as HTMLElement | null;

      if (memberBtn) {
        e.preventDefault();
        if (busy) return;
        const id = memberBtn.getAttribute('data-member-id');
        const action = memberBtn.getAttribute('data-member-action');
        if (!id) return;
        busy = true;
        try {
          if (action === 'role') {
            const cur = memberBtn.getAttribute('data-member-role') || 'member';
            const next = cur === 'admin' ? 'member' : 'admin';
            await post(`/api/team/members/${id}`, 'PATCH', { role: next });
          } else if (action === 'credit-limit') {
            const raw = await askText('设置该成员的个人额度上限（积分，留空表示不限）', memberBtn.getAttribute('data-limit') || '');
            if (raw === null) return;
            const trimmed = raw.trim();
            await post(`/api/team/members/${id}/credit-limit`, 'POST', {
              creditLimit: trimmed === '' ? null : Number(trimmed),
            });
          } else if (action === 'password') {
            const pw = await askText('为该成员设置新密码（至少 8 位）', '');
            if (pw === null) return;
            if (pw.length < 8) { await notify('密码至少 8 位'); return; }
            await post(`/api/team/members/${id}/password`, 'POST', { password: pw });
            await notify('已重置该成员密码');
          } else if (action === 'remove') {
            const name = memberBtn.getAttribute('data-name') || '该成员';
            if (!await askConfirm(`确定把「${name}」移出团队？`)) return;
            await post(`/api/team/members/${id}`, 'DELETE');
          }
          router.refresh();
        } catch (err: any) {
          await notify(`操作失败：${err?.message || err}`);
        } finally {
          busy = false;
        }
        return;
      }

      if (inviteBtn) {
        e.preventDefault();
        if (busy) return;
        const id = inviteBtn.getAttribute('data-invite-id');
        if (!id) return;
        if (!await askConfirm('撤销这个邀请码？')) return;
        busy = true;
        try {
          await post(`/api/team/invites/${id}`, 'DELETE');
          router.refresh();
        } catch (err: any) {
          await notify(`撤销失败：${err?.message || err}`);
        } finally {
          busy = false;
        }
      }
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);

  return null;
}
