'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { askPassword } from '@/lib/dialog';

/**
 * `/settings` 资料保存（**等价实现**）。
 *
 * 资料区一直有「姓名」输入框（可编辑），但**没有任何保存入口** ——
 * 后端 `PUT /api/user/profile` 从未被调用过。
 *
 * 后端白名单只接受 `name / avatar / phone / email`（`isAdmin`、`plan`、`credits`
 * 会被丢弃），所以这里只提交 `name`，其余字段保持只读。
 */
export function SettingsProfileSave() {
  const router = useRouter();

  React.useEffect(() => {
    let busy = false;
    const btn = document.getElementById('settings-save-profile') as HTMLButtonElement | null;
    const msg = document.querySelector<HTMLElement>('[data-settings-msg]');
    if (!btn) return;

    const say = (text: string, ok = true) => {
      if (msg) {
        msg.textContent = text;
        msg.style.color = ok ? 'var(--text-secondary)' : '#ff8787';
      }
    };

    const onClick = async (e: Event) => {
      e.preventDefault();
      if (busy) return;
      const name = (document.querySelector<HTMLInputElement>('[aria-label="姓名"]')?.value ?? '').trim();
      if (!name) {
        say('姓名不能为空', false);
        return;
      }
      busy = true;
      btn.disabled = true;
      say('保存中…');
      try {
        const res = await fetch('/api/user/profile', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        say('已保存');
        router.refresh();
      } catch (err: any) {
        say(`保存失败：${err?.message || err}`, false);
      } finally {
        btn.disabled = false;
        busy = false;
      }
    };

    // 数据导出（后端有冷却：EXPORT_COOLDOWN_MS，超频会返回 400 + 剩余秒数）
    const exportBtn = document.getElementById('settings-export-data') as HTMLButtonElement | null;
    const onExport = async (e: Event) => {
      e.preventDefault();
      if (!exportBtn || busy) return;
      const password = await askPassword('输入当前账号密码以导出数据');
      if (password === null) return;
      if (!password) return say('请输入当前账号密码', false);
      busy = true;
      exportBtn.disabled = true;
      say('导出中…');
      try {
        const res = await fetch('/api/user/data-export', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as any;
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `wangpai-export-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        say('已开始下载');
      } catch (err: any) {
        say(`导出失败：${err?.message || err}`, false);
      } finally {
        exportBtn.disabled = false;
        busy = false;
      }
    };
    exportBtn?.addEventListener('click', onExport);

    const avatarBtn = document.querySelector<HTMLButtonElement>('button[aria-label="更换头像"]');
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/png,image/jpeg,image/webp';
    fileInput.hidden = true;
    document.body.appendChild(fileInput);
    const onAvatarClick = () => fileInput.click();
    const onAvatarChange = async () => {
      const file = fileInput.files?.[0];
      if (!file || busy) return;
      busy = true;
      say('头像上传中…');
      try {
        const uploaded = await fetch(`/api/upload?purpose=avatar&name=${encodeURIComponent(file.name)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/octet-stream' },
          body: await file.arrayBuffer(),
        });
        const uploadData = await uploaded.json().catch(() => ({}));
        if (!uploaded.ok) throw new Error(uploadData?.error || `HTTP ${uploaded.status}`);
        const res = await fetch('/api/user/profile', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ avatar: uploadData.url }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        say('头像已更新');
        router.refresh();
      } catch (err: any) {
        say(`头像更新失败：${err?.message || err}`, false);
      } finally {
        busy = false;
        fileInput.value = '';
      }
    };
    avatarBtn?.addEventListener('click', onAvatarClick);
    fileInput.addEventListener('change', onAvatarChange);

    btn.addEventListener('click', onClick);
    return () => {
      btn.removeEventListener('click', onClick);
      exportBtn?.removeEventListener('click', onExport);
      avatarBtn?.removeEventListener('click', onAvatarClick);
      fileInput.removeEventListener('change', onAvatarChange);
      fileInput.remove();
    };
  }, [router]);

  return null;
}
