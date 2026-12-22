'use client';
import { MosaicVideo } from '@/components/ui/MosaicVideo';
import { MediaThumb } from '@/components/pages/MediaThumb';
import { useModelLabel } from '@/lib/model-labels';
import { errorText } from '@/lib/error-text';

/**
 * 生成页「我的作品 / 我的模板 / 到期图片」列表。
 *
 * 背景：这三个 tab 之前是从现网 HTML 抄下来的静态壳 —— 格子是 12 条写死的假数据，
 * 数量是写死的 1081/28/3899，点「我的模板」直接跳 /explore/prompts。现在改成
 * 真数据：作品与到期来自 /api/user/history?type=…，模板来自 /api/prompts?mine=1，
 * 三个数字由同一批数据算出来，删掉作品后数字同步减少。
 *
 * 选择态复用现有 DELETE /api/user/history（软删除 → /history 废纸篓可恢复）。
 */

import * as React from 'react';
import { createPortal } from 'react-dom';
import { askConfirm } from '@/lib/dialog';
import { showToast } from '@/components/app/Toast';
import { handoffMedia } from '@/lib/media-handoff';
import { downloadFilesAsZip } from '@/lib/zip-download';
import { addFavRef, loadFavRefs, removeFavRef, type FavRefItem } from '@/lib/fav-refs';
import { FeedbackModal } from '@/components/ecommerce-next/FeedbackModal';
import { UniversalImageLightbox } from '@/components/ecommerce-next/UniversalImageLightbox';
import { downloadMediaWithFormat } from '@/lib/image-download';
import { DownloadWithFormatButton, FormatSelectPill, useDownloadFormat } from '@/components/ui/DownloadFormatMenu';

export type CreationsType = 'image' | 'video' | 'audio';

type Gen = {
  id: string;
  type?: string;
  model?: string;
  prompt?: string;
  status?: string;
  error?: string | null;
  resultUrl?: string | null;
  thumbUrl?: string | null;
  ratio?: string | null;
  quality?: string | null;
  duration?: string | null;
  createdAt?: string;
  referenceUrls?: string[] | null;
  mediaExpiresAt?: string | null;
  mediaDeletedAt?: string | null;
  isFavorite?: boolean;
};

type Template = {
  id: string;
  title: string;
  body: string;
  mediaType?: string;
  tags?: string[];
  official?: boolean;
};

type Tab = 'creations' | 'templates' | 'expired';

const TAB_KEY: Record<Tab, string> = {
  creations: 'creations',
  templates: 'templates',
  expired: 'expiredVideos',
};

function isExpired(g: Gen) {
  if (!g.mediaExpiresAt) return false;
  const at = Date.parse(g.mediaExpiresAt);
  return Number.isFinite(at) && at <= Date.now();
}

function expiryLabel(g: Gen) {
  if (g.mediaDeletedAt) return '文件已清理';
  if (!g.mediaExpiresAt) return '';
  const at = Date.parse(g.mediaExpiresAt);
  if (!Number.isFinite(at)) return '';
  if (at <= Date.now()) return '已过期';
  const days = Math.ceil((at - Date.now()) / 86400000);
  return `${days} 天后自动删除`;
}

