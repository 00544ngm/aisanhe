'use client';
import { askConfirm, notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CanvasEditor } from '@/components/pages/CanvasEditor';
import { MinLoadingDelay } from '@/components/pages/MinLoadingDelay';

type Node = {
  id?: string;
  type?: string;
  x?: number;
  y?: number;
  text?: string;
  prompt?: string;
  model?: string;
  url?: string;
  resultUrl?: string;
};

type Space = {
  id: string;
  title?: string | null;
  thumbnail?: string | null;
  favorite?: boolean;
  tags?: string | null;
  status?: string | null;
  revision?: number;
  snapshot?: string | { nodes?: Node[] } | null;
  updatedAt?: string;
  updated_at?: string;
  createdAt?: string;
  created_at?: string;
};

/** 节点类型 → 颜色 + 图标字形（等价实现，线上编辑器配色不可观测） */
const _TYPE_STYLE: Record<string, { color: string; glyph: string; label: string }> = {
  prompt: { color: '#4f8cff', glyph: '✎', label: '提示词' },
  image: { color: '#22c55e', glyph: '▣', label: '图片' },
  video: { color: '#f59e0b', glyph: '▶', label: '视频' },
  audio: { color: '#a855f7', glyph: '♪', label: '音频' },
  model: { color: '#06b6d4', glyph: '◆', label: '模型' },
  output: { color: '#ef4444', glyph: '★', label: '输出' },
};

function parseNodes(snapshot: Space['snapshot']): Node[] {
  if (!snapshot) return [];
  try {
    const obj = typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot;
    return Array.isArray(obj?.nodes) ? (obj.nodes as Node[]) : [];
  } catch {
    return [];
  }
}

function parseTags(tags: Space['tags']): string[] {
  if (!tags) return [];
  try {
    const v = typeof tags === 'string' ? JSON.parse(tags) : tags;
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

function parseEdges(snapshot?: string | { nodes?: unknown[]; edges?: unknown } | null): Array<{ id: string; source: string; target: string; sourceHandle?: string; targetHandle?: string }> {
  if (!snapshot) return [];
  try {
    const obj = typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot;
    return Array.isArray(obj?.edges) ? (obj.edges as never[]) : [];
  } catch {
    return [];
  }
}

export function CanvasSpace({
  space,
  userCredits,
  onSaved,
}: {
  space: Space;
  userCredits?: number | null;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = React.useState(space.title || '未命名空间');
  const [editing, setEditing] = React.useState(false);
  const [fav, setFav] = React.useState(!!space.favorite);
  const [busy, setBusy] = React.useState(false);

  const nodes = React.useMemo(() => parseNodes(space.snapshot), [space.snapshot]);
  const edges = React.useMemo(() => parseEdges(space.snapshot), [space.snapshot]);
  const _tags = React.useMemo(() => parseTags(space.tags), [space.tags]);

  const _fmt = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  const saveTitle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/spaces/${space.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setEditing(false);
      router.refresh();
    } catch (e: any) {
      await notify(`改名失败：${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };

  const _toggleFav = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/spaces/${space.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ favorite: !fav }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setFav((v) => !v);
    } catch (e: any) {
      await notify(`操作失败：${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };

  const _remove = async () => {
    if (!await askConfirm(`删除空间「${title}」？`)) return;
    try {
      const res = await fetch(`/api/spaces/${space.id}`, { method: 'DELETE' });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      router.push('/canvas');
      router.refresh();
    } catch (e: any) {
      await notify(`删除失败：${e?.message || e}`);
    }
  };

  // 节点自动布局：优先用 snapshot 里的 x/y，否则按序号排
  const _positioned = nodes.map((n, i) => ({
    node: n,
    left: typeof n.x === 'number' ? n.x : (i % 4) * 260,
    top: typeof n.y === 'number' ? n.y : Math.floor(i / 4) * 170,
  }));

  // 整页交给 CanvasEditor：它自带「← 我的空间 > 标题 / AI 对话 / 运行全图 / 元宝 / 导出分享」
  // 顶栏、左侧竖工具条、底部缩放/撤销/重做、右侧 AI 面板 —— 与线上一致。
  // 旧的「返回 / 重命名 / 收藏 / 删除」独立 header 会和它重复，已移除；
  // 重命名/收藏/删除仍可从 /canvas 列表页的卡片菜单操作。
  return (
    <div
      style={{ height: '100vh', minHeight: 0, display: 'grid', overflow: 'hidden', background: '#0b0e12' }}
      onKeyDown={(e) => {
        // Esc 退出重命名
        if (e.key === 'Escape' && editing) {
          setTitle(space.title || '未命名空间');
          setEditing(false);
        }
      }}
    >
      {editing ? (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 5000, display: 'grid', placeItems: 'center',
            background: 'rgba(0,0,0,.55)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setTitle(space.title || '未命名空间');
              setEditing(false);
            }
          }}
        >
          <div
            style={{
              width: 340, padding: 18, borderRadius: 14, display: 'grid', gap: 12,
              /* 画布在两种主题下都是深色硬编码（.canvas-fly-surface bg rgb(15,16,18)），
                 而 --bg-elevated 在 light 主题下是 #fff。原来卡片取 --bg-elevated、
                 文字 color:inherit 继承画布的 #ECECEF → 白底白字，深色画布上几乎读不出来。
                 官方画布是深色语境，对话框也必须是深色，这里显式钉死，不跟主题变量走。 */
              background: '#1b1c1f',
              color: '#ececef',
              border: '1px solid rgba(255,255,255,.1)',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600 }}>重命名空间</div>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveTitle();
                if (e.key === 'Escape') {
                  setTitle(space.title || '未命名空间');
                  setEditing(false);
                }
              }}
              data-canvas-rename-input="1"
              style={{
                height: 36, padding: '0 10px', borderRadius: 8, fontSize: 13,
                border: '1px solid var(--accent-pink, #e2408a)', background: 'transparent', color: 'inherit',
              }}
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  setTitle(space.title || '未命名空间');
                  setEditing(false);
                }}
                style={{ height: 32, padding: '0 12px', borderRadius: 8, border: '1px solid var(--border-subtle,#2a3340)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12.5 }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void saveTitle()}
                disabled={busy}
                data-canvas-rename-save="1"
                style={{ height: 32, padding: '0 14px', borderRadius: 8, border: 0, background: 'linear-gradient(135deg,#ff6aa8,#e2408a)', color: '#fff', cursor: 'pointer', fontSize: 12.5 }}
              >
                {busy ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <MinLoadingDelay />

      <CanvasEditor
        spaceId={space.id}
        nodes={nodes}
        spaceTitle={space.title || 'Untitled space'}
        credits={userCredits ?? null}
        onRename={() => setEditing(true)}
        edges={edges}
        onSaved={onSaved}
      />
    </div>
  );

}
