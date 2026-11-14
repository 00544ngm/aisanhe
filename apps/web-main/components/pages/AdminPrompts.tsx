'use client';

import * as React from 'react';
import { askConfirm } from '@/lib/dialog';
import { AdminSelect } from './AdminSelect';

type Prompt = { id: string; title: string; body: string; tags: string[]; mediaType: string; likes: number; uses: number; official: boolean };

async function request(path: string, method: string, body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `请求失败（${response.status}）`);
  return data;
}

const field: React.CSSProperties = {
  padding: '8px 10px', borderRadius: 7, border: '1px solid var(--border, #2a3340)',
  background: 'var(--bg-card, #161616)', color: 'inherit', minHeight: 34,
};

export function AdminPrompts({ initialPrompts }: { initialPrompts: Prompt[] }) {
  const [prompts, setPrompts] = React.useState(initialPrompts);
  const [selectedId, setSelectedId] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [tags, setTags] = React.useState('');
  const [mediaType, setMediaType] = React.useState('video');
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [failed, setFailed] = React.useState(false);

  const choose = (id: string) => {
    const prompt = prompts.find((item) => item.id === id);
    setSelectedId(id);
    setTitle(prompt?.title ?? '');
    setBody(prompt?.body ?? '');
    setTags((prompt?.tags ?? []).join(', '));
    setMediaType(prompt?.mediaType ?? 'video');
    setMessage('');
  };

  const refresh = async () => {
    const data = await request('/api/admin/prompts', 'GET');
    setPrompts(data.prompts);
    return data.prompts as Prompt[];
  };

  const save = async () => {
    setBusy(true); setFailed(false); setMessage('');
    try {
      const payload = { title, body, mediaType, tags: tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean) };
      await request(selectedId ? `/api/admin/prompts/${selectedId}` : '/api/admin/prompts', selectedId ? 'PATCH' : 'POST', payload);
      const list = await refresh();
      if (!selectedId && list.length) choose(list[0].id);
      setMessage(selectedId ? '提示词已更新' : '官方提示词已创建');
    } catch (error) {
      setFailed(true); setMessage(error instanceof Error ? error.message : String(error));
    } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!selectedId || !await askConfirm('删除这条提示词？此操作会同时删除用户收藏记录。')) return;
    setBusy(true); setFailed(false);
    try {
      await request(`/api/admin/prompts/${selectedId}`, 'DELETE');
      await refresh(); choose('');
      setMessage('提示词已删除');
    } catch (error) {
      setFailed(true); setMessage(error instanceof Error ? error.message : String(error));
    } finally { setBusy(false); }
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <AdminSelect
          ariaLabel="选择提示词"
          value={selectedId}
          onChange={choose}
          minWidth={320}
          options={[
            { value: '', label: '新建官方提示词' },
            ...prompts.map((prompt) => ({ value: prompt.id, label: `${prompt.title}（${prompt.mediaType}）` })),
          ]}
        />
        <button type="button" style={field} onClick={() => choose('')}>新建</button>
        {selectedId ? <button type="button" disabled={busy} style={field} onClick={remove}>删除</button> : null}
      </div>
      <label>标题<input value={title} onChange={(event) => setTitle(event.target.value)} style={{ ...field, width: '100%' }} maxLength={120} /></label>
      <label>提示词正文<textarea value={body} onChange={(event) => setBody(event.target.value)} style={{ ...field, width: '100%', minHeight: 220, resize: 'vertical', fontFamily: 'monospace' }} maxLength={10000} /></label>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <label>媒体类型<AdminSelect value={mediaType} onChange={setMediaType} ariaLabel="媒体类型" options={[{ value: 'video', label: '视频' }, { value: 'image', label: '图片' }]} /></label>
        <label style={{ flex: 1 }}>标签（逗号分隔）<input value={tags} onChange={(event) => setTags(event.target.value)} style={{ ...field, width: '100%' }} /></label>
      </div>
      <div><button type="button" disabled={busy || !title.trim() || !body.trim()} onClick={save} style={field}>{busy ? '正在保存…' : (selectedId ? '保存修改' : '创建提示词')}</button></div>
      <div role="status" style={{ color: failed ? '#f85149' : 'var(--text-secondary)' }}>{message}</div>
    </div>
  );
}
