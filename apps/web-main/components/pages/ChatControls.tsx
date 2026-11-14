'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { askConfirm, notify } from '@/lib/dialog';

/**
 * `/chat` 的工具条与控制项（复刻版补齐的交互）：
 *   - 模型选择：点「claude-fable-5-1」弹出模型列表，选择后写 localStorage 并同步占位文案；
 *   - MCP 服务器：弹层里维护本机 MCP 配置（localStorage，仅前端演示，未真正连接）；
 *   - 技能：弹层里勾选要启用的技能（localStorage）；
 *   - 收起对话列表：隐藏侧栏并把 grid 收成一列，状态记忆；
 *   - 删除对话：调 `DELETE /api/chat/conversations/:id`，删完刷新。
 *
 * 线上这些弹层由模型服务下发；复刻版没有真实对话后端，所以选项是本地清单，
 * 但「点开有内容、能选、能存、能删」的行为是真的。
 */

type Panel = 'model' | 'mcp' | 'skills' | null;

type ChatModel = { id: string; label: string; vendor: string; badge: string; color: string };

const CHAT_MODELS: ChatModel[] = [
  { id: 'grok-4.7-build-fast', label: 'grok-4.7-build-fast', vendor: 'xAI', badge: 'X', color: '#111111' },
];

const DEFAULT_CHAT_MODEL = 'grok-4.7-build-fast';

const SKILLS = [
  { id: 'search', label: '联网搜索', hint: '回答时检索网页信息' },
  { id: 'code', label: '代码执行', hint: '运行脚本，做计算与数据处理' },
  { id: 'docs', label: '文档处理', hint: '读取上传的文档并总结' },
  { id: 'image', label: '图片理解', hint: '识别上传图片里的内容' },
];

const MODEL_KEY = 'wangpai.chat.model';
const SKILL_KEY = 'wangpai.chat.skills';
const MCP_KEY = 'wangpai.chat.mcp';
const COLLAPSE_KEY = 'wangpai.chat.listCollapsed';

const panelStyle: React.CSSProperties = {
  position: 'fixed',
  zIndex: 90,
  width: 288,
  padding: 8,
  borderRadius: 12,
  border: '1px solid #e5e6ea',
  background: '#ffffff',
  color: '#17181c',
  boxShadow: '0 18px 48px rgba(0,0,0,.42)',
  fontSize: 13,
};

const rowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  width: '100%',
  padding: '8px 10px',
  border: 0,
  borderRadius: 8,
  background: 'transparent',
  color: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
  fontSize: 13,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 隐私模式下写不进去就算了 */
  }
}

