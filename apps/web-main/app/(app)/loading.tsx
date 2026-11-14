/**
 * 路由切换骨架屏（服务端渲染期间显示）。
 * 只画形状，不请求数据；配色跟随浅/深主题。
 */
export default function AppLoading() {
  return (
    <div aria-busy="true" aria-label="页面加载中" style={{ padding: '22px 24px 40px' }}>
      <style>{`
        @keyframes appSkelPulse { 0%{opacity:.55} 50%{opacity:1} 100%{opacity:.55} }
        .app-skel-block {
          background: var(--skel-bg, rgba(17,17,17,.07));
          border-radius: 10px;
          animation: appSkelPulse 1.4s ease-in-out infinite;
        }
        [data-theme="dark"] .app-skel-block { background: rgba(255,255,255,.09); }
        @media (prefers-reduced-motion: reduce) { .app-skel-block { animation: none; } }
      `}</style>

      <div className="app-skel-block" style={{ width: 180, height: 22, marginBottom: 18 }} />
      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <div className="app-skel-block" style={{ width: 96, height: 34, borderRadius: 999 }} />
        <div className="app-skel-block" style={{ width: 96, height: 34, borderRadius: 999 }} />
        <div className="app-skel-block" style={{ width: 96, height: 34, borderRadius: 999 }} />
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: 14,
        }}
      >
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="app-skel-block" style={{ aspectRatio: '1 / 1', borderRadius: 14 }} />
            <div className="app-skel-block" style={{ width: '72%', height: 12 }} />
            <div className="app-skel-block" style={{ width: '46%', height: 10 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
