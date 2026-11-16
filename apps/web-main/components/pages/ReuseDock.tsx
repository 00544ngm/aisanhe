'use client';

import * as React from 'react';

/**
 * 底部复用工作台。
 *
 * 场景：在首页 / 我的项目 / 我的资产这些**没有生成工作台**的页面上，
 * 用户点作品预览里的「复用原图」或「用这张图」时，不跳页、也不跑去电商页，
 * 而是就地从这个底部面板滑出来，素材已经填好，直接改、直接提交。
 *
 * 素材来源：GenerateCreations 里的 reuseIntoWorkspace() 把草稿写进
 * sessionStorage('wangpai.reuse.draft') 并派发 wangpai:reuse-draft 事件。
 */

type Draft = {
  imageUrl: string;
  prompt: string;
  model: string;
  ratio: string;
  quality: string;
  source: 'original' | 'result';
};

type CatalogModel = {
  id: string;
  name?: string;
  outputTypes?: string[];
  capabilities?: string[];
  priceCredits?: number;
  perSecondBilling?: boolean;
  inputs?: Array<{ id: string; type?: string; required?: boolean; options?: string[]; default?: unknown }>;
};

const kindOf = (m: CatalogModel): 'video' | 'image' | 'audio' => {
  const caps = (m.capabilities ?? []).join(' ').toLowerCase();
  if (/audio|music|voice|speech|tts/.test(caps)) return 'audio';
  if (/video/.test(caps)) return 'video';
  return 'image';
};

