'use client';
import { useModelLabel } from '@/lib/model-labels';

import * as React from 'react';
import raw from '@/data/assets-items.json';
import { MosaicImage } from '@/components/ui/MosaicImage';
import { MediaThumb } from '@/components/pages/MediaThumb';

/**
 * 我的素材 grid (`/assets`) with filter, search and pagination.
 *
 * The card markup is the one captured from the live page; the data comes from
 * the five paginated captures of the same page
 * (`recon/extract_assets.py` → `data/assets-items.json`, 99 items = the whole
 * account library), so filtering and paging are real rather than cosmetic.
 *
 * Captured behaviours reproduced here:
 *   - filter chips 全部 / 视频 / 图片 / 音频 / 文本 (`is-active` + `aria-pressed`);
 *     the captured account only owns image assets, so the other three tabs land
 *     on the page's own empty panel
 *     (「没有符合条件的素材」「试试其他筛选条件，或清除搜索内容。」);
 *   - 24 items per page with 「显示第 X–Y 项，共 N 项」and 上一页 / N / M / 下一页;
 *   - the toolbar search field narrows by title or model.
 * State is mirrored in the URL (`?kind=&page=&q=`) so a filtered view is linkable.
 */
type Item = {
  id: string;
  kind: string;
  media: string;
  video: string | null;
  title: string;
  model: string;
  date: string;
  dateLabel: string;
  expiry: string;
  favourite: boolean;
  /** 下面几项快照里没有，由服务端补充后传给详情弹层 */
  prompt?: string;
  taskId?: string;
  format?: string;
  createdAt?: string;
};

const SNAPSHOT_ITEMS = (raw as { items: Item[] }).items;   // 线上抓取的 99 项（离线回退用）
const PER_PAGE = (raw as { perPage: number }).perPage ?? 24;

const FILTERS: Array<{ label: string; kind: string }> = [
  { label: '全部', kind: 'all' },
  { label: '视频', kind: 'Video' },
  { label: '图片', kind: 'Image' },
  { label: '音频', kind: 'Audio' },
  { label: '文本', kind: 'Text' },
];

const EMPTY_ICON_KIND: Record<string, string> = {
  Video: 'lucide-film',
  Image: 'lucide-image',
  Audio: 'lucide-audio-lines',
  Text: 'lucide-file-text',
};

function pageItems(items: Item[], page: number): Item[] {
  return items.slice((page - 1) * PER_PAGE, page * PER_PAGE);
}

