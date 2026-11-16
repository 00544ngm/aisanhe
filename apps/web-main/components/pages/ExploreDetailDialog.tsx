'use client';

import * as React from 'react';
import { showToast } from '@/components/app/Toast';

/**
 * Community post viewer (`/explore`) — the dialog that opens when a tile is
 * clicked.
 *
 * Structure, classes and action targets are taken from the clicked state
 * captured on the live page (`recon/captures/d_explore_tile.html` plus the
 * action captures, see `recon/tasks_explore_detail*.json`):
 *
 *   重新生成   -> /generate?type=video&sourcePost=<id>
 *   生成视频   -> /generate?type=video&referenceUrl=<media>&referenceType=video&sourcePost=<id>
 *   用作风格   -> /generate?type=video&styleUrl=<media>&referenceType=video&sourcePost=<id>
 *   用作参考   -> /generate?type=video&referenceUrl=<media>&referenceType=video&sourcePost=<id>
 *
 * The `.explore-detail-*` rules already ship in the site stylesheet
 * (`public/css/a12984b44b854614.css`), so this component only supplies markup
 * and behaviour: open on tile click, close on ✕ / backdrop / Escape, prev-next
 * over the tiles currently in the feed, and the 50–160% zoom preview.
 */
type PostMedia = {
  type: 'video' | 'image';
  media: string;
  poster: string | null;
  title: string;
  author: string;
  when: string;
  likes: string;
};

function readTile(tile: HTMLElement): PostMedia {
  const video = tile.querySelector('video');
  const img = tile.querySelector('img');
  const text = (tile.textContent ?? '').replace(/\s+/g, ' ').trim();
  /* 优先读 tile 上的 data-likes —— 之前是拿 querySelector('button span') 猜的，
     tile 里根本没有那个结构，于是所有作品都显示 1。 */
  const likes = tile.dataset.likes || (tile.querySelector('button span')?.textContent ?? '').trim();
  return {
    type: video ? 'video' : 'image',
    media: video?.getAttribute('src') ?? img?.getAttribute('src') ?? '',
    poster: video?.getAttribute('poster') ?? null,
    title: text.slice(0, 120),
    author: 'SanHe AI 官方',
    when: '2026年10月08日 17:36:36',
    likes: likes || '1',
  };
}

/** The post id the live dialog forwards as `sourcePost`; the capture has none. */
function postIdOf(tile: HTMLElement, index: number): string {
  return tile.dataset.post ?? `explore-${index}`;
}

