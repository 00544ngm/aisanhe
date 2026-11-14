// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_history.html
//
// 已改造为**数据驱动**：项目列表、项目卡片、最近作品全部来自复刻后端的真实接口
// （/api/projects、/api/user/history、/api/user/stats），由 page.tsx 在服务端取好传入。
// 原有 CSS 类名与 DOM 结构保持不变，数据缺失时回退到空态。
//
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
/* eslint-disable */
import * as React from 'react';
import { HistoryWorksGrid } from './HistoryWorksGrid';

type Project = {
  id: string; name: string; color?: string | null; kind?: string;
  description?: string | null; created_at?: string;
};
type Gen = {
  id: string; model?: string; prompt?: string; status?: string;
  resultUrl?: string | null; thumbUrl?: string | null; outputType?: string;
  cost?: number; createdAt?: string; projectId?: string | null;
};

export function HistoryContent({
  projects = [],
  generations = [],
  kpi = null,
  statsRange = 30,
}: {
  projects?: Project[];
  generations?: Gen[];
  statsRange?: number;
  kpi?: { total?: number; done?: number; failed?: number; processing?: number; creditsSpent?: number; successRate?: number } | null;
}) {
  const countByProject = React.useMemo(() => {
    const m = new Map<string, number>();
    for (const g of generations) {
      if (!g.projectId) continue;
      m.set(g.projectId, (m.get(g.projectId) || 0) + 1);
    }
    return m;
  }, [generations]);

  const works = generations.filter((g) => g.resultUrl || g.thumbUrl).slice(0, 12);

  const fmtTime = (iso?: string) => (iso ? String(iso).replace('T', ' ').slice(0, 16) : '');

  return (
    <>
      <div className="projects-work-shell">
        <aside className="projects-work-sidebar" aria-label="项目">
          <nav className="projects-work-nav" aria-label="全部项目">
            <button data-history-view="all" className="is-active" type="button">
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-grid2x2 lucide-grid-2x2" aria-hidden="true">
                <path d="M12 3v18"></path>
                <path d="M3 12h18"></path>
                <rect x="3" y="3" width={18} height={18} rx="2"></rect>
              </svg>
              <span>全部项目</span>
            </button>
            <button data-history-view="assets" className="" type="button">
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-folder-open" aria-hidden="true">
                <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"></path>
              </svg>
              <span>全部素材</span>
            </button>
            <button data-history-view="favorite" className="" type="button">
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-heart" aria-hidden="true">
                <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"></path>
              </svg>
              <span>收藏</span>
            </button>
            <button data-history-view="trash" className="" type="button">
              <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-trash2 lucide-trash-2" aria-hidden="true">
                <path d="M10 11v6"></path>
                <path d="M14 11v6"></path>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path>
                <path d="M3 6h18"></path>
                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
              <span>废纸篓</span>
            </button>
          </nav>
          <div className="projects-work-section-head">
            <span>项目</span>
            <div>
              <button type="button" aria-label="搜索项目">
                <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-search" aria-hidden="true">
                  <path d="m21 21-4.34-4.34"></path>
                  <circle cx="11" cy="11" r="8"></circle>
                </svg>
              </button>
              <button type="button" aria-label="创建项目" data-project-action="create">
                <svg xmlns="http://www.w3.org/2000/svg" width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                  <path d="M5 12h14"></path>
                  <path d="M12 5v14"></path>
                </svg>
              </button>
            </div>
          </div>
          <label className="projects-work-sidebar-search">
            <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-search" aria-hidden="true">
              <path d="m21 21-4.34-4.34"></path>
              <circle cx="11" cy="11" r="8"></circle>
            </svg>
            <input id="project-search" placeholder="搜索项目" defaultValue="" />
          </label>
          <div className="projects-work-project-list">
            {projects.map((p) => (
              <button key={p.id} className="projects-work-project-row" type="button">
                <span className="projects-work-color-dot" style={{ background: p.color || 'rgb(255, 88, 174)' }}></span>
                <span>{p.name}</span>
                <span className="projects-work-project-count">{countByProject.get(p.id) ?? 0}</span>
              </button>
            ))}
            {projects.length === 0 && (
              <button className="projects-work-project-row" type="button" disabled>
                <span className="projects-work-color-dot" style={{ background: 'rgb(120,120,120)' }}></span>
                <span>暂无项目</span>
                <span className="projects-work-project-count">0</span>
              </button>
            )}
          </div>
        </aside>
        <main className="projects-work-main">
          <header className="projects-work-main-head">
            <h1 aria-label="全部项目" style={{ fontFamily: 'var(--font-geist-sans), system-ui, sans-serif' }}>
              <span aria-hidden="true" style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>
                <span style={{ display: 'inline-block', fontVariationSettings: '"wght" 460' }}>全</span>
                <span style={{ display: 'inline-block', fontVariationSettings: '"wght" 460' }}>部</span>
                <span style={{ display: 'inline-block', fontVariationSettings: '"wght" 460' }}>项</span>
                <span style={{ display: 'inline-block', fontVariationSettings: '"wght" 460' }}>目</span>
              </span>
            </h1>
            <button type="button">
              <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                <path d="M5 12h14"></path>
                <path d="M12 5v14"></path>
              </svg>
              新建项目
            </button>
          </header>

          

          <div className="projects-work-toolbar">
            <div className="projects-work-kind-filter" role="tablist" aria-label="全部项目">
              <button type="button" role="tab" aria-selected="true" className="is-active">全部</button>
              <button type="button" role="tab" aria-selected="false" className="">个人</button>
              <button type="button" role="tab" aria-selected="false" className="">团队</button>
            </div>
            <label className="projects-work-toolbar-search">
              <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-search" aria-hidden="true">
                <path d="m21 21-4.34-4.34"></path>
                <circle cx="11" cy="11" r="8"></circle>
              </svg>
              <input placeholder="搜索项目" aria-label="搜索项目" defaultValue="" />
            </label>
          </div>

          {/* ↓↓↓ 项目卡片（真实项目） */}
          <section className="projects-work-card-grid" aria-label="全部项目">
            {projects.map((p) => (
              <article
                key={p.id}
                className="projects-work-personal-card"
                data-project-id={p.id}
                style={{
                  background: `linear-gradient(135deg, ${p.color || 'rgb(255, 88, 174)'} 0%, rgb(215, 96, 85) 58%, rgb(41, 41, 40) 100%)`,
                  opacity: 1, transform: 'none',
                  transition: 'opacity 0.45s, transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s, box-shadow 0.2s',
                }}
              >
                <button
                  type="button"
                  className="projects-work-card-hit"
                  aria-label={`${p.name} — ${countByProject.get(p.id) ?? 0} 项素材`}
                  data-project-open={p.id}
                  data-project-name={p.name}
                ></button>
                <span className="projects-work-lock">
                  <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-lock" aria-hidden="true">
                    <rect width={18} height={11} x="3" y="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                </span>
                <span className="projects-work-card-title">{p.name}</span>
                <span className="projects-work-card-count">{countByProject.get(p.id) ?? 0} 项素材</span>
                <div className="projects-work-card-actions">
                  <button type="button" aria-label="编辑" data-project-action="rename" data-project-id={p.id} data-project-name={p.name}>
                    <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-pen-line" aria-hidden="true">
                      <path d="M13 21h8"></path>
                      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"></path>
                    </svg>
                  </button>
                  <button type="button" aria-label="删除" data-project-action="delete" data-project-id={p.id} data-project-name={p.name}>
                    <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-trash2 lucide-trash-2" aria-hidden="true">
                      <path d="M10 11v6"></path>
                      <path d="M14 11v6"></path>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path>
                      <path d="M3 6h18"></path>
                      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                  </button>
                  <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-ellipsis-vertical projects-work-card-menu" aria-hidden="true">
                    <circle cx="12" cy="12" r="1"></circle>
                    <circle cx="12" cy="5" r="1"></circle>
                    <circle cx="12" cy="19" r="1"></circle>
                  </svg>
                </div>
              </article>
            ))}
            <button type="button" className="projects-work-new-card projects-work-new-card--tunnel" aria-label="新建项目">
              <canvas className="pj-tunnel-canvas" aria-hidden="true" data-engine="three.js r185" width={200} height={200}></canvas>
              <span className="pj-tunnel-content">
                <span className="projects-work-new-icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                    <path d="M5 12h14"></path>
                    <path d="M12 5v14"></path>
                  </svg>
                </span>
                <strong>新建项目</strong>
                <span>整理并分享你的素材</span>
              </span>
            </button>
          </section>

          {/* ↓↓↓ 最近作品：白底卡片 + 1:1 封面 + 点击预览（不再直接跳裸图） */}
          <HistoryWorksGrid works={works} />

          {/*
            Empty state for a filter with no matches. Captured by clicking 团队
            on the live page (`recon/captures/d_history_team.html`); the sample
            account owns no team projects, so that tab shows only this panel.
            components/pages/HistoryFilters.tsx toggles it.
          */}
          <section className="projects-work-empty-panel" hidden>
            <strong>没有匹配的项目</strong>
            <span>换个筛选或关键词试试。</span>
          </section>
        </main>
      </div>
    </>
  );
}
