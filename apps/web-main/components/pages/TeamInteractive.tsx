'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/team` 的动态交互接线。
 *
 * 页面标记保持不变（由 TeamContent 服务端渲染真实数据），这里只负责：
 *   - 「申请开通团队」/「申请加入团队」切换输入模式
 *   - 提交申请（开通 → POST {teamName, reason}；加入 → POST {code, reason}）
 *   - 刷新状态（router.refresh 重新取服务端数据）
 *   - 管理员「生成邀请码」
 *
 * 所有请求都打到复刻后端；线上观测不到的部分（开通申请的入参形状）按等价业务逻辑实现。
 */
export function TeamInteractive() {
  const router = useRouter();

  React.useEffect(() => {
    let mode: 'open' | 'join' = 'open';
    let busy = false;

    const openBtn = document.getElementById('team-open-btn');
    const joinBtn = document.getElementById('team-join-btn');
    const submit = document.getElementById('team-submit') as HTMLButtonElement | null;
    const nameInput = document.getElementById('team-name') as HTMLInputElement | null;
    const nameLabel = document.getElementById('team-name-label');
    const reasonInput = document.getElementById('team-reason') as HTMLTextAreaElement | null;
    const msg = document.getElementById('team-form-msg');
    const refreshBtn = document.getElementById('team-refresh');
    const inviteBtn = document.getElementById('team-create-invite');
    const PRIMARY = 'TeamApplications_primary__cNbCr';

    const say = (text: string, ok = true) => {
      if (!msg) return;
      msg.textContent = text;
      msg.style.color = ok ? '' : '#f85149';
    };

    const setMode = (m: 'open' | 'join') => {
      mode = m;
      openBtn?.classList.toggle(PRIMARY, m === 'open');
      joinBtn?.classList.toggle(PRIMARY, m === 'join');
      if (nameLabel) nameLabel.textContent = m === 'open' ? '团队名称' : '邀请码 / 团队编号';
      if (nameInput) {
        nameInput.placeholder = m === 'open' ? '例如：星河工作室' : '粘贴邀请码，或填写团队编号';
        nameInput.value = '';
      }
      say('');
    };

    const onOpen = () => setMode('open');
    const onJoin = () => setMode('join');
    openBtn?.addEventListener('click', onOpen);
    joinBtn?.addEventListener('click', onJoin);

    const onSubmit = async (event: Event) => {
      event.preventDefault();
      if (busy || !submit) return;
      const value = (nameInput?.value ?? '').trim();
      if (!value) return say(mode === 'open' ? '请填写团队名称' : '请填写邀请码或团队编号', false);
      busy = true;
      submit.disabled = true;
      say('提交中…');
      try {
        const payload =
          mode === 'open'
            ? { teamName: value, reason: (reasonInput?.value ?? '').trim() || undefined }
            : { code: value, reason: (reasonInput?.value ?? '').trim() || undefined };
        const res = await fetch('/api/team/applications', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        say('已提交，等待审核');
        if (nameInput) nameInput.value = '';
        if (reasonInput) reasonInput.value = '';
        router.refresh();
      } catch (e: any) {
        say(`提交失败：${e?.message || e}`, false);
      } finally {
        busy = false;
        if (submit) submit.disabled = false;
      }
    };
    submit?.addEventListener('click', onSubmit);

    const onRefresh = (e: Event) => {
      e.preventDefault();
      router.refresh();
    };
    refreshBtn?.addEventListener('click', onRefresh);

    const onInvite = async (event: Event) => {
      event.preventDefault();
      if (busy || !inviteBtn) return;
      busy = true;
      (inviteBtn as HTMLButtonElement).disabled = true;
      try {
        const res = await fetch('/api/team/invites', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ role: 'member', maxUses: 1, expiresInDays: 7 }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        router.refresh();
      } catch (e: any) {
        say(`生成失败：${e?.message || e}`, false);
      } finally {
        busy = false;
        if (inviteBtn) (inviteBtn as HTMLButtonElement).disabled = false;
      }
    };
    inviteBtn?.addEventListener('click', onInvite);

    return () => {
      openBtn?.removeEventListener('click', onOpen);
      joinBtn?.removeEventListener('click', onJoin);
      submit?.removeEventListener('click', onSubmit);
      refreshBtn?.removeEventListener('click', onRefresh);
      inviteBtn?.removeEventListener('click', onInvite);
    };
  }, [router]);

  return null;
}
