'use client';

import * as React from 'react';
import { AdminSelect } from './AdminSelect';

const ECOM_MODULES: { key: string; label: string }[] = [
  { key: 'image', label: '图生图' },
  { key: 'whitebg', label: '白底图' },
  { key: 'batch', label: '批量定向' },
  { key: 'edit', label: '局部修改' },
  { key: 'optimize', label: '主图优化' },
  { key: 'imitate', label: '模仿套图' },
  { key: 'marketing', label: '营销单图' },
  { key: 'crossBorder', label: '跨境方案' },
  { key: 'combo', label: '组合场景' },
  { key: 'video', label: '视频生成' },
  { key: 'reverse', label: '视觉解析' },
];

type EcomPreset = { id: string; module: string; label: string; prompt: string; sort_order: number; enabled: boolean };

const cell = { padding: '10px 12px', borderBottom: '1px solid var(--border-subtle)', fontSize: 12.5, color: 'var(--text-primary)', textAlign: 'left' } as React.CSSProperties;
const headCell = { ...cell, color: 'var(--text-secondary)', fontWeight: 600, background: 'var(--bg-secondary)' } as React.CSSProperties;
const ghost = { border: 0, background: 'none', cursor: 'pointer', fontSize: 12.5, padding: 0 } as React.CSSProperties;

export function AdminEcomPresets() {
  const [rows, setRows] = React.useState<EcomPreset[]>([]);
  const [draft, setDraft] = React.useState({ id: '', module: 'whitebg', label: '', prompt: '' });
  const [msg, setMsg] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    const res = await fetch('/api/admin/ecommerce/presets', { credentials: 'include' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg(data.error || '读取失败'); return; }
    setRows(data.presets || []);
  }, []);

  React.useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!draft.label.trim() || !draft.prompt.trim()) { setMsg('名称与提示词都要填'); return; }
    setBusy(true);
    try {
      const url = draft.id ? `/api/admin/ecommerce/presets/${draft.id}` : '/api/admin/ecommerce/presets';
      const res = await fetch(url, {
        method: draft.id ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ module: draft.module, label: draft.label.trim(), prompt: draft.prompt.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '保存失败');
      setDraft({ id: '', module: draft.module, label: '', prompt: '' });
      setMsg('已保存');
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '保存失败');
    } finally { setBusy(false); }
  };

  const toggle = async (row: EcomPreset) => {
    await fetch(`/api/admin/ecommerce/presets/${row.id}`, {
      method: 'PATCH', credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: !row.enabled }),
    });
    await load();
  };

  const drop = async (row: EcomPreset) => {
    await fetch(`/api/admin/ecommerce/presets/${row.id}`, { method: 'DELETE', credentials: 'include' });
    await load();
  };

  const moduleLabel = (key: string) => ECOM_MODULES.find((m) => m.key === key)?.label || key;

  return (
    <section style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 14, padding: 18, marginBottom: 18 }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>电商内置提示词</h3>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>这里改的内容会直接出现在电商各模块的「内置提示词」芯片里。</p>
        </div>
        <button type="button" style={{ height: 30, padding: '0 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }} onClick={() => setDraft({ id: '', module: draft.module, label: '', prompt: '' })}>新增</button>
      </header>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>{['模块', '名称', '提示词', '排序', '状态', '操作'].map((h) => <th key={h} style={headCell}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td style={cell}>{moduleLabel(r.module)}</td>
                <td style={cell}>{r.label}</td>
                <td style={cell}><span title={r.prompt} style={{ display: 'inline-block', maxWidth: 460, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{r.prompt}</span></td>
                <td style={cell}>{r.sort_order ?? 0}</td>
                <td style={cell}>{r.enabled ? '启用' : '停用'}</td>
                <td style={cell}>
                  <span style={{ display: 'flex', gap: 10 }}>
                    <button type="button" style={{ ...ghost, color: 'var(--accent-pink)' }} onClick={() => setDraft({ id: r.id, module: r.module, label: r.label, prompt: r.prompt })}>编辑</button>
                    <button type="button" style={{ ...ghost, color: 'var(--text-secondary)' }} onClick={() => void toggle(r)}>{r.enabled ? '停用' : '启用'}</button>
                    <button type="button" style={{ ...ghost, color: '#c62828' }} onClick={() => void drop(r)}>删除</button>
                  </span>
                </td>
              </tr>
            ))}
            {rows.length === 0 ? <tr><td style={cell} colSpan={6}>还没有内置提示词</td></tr> : null}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 16, padding: 14, border: '1px solid var(--border-subtle)', borderRadius: 12, background: 'var(--bg-secondary)', display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 13 }}>{draft.id ? '编辑提示词' : '新增提示词'}</strong>
          <AdminSelect
            ariaLabel="模块"
            value={draft.module}
            onChange={(next) => setDraft((d) => ({ ...d, module: next }))}
            options={ECOM_MODULES.map((m) => ({ value: m.key, label: m.label }))}
            minWidth={140}
            style={{ height: 32, borderRadius: 8 }}
          />
          <input value={draft.label} onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))} placeholder="名称，例如 白底主图 · 保留文字" style={{ height: 32, width: 280, borderRadius: 8, border: '1px solid var(--border)', padding: '0 10px', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
        </div>
        <textarea value={draft.prompt} onChange={(e) => setDraft((d) => ({ ...d, prompt: e.target.value }))} placeholder="提示词内容（会直接填进该模块的「内置提示词」芯片）" rows={4} style={{ width: '100%', borderRadius: 8, border: '1px solid var(--border)', padding: 10, fontSize: 13, lineHeight: 1.6, resize: 'vertical', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="button" disabled={busy} onClick={() => void save()} style={{ height: 34, padding: '0 16px', borderRadius: 8, border: 0, background: 'var(--accent-pink)', color: '#fff', cursor: 'pointer' }}>{busy ? '保存中…' : '保存'}</button>
          {draft.id ? <button type="button" onClick={() => setDraft({ id: '', module: draft.module, label: '', prompt: '' })} style={{ height: 34, padding: '0 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer' }}>取消编辑</button> : null}
          {msg ? <span style={{ fontSize: 12.5, color: msg.includes('失败') || msg.includes('都要填') ? '#c62828' : '#1a8f4c' }}>{msg}</span> : null}
        </div>
      </div>
    </section>
  );
}

export default AdminEcomPresets;
