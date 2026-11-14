'use client';

import * as React from 'react';

export type Announcement = {
  id: string;
  title: string;
  body: string;
  image?: string | null;
};

const DISMISS_PREFIX = 'wangpai.announcement.';

/**
 * Site announcement window (`网站公告`).
 *
 * The live app opens this Windows-98 style dialog over every application route
 * until the visitor ticks “不再显示”. Structure, geometry, colours and the
 * acknowledgement flow below are taken verbatim from the captured markup
 * (`recon/modal_live_pp.html`); the announcement itself is served by the
 * replica's own `/api/site/announcement` route.
 */
export function SiteAnnouncement() {
  const [notice, setNotice] = React.useState<Announcement | null>(null);
  const [persist, setPersist] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    fetch('/api/site/announcement', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data: { announcement: Announcement | null }) => {
        if (!alive || !data?.announcement) return;
        try {
          if (window.localStorage.getItem(DISMISS_PREFIX + data.announcement.id) === '1') return;
        } catch {
          /* ignore */
        }
        setNotice(data.announcement);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!notice) return null;

  const acknowledge = () => {
    if (persist) {
      try {
        window.localStorage.setItem(DISMISS_PREFIX + notice.id, '1');
      } catch {
        /* ignore */
      }
    }
    setNotice(null);
  };

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
 .announcement-layout { display: flex; flex-direction: column; min-height: 100%; }
 .announcement-layout.has-image { display: grid; grid-template-columns: minmax(0, 1fr) minmax(180px, 42%); gap: 16px; align-items: stretch; }
 .announcement-copy { display: flex; flex-direction: column; min-width: 0; }
 .announcement-image-panel { position: relative; display: flex; align-items: center; justify-content: center; min-width: 0; min-height: 0; overflow: hidden; background: #f5f5f5; border: 1px solid #808080; box-sizing: border-box; padding: 0; border-radius: 0; cursor: zoom-in; }
 .site-announcement-image { display: block; width: 100%; height: 100%; object-fit: contain; }
 .site-announcement-rainbow-text { background-image: linear-gradient(90deg, #ff58ae, #8a5cff, #2fd6d0, #ffb84d, #ff58ae); background-size: 260% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: siteAnnouncementFlow 3.2s ease-in-out infinite; }
 @keyframes siteAnnouncementFlow { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
`,
        }}
      />
      <div
        role="presentation"
        style={{ position: 'fixed', inset: 0, zIndex: 120, display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(0, 0, 0, 0.46)' }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-label="网站公告"
          className="card-container"
          style={{
            width: 'min(560px, -32px + 100vw)',
            height: 'min(420px, -48px + 100vh)',
            overflow: 'hidden',
            background: 'rgb(192, 192, 192)',
            border: '2px outset rgb(192, 192, 192)',
            padding: 2,
            fontFamily: '"MS Sans Serif", Tahoma, sans-serif',
            fontSize: 11,
            boxSizing: 'border-box',
            boxShadow: 'rgba(0, 0, 0, 0.42) 0px 24px 80px',
          }}
        >
          <div
            className="card"
            style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: 'rgb(192, 192, 192)', border: '2px inset rgb(192, 192, 192)', overflow: 'hidden', color: 'rgb(0, 0, 0)', boxSizing: 'border-box' }}
          >
            <div className="card-header" style={{ background: 'rgb(0, 0, 128)', padding: 0, flexShrink: 0, borderBottom: '1px solid rgb(0, 0, 0)' }}>
              <div className="card-tabs" style={{ display: 'flex', alignItems: 'center', background: 'rgb(192, 192, 192)', borderBottom: '1px solid rgb(128, 128, 128)', height: 28 }}>
                <div
                  className="card-tab active"
                  title={notice.title}
                  style={{ padding: '5px 12px', fontSize: 13, color: 'rgb(0, 0, 0)', background: 'rgb(192, 192, 192)', borderWidth: '2px 2px 1px', borderStyle: 'outset outset solid', borderColor: 'rgb(192, 192, 192)', cursor: 'default', height: 27, position: 'relative', zIndex: 2, flex: '1 1 0%', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', boxSizing: 'border-box' }}
                >
                  SanHe AI
                </div>
              </div>
            </div>
            <div
              className="card-body announcement-content"
              style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, overflow: 'auto', padding: '10px 16px 20px 14px', fontFamily: '"MS Sans Serif", Tahoma, "Microsoft YaHei", sans-serif', fontSize: 15, lineHeight: 1.7, background: 'rgb(255, 255, 255)', border: '1px inset rgb(128, 128, 128)', margin: 4, minHeight: 0, color: 'rgb(0, 0, 0)' }}
            >
              <div className={notice.image ? 'announcement-layout has-image' : 'announcement-layout'}>
                <div className="announcement-copy">
                  <div
                    className="announcement-title site-announcement-rainbow-text"
                    style={{ margin: 0, padding: 0, fontSize: 22, lineHeight: 1.35, fontWeight: 700, wordBreak: 'break-word' }}
                  >
                    {notice.title}
                  </div>
                  <div
                    style={{
                      marginTop: 18,
                      fontSize: 17,
                      fontWeight: 500,
                      color: 'rgb(26, 26, 26)',
                      wordBreak: 'break-word',
                      flexGrow: 1,
                      backgroundImage: 'repeating-linear-gradient(transparent, transparent 29px, rgb(217, 226, 239) 29px, rgb(217, 226, 239) 30px)',
                    }}
                  >
                    <p style={{ margin: 0, minHeight: 30, lineHeight: '30px' }}>{notice.body}</p>
                  </div>
                </div>
                {notice.image ? (
                  <div className="announcement-image-panel">
                    {}
                    <img className="site-announcement-image" src={notice.image} alt={notice.title} />
                  </div>
                ) : null}
              </div>
            </div>
            <div
              className="card-footer"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgb(192, 192, 192)', padding: '4px 6px', borderTop: '1px solid rgb(128, 128, 128)', flexShrink: 0, minHeight: 34, gap: 6 }}
            >
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, color: 'rgb(0, 0, 0)', fontSize: 12, cursor: 'pointer', userSelect: 'none' }}>
                <input
                  type="checkbox"
                  checked={persist}
                  onChange={(e) => setPersist(e.target.checked)}
                  style={{ width: 14, height: 14, margin: 0, accentColor: 'rgb(0, 0, 128)', flexShrink: 0 }}
                />
                <span>不再显示</span>
              </label>
              <button
                type="button"
                onClick={acknowledge}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgb(192, 192, 192)', color: 'rgb(0, 0, 0)', border: '2px outset rgb(192, 192, 192)', padding: '0 10px', cursor: 'pointer', fontSize: 12, fontFamily: 'inherit', height: 24, textDecoration: 'none' }}
              >
                收到
              </button>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
