// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_explore.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import { MediaThumb } from '@/components/pages/MediaThumb';
import * as React from 'react';
import type { CmsTextContent } from '@/lib/cms';

/** 能落到真实字段上的分类；线上站点的模型分类名（3.0 Model / Omni / …）在本库没有对应数据。 */
export const EXPLORE_PILLS = ['全部', '图片', '视频', '音频', '精选'] as const;

export function ExploreContent({
  items = [],
  total = 0,
  content,
  activePill = '全部',
}: {
  items?: Array<{
    id: string; title?: string; authorName?: string; authorAvatar?: string | null;
    outputType?: string | null; resultUrl?: string | null; thumbUrl?: string | null;
    likeCount?: number; liked?: boolean; featured?: boolean; createdAt?: string;
  }>;
  total?: number;
  content?: CmsTextContent;
  activePill?: string;
} = {}) {
  return (
    <>
      <div className="explore-shell">
        <div className="explore-card">
          <div className="explore_head__3aZ_c">
            <div>
              <h1 className="explore_title__TvF7L">{content?.title || '社区'}</h1>
              <div className="explore_count__SJJdo">{total} 件作品</div>
            </div>
            <div className="explore_actions___RSBD">
              <label className="explore_search__Uglfu">
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-search" aria-hidden="true">
                  <path d="m21 21-4.34-4.34"></path>
                  <circle cx="11" cy="11" r="8"></circle>
                </svg>
                <input id="explore-search" placeholder="搜索作品" aria-label="搜索作品" type="search" defaultValue="" />
              </label>
              <a href="/workspace" className="explore_btn__3fZL0">我的主页</a>
            </div>
          </div>
          <nav className="explore_tabs__WFijD" aria-label="社区">
            <a className="explore_tab__P5Dr5 explore_tabActive__PskYB" aria-current="page" href="/explore">作品</a>
            <a className="explore_tab__P5Dr5" href="/explore/prompts">提示词</a>
          </nav>
          <div className="explore_pills__lABkg" role="toolbar">
            {EXPLORE_PILLS.map((pill) => {
              const active = pill === activePill;
              return (
                <a
                  key={pill}
                  className={`explore_pill__CCv__${active ? ' explore_pillActive__DcNwq' : ''}`}
                  aria-pressed={active ? 'true' : 'false'}
                  style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                  href={pill === '全部' ? '/explore' : `/explore?pill=${encodeURIComponent(pill)}`}
                >
                  {pill}
                </a>
              );
            })}
          </div>
          <div className="explore-scroll-area">
            <div style={{ columns: "280px 4", gap: "16px" }}>
              {items.map((it, i) => (
              <div
                className="explore-tile"
                key={it.id || `explore-tile-${i}`}
                data-post={it.id || ''}
                data-media={it.resultUrl || it.thumbUrl || ''}
                data-poster={it.thumbUrl || ''}
                data-kind={it.outputType || ''}
                data-title={it.title || ''}
                data-author={it.authorName || 'SanHe AI 官方'}
                data-likes={String(it.likeCount ?? 0)}
                data-liked={it.liked ? '1' : ''}
              >
                <div className="explore-tile-media" style={{ aspectRatio: "16 / 10" }}>
                  {/* 视频卡片原来直接写 <video src={resultUrl} poster={thumbUrl} preload="metadata">。
                      thumbUrl 后端从来没生成过（全 null），又没有 #t=0.1 让浏览器 seek 到首帧，
                      于是 <video> 在没播放的情况下就是一块纯黑 —— 30 个视频全黑、图片正常。
                      交给 MediaThumb：它会补 #t=0.1 并在 loadedmetadata 时 seek，首帧就画出来了。 */}
                  <MediaThumb
                    src={it.thumbUrl || it.resultUrl || ''}
                    alt={it.title ?? ''}
                    kind={it.outputType ?? ''}
                    style={{ position: "absolute", inset: 0 }}
                    hoverPlay={false}
                  />
                  {it.featured && (
                  <div style={{ position: "absolute", top: "8px", left: "8px", display: "flex", alignItems: "center", gap: "4px", padding: "3px 8px", borderRadius: "4px", background: "rgba(0, 0, 0, 0.6)", backdropFilter: "blur(4px)", fontSize: "10px", fontWeight: 500, color: "var(--text-primary)" }}>
                    <svg xmlns="http://www.w3.org/2000/svg" width={10} height={10} viewBox="0 0 24 24" fill="var(--text-primary)" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-star" aria-hidden="true">
                      <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"></path>
                    </svg>
                    精选
                  </div>)}
                  <div style={{ position: "absolute", top: "8px", right: "8px", width: "28px", height: "28px", borderRadius: "50%", background: "rgba(0, 0, 0, 0.5)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="var(--text-primary)" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-play" aria-hidden="true" style={{ color: "var(--text-primary)", marginLeft: "1px" }}>
                      <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"></path>
                    </svg>
                  </div>
                </div>
                <div style={{ padding: "10px 12px" }}>
                  <div style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)", marginBottom: "6px" }}>{it.title || ''}</div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <div style={{ width: "18px", height: "18px", borderRadius: "50%", background: "var(--overlay-10)", overflow: "hidden" }}>
                        <img alt="" loading="lazy" src={it.authorAvatar || "/logo.png"} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      </div>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{it.authorName || "SanHe AI 官方"}</span>
                    </div>
                    <button type="button" data-like-id={it.id} aria-pressed={it.liked ? "true" : "false"} style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11px", background: "none", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", color: "var(--text-muted)", cursor: "pointer", transition: "color 0.2s" }}>
                      <svg xmlns="http://www.w3.org/2000/svg" width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-heart" aria-hidden="true">
                        <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"></path>
                      </svg>
                      {it.likeCount ?? 0}
                    </button>
                  </div>
                </div>
              </div>
              ))}
              {items.length === 0 && (
                <div style={{ padding: "32px 0", fontSize: 13, opacity: 0.7 }}>
                  {activePill === '全部'
                    ? '社区里还没有公开作品。生成一件作品后它就会出现在这里。'
                    : `「${activePill}」分类下还没有作品。`}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
