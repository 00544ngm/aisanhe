// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_canvas.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';

export function CanvasContent({
  spaces = [],
  templates = [],
}: {
  templates?: Array<{ id: string; slug?: string; title?: string; description?: string; thumbnail?: string; nodeCount?: number; favoriteCount?: number }>;
  spaces?: Array<{
    id: string; title?: string; thumbnail?: string | null;
    favorite?: boolean; tags?: string | null; status?: string | null;
    updatedAt?: string; createdAt?: string;
  }>;
} = {}) {
  const rel = (iso?: string) => {
    if (!iso) return '—';
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return String(iso);
    const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (mins < 1) return '刚刚';
    if (mins < 60) return `${mins}分钟前`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs}小时前`;
    return `${Math.round(hrs / 24)}天前`;
  };
  const abs = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const p2 = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}年${p2(d.getMonth() + 1)}月${p2(d.getDate())}日 ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  };
  return (
    <>
      <div className="spaces_shell__JmqpV">
        <div className="spaces_shellCard__a6AGu" style={{ "--spaces-gutter": "10px" } as React.CSSProperties}>
          <div className="spaces_toolbar__P4x6V">
            <div className="spaces_tabs__vlzI8">
              <button type="button" className="spaces_tab__Fqsat spaces_tabActive__cFG3g">
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-user" aria-hidden="true">
                  <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                  <circle cx="12" cy="7" r="4"></circle>
                </svg>
                我的空间
              </button>
              <button type="button" className="spaces_tab__Fqsat ">
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-users" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
                  <path d="M16 3.128a4 4 0 0 1 0 7.744"></path>
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>
                  <circle cx="9" cy="7" r="4"></circle>
                </svg>
                已分享
              </button>
              <button type="button" className="spaces_tab__Fqsat ">
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-layout-grid" aria-hidden="true">
                  <rect width={7} height={7} x="3" y="3" rx="1"></rect>
                  <rect width={7} height={7} x="14" y="3" rx="1"></rect>
                  <rect width={7} height={7} x="14" y="14" rx="1"></rect>
                  <rect width={7} height={7} x="3" y="14" rx="1"></rect>
                </svg>
                模板
              </button>
            </div>
            <div className="spaces_actions__iqZgl">
              <label className="spaces_searchBox__1bVXF">
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-search" aria-hidden="true">
                  <path d="m21 21-4.34-4.34"></path>
                  <circle cx="11" cy="11" r="8"></circle>
                </svg>
                <input className="spaces_searchInput__Sf2So" placeholder="搜索空间" aria-label="搜索" defaultValue="" />
                <kbd>Ctrl K</kbd>
              </label>
              <button type="button" className="spaces_toolBtn__T5dL_ spaces_toolBtnIcon__ycaOv " aria-pressed="false" aria-label="只看收藏" title="只看收藏">
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-heart" aria-hidden="true">
                  <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"></path>
                </svg>
              </button>
              <div className="spaces_anchor__PXjsn">
                <button type="button" className="spaces_toolBtn__T5dL_ " aria-expanded="false">
                  <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-layout-grid" aria-hidden="true">
                    <rect width={7} height={7} x="3" y="3" rx="1"></rect>
                    <rect width={7} height={7} x="14" y="3" rx="1"></rect>
                    <rect width={7} height={7} x="14" y="14" rx="1"></rect>
                    <rect width={7} height={7} x="3" y="14" rx="1"></rect>
                  </svg>
                  布局
                </button>
              </div>
              <div className="spaces_anchor__PXjsn">
                <button type="button" className="spaces_toolBtn__T5dL_ " aria-expanded="false">
                  <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-list-filter" aria-hidden="true">
                    <path d="M2 5h20"></path>
                    <path d="M6 12h12"></path>
                    <path d="M9 19h6"></path>
                  </svg>
                  滤镜
                </button>
              </div>
              <button type="button" className="spaces_primaryBtn__vFYzh">
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                  <path d="M5 12h14"></path>
                  <path d="M12 5v14"></path>
                </svg>
                新空间
              </button>
            </div>
          </div>
          <div className="spaces_shellScroll__oRYPl">
            <div className="spaces_pageContent__OM6AF" data-space-view="spaces">
              <section className="SpacesShowcase_hero__go0XI" aria-labelledby="spaces-showcase-title">
                <div className="SpacesShowcase_heroCopy__P0_vc">
                  <div className="SpacesShowcase_eyebrow__nsioy">
                    <span aria-hidden="true"></span>
                    创意，照进现实
                  </div>
                  <h1 id="spaces-showcase-title" className="SpacesShowcase_heroTitle__1w8fZ">一个小想法，也能走得很远。</h1>
                  <p className="SpacesShowcase_heroDescription__YScO9">在 AI 工作流里创作、连接，让每个想法继续生长。</p>
                  <button type="button" className="SpacesShowcase_heroButton__sQ3eD">
                    <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                      <path d="M5 12h14"></path>
                      <path d="M12 5v14"></path>
                    </svg>
                    打开最近的空间
                  </button>
                </div>
                <div className="SpacesShowcase_workflow__n3S4z" role="img" aria-label="真实画布工作流演示，展示节点连接、生成过程和缩放操作">
                  <video className="SpacesShowcase_workflowVideo__gTfbt" src="/spaces-showcase/workflow-light.mp4?v=3" poster="/spaces-showcase/workflow-light.webp?v=3" autoPlay loop playsInline preload="metadata" aria-hidden="true"></video>
                </div>
              </section>
              <div className="SpacesShowcase_quickActions__vLj_s" aria-label="开始创作">
                <button type="button" className="SpacesShowcase_quickTile__JeusG SpacesShowcase_blankTile__qL5vh">
                  <span className="SpacesShowcase_quickIcon__2Cg5k" aria-hidden="true">
                    <img alt="" loading="lazy" width={256} height={256} decoding="async" data-nimg="1" className="SpacesShowcase_quickArtwork__scu5r" srcSet="/_next/image?url=%2Fspaces-showcase%2Fstarter-blank.png&w=256&q=75 1x, /_next/image?url=%2Fspaces-showcase%2Fstarter-blank.png&w=640&q=75 2x" src="/_next/image?url=%2Fspaces-showcase%2Fstarter-blank.png&w=640&q=75" style={{ color: "transparent" }} />
                  </span>
                  <span className="SpacesShowcase_quickText__i1DXy">
                    <strong>空白画布</strong>
                    <small>从零开始创作</small>
                  </span>
                  <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right SpacesShowcase_quickArrow__uVRUz" aria-hidden="true">
                    <path d="M5 12h14"></path>
                    <path d="m12 5 7 7-7 7"></path>
                  </svg>
                </button>
                <button type="button" data-quick-generate="/generate?type=image" className="SpacesShowcase_quickTile__JeusG SpacesShowcase_imageTile__CuAEX">
                  <span className="SpacesShowcase_quickIcon__2Cg5k" aria-hidden="true">
                    <img alt="" loading="lazy" width={256} height={256} decoding="async" data-nimg="1" className="SpacesShowcase_quickArtwork__scu5r" srcSet="/_next/image?url=%2Fspaces-showcase%2Fstarter-text-image.png&w=256&q=75 1x, /_next/image?url=%2Fspaces-showcase%2Fstarter-text-image.png&w=640&q=75 2x" src="/_next/image?url=%2Fspaces-showcase%2Fstarter-text-image.png&w=640&q=75" style={{ color: "transparent" }} />
                  </span>
                  <span className="SpacesShowcase_quickText__i1DXy">
                    <strong>文生图</strong>
                    <small>一句话出画面</small>
                  </span>
                  <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right SpacesShowcase_quickArrow__uVRUz" aria-hidden="true">
                    <path d="M5 12h14"></path>
                    <path d="m12 5 7 7-7 7"></path>
                  </svg>
                </button>
                <button type="button" data-quick-generate="/generate?type=video&intent=text-to-video" className="SpacesShowcase_quickTile__JeusG SpacesShowcase_videoTile__k3cIl">
                  <span className="SpacesShowcase_quickIcon__2Cg5k" aria-hidden="true">
                    <img alt="" loading="lazy" width={256} height={256} decoding="async" data-nimg="1" className="SpacesShowcase_quickArtwork__scu5r" srcSet="/_next/image?url=%2Fspaces-showcase%2Fstarter-text-video.png&w=256&q=75 1x, /_next/image?url=%2Fspaces-showcase%2Fstarter-text-video.png&w=640&q=75 2x" src="/_next/image?url=%2Fspaces-showcase%2Fstarter-text-video.png&w=640&q=75" style={{ color: "transparent" }} />
                  </span>
                  <span className="SpacesShowcase_quickText__i1DXy">
                    <strong>文生视频</strong>
                    <small>一句话出镜头</small>
                  </span>
                  <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right SpacesShowcase_quickArrow__uVRUz" aria-hidden="true">
                    <path d="M5 12h14"></path>
                    <path d="m12 5 7 7-7 7"></path>
                  </svg>
                </button>
                <button type="button" data-quick-generate="/generate?type=video&intent=image-to-video" className="SpacesShowcase_quickTile__JeusG SpacesShowcase_motionTile__HTTB9">
                  <span className="SpacesShowcase_quickIcon__2Cg5k" aria-hidden="true">
                    <img alt="" loading="lazy" width={256} height={256} decoding="async" data-nimg="1" className="SpacesShowcase_quickArtwork__scu5r" srcSet="/_next/image?url=%2Fspaces-showcase%2Fstarter-image-video.png&w=256&q=75 1x, /_next/image?url=%2Fspaces-showcase%2Fstarter-image-video.png&w=640&q=75 2x" src="/_next/image?url=%2Fspaces-showcase%2Fstarter-image-video.png&w=640&q=75" style={{ color: "transparent" }} />
                  </span>
                  <span className="SpacesShowcase_quickText__i1DXy">
                    <strong>图生视频</strong>
                    <small>让照片动起来</small>
                  </span>
                  <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right SpacesShowcase_quickArrow__uVRUz" aria-hidden="true">
                    <path d="M5 12h14"></path>
                    <path d="m12 5 7 7-7 7"></path>
                  </svg>
                </button>
              </div>
              <div className="spaces_sectionHeading__rCrbc">
                <div>
                  <h2>你的空间</h2>
                  <p>每个想法都有自己的位置，从灵感实验到完整作品。</p>
                </div>
              </div>
              <div className="spaces_grid__rPF6s" style={{ "--space-card-min": "260px" } as React.CSSProperties}>
                  {spaces.map((sp) => (
                  <div key={sp.id} role="button" tabIndex={0} className="spaces_card__kOw7n" data-space-id={sp.id} data-space-open={sp.id} aria-label={sp.title || "Untitled space"} data-space-status={sp.status || ""} data-space-updated={sp.updatedAt || ""} data-space-favorite={sp.favorite ? "1" : "0"} data-space-tags={typeof sp.tags === "string" ? sp.tags : JSON.stringify(sp.tags || [])}>
                  <div className="spaces_frameWrap__czeLt">
                  <div className="spaces_frame__L9Wmy">
                  <div className="spaces_preview__cUBPn">
                  <img className="spaces_cover__imaal" alt="" loading="lazy" decoding="async" src={sp.thumbnail || "/space-placeholder.svg"} />
                  </div>
                  <div className="spaces_footer__Drp_H">
                  <button type="button" className="spaces_pill__sPDtd" data-space-card-field="status" title="设置状态" aria-label="状态" data-space-action="status">
                  <svg width={12} height={12} viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2.2 2" style={{ flexShrink: 0 }}>
                  <circle cx="8" cy="8" r="6.3"></circle>
                  </svg>
                  </button>
                  <button type="button" className="spaces_pill__sPDtd" data-space-card-field="tags" title="添加标签" aria-label="添加标签" data-space-action="tags">
                  <svg xmlns="http://www.w3.org/2000/svg" width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-tag" aria-hidden="true">
                  <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"></path>
                  <circle cx="7.5" cy="7.5" r=".5" fill="currentColor"></circle>
                  </svg>
                  </button>
                  </div>
                  </div>
                  <div className="spaces_overlayTop__EbOVG">
                  <button type="button" className="spaces_selectBtn__lIyhr  spaces_hoverOnly__3sKbM" aria-label="选择" aria-pressed="false"></button>
                  <div className="spaces_overlayRight__nTyLN">
                  <button type="button" className="spaces_roundBtn__qrmGw spaces_hoverOnly__3sKbM" aria-label="更多操作" data-space-action="more" title="更多操作">
                  <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-ellipsis-vertical" aria-hidden="true">
                  <circle cx="12" cy="12" r="1"></circle>
                  <circle cx="12" cy="5" r="1"></circle>
                  <circle cx="12" cy="19" r="1"></circle>
                  </svg>
                  </button>
                  <button type="button" className="spaces_roundBtn__qrmGw spaces_hoverOnly__3sKbM" aria-label="收藏" data-space-action="favorite" aria-pressed={sp.favorite ? "true" : "false"} title="收藏">
                  <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-heart" aria-hidden="true">
                  <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"></path>
                  </svg>
                  </button>
                  </div>
                  </div>
                  </div>
                  <div className="spaces_meta__daDsy">
                  <div className="spaces_cardTitle__jrEsF" data-space-card-field="field">{sp.title || 'Untitled space'}</div>
                  <div className="spaces_cardTime__XP87f" data-space-card-field="size" title={abs(sp.updatedAt)}>{rel(sp.updatedAt)}</div>
                  </div>
                  </div>
                  ))}
                  {spaces.length === 0 && (
                    <div style={{ gridColumn: "1 / -1", padding: "28px 0", fontSize: 13, opacity: 0.7 }}>
                      还没有空间。点右上角「新建」创建一个，用来放你的分镜和素材。
                    </div>
                  )}
              </div>
            </div>
            {/*
              The remaining two tabs of 无限画布. The captures for the clicked
              state (`recon/captures/d_canvas_shared.html`, `d_canvas_templates.html`)
              show exactly these empty panels, which replace 我的空间 entirely.
              components/pages/CanvasTabs.tsx wires the tab buttons to them.
            */}
            <div className="spaces_pageContent__OM6AF" data-space-view="shared" hidden>
              <div className="spaces_empty__wq0Dz">
                <div className="spaces_emptyIcon__7MDXp">
                  <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-users" aria-hidden="true">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
                    <path d="M16 3.128a4 4 0 0 1 0 7.744"></path>
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>
                    <circle cx="9" cy="7" r="4"></circle>
                  </svg>
                </div>
                <div className="spaces_emptyTitle__u5ViF">还没有分享给你的空间。</div>
              </div>
            </div>
            <div className="spaces_pageContent__OM6AF" data-space-view="templates" hidden>
              {templates.length > 0 && (
                <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', padding: '8px 0' }}>
                  {templates.map((tpl) => (
                    <article
                      key={tpl.id}
                      data-template-id={tpl.id}
                      style={{ border: '1px solid var(--border-subtle)', borderRadius: 12, overflow: 'hidden', display: 'grid', gap: 0 }}
                    >
                      <div style={{ aspectRatio: '16/9', background: 'var(--overlay-2,#1b222c)' }}>
                        {tpl.thumbnail ? (
                          <img src={tpl.thumbnail} alt={tpl.title || ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : null}
                      </div>
                      <div style={{ padding: 12, display: 'grid', gap: 6 }}>
                        <strong style={{ fontSize: 13.5 }}>{tpl.title || tpl.slug || '未命名模板'}</strong>
                        <span style={{ fontSize: 12, color: 'var(--text-muted,#9aa6b2)', minHeight: 32 }}>
                          {tpl.description || ''}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted,#9aa6b2)', flex: 1 }}>
                            {tpl.nodeCount ?? 0} 节点 · {tpl.favoriteCount ?? 0} 收藏
                          </span>
                          <button
                            type="button"
                            data-template-action="use"
                            data-template-id={tpl.id}
                            style={{ padding: '4px 10px', borderRadius: 8, border: '1px solid var(--accent,#4f8cff)', background: 'var(--accent,#4f8cff)', color: '#fff', fontSize: 12, cursor: 'pointer' }}
                          >
                            使用
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {templates.length === 0 && (
              <div className="spaces_empty__wq0Dz">
                <div className="spaces_emptyIcon__7MDXp">
                  <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-layout-grid" aria-hidden="true">
                    <rect width={7} height={7} x="3" y="3" rx="1"></rect>
                    <rect width={7} height={7} x="14" y="3" rx="1"></rect>
                    <rect width={7} height={7} x="14" y="14" rx="1"></rect>
                    <rect width={7} height={7} x="3" y="14" rx="1"></rect>
                  </svg>
                </div>
                <div className="spaces_emptyTitle__u5ViF">还没有模板。在「我的空间」里把任意空间「存为模板」即可复用。</div>
              </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
