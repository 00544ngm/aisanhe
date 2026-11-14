'use client';

import * as React from 'react';
import { AdminSelect } from './AdminSelect';

type Entry = {
  id: string;
  siteId: string;
  pageKey: string;
  slotKey: string;
  locale: string;
  status: string;
  draft: Record<string, unknown>;
  published: Record<string, unknown> | null;
  revision: number;
  publishedRevision: number | null;
  updatedAt: string;
};

type Revision = {
  revision: number;
  status: string;
  note: string | null;
  createdAt: string;
};

async function request(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `请求失败（${response.status}）`);
  return data;
}

const input: React.CSSProperties = {
  minHeight: 34,
  padding: '6px 9px',
  borderRadius: 7,
  border: '1px solid var(--border, #2a3340)',
  background: 'var(--bg-card, #161616)',
  color: 'inherit',
};

const button: React.CSSProperties = {
  ...input,
  cursor: 'pointer',
  padding: '6px 13px',
};

export function AdminCms({ initialEntries, pages }: { initialEntries: Entry[]; pages: Record<string, string[]> }) {
  const [entries, setEntries] = React.useState(initialEntries);
  const [selectedId, setSelectedId] = React.useState(initialEntries[0]?.id ?? '');
  const selected = entries.find((entry) => entry.id === selectedId) ?? null;
  const [draft, setDraft] = React.useState(() => JSON.stringify(selected?.draft ?? { title: '' }, null, 2));
  const [note, setNote] = React.useState('');
  const [creating, setCreating] = React.useState(false);
  const [pageKey, setPageKey] = React.useState('home');
  const [slotKey, setSlotKey] = React.useState('hero');
  const [locale, setLocale] = React.useState('zh-CN');
  const [siteId, setSiteId] = React.useState('__global__');
  const [revisions, setRevisions] = React.useState<Revision[]>([]);
  const [busy, setBusy] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [failed, setFailed] = React.useState(false);

  const choose = (id: string) => {
    const entry = entries.find((item) => item.id === id);
    setSelectedId(id);
    setDraft(JSON.stringify(entry?.draft ?? {}, null, 2));
    setNote('');
    setRevisions([]);
    setMessage('');
  };

  const update = (entry: Entry) => {
    setEntries((current) => {
      const exists = current.some((item) => item.id === entry.id);
      return exists ? current.map((item) => item.id === entry.id ? entry : item) : [...current, entry];
    });
    setSelectedId(entry.id);
    setDraft(JSON.stringify(entry.draft, null, 2));
  };

  const run = async (name: string, operation: () => Promise<void>) => {
    setBusy(name);
    setFailed(false);
    setMessage('');
    try {
      await operation();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy('');
    }
  };

  const content = () => {
    try {
      const value = JSON.parse(draft);
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('内容必须是 JSON 对象');
      return value;
    } catch (error) {
      throw new Error(`JSON 格式不正确：${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const save = () => run('save', async () => {
    if (!selected) return;
    const data = await request(`/api/admin/cms/entries/${selected.id}`, 'PATCH', { content: content(), changeNote: note || '保存草稿' });
    update(data.entry);
    setMessage(`草稿已保存，当前版本 ${data.entry.revision}`);
  });

  const publish = () => run('publish', async () => {
    if (!selected) return;
    const data = await request(`/api/admin/cms/entries/${selected.id}/publish`, 'POST', { changeNote: note || '发布' });
    update(data.entry);
    setMessage(`版本 ${data.entry.publishedRevision} 已发布，公开页面现在可以读取`);
  });

  const create = () => run('create', async () => {
    const data = await request('/api/admin/cms/entries', 'POST', {
      pageKey, slotKey, locale, siteId, content: content(), changeNote: note || '创建草稿',
    });
    update(data.entry);
    setCreating(false);
    setMessage('内容草稿已创建，发布前公开页面不可见');
  });

  const loadRevisions = () => run('revisions', async () => {
    if (!selected) return;
    const data = await request(`/api/admin/cms/entries/${selected.id}/revisions`);
    setRevisions(data.revisions);
  });

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <AdminSelect
          ariaLabel="选择内容块"
          value={selectedId}
          onChange={choose}
          minWidth={320}
          options={[
            { value: '', label: '请选择内容块' },
            ...entries.map((entry) => ({
              value: entry.id,
              label: `${entry.pageKey} / ${entry.slotKey} / ${entry.locale}（v${entry.revision}）`,
            })),
          ]}
        />
        <button type="button" style={button} onClick={() => { setCreating((value) => !value); setDraft(JSON.stringify({ title: '' }, null, 2)); }}>
          {creating ? '取消新建' : '新建内容块'}
        </button>
        {selected?.status === 'published' ? <a href={selected.pageKey === 'home' ? '/' : `/${selected.pageKey}`} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>打开公开页面</a> : null}
      </section>

      {creating ? (
        <section style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <AdminSelect
            ariaLabel="页面"
            value={pageKey}
            onChange={(next) => { setPageKey(next); setSlotKey(pages[next]?.[0] ?? ''); }}
            options={Object.keys(pages).map((key) => ({ value: key, label: key }))}
          />
          <AdminSelect
            ariaLabel="槽位"
            value={slotKey}
            onChange={setSlotKey}
            options={(pages[pageKey] ?? []).map((key) => ({ value: key, label: key }))}
          />
          <AdminSelect
            ariaLabel="语言"
            value={locale}
            onChange={setLocale}
            options={[{ value: 'zh-CN', label: 'zh-CN' }, { value: 'en-US', label: 'en-US' }]}
          />
          <input aria-label="站点 ID" value={siteId} onChange={(event) => setSiteId(event.target.value)} style={input} />
          <button type="button" disabled={!!busy} onClick={create} style={button}>创建草稿</button>
        </section>
      ) : null}

      <section style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(260px, 1fr)', gap: 16 }}>
        <div style={{ display: 'grid', gap: 8 }}>
          <label htmlFor="cms-draft">结构化内容（JSON，不执行 HTML 或脚本）</label>
          <textarea id="cms-draft" value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} style={{ ...input, minHeight: 440, resize: 'vertical', fontFamily: 'monospace', lineHeight: 1.55 }} />
          <input aria-label="变更说明" placeholder="变更说明" value={note} onChange={(event) => setNote(event.target.value)} style={input} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {creating ? null : <button type="button" disabled={!!busy || !selected} onClick={save} style={button}>保存草稿</button>}
            {creating ? null : <button type="button" disabled={!!busy || !selected} onClick={publish} style={button}>发布当前草稿</button>}
            {creating ? null : <button type="button" disabled={!!busy || !selected} onClick={loadRevisions} style={button}>历史版本</button>}
            {creating || selected?.status !== 'published' ? null : <button type="button" disabled={!!busy} onClick={() => run('unpublish', async () => {
              const data = await request(`/api/admin/cms/entries/${selected.id}/unpublish`, 'POST', {});
              update(data.entry);
              setMessage('内容已下线，草稿仍保留');
            })} style={button}>下线公开内容</button>}
          </div>
          <div role="status" style={{ color: failed ? '#f85149' : 'var(--text-secondary, #9aa6b2)', minHeight: 22 }}>{busy ? '正在处理…' : message}</div>
        </div>
        <aside style={{ display: 'grid', alignContent: 'start', gap: 12 }}>
          <div>
            <strong>当前公开版本</strong>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 260, overflow: 'auto', fontSize: 12 }}>{JSON.stringify(selected?.published ?? null, null, 2)}</pre>
          </div>
          <div>
            <strong>历史版本</strong>
            {revisions.length ? revisions.map((revision) => (
              <div key={revision.revision} style={{ display: 'flex', gap: 8, alignItems: 'center', borderBottom: '1px solid var(--border, #2a3340)', padding: '8px 0', fontSize: 12 }}>
                <span>v{revision.revision} · {revision.status}<br />{revision.note || '—'}</span>
                <button type="button" disabled={!!busy} style={button} onClick={() => run('restore', async () => {
                  if (!selected) return;
                  const data = await request(`/api/admin/cms/entries/${selected.id}/revisions/${revision.revision}/restore`, 'POST', {});
                  update(data.entry);
                  setMessage(`版本 ${revision.revision} 已恢复为草稿，需再次发布才会公开`);
                })}>恢复为草稿</button>
              </div>
            )) : <p style={{ fontSize: 12, opacity: 0.7 }}>点击“历史版本”查看和回滚。</p>}
          </div>
        </aside>
      </section>
    </div>
  );
}