export function ExploreDetailDialog() {
  const [index, setIndex] = React.useState<number | null>(null);
  const [posts, setPosts] = React.useState<Array<{ media: PostMedia; id: string }>>([]);
  const [zoom, setZoom] = React.useState(100);
  const [similarOpen, setSimilarOpen] = React.useState(false);
  /* 点赞的乐观更新状态：切换作品时清空，回到用 tile 上读到的原始数 */
  const [likeBusy, setLikeBusy] = React.useState(false);
  const [likeState, setLikeState] = React.useState<{ liked: boolean; count: number } | null>(null);

  React.useEffect(() => {
    const tiles = Array.from(document.querySelectorAll<HTMLElement>('.explore-tile'));
    if (!tiles.length) return;
    setPosts(tiles.map((tile, i) => ({ media: readTile(tile), id: postIdOf(tile, i) })));

    const handlers = tiles.map((tile, i) => {
      const onClick = (event: Event) => {
        event.preventDefault();
        setIndex(i);
        setZoom(100);
        setSimilarOpen(false);
      };
      tile.addEventListener('click', onClick);
      tile.setAttribute('role', 'button');
      tile.setAttribute('tabindex', '0');
      return { tile, onClick };
    });

    return () => handlers.forEach(({ tile, onClick }) => tile.removeEventListener('click', onClick));
  }, []);

  const close = React.useCallback(() => setIndex(null), []);

  // 换到另一条作品时，点赞状态要回到那条作品自己的数据
  React.useEffect(() => { setLikeState(null); setLikeBusy(false); }, [index]);

  React.useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') setIndex((i) => (i === null || !posts.length ? i : (i + 1) % posts.length));
      if (event.key === 'ArrowLeft') setIndex((i) => (i === null || !posts.length ? i : (i - 1 + posts.length) % posts.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, posts.length, close]);

  if (index === null || !posts[index]) return null;

  const { media, id } = posts[index];
  const source = `sourcePost=${encodeURIComponent(id)}`;
  const reference = `referenceUrl=${encodeURIComponent(media.media)}&referenceType=${media.type}&${source}`;
  const navigate = (query: string) => {
    window.location.href = `/generate?${query}`;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="explore-detail-backdrop"
      style={{ opacity: 1 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <button type="button" className="explore-detail-close" aria-label="关闭" onClick={close}>
        <svg xmlns="http://www.w3.org/2000/svg" width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 6 6 18"></path>
          <path d="m6 6 12 12"></path>
        </svg>
      </button>
      {posts.length > 1 ? (
        <>
          <button
            type="button"
            className="explore-detail-nav explore-detail-nav-prev"
            aria-label="上一个"
            onClick={() => {
              setIndex((i) => (i === null ? i : (i - 1 + posts.length) % posts.length));
              setZoom(100);
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6"></path>
            </svg>
          </button>
          <button
            type="button"
            className="explore-detail-nav explore-detail-nav-next"
            aria-label="下一个"
            onClick={() => {
              setIndex((i) => (i === null ? i : (i + 1) % posts.length));
              setZoom(100);
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6"></path>
            </svg>
          </button>
        </>
      ) : null}
      <div className="explore-detail-shell" style={{ opacity: 1, transform: 'none' }}>
        <section className="explore-detail-stage">
          <div className="explore-detail-media-frame">
            {media.type === 'video' ? (
              <video
                className="explore-detail-media"
                src={media.media}
                poster={media.poster ?? undefined}
                controls
                autoPlay
                loop
                playsInline
                style={{ transform: `scale(${zoom / 100})` }}
              />
            ) : (
              <img
                className="explore-detail-media"
                src={media.media}
                alt={media.title}
                style={{ transform: `scale(${zoom / 100})` }}
              />
            )}
          </div>
          <div className="explore-detail-bottom-bar">
            <button
              type="button"
              className="explore-detail-similar"
              aria-expanded={similarOpen}
              onClick={() => setSimilarOpen((v) => !v)}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width={18} height={18} x="3" y="3" rx="2"></rect>
                <circle cx="9" cy="9" r="2"></circle>
                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path>
              </svg>
              相似图片
              <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={similarOpen ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'}></path>
              </svg>
            </button>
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
          {similarOpen ? (
            <div className="explore-detail-similar-images">
              <p className="explore-detail-similar-empty">相似图片由站点后端按向量检索生成，复刻版未接入。</p>
            </div>
          ) : null}
        </section>
        <aside className="explore-detail-panel">
          <div className="explore-detail-author">
            <div className="explore-detail-avatar">
              {}
              <img alt="" loading="lazy" src="/logo.png" />
            </div>
            <div className="explore-detail-author-copy">
              <strong>{media.author}</strong>
              <span>{media.when}</span>
            </div>
            {/* 「关注」先移除：后端没有 follows 表也没有关注接口，
                原来那个 onClick 只翻本地 state（刷新就复原），是假按钮。
                等作者/关注体系做起来再接，见 docs/tech-debt.md。 */}
          </div>
          <div className="explore-detail-panel-scroll">
            <div className="explore-detail-engagement">
              <button
                type="button"
                className="explore-detail-plain-action"
                /* 点赞：后端 POST /explore/:id/like 是现成的（toggle，返回最新 liked/likes）。
                   这个按钮原来连 onClick 都没有，纯装饰。
                   做乐观更新：先改界面，失败再回滚，别让用户盯着没反应的按钮。 */
                onClick={async () => {
                  if (likeBusy) return;
                  const base = likeState ?? { liked: false, count: Number(media.likes) || 0 };
                  setLikeState({ liked: !base.liked, count: Math.max(0, base.count + (base.liked ? -1 : 1)) });
                  setLikeBusy(true);
                  try {
                    const res = await fetch(`/api/explore/${encodeURIComponent(id)}/like`, { method: 'POST' });
                    const d = (await res.json().catch(() => ({}))) as any;
                    if (!res.ok) throw new Error(d?.error || `HTTP ${res.status}`);
                    /* 后端这个接口返回的是 likeCount（不是 likes），读错字段会让数字永远是 0 */
                    setLikeState({
                      liked: Boolean(d.liked),
                      count: Number(d.likeCount ?? d.likes ?? 0),
                    });
                    showToast(d.liked ? '已点赞' : '已取消点赞');
                  } catch (e: any) {
                    setLikeState(base);
                    showToast(`点赞失败：${e?.message || e}`);
                  } finally {
                    setLikeBusy(false);
                  }
                }}
                aria-pressed={likeState?.liked ?? false}
                style={likeState?.liked ? { color: 'var(--accent-pink, #ff58ae)' } : undefined}
              >
                <span>
                  <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill={likeState?.liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"></path>
                  </svg>
                </span>
                {likeState?.count ?? media.likes}
              </button>
              <button
                type="button"
                className="explore-detail-plain-action"
                /* 分享原来复制了但一声不响，用户不知道成没成。 */
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(window.location.href);
                    showToast('链接已复制');
                  } catch {
                    showToast('复制失败，请手动复制地址栏链接');
                  }
                }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path>
                  <path d="m16 6-4-4-4 4"></path>
                  <path d="M12 2v13"></path>
                </svg>
                分享
              </button>
            </div>
            <section className="explore-detail-section">
              <h3>设置</h3>
              <div className="explore-detail-settings">
                <span>{media.type === 'video' ? '文生视频' : '文生图'}</span>
              </div>
            </section>
          </div>
          <div className="explore-detail-actions">
            <button
              type="button"
              className="explore-detail-primary-action"
              onClick={() => navigate(`type=video&${source}`)}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path>
                <path d="M21 3v5h-5"></path>
                <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path>
                <path d="M8 16H3v5"></path>
              </svg>
              重新生成
            </button>
            <button
              type="button"
              className="explore-detail-secondary-action"
              onClick={() => navigate(`type=video&${reference}`)}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m22 8-6 4 6 4V8Z"></path>
                <rect width={14} height={12} x="2" y="6" rx="2"></rect>
              </svg>
              生成视频
            </button>
            <button
              type="button"
              className="explore-detail-secondary-action"
              onClick={() => navigate(`type=video&styleUrl=${encodeURIComponent(media.media)}&referenceType=${media.type}&${source}`)}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a6 6 0 0 0-6 6c0 6-3 7-3 7h18s-3-1-3-7a6 6 0 0 0-6-6Z"></path>
                <path d="M10 21a2 2 0 0 0 4 0"></path>
              </svg>
              用作风格
            </button>
            <button
              type="button"
              className="explore-detail-secondary-action"
              onClick={() => navigate(`type=video&${reference}`)}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width={18} height={18} x="3" y="3" rx="2"></rect>
                <path d="M9 3v18"></path>
              </svg>
              用作参考
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
