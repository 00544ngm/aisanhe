// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_explore_prompts.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';
import type { CmsTextContent } from '@/lib/cms';

type PromptItem = {
  id: string;
  title: string;
  body: string;
  tags?: string[];
  mediaType?: string;
  likes?: number;
  uses?: number;
  official?: boolean;
};

export function ExplorePromptsContent({
  prompts = [],
  activeSort = 'hot',
  activeType = '',
  activeFav = false,
  query = '',
  content,
}: {
  prompts?: PromptItem[];
  activeSort?: string;
  activeType?: string;
  activeFav?: boolean;
  query?: string;
  content?: CmsTextContent;
}) {
  const pillBase: React.CSSProperties = {
    padding: '6px 12px', borderRadius: 999, border: '1px solid var(--border-subtle)',
    background: 'transparent', color: 'inherit', fontSize: 12.5, cursor: 'pointer',
    textDecoration: 'none', display: 'inline-flex', alignItems: 'center',
  };
  const pillOn: React.CSSProperties = {
    ...pillBase, border: '1px solid var(--accent,#4f8cff)',
    background: 'var(--accent,#4f8cff)', color: '#fff',
  };
  const hrefFor = (key: string) => {
    const sp = new URLSearchParams();
    if (key === 'hot') sp.set('sort', 'hot');
    else if (key === 'new') sp.set('sort', 'new');
    else if (key === 'video' || key === 'image') sp.set('type', key);
    else if (key === 'fav') sp.set('filter', 'fav');
    if (query) sp.set('q', query);
    const qs = sp.toString();
    return `/explore/prompts${qs ? `?${qs}` : ''}`;
  };
  const pills: Array<[string, string, boolean]> = [
    ['all', '全部', !activeSort && !activeType && !activeFav],
    ['hot', '热门', activeSort === 'hot'],
    ['new', '最新', activeSort === 'new'],
    ['video', '视频', activeType === 'video'],
    ['image', '图片', activeType === 'image'],
    ['fav', '已收藏', activeFav],
  ];
  return (
    <>
      <div className="explore-shell">
        <div className="explore-card">
          <div className="explore_head__3aZ_c">
            <div>
              <h1 className="explore_title__TvF7L">{content?.title || '社区'}</h1>
              <div className="explore_count__SJJdo">{prompts.length} 条提示词</div>
            </div>
            <div className="explore_actions___RSBD">
              <label className="explore_search__Uglfu">
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-search" aria-hidden="true">
                  <path d="m21 21-4.34-4.34"></path>
                  <circle cx="11" cy="11" r="8"></circle>
                </svg>
                <input id="explore-search" type="search" placeholder="搜索提示词" aria-label="搜索提示词" defaultValue={query} />
              </label>
              <a className="explore_btn__3fZL0" href="/settings">我的主页</a>
            </div>
          </div>
          <nav className="explore_tabs__WFijD" aria-label="社区">
            <a className="explore_tab__P5Dr5" href="/explore">作品</a>
            <a className="explore_tab__P5Dr5 explore_tabActive__PskYB" aria-current="page" href="/explore/prompts">提示词</a>
          </nav>
          <div className="explore_pills__lABkg" role="toolbar">
            {pills.map(([key, label, on]) => (
              <a
                key={key}
                href={hrefFor(key)}
                className={'explore_pill__CCv__' + (on ? ' explore_pillActive__DcNwq' : '')}
                aria-pressed={on}
                data-prompt-pill={key}
                style={on ? pillOn : pillBase}
              >
                {label}
              </a>
            ))}
          </div>
          <div className="explore-scroll-area">
            {prompts.length === 0 ? (
              <div className="explore_empty__rc2ox">
                <div className="explore_emptyTitle__KjNlk">提示词库还没有内容</div>
                <div className="explore_emptyBody__4JpWY">
                  {query || activeFav ? '换个筛选或关键词试试。' : '官方整理的提示词会出现在这里。'}
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: 'grid', gap: 12, padding: 4,
                  gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                }}
              >
                {prompts.map((item) => (
                  <article
                    key={item.id}
                    data-prompt-id={item.id}
                    data-prompt-body={item.body}
                    style={{
                      border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14,
                      display: 'grid', gap: 8, alignContent: 'start',
                    }}
                  >
                    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 14, lineHeight: 1.4 }}>{item.title}</strong>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>
                        {item.mediaType === 'image' ? '图片' : '视频'}
                        {item.official ? ' · 官方' : ''}
                      </span>
                    </header>
                    <p style={{
                      margin: 0, fontSize: 12.5, lineHeight: 1.7, color: 'var(--text-secondary)',
                      display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                    }}>
                      {item.body}
                    </p>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(item.tags ?? []).map((tag) => (
                        <span key={tag} style={{
                          fontSize: 11, padding: '2px 8px', borderRadius: 999,
                          background: 'var(--overlay-2,#1b222c)', color: 'var(--text-secondary)',
                        }}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <footer style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        ♥ {item.likes ?? 0} · 用了 {item.uses ?? 0} 次
                      </span>
                      <span style={{ flex: 1 }} />
                      <button type="button" data-prompt-action="like" data-prompt-id={item.id} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 12, cursor: 'pointer' }}>收藏</button>
                      <button type="button" data-prompt-action="copy" data-prompt-id={item.id} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 12, cursor: 'pointer' }}>复制</button>
                      <button type="button" data-prompt-action="use" data-prompt-id={item.id} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--accent,#4f8cff)', background: 'var(--accent,#4f8cff)', color: '#fff', fontSize: 12, cursor: 'pointer' }}>去生成</button>
                    </footer>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
