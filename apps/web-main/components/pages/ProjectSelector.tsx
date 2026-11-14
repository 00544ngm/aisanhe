'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

/**
 * 生成页顶栏的**项目选择器**（等价实现）
 *
 * 官方 `/generate` 的顶栏标题位置（`.topbar-context-title`）不是一个静态标题，
 * 而是一个项目下拉：
 *
 *   <div class="generate-project-selector ProjectSelector_root__bp5ap">
 *     <button class="generate-project-trigger ProjectSelector_trigger__DsH_c"
 *             aria-haspopup="listbox" aria-expanded="false">
 *       <span class="generate-project-dot ProjectSelector_dot__oex2Y" style="--project-color:#ff58ae"></span>
 *       <span class="generate-project-name">Personal</span>
 *       <svg .../>  ← 下拉箭头
 *     </button>
 *   </div>
 *
 * 展开后（抓到的真实结构）：
 *   <div class="generate-project-dropdown" role="listbox" aria-label="选择项目">
 *     <div class="generate-project-dropdown-head">选择项目</div>
 *     <label class="generate-project-search">[🔍]<input placeholder="搜索项目"></label>
 *     <div class="generate-project-list">
 *       <button class="generate-project-item is-active" role="option" aria-selected="true">
 *         <span class="generate-project-dot" style="background:rgb(255,88,174)"></span><span>Personal</span>
 *       </button>
 *     </div>
 *     <button class="generate-project-new">[+] 新建项目</button>
 *   </div>
 *
 * 复刻版顶栏只有「生成」两个字，作品永远落到默认项目。这里补上选择器：
 *   - 数据来自 `/api/projects`
 *   - 选中项写进 `localStorage['wangpai.generate.project']`，`GenerateFlow` 提交时带上 `projectId`
 *   - 「新建项目」走 `POST /api/projects`
 */

type Project = { id: string; name?: string | null; color?: string | null; kind?: string | null };

const COLORS = ['#ff58ae', '#4f8cff', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4'];
const STORE_KEY = 'wangpai.generate.project';

function colorOf(name: string, i: number): string {
  if (!name) return COLORS[i % COLORS.length];
  let h = 0;
  for (let k = 0; k < name.length; k += 1) h = (h * 31 + name.charCodeAt(k)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function ProjectSelector() {
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [current, setCurrent] = React.useState<Project | null>(null);
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  const [busy, setBusy] = React.useState(false);
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  /* ---------------- 拿顶栏标题容器 ---------------- */
  React.useEffect(() => {
    // 只在生成页接管顶栏
    if (!/^\/generate/.test(location.pathname)) return;
    // 绝不能把 React 渲染的节点当 portal 容器：React 19 会因为「容器里同时有
    // children 文本」报错，严重时整页落 error boundary。AppShell 专门留了一个
    // 无 children 的 [data-topbar-portal] 叶子节点给这里用。
    const el = document.querySelector<HTMLElement>('[data-topbar-portal]');
    if (!el) return;
    el.setAttribute('data-project-selector-host', '1');
    // 原来用 textContent = '' 清标题，那是在改 React 管的文本。改成用 hidden
    // 属性把它藏起来（hidden 不在 AppShell 的 JSX 里声明，React 不会去 patch 它）。
    document.querySelector<HTMLElement>('[data-topbar-title]')?.setAttribute('hidden', '');
    setHost(el);
  }, []);

  /* ---------------- 拉项目 ---------------- */
  React.useEffect(() => {
    if (!host) return;
    let alive = true;
    fetch('/api/projects')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        const list: Project[] = Array.isArray(d.projects) ? d.projects : [];
        setProjects(list);
        const saved = localStorage.getItem(STORE_KEY);
        const hit = list.find((p) => p.id === saved) || list.find((p) => (p.name || '') === 'Personal') || list[0] || null;
        setCurrent(hit);
        if (hit) localStorage.setItem(STORE_KEY, hit.id);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [host]);

  /* ---------------- 外部点击 / Esc ---------------- */
  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e: Event) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('click', onDoc, true);
    window.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      document.removeEventListener('click', onDoc, true);
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
    };
  }, [open]);

  const choose = (p: Project) => {
    setCurrent(p);
    localStorage.setItem(STORE_KEY, p.id);
    (window as unknown as { __generateProjectId?: string }).__generateProjectId = p.id;
    document.dispatchEvent(new CustomEvent('generate:project-change', { detail: { id: p.id } }));
    setOpen(false);
    setQ('');
  };

  const create = async () => {
    const name = (q || '').trim() || `新项目${projects.length + 1}`;
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const d = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(d?.error || `HTTP ${res.status}`);
      const p: Project = d.project || { id: '', name };
      if (p.id) {
        setProjects((list) => [p, ...list]);
        choose(p);
      }
    } catch {
      /* 失败保持原状 */
    } finally {
      setBusy(false);
    }
  };

  if (!host) return null;

  const filtered = projects.filter((p) => (p.name || '').toLowerCase().includes(q.trim().toLowerCase()));
  const curName = current?.name || 'Personal';
  const curColor = current?.color || colorOf(curName, 0);

  const content = (
    <div className="generate-project-selector ProjectSelector_root__bp5ap" data-project-selector="1" ref={boxRef}>
      <button
        type="button"
        className="generate-project-trigger ProjectSelector_trigger__DsH_c"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        style={{ cursor: 'pointer' }}
      >
        <span className="generate-project-dot ProjectSelector_dot__oex2Y" style={{ '--project-color': curColor, background: curColor } as React.CSSProperties} />
        <span className="generate-project-name" data-project-name="1">
          {curName}
        </span>
        <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="generate-project-dropdown" role="listbox" aria-label="选择项目" data-project-dropdown="1">
          <div className="generate-project-dropdown-head">选择项目</div>
          <label className="generate-project-search">
            <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m21 21-4.34-4.34" />
              <circle cx={11} cy={11} r={8} />
            </svg>
            <input ref={inputRef} placeholder="搜索项目" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="generate-project-list">
            {filtered.length === 0 ? (
              <div style={{ padding: '8px 10px', fontSize: 12.5, opacity: 0.6 }}>没有匹配的项目</div>
            ) : (
              filtered.map((p, i) => {
                const active = current?.id === p.id;
                const c = p.color || colorOf(p.name || '', i);
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    data-project-id={p.id}
                    className={`generate-project-item${active ? ' is-active' : ''}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      choose(p);
                    }}
                  >
                    <span className="generate-project-dot" style={{ background: c }} />
                    <span>{p.name || 'Untitled'}</span>
                  </button>
                );
              })
            )}
          </div>
          <button
            type="button"
            className="generate-project-new"
            data-project-new="1"
            disabled={busy}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void create();
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            {busy ? '创建中…' : '新建项目'}
          </button>
        </div>
      )}
    </div>
  );

  return createPortal(content, host);
}