export function AssetsGrid({
  items: itemsProp = null,
  total: totalProp = null,
}: {
  items?: Item[] | null;
  total?: number | null;
} = {}) {
  // 真实数据优先；后端不可达时回退到线上快照，页面不会空
  const ITEMS = itemsProp ?? SNAPSHOT_ITEMS;
  const TOTAL = totalProp ?? (itemsProp ? itemsProp.length : (raw as { total: number }).total ?? ITEMS.length);
  const [kind, setKind] = React.useState('all');
  const [page, setPage] = React.useState(1);
  const [query, setQuery] = React.useState('');

  // wire the captured toolbar (filter chips + search) to this state
  React.useEffect(() => {
    const toolbar = document.querySelector<HTMLElement>('.assets-work-toolbar');
    if (!toolbar || toolbar.dataset.wired === '1') return;
    toolbar.dataset.wired = '1';

    const chips = Array.from(toolbar.querySelectorAll<HTMLButtonElement>('.assets-work-filter-btn'));
    const search = toolbar.querySelector<HTMLInputElement>('input[type="search"], input');
    const chooser = toolbar.querySelector<HTMLButtonElement>('button:last-of-type');

    const onChip = (index: number) => () => {
      const label = chips[index]?.textContent?.trim() ?? '全部';
      const next = FILTERS.find((f) => f.label === label)?.kind ?? 'all';
      setKind(next);
      setPage(1);
    };
    const handlers = chips.map((chip, index) => {
      const handler = onChip(index);
      chip.addEventListener('click', handler);
      return { chip, handler };
    });

    const onSearch = () => {
      setQuery((search?.value ?? '').trim().toLowerCase());
      setPage(1);
    };
    search?.addEventListener('input', onSearch);

    // 「选择」toggles the multi-select affordance on the cards
    const onSelect = () => {
      const on = chooser?.getAttribute('aria-pressed') !== 'true';
      chooser?.setAttribute('aria-pressed', String(on));
      document.querySelector('.assets-card-grid')?.classList.toggle('is-selecting', on);
    };
    chooser?.addEventListener('click', onSelect);

    const params = new URL(window.location.href).searchParams;
    const initialKind = params.get('kind');
    const initialChip = chips.findIndex(
      (c) => FILTERS.find((f) => f.label === c.textContent?.trim())?.kind === initialKind,
    );
    if (initialChip >= 0) handlers[initialChip].chip.click();
    const initialPage = Number(params.get('page') ?? '1');
    if (Number.isFinite(initialPage) && initialPage > 1) setPage(initialPage);
    if (search && params.get('q')) {
      search.value = params.get('q') as string;
      onSearch();
    }

    return () => {
      handlers.forEach(({ chip, handler }) => chip.removeEventListener('click', handler));
      search?.removeEventListener('input', onSearch);
      chooser?.removeEventListener('click', onSelect);
      toolbar.removeAttribute('data-wired');
    };
  }, []);

  const filtered = React.useMemo(
    () =>
      ITEMS.filter((item) => {
        const matchesKind = kind === 'all' || item.kind === kind;
        if (!matchesKind) return false;
        if (!query) return true;
        return (
          item.title.toLowerCase().includes(query) ||
          item.model.toLowerCase().includes(query) ||
          item.id.toLowerCase().includes(query)
        );
      }),
    [kind, query],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const current = Math.min(page, totalPages);
  const visible = pageItems(filtered, current);
  const from = filtered.length === 0 ? 0 : (current - 1) * PER_PAGE + 1;
  const to = (current - 1) * PER_PAGE + visible.length;
  const totalForDisplay = filtered.length === ITEMS.length ? TOTAL : filtered.length;

  // keep the chips and the URL in sync with the state
  React.useEffect(() => {
    const chips = document.querySelectorAll<HTMLButtonElement>('.assets-work-filter-btn');
    chips.forEach((chip) => {
      const label = chip.textContent?.trim() ?? '';
      const active = (FILTERS.find((f) => f.label === label)?.kind ?? 'all') === kind;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
    const url = new URL(window.location.href);
    if (kind === 'all') url.searchParams.delete('kind');
    else url.searchParams.set('kind', kind);
    if (current > 1) url.searchParams.set('page', String(current));
    else url.searchParams.delete('page');
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    window.history.replaceState(null, '', url.toString());
  }, [kind, current, query]);

  return (
    <>
      {visible.length === 0 ? (
        <div className="assets-empty">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width={40}
            height={40}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`lucide ${EMPTY_ICON_KIND[kind] ?? 'lucide-image'} assets-empty-icon`}
            aria-hidden="true"
          >
            <rect width={18} height={18} x="3" y="3" rx="2"></rect>
            <circle cx="9" cy="9" r="2"></circle>
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path>
          </svg>
          <div className="assets-empty-title">没有符合条件的素材</div>
          <div className="assets-empty-desc">试试其他筛选条件，或清除搜索内容。</div>
        </div>
      ) : (
        <div className="assets-card-grid AssetsGallery_grid__4IXRQ">
          {visible.map((item) => (
            <AssetCard key={item.id} item={item} />
          ))}
        </div>
      )}

      {totalPages > 1 ? (<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginTop: '20px', padding: '4px 2px 8px' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          显示第 {from}–{to} 项，共 {totalForDisplay} 项
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            disabled={current <= 1}
            onClick={() => setPage(current - 1)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', height: '32px', padding: '0px 12px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '13px', fontWeight: 500, fontFamily: 'inherit', cursor: current <= 1 ? 'default' : 'pointer', opacity: current <= 1 ? 0.4 : 1, transition: 'background 0.15s' }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-left" aria-hidden="true">
              <path d="m15 18-6-6 6-6"></path>
            </svg>
            上一页
          </button>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
            {current} / {totalPages}
          </span>
          <button
            type="button"
            disabled={current >= totalPages}
            onClick={() => setPage(current + 1)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', height: '32px', padding: '0px 12px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '13px', fontWeight: 500, fontFamily: 'inherit', cursor: current >= totalPages ? 'default' : 'pointer', opacity: current >= totalPages ? 0.4 : 1, transition: 'background 0.15s' }}
          >
            下一页
            <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true">
              <path d="m9 18 6-6-6-6"></path>
            </svg>
          </button>
        </div>
      </div>) : null}
    </>
  );
}

function AssetCard({ item }: { item: Item }) {
  const modelLabel = useModelLabel();
  return (
    <div data-asset-card={item.id} data-asset-kind={item.kind} data-asset-title={item.title} data-asset-model={item.model} data-asset-media={item.media} data-asset-video={item.video || ""} data-asset-date={item.date || ""} data-asset-expiry={item.expiry || ""} data-asset-favourite={item.favourite ? "1" : "0"} data-asset-prompt={item.prompt || ""} data-asset-task-id={item.taskId || ""} data-asset-format={item.format || (item.kind === "Video" ? "MP4" : item.kind === "Image" ? "PNG" : "")} className="assets-card AssetsGallery_card__ZPN_D" style={{ opacity: 1, transform: 'none', transition: 'opacity 0.45s, transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s, box-shadow 0.2s' }}>
      <div className="assets-card-media AssetsGallery_cover__ujldG">
        {}
        {/* 视频的 media 是 .mp4，塞进 <img> 只会得到一块空白 —— 交给 MediaThumb 按 kind 分流 */}
        <MediaThumb alt={item.title} src={item.media} kind={item.kind} />
        <span className="assets-card-type-badge">
          <svg xmlns="http://www.w3.org/2000/svg" width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-image" aria-hidden="true">
            <rect width={18} height={18} x="3" y="3" rx="2" ry="2"></rect>
            <circle cx="9" cy="9" r="2"></circle>
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path>
          </svg>
          {item.kind}
        </span>
      </div>
      <div className="assets-card-meta AssetsGallery_meta__CpJmz">
        <button type="button" className="AssetsGallery_titleButton__GCm9y" aria-pressed="false">
          <div className="assets-marquee assets-card-title" title={item.title}>
            <span className="assets-marquee-inner">{item.title}</span>
          </div>
        </button>
        <div className="assets-card-info">
          <span className="assets-card-model" title={modelLabel(item.model)}>{modelLabel(item.model)}</span>
          <span className="assets-card-time" title={item.date}>{item.dateLabel}</span>
        </div>
        <div className="AssetsGallery_cardFooter__bEwb4">
          <div className="AssetsGallery_expiry__JX0z9">
            <span title={`${item.expiry}后自动删除`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 500, color: 'var(--text-secondary, #6b7280)', whiteSpace: 'nowrap' }}>
              <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-clock" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M12 6v6l4 2"></path>
              </svg>
              {item.expiry}
            </span>
          </div>
          <div className="AssetsGallery_cardActions__R_ltj">
            <button type="button" aria-label="收藏" aria-pressed={item.favourite} data-asset-action="favorite" data-asset-id={item.id}>
              <svg xmlns="http://www.w3.org/2000/svg" width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-heart" aria-hidden="true">
                <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"></path>
              </svg>
            </button>
            <button type="button" aria-label="下载" data-asset-action="download" data-asset-media={item.media} data-asset-title={item.title}>
              <svg xmlns="http://www.w3.org/2000/svg" width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-download" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <path d="m7 10 5 5 5-5"></path>
                <path d="M12 15V3"></path>
              </svg>
            </button>
            <button type="button" aria-label="查看详情" data-asset-action="detail" data-asset-id={item.id} data-asset-media={item.media} data-asset-video={item.video ?? ""} data-asset-title={item.title} data-asset-model={item.model}>
              <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-ellipsis" aria-hidden="true">
                <circle cx="12" cy="12" r="1"></circle>
                <circle cx="19" cy="12" r="1"></circle>
                <circle cx="5" cy="12" r="1"></circle>
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