export function ChatControls({ activeId = null }: { activeId?: string | null }) {
  const router = useRouter();
  const [panel, setPanel] = React.useState<Panel>(null);
  const [anchor, setAnchor] = React.useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  const [model, setModel] = React.useState<string>(DEFAULT_CHAT_MODEL);
  const [skills, setSkills] = React.useState<string[]>([]);
  const [servers, setServers] = React.useState<Array<{ name: string; command: string }>>([]);
  const [addingMcp, setAddingMcp] = React.useState(false);
  const [draftName, setDraftName] = React.useState('');
  const [draftCommand, setDraftCommand] = React.useState('');

  // 初始化：本地配置只读一次，避免 SSR 与首帧不一致
  React.useEffect(() => {
    const raw = window.localStorage.getItem(MODEL_KEY) || DEFAULT_CHAT_MODEL;
    const saved = CHAT_MODELS.some((item) => item.id === raw) ? raw : DEFAULT_CHAT_MODEL;
    if (saved !== raw) window.localStorage.setItem(MODEL_KEY, saved);
    setModel(saved);
    setSkills(readJson<string[]>(SKILL_KEY, []));
    setServers(readJson<Array<{ name: string; command: string }>>(MCP_KEY, []));
    // 服务端渲染的是默认模型名，首帧后按本地选择纠正
    const name = document.querySelector<HTMLElement>('.chat-model-name');
    if (name && saved !== name.textContent) name.textContent = saved;
    const input = document.getElementById('chat-input');
    if (input) input.setAttribute('data-placeholder', '向 ' + saved + ' 提问…');
    // 有历史消息时直接落到最新一条
    const thread = document.querySelector<HTMLElement>('.chat-thread');
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, []);

  // 侧栏「搜索对话」：按标题过滤会话行（数据是服务端渲染的静态列表）
  React.useEffect(() => {
    const onSearch = (event: Event) => {
      const el = event.target as HTMLInputElement | null;
      if (!el || el.tagName !== 'INPUT') return;
      if (el.getAttribute('aria-label') !== '搜索对话') return;
      const q = el.value.trim().toLowerCase();
      const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-conv-id]'));
      rows.forEach((row) => {
        const title = (row.getAttribute('data-conv-title') || row.textContent || '').toLowerCase();
        row.style.display = !q || title.includes(q) ? '' : 'none';
      });
      const list = document.querySelector<HTMLElement>('#chat-conversations');
      if (list) {
        let hint = list.querySelector<HTMLElement>('[data-chat-search-empty]');
        if (!hint) {
          hint = document.createElement('div');
          hint.setAttribute('data-chat-search-empty', '1');
          hint.style.cssText = 'padding:18px 12px;font-size:12.5px;color:var(--text-secondary);text-align:center;';
          hint.textContent = '没有匹配的对话';
          list.appendChild(hint);
        }
        const visible = rows.some((row) => row.style.display !== 'none');
        hint.style.display = q && !visible ? 'block' : 'none';
      }
    };
    document.addEventListener('input', onSearch);
    return () => document.removeEventListener('input', onSearch);
  }, []);

  // 面板挂在输入台容器内、绝对定位贴在触发按钮下方：
  // 不做「向上/向下」的视口判定，也不受祖先 transform 影响。
  const place = (trigger: HTMLElement) => {
    const composer = trigger.closest('.chat-composer') as HTMLElement | null;
    const hostEl = composer ?? document.body;
    if (hostEl !== document.body) {
      if (getComputedStyle(hostEl).position === 'static') hostEl.style.position = 'relative';
      hostEl.style.overflow = 'visible';
    }
    const hostRect = hostEl.getBoundingClientRect();
    const rect = trigger.getBoundingClientRect();
    const width = 288;
    const left = Math.max(4, Math.min(rect.left - hostRect.left, hostRect.width - width - 4));
    const below = window.innerHeight - rect.bottom - 16;
    setHost(hostEl);
    return { left, top: rect.bottom - hostRect.top + 8, maxHeight: Math.max(160, Math.min(360, below)) };
  };

  const toggle = (next: Panel, trigger: HTMLElement) => {
    if (panel === next) {
      setPanel(null);
      return;
    }
    setAnchor(place(trigger));
    setPanel(next);
  };

  // 三个触发按钮：模型 / MCP / 技能
  React.useEffect(() => {
    const modelBtn = document.querySelector<HTMLElement>('button[aria-label="选择模型"]');
    const mcpBtn = document.querySelector<HTMLElement>('button[aria-label="MCP 服务器"]');
    const skillBtn = document.querySelector<HTMLElement>('button[aria-label="技能"]');
    if (!modelBtn || !mcpBtn || !skillBtn) return;

    const bind = (btn: HTMLElement, name: Panel) => (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      toggle(name, btn);
    };
    const onModel = bind(modelBtn, 'model');
    const onMcp = bind(mcpBtn, 'mcp');
    const onSkill = bind(skillBtn, 'skills');
    modelBtn.addEventListener('click', onModel);
    mcpBtn.addEventListener('click', onMcp);
    skillBtn.addEventListener('click', onSkill);

    const syncExpanded = () => {
      modelBtn.setAttribute('aria-expanded', String(panel === 'model'));
      mcpBtn.setAttribute('aria-expanded', String(panel === 'mcp'));
      skillBtn.setAttribute('aria-expanded', String(panel === 'skills'));
    };
    syncExpanded();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPanel(null);
    };
    window.addEventListener('keydown', onKey);

    return () => {
      modelBtn.removeEventListener('click', onModel);
      mcpBtn.removeEventListener('click', onMcp);
      skillBtn.removeEventListener('click', onSkill);
      window.removeEventListener('keydown', onKey);
    };
    // panel 变化时要重算 aria-expanded
  }, [panel]);

  // 点空白处关闭
  React.useEffect(() => {
    if (!panel) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-chat-pop]')) return;
      if (target.closest('button[aria-label="选择模型"]') || target.closest('button[aria-label="MCP 服务器"]') || target.closest('button[aria-label="技能"]')) return;
      setPanel(null);
    };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [panel]);

  // 收起 / 展开对话列表（CSS 里没有 is-list-collapsed，直接改 grid 与 display）
  React.useEffect(() => {
    const apply = (collapsed: boolean) => {
      const shell = document.querySelector<HTMLElement>('.chat-shell');
      const sidebar = document.querySelector<HTMLElement>('#chat-conversations');
      const btn = document.querySelector<HTMLElement>('[data-chat-collapse]');
      const head = document.querySelector<HTMLElement>('.chat-thread-head');
      if (!shell || !sidebar) return;
      shell.style.gridTemplateColumns = collapsed ? 'minmax(0,1fr)' : '';
      sidebar.style.display = collapsed ? 'none' : '';
      btn?.setAttribute('aria-expanded', String(!collapsed));
      btn?.setAttribute('aria-label', collapsed ? '展开对话列表' : '收起对话列表');
      btn?.setAttribute('title', collapsed ? '展开对话列表' : '收起对话列表');

      let newBtn = head?.querySelector<HTMLButtonElement>('[data-chat-header-new]') ?? null;
      if (collapsed && head && !newBtn) {
        newBtn = document.createElement('button');
        newBtn.type = 'button';
        newBtn.setAttribute('data-chat-header-new', '1');
        newBtn.className = 'chat-icon-btn';
        newBtn.textContent = '新建对话';
        newBtn.style.width = 'auto';
        newBtn.style.padding = '0 10px';
        newBtn.style.gap = '4px';
        head.appendChild(newBtn);
      } else if (!collapsed && newBtn) {
        newBtn.remove();
        newBtn = null;
      }
    };

    const stored = window.localStorage.getItem(COLLAPSE_KEY);
    const collapsed = stored === null ? window.matchMedia('(max-width: 900px)').matches : stored === '1';
    apply(collapsed);
    if (stored === null && collapsed) window.localStorage.setItem(COLLAPSE_KEY, '1');

    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-chat-collapse]')) {
        event.preventDefault();
        const next = window.localStorage.getItem(COLLAPSE_KEY) !== '1';
        window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
        apply(next);
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  // 收起后头部「新建对话」
  React.useEffect(() => {
    const onClick = async (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-chat-header-new]')) return;
      event.preventDefault();
      try {
        const res = await fetch('/api/chat/conversations', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: window.localStorage.getItem(MODEL_KEY) || undefined }),
        });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        router.push(`/chat?c=${data.conversation.id}`);
        router.refresh();
      } catch (err: any) {
        await notify(`新建失败：${err?.message || err}`);
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [router]);

  // 删除对话
  React.useEffect(() => {
    const onClick = async (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const btn = target?.closest<HTMLElement>('[data-conv-delete]');
      if (!btn) return;
      event.preventDefault();
      event.stopPropagation();
      const id = btn.getAttribute('data-conv-delete');
      if (!id) return;
      const row = btn.closest<HTMLElement>('[data-conv-id]');
      const title = row?.getAttribute('data-conv-title') || '新对话';
      if (!(await askConfirm(`删除对话「${title}」？删除后不可恢复。`, '删除'))) return;
      try {
        const res = await fetch(`/api/chat/conversations/${id}`, { method: 'DELETE' });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        if (activeId === id) {
          router.push('/chat');
          router.refresh();
        } else {
          router.refresh();
        }
      } catch (err: any) {
        await notify(`删除失败：${err?.message || err}`);
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [activeId, router]);

  const chooseModel = (next: ChatModel) => {
    setModel(next.id);
    window.localStorage.setItem(MODEL_KEY, next.id);
    const name = document.querySelector<HTMLElement>('.chat-model-name');
    if (name) name.textContent = next.id;
    const input = document.getElementById('chat-input');
    if (input) input.setAttribute('data-placeholder', `向 ${next.id} 提问…`);
    setPanel(null);
  };

  const toggleSkill = (id: string) => {
    const next = skills.includes(id) ? skills.filter((item) => item !== id) : [...skills, id];
    setSkills(next);
    writeJson(SKILL_KEY, next);
  };

  const addServer = () => {
    const name = draftName.trim();
    const command = draftCommand.trim();
    if (!name || !command) return;
    const next = [...servers, { name, command }].slice(0, 8);
    setServers(next);
    writeJson(MCP_KEY, next);
    setDraftName('');
    setDraftCommand('');
    setAddingMcp(false);
  };

  const removeServer = (name: string) => {
    const next = servers.filter((item) => item.name !== name);
    setServers(next);
    writeJson(MCP_KEY, next);
  };

  const body = panel === 'model'
    ? (
      <>
        <div style={{ padding: '6px 10px 8px', fontSize: 12, opacity: 0.62 }}>选择模型</div>
        {CHAT_MODELS.map((item) => (
          <button
            key={item.id}
            type="button"
            style={{ ...rowStyle, background: item.id === model ? '#f2f3f5' : 'transparent' }}
            onClick={() => chooseModel(item)}
          >
            <span
              aria-hidden="true"
              style={{
                width: 22, height: 22, borderRadius: 6, display: 'grid', placeItems: 'center',
                fontSize: 11, fontWeight: 700, color: '#fff', background: item.color,
              }}
            >
              {item.badge}
            </span>
            <span style={{ display: 'grid', gap: 1, flex: 1, minWidth: 0 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
              <span style={{ fontSize: 11, opacity: 0.55 }}>{item.vendor}</span>
            </span>
            {item.id === model ? <span aria-hidden="true">✓</span> : null}
          </button>
        ))}
      </>
    )
    : panel === 'mcp'
      ? (
        <>
          <div style={{ padding: '6px 10px 8px', fontSize: 12, opacity: 0.62 }}>MCP 服务器</div>
          {servers.length === 0 ? (
            <div style={{ padding: '4px 10px 12px', fontSize: 12, opacity: 0.6, lineHeight: 1.6 }}>
              还没有添加 MCP 服务器。添加后会保存在本机浏览器里（复刻版不建立真实连接）。
            </div>
          ) : (
            servers.map((item) => (
              <div key={item.name} style={{ ...rowStyle, cursor: 'default' }}>
                <span style={{ display: 'grid', gap: 1, flex: 1, minWidth: 0 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                  <span style={{ fontSize: 11, opacity: 0.55, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.command}</span>
                </span>
                <button type="button" aria-label={`移除 ${item.name}`} style={{ ...rowStyle, width: 'auto', padding: 4 }} onClick={() => removeServer(item.name)}>
                  ✕
                </button>
              </div>
            ))
          )}
          {addingMcp ? (
            <div style={{ display: 'grid', gap: 6, padding: '6px 8px 4px' }}>
              <input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="名称，例如 filesystem"
                aria-label="MCP 服务器名称"
                style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #e5e6ea', background: 'transparent', color: 'inherit', fontSize: 12 }}
              />
              <input
                value={draftCommand}
                onChange={(e) => setDraftCommand(e.target.value)}
                placeholder="启动命令，例如 npx -y @modelcontextprotocol/server-filesystem"
                aria-label="MCP 启动命令"
                style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #e5e6ea', background: 'transparent', color: 'inherit', fontSize: 12 }}
              />
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <button type="button" style={{ ...rowStyle, width: 'auto', padding: '4px 8px' }} onClick={() => setAddingMcp(false)}>取消</button>
                <button type="button" style={{ ...rowStyle, width: 'auto', padding: '4px 8px', background: 'var(--accent-pink, #ff58ae)', color: '#fff' }} onClick={addServer}>保存</button>
              </div>
            </div>
          ) : (
            <button type="button" style={{ ...rowStyle, color: 'var(--accent-pink, #ff58ae)' }} onClick={() => setAddingMcp(true)}>
              + 添加服务器
            </button>
          )}
        </>
      )
      : (
        <>
          <div style={{ padding: '6px 10px 8px', fontSize: 12, opacity: 0.62 }}>技能</div>
          {SKILLS.map((item) => {
            const on = skills.includes(item.id);
            return (
              <button key={item.id} type="button" style={rowStyle} aria-pressed={on} onClick={() => toggleSkill(item.id)}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 16, height: 16, borderRadius: 4, border: '1px solid #c9cad0',
                    display: 'grid', placeItems: 'center', fontSize: 10, background: on ? 'var(--accent-pink, #ff58ae)' : 'transparent',
                    color: '#fff',
                  }}
                >
                  {on ? '✓' : ''}
                </span>
                <span style={{ display: 'grid', gap: 1 }}>
                  <span>{item.label}</span>
                  <span style={{ fontSize: 11, opacity: 0.55 }}>{item.hint}</span>
                </span>
              </button>
            );
          })}
          <div style={{ borderTop: '1px solid #e5e6ea', margin: '6px 4px 0', padding: '8px 8px 4px', fontSize: 11, opacity: 0.55, lineHeight: 1.5 }}>
            技能只保存在本机；复刻版没有可调用的工具执行链。
          </div>
        </>
      );

  if (!panel || !anchor || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-chat-pop={panel}
      role="dialog"
      aria-label={panel === 'model' ? '选择模型' : panel === 'mcp' ? 'MCP 服务器' : '技能'}
      style={{ ...panelStyle, position: 'absolute', left: anchor.left, top: anchor.top, maxHeight: anchor.maxHeight, overflowY: 'auto', overscrollBehavior: 'contain' }}
    >
      {body}
    </div>,
    host ?? document.body,
  );
}