/** 模型下拉：和生成页/模型弹窗同一套自定义下拉，不用原生 <select>（展开是系统浅色列表）。 */
function ModelPicker({
  models,
  value,
  onChange,
}: {
  models: CatalogModel[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const current = models.find((m) => m.id === value);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onEsc, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onEsc, true);
    };
  }, [open]);

  const shown = query.trim()
    ? models.filter((m) => `${m.name || ''} ${m.id}`.toLowerCase().includes(query.trim().toLowerCase()))
    : models;

  const label = (m: CatalogModel) =>
    `${m.name || m.id}${m.perSecondBilling ? ` · ${m.priceCredits} 币/秒` : m.priceCredits != null ? ` · ${m.priceCredits} 币` : ''}`;

  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="mp-filter-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{ maxWidth: 320, gap: 8 }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {current ? label(current) : '选择模型'}
        </span>
        <span className="mp-filter-caret" aria-hidden="true" />
      </button>
      {open ? (
        <div className="mp-filter-panel" role="listbox" style={{ position: 'absolute', left: 0, bottom: 'calc(100% + 6px)', top: 'auto', width: 320, minWidth: 320 }}>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索模型…"
            style={{ margin: '2px 2px 6px', padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border, rgba(0,0,0,.14))', background: 'var(--bg-secondary, rgba(0,0,0,.03))', color: 'inherit', fontSize: 12 }}
          />
          {shown.length ? shown.map((m) => (
            <button
              key={m.id}
              type="button"
              role="option"
              aria-selected={m.id === value}
              className={`mp-filter-row${m.id === value ? ' is-active' : ''}`}
              onClick={() => { onChange(m.id); setOpen(false); setQuery(''); }}
            >
              {label(m)}
            </button>
          )) : (
            <span style={{ padding: '8px 10px', fontSize: 12, color: 'var(--text-muted, #8a8d94)' }}>没有匹配的模型</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function ReuseDock() {
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [models, setModels] = React.useState<CatalogModel[]>([]);
  const [modelId, setModelId] = React.useState('');
  const [prompt, setPrompt] = React.useState('');
  const [refUrl, setRefUrl] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState('');

  const openFromStorage = React.useCallback(() => {
    try {
      const raw = window.sessionStorage.getItem('wangpai.reuse.draft');
      if (!raw) return;
      const d = JSON.parse(raw) as Draft;
      setDraft(d);
      setPrompt(d.prompt || '');
      setRefUrl(d.imageUrl || '');
      setModelId(d.model || '');
      setMsg('');
    } catch { /* 隐私模式忽略 */ }
  }, []);

  React.useEffect(() => {
    const on = () => openFromStorage();
    window.addEventListener('wangpai:reuse-draft', on);
    return () => window.removeEventListener('wangpai:reuse-draft', on);
  }, [openFromStorage]);

  React.useEffect(() => {
    if (!draft || models.length) return;
    fetch('/api/generate/models', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (Array.isArray(d?.models)) setModels(d.models as CatalogModel[]); })
      .catch(() => {});
  }, [draft, models.length]);

  if (!draft) return null;

  const model = models.find((m) => m.id === modelId) ?? null;
  const close = () => {
    setDraft(null);
    try { window.sessionStorage.removeItem('wangpai.reuse.draft'); } catch { /* ignore */ }
  };

  const submit = async () => {
    if (!model || busy) return;
    const text = prompt.trim();
    if (!text) { setMsg('先写点提示词'); return; }
    setBusy(true);
    setMsg('');
    try {
      const inputs: Record<string, string> = { prompt: text };
      for (const field of model.inputs ?? []) {
        if (field.default !== undefined && field.default !== null && field.default !== '') {
          inputs[field.id] = String(field.default);
        }
      }
      // 参考素材：只在模型确实有这个字段时才塞，避免 400
      if (refUrl) {
        const has = (id: string) => (model.inputs ?? []).some((f) => f.id === id);
        const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(refUrl);
        const isAudio = /\.(mp3|wav|ogg)(\?|$)/i.test(refUrl);
        const key = isVideo ? 'video_url' : isAudio ? 'audio_url' : 'image_url';
        if (has(key)) inputs[key] = refUrl;
      }
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': `reuse-${Date.now()}` },
        credentials: 'include',
        body: JSON.stringify({
          modelId: model.id,
          inputs,
          outputType: (model.outputTypes ?? [])[0],
          ...(refUrl ? { referenceNames: [refUrl] } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.generation) throw new Error(data?.error || `HTTP ${res.status}`);
      setMsg(`已提交，任务 ${data.generation.id.slice(0, 8)}…`);
      setTimeout(() => close(), 1200);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const tabs = Array.from(new Set(models.map(kindOf)));

  return (
    <>
      <div
        onClick={close}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.42)', zIndex: 99990 }}
      />
      <div
        role="dialog"
        aria-label="复用工作台"
        style={{
          position: 'fixed', left: '50%', bottom: 0, transform: 'translateX(-50%)',
          width: 'min(760px, 96vw)', zIndex: 99991,
          background: 'var(--bg-elevated, #fff)', color: 'var(--text-primary, inherit)',
          border: '1px solid var(--border-subtle, rgba(0,0,0,.1))',
          borderBottom: 'none', borderRadius: '14px 14px 0 0',
          boxShadow: '0 -18px 60px rgba(0,0,0,.35)',
          padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <strong style={{ fontSize: 13 }}>
            {draft.source === 'original' ? '复用原图 + 提示词' : '用这张图继续创作'}
          </strong>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted, #8a8d94)' }}>
            改完直接提交，不用离开当前页面
          </span>
          <div style={{ flex: 1 }} />
          <button type="button" onClick={close} aria-label="关闭" style={{ width: 26, height: 26, borderRadius: 7, border: '1px solid var(--border, rgba(0,0,0,.15))', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>×</button>
        </div>

        {refUrl ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ position: 'relative', width: 54, height: 54, borderRadius: 8, overflow: 'hidden', background: '#f3f4f6', flex: '0 0 auto' }}>
              {/\.(mp4|webm|mov)(\?|$)/i.test(refUrl) ? (
                <video src={refUrl} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={refUrl} alt="参考素材" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              )}
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted, #8a8d94)' }}>参考素材已带上</span>
            <button
              type="button"
              onClick={() => setRefUrl('')}
              style={{ fontSize: 11.5, padding: '3px 8px', borderRadius: 6, border: '1px solid var(--border, rgba(0,0,0,.15))', background: 'transparent', color: 'inherit', cursor: 'pointer' }}
            >
              去掉
            </button>
          </div>
        ) : null}

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          placeholder="描述你想要的画面…"
          style={{ width: '100%', resize: 'vertical', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border, rgba(0,0,0,.15))', background: 'var(--bg-secondary, rgba(0,0,0,.03))', color: 'inherit', fontSize: 13, lineHeight: 1.6 }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <ModelPicker models={models} value={modelId} onChange={setModelId} />
          {tabs.length ? <span style={{ fontSize: 11.5, color: 'var(--text-muted, #8a8d94)' }}>共 {models.length} 个模型</span> : null}
          <div style={{ flex: 1 }} />
          {msg ? <span style={{ fontSize: 11.5, color: 'var(--accent-pink, #e2408a)' }}>{msg}</span> : null}
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || !model}
            style={{ padding: '8px 20px', borderRadius: 9, border: 'none', background: busy || !model ? 'rgba(0,0,0,.2)' : '#e2408a', color: '#fff', fontSize: 13, fontWeight: 600, cursor: busy || !model ? 'not-allowed' : 'pointer' }}
          >
            {busy ? '提交中…' : '生成'}
          </button>
        </div>
      </div>
    </>
  );
}