function formatTime(value?: string) {
  if (!value) return '';
  const at = Date.parse(value);
  if (!Number.isFinite(at)) return '';
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `Generated ${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function GenerateCreations({ type }: { type: CreationsType }) {
  const modelLabel = useModelLabel();
  const [tab, setTab] = React.useState<Tab>('creations');
  const [items, setItems] = React.useState<Gen[]>([]);
  const [total, setTotal] = React.useState(0);
  const [templates, setTemplates] = React.useState<Template[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [selecting, setSelecting] = React.useState(false);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [listView, setListView] = React.useState(false);
  const [onlyFav, setOnlyFav] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [downloadingZip, setDownloadingZip] = React.useState(false);
  const [preview, setPreview] = React.useState<Gen | null>(null);
  const [favRefs, setFavRefs] = React.useState<FavRefItem[]>([]);
  const [favExpanded, setFavExpanded] = React.useState(true);
  const [expiringDismissed, setExpiringDismissed] = React.useState(false);
  const [backingUpExpiring, setBackingUpExpiring] = React.useState(false);
  const [saveTplDraft, setSaveTplDraft] = React.useState<{ title: string; body: string; mediaType: 'image' | 'video' } | null>(null);
  const [savingTpl, setSavingTpl] = React.useState(false);
  const [feedbackDraft, setFeedbackDraft] = React.useState<{ item: Gen; rating: 'up' | 'down' } | null>(null);
  const [downloadFmt, setDownloadFmt] = useDownloadFormat();

  React.useEffect(() => {
    setFavRefs(loadFavRefs());
    const sync = () => setFavRefs(loadFavRefs());
    window.addEventListener('wangpai:fav-refs-change', sync);
    return () => window.removeEventListener('wangpai:fav-refs-change', sync);
  }, []);
  /* 媒体加载失败的卡片：视频偶发拿不到（签名过期、Range 失败、上游还在落盘），
     原来直接显示浏览器的破图图标，看起来像"生成失败"。这里兜一层，给出可点的提示。 */
  const [brokenMedia, setBrokenMedia] = React.useState<Record<string, true>>({});
  const markBroken = React.useCallback((id: string) => {
    setBrokenMedia((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);
  const searchRef = React.useRef<HTMLInputElement | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [historyRes, promptsRes] = await Promise.all([
        fetch(`/api/user/history?type=${encodeURIComponent(type)}&limit=100`, { cache: 'no-store' }),
        fetch('/api/prompts?mine=1', { cache: 'no-store' }),
      ]);
      const history = await historyRes.json().catch(() => ({}));
      if (!historyRes.ok) throw new Error(history?.error || `HTTP ${historyRes.status}`);
      setItems(Array.isArray(history.generations) ? history.generations : []);
      setTotal(Number(history.total ?? (history.generations?.length ?? 0)));
      const prompts = await promptsRes.json().catch(() => ({}));
      setTemplates(promptsRes.ok && Array.isArray(prompts.prompts) ? prompts.prompts : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [type]);

  React.useEffect(() => {
    void load();
  }, [load]);

  /* 切换 tab（我的作品 / 我的模板 / 到期图片）时，清掉 GenerateFlow 手工插进来的卡片。
   *
   * 为什么需要：提交生成时 `makeTile()` 会 `host.prepend(el)` 往 tilegrid 里塞一个
   * 原生 div（`data-local-flow="1"`），轮询回来再把结果画进它。而三个 tab 共用
   * **同一个** tilegrid 容器，React 切 tab 只重渲染自己的子节点，不认识这个外来节点 ——
   * 于是它留在原地，用户切到「我的模板」「到期图片」也能看到它，看起来像在三个 tab
   * 之间"穿梭"。
   *
   * 清完顺手重拉一次列表：真正生成完的那张图此时已经落库，会从「我的作品」里
   * 以正常卡片的形式回来，不会因为清掉临时节点而丢失。
   */
  React.useEffect(() => {
    const strays = document.querySelectorAll('[data-local-flow]');
    const had = strays.length > 0;
    strays.forEach((n) => n.remove());
    if (had) void load();
  }, [tab, load]);

  const [openMoreCardId, setOpenMoreCardId] = React.useState<string | null>(null);
  const expiredItems = React.useMemo(() => items.filter(isExpired), [items]);
  const counts = React.useMemo(
    () => ({ works: total, templates: templates.length, expired: expiredItems.length }),
    [total, templates, expiredItems]
  );

  // 三个数字跟列表同源：把工具栏里的计数改成真实值
  React.useEffect(() => {
    const map: Record<string, number> = {
      creations: counts.works,
      templates: counts.templates,
      expiredVideos: counts.expired,
    };
    for (const [view, value] of Object.entries(map)) {
      const buttons = document.querySelectorAll<HTMLElement>(
        `main.app-shell-main [data-toolbar-view="${view}"] .generate-toolbar-tab-count`
      );
      buttons.forEach((node) => {
        node.textContent = String(value);
      });
    }
  }, [counts]);

  React.useEffect(() => {
    const buttons = document.querySelectorAll<HTMLElement>('main.app-shell-main [data-toolbar-view]');
    buttons.forEach((button) => {
      button.classList.toggle('is-active', button.getAttribute('data-toolbar-view') === TAB_KEY[tab]);
    });
  }, [tab]);

  const visible = React.useMemo(() => {
    const base0 = tab === 'expired' ? expiredItems : tab === 'templates' ? [] : items;
    const base = onlyFav ? base0.filter((g) => g.isFavorite) : base0;
    const needle = query.trim().toLowerCase();
    if (!needle) return base;
    return base.filter((g) =>
      [g.prompt, g.model, g.id].filter(Boolean).some((text) => String(text).toLowerCase().includes(needle))
    );
  }, [tab, items, expiredItems, query, onlyFav]);

  const visibleTemplates = React.useMemo(() => {
    if (tab !== 'templates') return [];
    const needle = query.trim().toLowerCase();
    return templates.filter((t) =>
      !needle || `${t.title} ${t.body}`.toLowerCase().includes(needle)
    );
  }, [tab, templates, query]);

  const toggleSelect = (id: string) => {
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  };

  const leaveSelection = () => {
    setSelecting(false);
    setSelected([]);
  };

  const removeSelected = async () => {
    if (!selected.length) return;
    if (!(await askConfirm(`把选中的 ${selected.length} 个作品移入废纸篓？可在「我的资产 → 废纸篓」恢复。`))) return;
    setDeleting(true);
    try {
      const res = await fetch('/api/user/history', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ generationIds: selected }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      const removed = new Set(selected);
      setItems((current) => current.filter((g) => !removed.has(g.id)));
      setTotal((current) => Math.max(0, current - selected.length));
      showToast(`已移入废纸篓（${selected.length} 项），可在「我的资产 → 废纸篓」恢复`);
      leaveSelection();
    } catch (e) {
      showToast(`删除失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setDeleting(false);
    }
  };

  // 工具栏按钮原先由 GenerateHistoryActions 用 DOM 事件接管，这里统一接过来
  React.useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const viewButton = target.closest<HTMLElement>('[data-toolbar-view]');
      if (viewButton && viewButton.closest('main.app-shell-main')) {
        const view = viewButton.getAttribute('data-toolbar-view');
        event.preventDefault();
        event.stopPropagation();
        if (view === 'templates') setTab('templates');
        else if (view === 'expiredVideos') setTab('expired');
        else setTab('creations');
        leaveSelection();
        return;
      }

      const selectButton =
        target.closest<HTMLElement>('.generate-toolbar-select') ||
        target.closest<HTMLElement>('button[aria-label="选择"]');
      if (selectButton && selectButton.closest('main.app-shell-main')) {
        event.preventDefault();
        event.stopPropagation();
        setSelecting((current) => {
          if (current) setSelected([]);
          return !current;
        });
        return;
      }

      const button = target.closest('button');
      if (!button) return;

      if (button.textContent?.trim() === '全部' && button.hasAttribute('aria-pressed')) {
        event.preventDefault();
        event.stopPropagation();
        setTab('creations');
        setQuery('');
        setOnlyFav(false);
        const favBtn = document.querySelector('.generate-toolbar-fav');
        favBtn?.classList.remove('is-active');
        favBtn?.setAttribute('aria-pressed', 'false');
        setSearchOpen(false);
        leaveSelection();
        return;
      }

      const aria = button.getAttribute('aria-label');

      // 工具栏的爱心：只看收藏（卡片上的收藏按钮也带 aria-label="收藏"，用 class 区分）
      if (button.classList.contains('generate-toolbar-fav')) {
        event.preventDefault();
        event.stopPropagation();
        const next = !onlyFav;
        setOnlyFav(next);
        button.classList.toggle('is-active', next);
        button.setAttribute('aria-pressed', String(next));
        if (next) {
          const count = items.filter((g) => g.isFavorite).length;
          showToast(count ? `只看收藏 · ${count} 个` : '还没有收藏的作品');
        }
        return;
      }

      if (aria === '搜索') {
        event.preventDefault();
        event.stopPropagation();
        setSearchOpen((open) => {
          const next = !open;
          if (next) window.setTimeout(() => searchRef.current?.focus(), 0);
          return next;
        });
        return;
      }

      if (aria === '列表视图' || aria === '网格视图') {
        event.preventDefault();
        event.stopPropagation();
        const asList = aria === '列表视图';
        setListView(asList);
        // 高亮滑块由容器的 --seg-index 控制（0=列表，1=网格）；不跟着点的一侧走，
        // 用户看到的就是「按钮没反应」，所以这里连 class / aria 一起同步。
        const seg = (event.target as HTMLElement).closest('.generate-toolbar-seg') as HTMLElement | null;
        seg?.style.setProperty('--seg-index', asList ? '0' : '1');
        for (const button of seg ? [...seg.querySelectorAll<HTMLButtonElement>('button')] : []) {
          const active = button.getAttribute('aria-label') === aria;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-pressed', String(active));
        }
        return;
      }
    };
    document.addEventListener('click', onDocumentClick, true);
    return () => document.removeEventListener('click', onDocumentClick, true);
  }, [onlyFav, items]);

  const useTemplate = (template: Template) => {
    const input = document.querySelector<HTMLElement>(
      'main.app-shell-main [aria-label="提示词"][contenteditable="true"]'
    );
    if (!input) return;
    input.textContent = template.body;
    input.classList.remove('rich-empty');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
    document
      .querySelector('main.app-shell-main .generate-control-section[data-block="prompt"]')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast(`已填入模板：${template.title}`);
  };

  const emptyText =
    tab === 'templates'
      ? '还没有保存的模板。生成页里点「保存为模板」后这里会出现。'
      : tab === 'expired'
        ? '没有已到期的作品。'
        : query
          ? '没有匹配的作品。'
          : onlyFav
            ? '还没有收藏的作品。'
            : '还没有作品，先在左侧生成一张吧。';

  const downloadSelectedZip = async () => {
    if (!selected.length || downloadingZip) return;
    const picked = items.filter((g) => selected.includes(g.id) && (g.resultUrl || g.thumbUrl));
    if (!picked.length) {
      showToast('所选条目没有可下载的成品文件');
      return;
    }
    setDownloadingZip(true);
    try {
      showToast(`正在打包 ${picked.length} 个作品…`);
      const res = await downloadFilesAsZip(
        picked.map((g, idx) => ({
          url: String(g.resultUrl || g.thumbUrl || ''),
          baseName: `${idx + 1}_${(g.prompt || g.id).slice(0, 24)}`,
        })),
        `sanhe-${type}-${picked.length}files.zip`,
        type === 'image' ? downloadFmt : 'original',
      );
      showToast(res.failed ? `已打包 ${res.ok} 个（${res.failed} 个跳过）` : `已打包下载 ${res.ok} 个作品`);
    } catch {
      showToast('打包下载失败，请稍后重试');
    } finally {
      setDownloadingZip(false);
    }
  };

  const expiringSoon = React.useMemo(() => {
    const nowMs = Date.now();
    const horizon = 48 * 3600 * 1000;
    return items.filter((g) => {
      if (g.mediaDeletedAt || !g.mediaExpiresAt) return false;
      if (!(g.resultUrl || g.thumbUrl)) return false;
      const left = new Date(g.mediaExpiresAt).getTime() - nowMs;
      return left > 0 && left <= horizon;
    });
  }, [items]);

  const backupExpiringZip = async () => {
    if (!expiringSoon.length || backingUpExpiring) return;
    setBackingUpExpiring(true);
    try {
      showToast(`正在打包备份 ${expiringSoon.length} 个临期作品…`);
      const res = await downloadFilesAsZip(
        expiringSoon.map((g, idx) => ({
          url: String(g.resultUrl || g.thumbUrl || ''),
          baseName: `${idx + 1}_${(g.prompt || g.id).slice(0, 24)}`,
        })),
        `sanhe-expiring-backup-${expiringSoon.length}.zip`,
      );
      showToast(res.failed ? `已备份 ${res.ok} 个（${res.failed} 个跳过）` : `已打包备份 ${res.ok} 个临期作品`);
    } catch {
      showToast('备份打包失败，请稍后重试');
    } finally {
      setBackingUpExpiring(false);
    }
  };

  const openSaveTemplate = (promptText: string, mediaKind?: string) => {
    const body = String(promptText || '').trim().slice(0, 2000);
    if (!body) {
      showToast('这条作品没有提示词，无法存为模板');
      return;
    }
    const title = body.replace(/\s+/g, ' ').slice(0, 22);
    setSaveTplDraft({
      title,
      body,
      mediaType: mediaKind === 'video' ? 'video' : 'image',
    });
  };

  const submitSaveTemplate = async () => {
    if (!saveTplDraft || savingTpl) return;
    const title = saveTplDraft.title.trim();
    const body = saveTplDraft.body.trim();
    if (!title || !body) {
      showToast('请填写模板名称和提示词内容');
      return;
    }
    setSavingTpl(true);
    try {
      const res = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, body, mediaType: saveTplDraft.mediaType }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.prompt) throw new Error(data?.error || `HTTP ${res.status}`);
      setTemplates((prev) => [data.prompt, ...prev]);
      setSaveTplDraft(null);
      showToast(`已存入「我的模板」：${title}`);
    } catch (e) {
      showToast(`保存模板失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSavingTpl(false);
    }
  };

  const deleteTemplate = async (id: string) => {
    if (!(await askConfirm('确定删除这个模板吗？'))) return;
    try {
      const res = await fetch(`/api/prompts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      showToast('已删除模板');
    } catch (e) {
      showToast(`删除失败：${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const pinToFavRefs = (url: string, label?: string) => {
    const res = addFavRef(url, label || '常用底图');
    setFavRefs(res.list);
    showToast(res.added ? '已存入「常用底图」，下次点一下直接复用' : '这张图已在常用底图里');
  };

  const useFavRef = (item: FavRefItem) => {
    const ok = injectReferenceThumb(item.url);
    window.dispatchEvent(new CustomEvent('prompt-uploads:change', { detail: { count: 1, slots: ['image_url'] } }));
    showToast(ok ? `已放入参考图：${item.label || '常用底图'}` : '已写入参考图');
  };

  return (
    <div className="generate-creations-tilegrid" data-generate-creations={type} style={listView ? { gridTemplateColumns: '1fr' } : undefined}>
      <style>{`
        .wp-card-quick-bar{
          position:absolute;left:8px;right:8px;bottom:8px;z-index:4;
          display:flex;flex-wrap:wrap;gap:4px;justify-content:center;
          padding:5px;border-radius:10px;
          background:rgba(15,18,24,.72);backdrop-filter:blur(10px);
          border:1px solid rgba(255,255,255,.14);
          box-shadow:0 8px 20px rgba(0,0,0,.28);
          opacity:0;transform:translateY(4px);pointer-events:none;
          transition:opacity .16s ease,transform .16s ease;
        }
        .generate-creation-card:hover .wp-card-quick-bar,
        .generate-creation-card:focus-within .wp-card-quick-bar{
          opacity:1;transform:translateY(0);pointer-events:auto;
        }
        .wp-card-quick-btn{
          border:1px solid rgba(255,255,255,.14);
          border-radius:7px;padding:4px 8px;font-size:11px;line-height:1.2;
          background:rgba(255,255,255,.1);color:#f3f4f6;
          cursor:pointer;white-space:nowrap;
          transition:background .14s ease,border-color .14s ease,color .14s ease;
        }
        .wp-card-quick-btn:hover{background:rgba(255,255,255,.22);border-color:rgba(255,255,255,.28);color:#fff}
        .wp-skel-bar{
          position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:1000;
          display:inline-flex;align-items:center;gap:8px;
          padding:8px 10px 8px 14px;border-radius:12px;
          background:var(--bg-elevated, var(--bg-card));
          border:1px solid var(--border);
          color:var(--text-primary);
          box-shadow:0 12px 32px rgba(0,0,0,.22);
          font-size:12.5px;
        }
        .wp-skel-divider{width:1px;height:16px;background:var(--border);margin:0 2px}
        .wp-skel-btn{
          display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 11px;
          border-radius:8px;border:1px solid var(--border);
          background:var(--bg-secondary);color:var(--text-primary);
          font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;
          transition:background .14s ease,border-color .14s ease,opacity .14s ease;
        }
        .wp-skel-btn:hover:not(:disabled){background:var(--bg-card-hover)}
        .wp-skel-btn:disabled{opacity:.42;cursor:not-allowed}
        .wp-skel-btn--ghost{background:transparent;border-color:transparent;color:var(--text-secondary)}
        .wp-skel-btn--ghost:hover:not(:disabled){background:var(--bg-card-hover);color:var(--text-primary)}
        .wp-skel-banner{
          grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;
          padding:9px 12px;border-radius:12px;
          background:var(--bg-card);border:1px solid var(--border);
          color:var(--text-primary);font-size:12.5px;
        }
        .wp-fav-strip{
          grid-column:1 / -1;border-radius:12px;padding:9px 12px;
          background:var(--bg-card);border:1px solid var(--border);
          display:flex;flex-direction:column;gap:8px;
        }
        .wp-fav-head{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--text-secondary)}
        .wp-fav-row{display:flex;align-items:center;gap:8px;overflow-x:auto;padding-bottom:2px;scrollbar-width:thin}
        .wp-fav-chip{
          position:relative;flex:0 0 auto;width:54px;height:54px;border-radius:9px;overflow:hidden;
          border:1px solid var(--border);background:var(--bg-secondary);cursor:pointer;padding:0;
          transition:transform .14s ease,border-color .14s ease;
        }
        .wp-fav-chip:hover{transform:translateY(-1px);border-color:var(--text-secondary)}
        .wp-fav-chip img{width:100%;height:100%;object-fit:cover;display:block}
        .wp-fav-chip__x{
          position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:50%;border:0;padding:0;
          background:rgba(0,0,0,.72);color:#fff;font-size:11px;line-height:1;cursor:pointer;
          display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .12s ease;
        }
        .wp-fav-chip:hover .wp-fav-chip__x{opacity:1}
        /* 第三块：卡片质感微交互 + 结构化失败卡片（全主题自适应骨架风） */
        .generate-creations-tilegrid .generate-creation-card{
          border:1px solid var(--border-subtle, var(--border));
          transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .22s ease,border-color .22s ease;
        }
        .generate-creations-tilegrid .generate-creation-tile:hover .generate-creation-card{
          transform:translateY(-2px);
          border-color:var(--border);
          box-shadow:0 10px 26px rgba(0,0,0,.16);
        }
        .generate-creations-tilegrid .generate-creation-card img{
          transition:transform .35s cubic-bezier(.2,.8,.2,1);
        }
        .generate-creations-tilegrid .generate-creation-tile:hover .generate-creation-card img{
          transform:scale(1.025);
        }
        .wp-fail-card{
          position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;
          padding:36px 12px 12px;
          background-color:var(--bg-card);
          background-image:radial-gradient(var(--border-subtle, rgba(128,128,128,.16)) 1px, transparent 1px);
          background-size:14px 14px;
          color:var(--text-primary);
        }
        .wp-fail-head{
          display:flex;align-items:center;justify-content:space-between;gap:6px;
          padding-bottom:8px;border-bottom:1px solid var(--border-subtle, var(--border));
          font-size:11.5px;
        }
        .wp-fail-badge{
          display:inline-flex;align-items:center;gap:5px;font-weight:600;color:var(--text-primary);
        }
        .wp-fail-dot{width:6px;height:6px;border-radius:50%;background:#ef4444;flex-shrink:0}
        .wp-fail-refund{
          font-size:10.5px;padding:2px 6px;border-radius:6px;
          background:var(--bg-secondary);border:1px solid var(--border);color:var(--text-secondary);
        }
        .wp-fail-reason{
          margin:auto 0;padding:8px 0;font-size:12px;line-height:1.55;color:var(--text-secondary);
          text-align:center;word-break:break-word;
          display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;
        }
        .wp-fail-foot{
          display:flex;flex-direction:column;gap:6px;padding-top:8px;
          border-top:1px solid var(--border-subtle, var(--border));
        }
        .wp-fail-meta{
          display:flex;justify-content:space-between;gap:6px;font-size:10.5px;color:var(--text-muted, var(--text-secondary));
          white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
        }
      `}</style>
      {tab === 'creations' && !expiringDismissed && expiringSoon.length > 0 ? (
        <div className="wp-skel-banner">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
            </svg>
            <span>
              有 <strong style={{ color: 'var(--text-primary)' }}>{expiringSoon.length}</strong> 个作品将在 48 小时内到期自动清理，建议及时下载备份
            </span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="wp-skel-btn"
              disabled={backingUpExpiring}
              onClick={() => void backupExpiringZip()}
            >
              {backingUpExpiring ? '打包中…' : '一键打包备份'}
            </button>
            <button
              type="button"
              className="wp-skel-btn wp-skel-btn--ghost"
              aria-label="关闭提醒"
              onClick={() => setExpiringDismissed(true)}
            >
              ×
            </button>
          </span>
        </div>
      ) : null}
      {tab === 'creations' && type !== 'audio' && favRefs.length > 0 ? (
        <div className="wp-fav-strip">
          <div className="wp-fav-head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>常用底图</strong>
              <span>({favRefs.length}) · 点一下直接放入参考图</span>
            </span>
            <button
              type="button"
              className="wp-skel-btn wp-skel-btn--ghost"
              style={{ height: 24, padding: '0 8px', fontSize: 11.5 }}
              onClick={() => setFavExpanded((v) => !v)}
            >
              {favExpanded ? '收起' : '展开'}
            </button>
          </div>
          {favExpanded ? (
            <div className="wp-fav-row">
              {favRefs.map((fav) => (
                <div key={fav.url} className="wp-fav-chip" title={`点击放入参考图：${fav.label}`} onClick={() => useFavRef(fav)}>
                  <img src={fav.url} alt={fav.label} loading="lazy" />
                  <button
                    type="button"
                    className="wp-fav-chip__x"
                    aria-label="从常用底图移除"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFavRefs(removeFavRef(fav.url));
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {searchOpen ? (
        <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索提示词、模型或任务 ID"
            aria-label="搜索作品"
            style={{
              width: 260,
              height: 34,
              padding: '0 10px',
              borderRadius: 8,
              border: '1px solid var(--border, #444)',
              background: 'var(--bg-card, #181818)',
              color: 'inherit',
              fontSize: 13,
            }}
          />
        </div>
      ) : null}

      {loading ? (
        <div style={{ gridColumn: '1 / -1', padding: 28, textAlign: 'center', color: 'var(--text-muted, #999)', fontSize: 13 }}>正在加载作品…</div>
      ) : null}

      {error && !loading ? (
        <div style={{ gridColumn: '1 / -1', padding: 28, textAlign: 'center', color: '#ff8787', fontSize: 13 }}>
          加载失败：{error}
          <button type="button" onClick={() => void load()} style={{ marginLeft: 10, textDecoration: 'underline', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>
            重试
          </button>
        </div>
      ) : null}

      {tab === 'templates'
        ? visibleTemplates.map((template) => (
            <div className="generate-creation-tile" key={template.id}>
              <div className="generate-creation-cell">
                <div className="generate-creation-card" style={{ aspectRatio: '3 / 4', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden', background: 'var(--bg-card, #181818)' }}>
                  <strong style={{ fontSize: 14, lineHeight: 1.4 }}>{template.title}</strong>
                  <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: 'var(--text-secondary, #bbb)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 8, WebkitBoxOrient: 'vertical' }}>
                    {template.body}
                  </p>
                  <div style={{ marginTop: 'auto', display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="wp-skel-btn"
                      onClick={() => useTemplate(template)}
                      style={{ flex: 1, justifyContent: 'center' }}
                    >
                      使用模板
                    </button>
                    <button
                      type="button"
                      className="wp-skel-btn wp-skel-btn--ghost"
                      title="删除这个模板"
                      aria-label="删除模板"
                      onClick={() => void deleteTemplate(template.id)}
                      style={{ padding: '0 8px' }}
                    >
                      ×
                    </button>
                  </div>
                </div>
              </div>
              <div className="generate-creation-tile-meta">
                <div className="generate-creation-tile-foot">
                  <span className="generate-creation-badge">{template.mediaType === 'image' ? '图像' : '视频'}</span>
                  <span className="generate-creation-badge">我的模板</span>
                </div>
              </div>
            </div>
          ))
        : null}

      {tab !== 'templates'
        ? visible.map((item) => {
            const isSelected = selected.includes(item.id);
            const media = item.thumbUrl || item.resultUrl || '';
            const isVideo = /\.(mp4|webm|mov)$/i.test(media) || String(item.type) === 'video';
            const isAudio = String(item.type) === 'audio';
            const expiry = expiryLabel(item);
            return (
              <div
                className="generate-creation-tile"
                key={item.id}
                onClick={(event) => {
                  const target = event.target as HTMLElement;
                  // 下载锚点 / 任务 ID 按钮 / 收藏等内部按钮走各自的逻辑，不当成“看图”。
                  if (target.closest('button') || target.closest('a')) return;
                  event.preventDefault();
                  if (selecting) {
                    toggleSelect(item.id);
                    return;
                  }
                  // 编辑工作台开态：点作品 = 选中它作为二次编辑对象，而不是弹预览。
                  if (document.querySelector('.generate-shell')?.getAttribute('data-workbench') === 'on') {
                    window.dispatchEvent(
                      new CustomEvent('wangpai:workbench-pick', {
                        detail: { id: item.id, label: item.prompt || item.model || item.id },
                      }),
                    );
                    return;
                  }
                  setPreview(item);
                }}
                style={isSelected ? { outline: '2px solid var(--accent-pink, #ff58ae)', outlineOffset: 2, borderRadius: 8 } : undefined}
              >
                <div className="generate-creation-cell">
                  <div className="generate-creation-media-row">
                    <div className="generate-creation-card" style={{ cursor: 'pointer', aspectRatio: isVideo ? '9 / 16' : '3 / 4', position: 'relative', overflow: 'hidden' }}>
                      {isAudio && media ? (
                        <audio controls src={media} style={{ position: 'absolute', inset: 'auto 8px 8px', width: 'calc(100% - 16px)' }} />
                      ) : isVideo && media && !brokenMedia[item.id] ? (
                        /* 网格里的视频也走马赛克：MosaicVideo 抽第一帧做逐级清晰，
                           内部三道兜底（抽帧报错 / 3 秒超时 / 解码失败）都退回视频首帧，
                           不会留下空白卡片。这里不传 #t=，让 MosaicVideo 自己 seek。 */
                        <MosaicVideo
                          src={item.thumbUrl ? media : media}
                          hoverPlay={false}
                          onError={() => markBroken(item.id)}
                          style={{ position: 'absolute', inset: 0 }}
                        />
                      ) : brokenMedia[item.id] ? (
                        <button
                          type="button"
                          onClick={() => {
                            setBrokenMedia((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
                            window.setTimeout(() => setPreview(item), 120);
                          }}
                          style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, border: 'none', background: 'var(--overlay-6)', color: 'var(--text-muted, #999)', fontSize: 12, cursor: 'pointer' }}
                        >
                          <span style={{ fontSize: 18, opacity: .7 }}>▶</span>
                          <span>视频已生成</span>
                          <span style={{ opacity: .7 }}>点击预览 / 播放</span>
                        </button>
                      ) : media ? (
                        <div style={{ position: 'absolute', inset: 0 }}>
                          {/* 这里原来一律用 MosaicImage，但它的内部是 <img>，喂 .mp4 解码不出来。
                              改成 MediaThumb 按类型分流：
                                图片 → MosaicImage（保留马赛克渐显）
                                视频 → <video> + #t=0.1（首帧当封面） */}
                          <MediaThumb src={media} kind={isVideo ? 'video' : 'image'} hoverPlay={false} />
                        </div>
                      ) : item.status === 'failed' ? (
                        <div className="wp-fail-card" onClick={(e) => e.stopPropagation()}>
                          <div className="wp-fail-head">
                            <span className="wp-fail-badge">
                              <span className="wp-fail-dot" aria-hidden="true" />
                              生成失败
                            </span>
                            <span className="wp-fail-refund">已退积分</span>
                          </div>
                          <div className="wp-fail-reason" title={errorText(item.error)}>
                            {errorText(item.error)}
                          </div>
                          <div className="wp-fail-foot">
                            <div className="wp-fail-meta">
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{modelLabel(item.model) || '未知模型'}</span>
                              <span>{item.ratio || '1:1'}</span>
                            </div>
                            {!selecting ? (
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="wp-skel-btn"
                                  style={{ flex: 1, justifyContent: 'center', height: 28, fontSize: 11.5 }}
                                  onClick={() => reuseIntoWorkspace({
                                    imageUrl: item.referenceUrls?.[0] ?? null,
                                    prompt: item.prompt || '',
                                    model: item.model || '',
                                    ratio: item.ratio || '',
                                    quality: item.quality || '',
                                  }, 'original')}
                                >
                                  填入重试
                                </button>
                                <button
                                  type="button"
                                  className="wp-skel-btn wp-skel-btn--ghost"
                                  title="反馈这个失败任务给管理员排查"
                                  style={{ height: 28, padding: '0 8px', fontSize: 11.5 }}
                                  onClick={() => setFeedbackDraft({ item, rating: 'down' })}
                                >
                                  反馈
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12, textAlign: 'center', fontSize: 12, color: 'var(--text-muted, #999)', background: 'var(--overlay-6)' }}>
                          {item.status === 'processing' ? '生成中…' : '暂无结果文件'}
                        </div>
                      )}
                      {isVideo ? (
                        <span style={{ position: 'absolute', left: 8, bottom: 8, height: 20, padding: '0 8px', borderRadius: 6, background: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 11, lineHeight: '20px', pointerEvents: 'none' }}>
                          ▶ 视频
                        </span>
                      ) : null}
                      {item.status === 'failed' ? (
                        <div className="generate-creation-taskid">
                          <button
                            type="button"
                            title="点击复制任务ID(反馈问题时提供给客服)"
                            onClick={(e) => {
                              e.stopPropagation();
                              void navigator.clipboard?.writeText(item.id).then(() => showToast('已复制任务 ID')).catch(() => {});
                            }}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%', cursor: 'pointer', padding: '3px 6px', borderRadius: 6, fontSize: 10, lineHeight: 1.3, border: 'none', background: 'rgba(0, 0, 0, 0.45)', color: '#fff', backdropFilter: 'blur(6px)' }}
                          >
                            <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', whiteSpace: 'nowrap' }}>{item.id}</span>
                          </button>
                        </div>
                      ) : null}
                      {media ? (
                        !isVideo && !isAudio ? (
                          <DownloadWithFormatButton
                            url={media}
                            baseName={(item.prompt || item.id).slice(0, 28)}
                            className="generate-creation-download"
                            iconOnly
                            align="right"
                            onDone={(fmt) => showToast(`已按 ${fmt === 'original' ? '原图' : fmt.toUpperCase()} 格式下载`)}
                          />
                        ) : (
                          <a className="generate-creation-download" href={media} download onClick={(event) => event.stopPropagation()} aria-label="下载" title="下载">
                            <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M12 15V3" />
                              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                              <path d="m7 10 5 5 5-5" />
                            </svg>
                          </a>
                        )
                      ) : null}
                      {media && !selecting && !isAudio ? (
                        <div className="wp-card-quick-bar" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="wp-card-quick-btn"
                            title="填入原提示词和参考图"
                            onClick={() => reuseIntoWorkspace({
                              imageUrl: item.referenceUrls?.[0] || media,
                              prompt: item.prompt || '',
                              model: item.model || '',
                              ratio: item.ratio || '',
                              quality: item.quality || '',
                            }, 'original')}
                          >
                            复用
                          </button>
                          <button
                            type="button"
                            className="wp-card-quick-btn"
                            title="直接把这张成品设为参考图"
                            onClick={() => reuseIntoWorkspace({
                              imageUrl: media,
                              prompt: item.prompt || '',
                              model: item.model || '',
                              ratio: item.ratio || '',
                              quality: item.quality || '',
                            }, 'result')}
                          >
                            当参考
                          </button>
                          {!isVideo ? (
                            <button
                              type="button"
                              className="wp-card-quick-btn"
                              title="带这张图一键去图生视频"
                              onClick={() => handoffMedia('video', media, item.prompt || '')}
                            >
                              图生视频
                            </button>
                          ) : null}
                          {(!isVideo || item.prompt) ? (
                            <div style={{ position: 'relative' }}>
                              <button
                                type="button"
                                className="wp-card-quick-btn"
                                title="更多操作"
                                aria-expanded={openMoreCardId === item.id}
                                onClick={() => setOpenMoreCardId((cur) => (cur === item.id ? null : item.id))}
                                style={{ padding: '3px 7px' }}
                              >
                                ⋯
                              </button>
                              {openMoreCardId === item.id ? (
                                <div
                                  style={{
                                    position: 'absolute',
                                    right: 0,
                                    bottom: 'calc(100% + 6px)',
                                    zIndex: 40,
                                    minWidth: 108,
                                    padding: 4,
                                    borderRadius: 10,
                                    background: 'rgba(18, 19, 23, .92)',
                                    backdropFilter: 'blur(12px)',
                                    border: '1px solid rgba(255, 255, 255, .14)',
                                    boxShadow: '0 10px 28px rgba(0, 0, 0, .45)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 2,
                                  }}
                                >
                                  {!isVideo ? (
                                    <>
                                      <button
                                        type="button"
                                        className="wp-card-quick-btn"
                                        style={{ width: '100%', textAlign: 'left', padding: '5px 8px', background: 'transparent', border: 0 }}
                                        onClick={() => { setOpenMoreCardId(null); handoffMedia('ecommerce', media, item.prompt || ''); }}
                                      >
                                        去电商修图
                                      </button>
                                      <button
                                        type="button"
                                        className="wp-card-quick-btn"
                                        style={{ width: '100%', textAlign: 'left', padding: '5px 8px', background: 'transparent', border: 0 }}
                                        onClick={() => { setOpenMoreCardId(null); pinToFavRefs(media, (item.prompt || '').slice(0, 16) || '常用底图'); }}
                                      >
                                        收藏底图
                                      </button>
                                    </>
                                  ) : null}
                                  {item.prompt ? (
                                    <button
                                      type="button"
                                      className="wp-card-quick-btn"
                                      style={{ width: '100%', textAlign: 'left', padding: '5px 8px', background: 'transparent', border: 0 }}
                                      onClick={() => { setOpenMoreCardId(null); openSaveTemplate(item.prompt || '', isVideo ? 'video' : 'image'); }}
                                    >
                                      存为模板
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                      {selecting ? (
                        <span style={{ position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: '50%', border: '1px solid #fff', background: isSelected ? 'var(--accent-pink, #ff58ae)' : 'rgba(0,0,0,.35)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>
                          {isSelected ? '✓' : ''}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="generate-creation-tile-meta">
                  <p className="generate-creation-prompt" title={item.prompt || ''}>{item.prompt || '（无提示词）'}</p>
                  <div className="generate-creation-tile-foot">
                    {item.model ? <span className="generate-creation-badge">{modelLabel(item.model)}</span> : null}
                    {item.ratio ? <span className="generate-creation-badge">{item.ratio}</span> : null}
                    {item.quality ? <span className="generate-creation-badge">{item.quality}</span> : null}
                    <span className="generate-creation-time">{formatTime(item.createdAt)}</span>
                    {expiry ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 500, color: 'var(--text-secondary, #6b7280)', whiteSpace: 'nowrap' }}>{expiry}</span>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
        : null}

      {!loading && !error && (tab === 'templates' ? visibleTemplates.length === 0 : visible.length === 0) ? (
        <div style={{ gridColumn: '1 / -1', padding: 36, textAlign: 'center', color: 'var(--text-muted, #999)', fontSize: 13 }}>{emptyText}</div>
      ) : null}

      {selecting && typeof document !== 'undefined'
        ? createPortal(
        <div className="wp-batch-island">
          <span className="wp-batch-count">
            已选 <strong>{selected.length}</strong> 项
          </span>
          <span className="wp-batch-divider" aria-hidden="true" />
          {type === 'image' ? (
            <FormatSelectPill format={downloadFmt} onChange={setDownloadFmt} dropUp />
          ) : null}
          <button
            type="button"
            className="wp-batch-btn wp-batch-btn--primary"
            disabled={!selected.length || downloadingZip}
            onClick={() => void downloadSelectedZip()}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" />
            </svg>
            {downloadingZip ? '打包中…' : '打包下载'}
          </button>
          <button
            type="button"
            className="wp-batch-btn wp-batch-btn--danger"
            disabled={!selected.length || deleting}
            onClick={() => void removeSelected()}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
            </svg>
            {deleting ? '删除中…' : '删除'}
          </button>
          <button type="button" className="wp-batch-btn wp-batch-btn--ghost" onClick={leaveSelection}>
            取消
          </button>
        </div>,
        document.body,
      )
        : null}

      {preview && typeof document !== 'undefined'
        ? createPortal(
            <PreviewLayer
              item={preview}
              onClose={() => setPreview(null)}
              onDeleted={(id) => {
                setItems((current) => current.filter((g) => g.id !== id));
                setTotal((current) => Math.max(0, current - 1));
              }}
              onSaveTemplate={(promptText, mediaKind) => openSaveTemplate(promptText, mediaKind)}
              onFeedback={(targetItem, rating) => setFeedbackDraft({ item: targetItem, rating })}
            />,
            document.body,
          )
        : null}

      {feedbackDraft && typeof document !== 'undefined'
        ? createPortal(
            <FeedbackModal
              tile={{
                id: feedbackDraft.item.id,
                url: feedbackDraft.item.resultUrl || feedbackDraft.item.thumbUrl || '',
                prompt: feedbackDraft.item.prompt || '',
                model: feedbackDraft.item.model || '',
                status: feedbackDraft.item.status === 'failed' ? 'failed' : 'done',
                error: feedbackDraft.item.error || undefined,
                kind: String(feedbackDraft.item.type) === 'video' ? 'video' : 'image',
              }}
              initialRating={feedbackDraft.rating}
              onClose={() => setFeedbackDraft(null)}
              onSubmitted={() => {
                setFeedbackDraft(null);
                showToast('感谢反馈，已附带完整参数记录到后台');
              }}
            />,
            document.body,
          )
        : null}

      {saveTplDraft && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="存为我的模板"
              onMouseDown={(e) => { if (e.target === e.currentTarget) setSaveTplDraft(null); }}
              style={{
                position: 'fixed', inset: 0, zIndex: 1300, display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: 20, background: 'rgba(8, 8, 10, 0.6)', backdropFilter: 'blur(3px)',
              }}
            >
              <div
                style={{
                  width: 'min(460px, 92vw)', borderRadius: 14, padding: 18,
                  background: 'var(--bg-elevated, var(--bg-card))', border: '1px solid var(--border)',
                  color: 'var(--text-primary)', boxShadow: '0 20px 56px rgba(0,0,0,.35)',
                  display: 'flex', flexDirection: 'column', gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: 15 }}>存为我的模板</strong>
                  <button type="button" className="wp-skel-btn wp-skel-btn--ghost" style={{ height: 28, padding: '0 8px' }} onClick={() => setSaveTplDraft(null)}>×</button>
                </div>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  <span>模板名称</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={saveTplDraft.title}
                    onChange={(e) => setSaveTplDraft({ ...saveTplDraft, title: e.target.value })}
                    placeholder="例如：沃尔玛白底主图提示词"
                    style={{
                      height: 36, padding: '0 10px', borderRadius: 8,
                      border: '1px solid var(--border)', background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)', fontSize: 13, outline: 'none',
                    }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  <span>提示词内容</span>
                  <textarea
                    rows={5}
                    maxLength={2000}
                    value={saveTplDraft.body}
                    onChange={(e) => setSaveTplDraft({ ...saveTplDraft, body: e.target.value })}
                    style={{
                      padding: '8px 10px', borderRadius: 8, resize: 'vertical',
                      border: '1px solid var(--border)', background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)', fontSize: 13, lineHeight: 1.55, outline: 'none',
                    }}
                  />
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                  <button type="button" className="wp-skel-btn wp-skel-btn--ghost" onClick={() => setSaveTplDraft(null)}>取消</button>
                  <button type="button" className="wp-skel-btn" disabled={savingTpl} onClick={() => void submitSaveTemplate()}>
                    {savingTpl ? '保存中…' : '保存模板'}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** 点击作品后的站内预览：图片/视频/音频都在当前页放大查看，不再新开一个裸文件标签页。 */
/**
 * 把一个已有素材「灌回」工作台。
 *
 * 两个入口复用同一个函数：
 *   source='original' → 用当初上传的参考图 + 原提示词（二次优化）
 *   source='result'   → 用这张生成结果当新的参考图（新图复用）
 *
 * 关键：图已经在服务器上了（/uploads 或 /media-cache），**不再重复上传**，
 * 直接把缩略图塞进槽位并写进 window.__referenceInputs，让现有提交链路带上它。
 * 全程不跳页 —— 生成页就地回填左侧面板；别的页面由调用方弹出底部工作台。
 */
function injectReferenceThumb(url: string): boolean {
  /* 按素材类型选槽位：视频结果不能塞进图片槽位（image_url 收不了 mp4），
     音频同理。图片槽位自带 data-ref-slot-kind，视频/音频槽位没有，用同类 input 的序号推。 */
  const kindOf = /\.(mp4|webm|mov)(\?|$)/i.test(url) ? 'video' : /\.(mp3|wav|ogg)(\?|$)/i.test(url) ? 'audio' : 'image';

  let tile: HTMLElement | null = null;
  let host: HTMLElement | null = null;
  let slotKey = 'image_url';

  if (kindOf === 'image') {
    const tiles = Array.from(document.querySelectorAll<HTMLElement>('[data-ref-slot-kind^="image_url"]'));
    tile = tiles.find((t) => !t.querySelector('[data-ref-thumb]')) ?? tiles[0] ?? null;
    if (!tile) return false;
    host = tile.querySelector('label');
    slotKey = tile.getAttribute('data-ref-slot-kind') || 'image_url';
  } else {
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>(`input[type="file"][accept*="${kindOf}"]`));
    if (!inputs.length) return false;
    const free = inputs.find((i) => !i.closest('label')?.querySelector('[data-ref-thumb]'));
    const input = free ?? inputs[0];
    host = input.closest('label');
    const idx = inputs.indexOf(input);
    slotKey = idx === 0 ? `${kindOf}_url` : `${kindOf}_url_${idx + 1}`;
  }
  if (!host) return false;

  host.querySelectorAll('[data-ref-thumb]').forEach((n) => n.remove());
  const icon = host.querySelector('svg');
  if (icon) (icon as SVGElement).style.display = 'none';
  host.style.position = 'relative';

  const wrap = document.createElement('div');
  wrap.dataset.refThumb = url;
  wrap.style.cssText = 'position:absolute;inset:0;border-radius:8px;overflow:hidden;background:#f3f4f6';
  if (kindOf === 'image') {
    const img = document.createElement('img');
    img.src = url;
    img.alt = '参考图';
    img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
    wrap.appendChild(img);
  } else {
    const name = document.createElement('span');
    name.textContent = decodeURIComponent(url.split('/').pop() || url).slice(0, 24);
    name.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:4px;font-size:9px;line-height:1.2;text-align:center;color:#555;word-break:break-all';
    wrap.appendChild(name);
  }

  const x = document.createElement('button');
  x.type = 'button';
  x.textContent = '×';
  x.setAttribute('aria-label', '移除参考素材');
  x.style.cssText = 'position:absolute!important;top:3px!important;right:3px!important;width:16px!important;height:16px!important;min-height:0!important;border:none!important;border-radius:50%!important;background:rgba(17,17,17,.55)!important;color:#fff!important;font-size:11px!important;line-height:16px!important;padding:0!important;cursor:pointer!important;display:flex!important;align-items:center!important;justify-content:center!important';
  x.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    wrap.remove();
    if (icon) (icon as SVGElement).style.display = '';
    if (slotKey && window.__referenceInputs) delete window.__referenceInputs[slotKey];
    window.__referenceUrls = (window.__referenceUrls || []).filter((u) => u !== url);
  });
  wrap.appendChild(x);
  host.appendChild(wrap);

  window.__referenceInputs = window.__referenceInputs || {};
  window.__referenceInputs[slotKey] = url;
  window.__referenceUrls = window.__referenceUrls || [];
  if (!window.__referenceUrls.includes(url)) window.__referenceUrls.push(url);
  return true;
}

function fillPrompt(prompt?: string): boolean {
  if (!prompt) return false;
  const el = document.querySelector<HTMLElement>('.generate-prompt-textarea');
  if (!el) return false;
  el.textContent = prompt;
  el.classList.remove('rich-empty');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

function reuseIntoWorkspace(
  opts: { imageUrl?: string | null; prompt?: string; model?: string; ratio?: string; quality?: string },
  source: 'original' | 'result',
): void {
  const hasWorkspace = Boolean(document.querySelector('.generate-prompt-textarea'));
  if (!hasWorkspace) {
    /* 当前页面没有工作台（首页 / 我的项目 / 我的资产 …）。
       用户要求：不要跳去生成页，也不要跑去电商那边 —— 由调用方弹底部工作台。
       这里把素材暂存到 sessionStorage，底部工作台读它来初始化。 */
    try {
      window.sessionStorage.setItem('wangpai.reuse.draft', JSON.stringify({
        imageUrl: opts.imageUrl || '',
        prompt: opts.prompt || '',
        model: opts.model || '',
        ratio: opts.ratio || '',
        quality: opts.quality || '',
        source,
      }));
    } catch { /* 隐私模式忽略 */ }
    window.dispatchEvent(new CustomEvent('wangpai:reuse-draft'));
    return;
  }

  fillPrompt(opts.prompt);
  if (opts.imageUrl) injectReferenceThumb(opts.imageUrl);
  showToast(source === 'original' ? '已填回工作台：原参考图 + 提示词' : '已把这张图设为参考图');
  const target = document.querySelector('.generate-prompt-textarea');
  target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function PreviewLayer({
  item,
  onClose,
  onDeleted,
  onSaveTemplate,
  onFeedback,
}: {
  item: Gen;
  onClose: () => void;
  onDeleted?: (id: string) => void;
  onSaveTemplate?: (promptText: string, mediaKind?: string) => void;
  onFeedback?: (item: Gen, rating: 'up' | 'down') => void;
}) {
  const modelLabel = useModelLabel();
  const media = item.resultUrl || item.thumbUrl || '';
  const isVideo = String(item.type) === 'video' || /\.(mp4|webm|mov)$/i.test(media);
  const isAudio = String(item.type) === 'audio';
  const [removing, setRemoving] = React.useState(false);

  // 预览里直接删：和批量删除走同一个接口（软删 → 我的资产 / 废纸篓可恢复）
  const removeOne = async () => {
    if (removing) return;
    if (!(await askConfirm('把这个作品移入废纸篓？可在「我的资产 → 废纸篓」恢复。'))) return;
    setRemoving(true);
    try {
      const res = await fetch('/api/user/history', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ generationIds: [item.id] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      showToast('已移入废纸篓');
      onClose();
      onDeleted?.(item.id);
    } catch (e) {
      showToast(`删除失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRemoving(false);
    }
  };

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const copyPrompt = async () => {
    if (!item.prompt) return;
    try {
      await navigator.clipboard.writeText(item.prompt);
      showToast('已复制提示词');
    } catch {
      showToast('复制失败');
    }
  };

  const [zoom, setZoom] = React.useState(100);

  /* 图片作品统一使用零遮挡新版大图弹窗（同步放大镜 + 原图对比 + 双图圈换局部修改 + 一键白底主图） */
  if (media && !isVideo && !isAudio) {
    return (
      <UniversalImageLightbox
        tile={{
          id: item.id,
          url: media,
          kind: 'image',
          status: item.status === 'failed' ? 'failed' : 'done',
          prompt: item.prompt || '',
          model: item.model || '',
          createdAt: item.createdAt,
        }}
        onClose={onClose}
        onReuse={(t, withImage) => {
          reuseIntoWorkspace(
            {
              prompt: t.prompt || '',
              imageUrl: withImage ? t.url : undefined,
              model: t.model || '',
            },
            withImage ? 'result' : 'original',
          );
          onClose();
        }}
        onNewImage={() => {
          window.dispatchEvent(new CustomEvent('wangpai:generation-created'));
        }}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="作品预览"
      data-generate-preview="1"
      className="explore-detail-backdrop"
      style={{ opacity: 1, zIndex: 1200 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="explore-detail-shell" style={{ opacity: 1, transform: 'none', position: 'relative' }}>
        <button type="button" className="explore-detail-close" aria-label="关闭预览" title="关闭 (Esc)" onClick={onClose}>
          <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
        <section className="explore-detail-stage">
          <div className="explore-detail-media-frame">
            {media ? (
              isVideo ? (
                <video
                  className="explore-detail-media"
                  src={media}
                  controls
                  autoPlay
                  loop
                  playsInline
                  style={{ transform: `scale(${zoom / 100})` }}
                />
              ) : isAudio ? (
                <audio src={media} controls autoPlay style={{ width: 'min(480px, 88%)' }} />
              ) : (
                <img
                  className="explore-detail-media"
                  src={media}
                  alt={item.prompt || ''}
                  style={{ transform: `scale(${zoom / 100})` }}
                />
              )
            ) : (
              <div style={{ padding: 40, fontSize: 13, color: 'var(--text-secondary)' }}>
                {item.status === 'failed' ? errorText(item.error) : item.status === 'processing' ? '生成中…' : '暂无结果文件'}
              </div>
            )}
          </div>
          {media && !isAudio ? (
            <div className="explore-detail-bottom-bar" style={{ justifyContent: 'flex-end' }}>
              <div className="explore-detail-zoom" aria-label="缩放级别">
                <span>{zoom}%</span>
                <input
                  className="explore-detail-zoom-range"
                  aria-label="缩放预览"
                  min={50}
                  max={160}
                  type="range"
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                />
              </div>
            </div>
          ) : null}
        </section>

        {/* 右侧严格沿用站点原生 .explore-detail-panel 骨架样式 */}
        <aside className="explore-detail-panel">
          <div className="explore-detail-author">
            <div className="explore-detail-avatar">
              <img alt="" loading="lazy" src="/logo.png" />
            </div>
            <div className="explore-detail-author-copy">
              <strong>{modelLabel(item.model) || '作品详情'}</strong>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span>{formatTime(item.createdAt)}</span>
                <button
                  type="button"
                  title="点击复制任务 ID"
                  onClick={() => {
                    void navigator.clipboard?.writeText(item.id).then(() => showToast('已复制任务 ID')).catch(() => {});
                  }}
                  style={{ border: 0, padding: 0, background: 'transparent', color: 'inherit', fontSize: 11, opacity: 0.65, cursor: 'pointer', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
                >
                  #{item.id.slice(0, 8)}
                </button>
              </span>
            </div>
          </div>

          <div className="explore-detail-panel-scroll">
            {/* 细线图标轻操作行（无系统 emoji、无多余问卷文案） */}
            <div className="explore-detail-engagement" style={{ flexWrap: 'wrap', gap: 12 }}>
              {media ? (
                !isVideo && !isAudio ? (
                  <DownloadWithFormatButton
                    url={media}
                    baseName={(item.prompt || item.id).slice(0, 28)}
                    className="explore-detail-plain-action"
                    onDone={(fmt) => showToast(`已按 ${fmt === 'original' ? '原图' : fmt.toUpperCase()} 格式下载`)}
                  />
                ) : (
                  <a className="explore-detail-plain-action" href={media} download style={{ textDecoration: 'none' }}>
                    <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" />
                    </svg>
                    下载
                  </a>
                )
              ) : null}
              {item.prompt && onSaveTemplate ? (
                <button
                  type="button"
                  className="explore-detail-plain-action"
                  onClick={() => onSaveTemplate(item.prompt || '', isVideo ? 'video' : 'image')}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                  </svg>
                  存模板
                </button>
              ) : null}
              {onFeedback ? (
                <>
                  <button
                    type="button"
                    className="explore-detail-plain-action"
                    title="效果不错，给个好评"
                    onClick={() => onFeedback(item, 'up')}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M7 10v12" /><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="explore-detail-plain-action"
                    title="反馈问题（支持截图溯源）"
                    onClick={() => onFeedback(item, 'down')}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M17 14V2" /><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
                    </svg>
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="explore-detail-plain-action"
                title="移入废纸篓"
                disabled={removing}
                onClick={() => void removeOne()}
                style={{ marginLeft: 'auto', opacity: removing ? 0.5 : 0.72 }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                </svg>
              </button>
            </div>

            <section className="explore-detail-section">
              <h3>设置</h3>
              <div className="explore-detail-settings">
                <span>{isVideo ? '视频' : isAudio ? '音频' : '图像'}</span>
                {item.ratio ? <span>{item.ratio}</span> : null}
                {item.quality ? <span>{item.quality}</span> : null}
              </div>
            </section>

            {item.prompt ? (
              <section className="explore-detail-section">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3>提示词</h3>
                  <button
                    type="button"
                    className="explore-detail-plain-action"
                    style={{ fontSize: 11.5 }}
                    onClick={() => void copyPrompt()}
                  >
                    复制
                  </button>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 12.5,
                    lineHeight: 1.65,
                    color: 'var(--text-secondary)',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {item.prompt}
                </p>
              </section>
            ) : null}
          </div>

          <div className="explore-detail-actions">
            {media ? (
              <button
                type="button"
                className="explore-detail-primary-action"
                onClick={() => {
                  void reuseIntoWorkspace({ imageUrl: media, prompt: item.prompt, model: item.model, ratio: item.ratio ?? undefined, quality: item.quality ?? undefined }, 'result');
                  onClose();
                }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width={18} height={18} x="3" y="3" rx="2" /><path d="M9 3v18" />
                </svg>
                用作参考
              </button>
            ) : null}
            {media && !isVideo && !isAudio ? (
              <>
                <button
                  type="button"
                  className="explore-detail-secondary-action"
                  onClick={() => {
                    void reuseIntoWorkspace({ imageUrl: item.referenceUrls?.[0] ?? null, prompt: item.prompt, model: item.model, ratio: item.ratio ?? undefined, quality: item.quality ?? undefined }, 'original');
                    onClose();
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" />
                  </svg>
                  复用原图
                </button>
                <button
                  type="button"
                  className="explore-detail-secondary-action"
                  onClick={() => {
                    onClose();
                    handoffMedia('video', media, item.prompt || '');
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m22 8-6 4 6 4V8Z" /><rect width={14} height={12} x="2" y="6" rx="2" ry="2" />
                  </svg>
                  图生视频
                </button>
                <button
                  type="button"
                  className="explore-detail-secondary-action"
                  onClick={() => {
                    onClose();
                    handoffMedia('ecommerce', media, item.prompt || '');
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                  去电商修图
                </button>
              </>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
