// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_assets.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import { AssetsGrid } from './AssetsGrid';
import * as React from 'react';

export function AssetsContent({
  items = null,
  total = null,
}: {
  items?: any[] | null;
  total?: number | null;
} = {}) {
  const count = total ?? items?.length ?? 99;
  return (
    <>
      <div className="assets-shell AssetsGallery_shell__F5aUb ">
        <audio preload="metadata" hidden></audio>
        <div className="assets-work-main assets-work-standalone AssetsGallery_main__GI1E_">
          <div className="assets-work-header">
            <h1>
              我的素材
              <span className="assets-work-count">{count} 项</span>
            </h1>
            <button className="assets-work-new-btn" type="button" data-asset-new="1">
              <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                <path d="M5 12h14"></path>
                <path d="M12 5v14"></path>
              </svg>
              新建创作
            </button>
          </div>
          <div className="assets-work-toolbar">
            <div className="assets-work-filters">
              <button type="button" className="assets-work-filter-btn is-active" aria-pressed="true" data-asset-filter="all">全部</button>
              <button type="button" className="assets-work-filter-btn" aria-pressed="false" data-asset-filter="video">
                <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-film" aria-hidden="true">
                  <rect width={18} height={18} x="3" y="3" rx="2"></rect>
                  <path d="M7 3v18"></path>
                  <path d="M3 7.5h4"></path>
                  <path d="M3 12h18"></path>
                  <path d="M3 16.5h4"></path>
                  <path d="M17 3v18"></path>
                  <path d="M17 7.5h4"></path>
                  <path d="M17 16.5h4"></path>
                </svg>
                视频
              </button>
              <button type="button" className="assets-work-filter-btn" aria-pressed="false" data-asset-filter="image">
                <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-image" aria-hidden="true">
                  <rect width={18} height={18} x="3" y="3" rx="2" ry="2"></rect>
                  <circle cx="9" cy="9" r="2"></circle>
                  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path>
                </svg>
                图片
              </button>
              <button type="button" className="assets-work-filter-btn" aria-pressed="false" data-asset-filter="audio">
                <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-music2 lucide-music-2" aria-hidden="true">
                  <circle cx="8" cy="18" r="4"></circle>
                  <path d="M12 18V2l7 4"></path>
                </svg>
                音频
              </button>
              <button type="button" className="assets-work-filter-btn" aria-pressed="false" data-asset-filter="text">
                <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-file-text" aria-hidden="true">
                  <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"></path>
                  <path d="M14 2v5a1 1 0 0 0 1 1h5"></path>
                  <path d="M10 9H8"></path>
                  <path d="M16 13H8"></path>
                  <path d="M16 17H8"></path>
                </svg>
                文本
              </button>
            </div>
            <div className="assets-work-right-tools">
              <div className="assets-work-search">
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-search" aria-hidden="true">
                  <path d="m21 21-4.34-4.34"></path>
                  <circle cx="11" cy="11" r="8"></circle>
                </svg>
                <input placeholder="搜索素材…" aria-label="搜索素材…" type="text" defaultValue="" data-asset-search="1" />
              </div>
              <div className="assets-work-view-toggle">
                <button type="button" className="assets-work-view-btn is-active" aria-label="网格视图" aria-pressed="true" data-asset-view="grid">
                  <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-grid3x3 lucide-grid-3x3" aria-hidden="true">
                    <rect width={18} height={18} x="3" y="3" rx="2"></rect>
                    <path d="M3 9h18"></path>
                    <path d="M3 15h18"></path>
                    <path d="M9 3v18"></path>
                    <path d="M15 3v18"></path>
                  </svg>
                </button>
                <button type="button" className="assets-work-view-btn" aria-label="列表视图" aria-pressed="false" data-asset-view="list">
                  <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-list" aria-hidden="true">
                    <path d="M3 5h.01"></path>
                    <path d="M3 12h.01"></path>
                    <path d="M3 19h.01"></path>
                    <path d="M8 5h13"></path>
                    <path d="M8 12h13"></path>
                    <path d="M8 19h13"></path>
                  </svg>
                </button>
              </div>
              <button type="button" className="assets-work-select-toggle" title="选择" data-asset-select-toggle="1">
                <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-check-check" aria-hidden="true">
                  <path d="M18 6 7 17l-5-5"></path>
                  <path d="m22 10-7.5 7.5L13 16"></path>
                </svg>
                <span>选择</span>
              </button>
            </div>
          </div>
          <div className="assets-scroll-area" style={{ overflowY: "auto" }}>
            {/*
              Grid, filter chips, search and pagination are all data-driven: the 99
              items come from the five paginated captures of this page
              (recon/extract_assets.py -> data/assets-items.json).
            */}
            <AssetsGrid items={items} total={total} />
          </div>
        </div>
      </div>
    </>
  );
}
