'use client';

/**
 * 根布局级错误边界。
 *
 * `app/error.tsx` 兜不住 `app/layout.tsx` 自身的错误（那时 React 树还没成形），
 * 这一层才兜得住。它必须自带 <html>/<body>，因为没有外层布局可继承。
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body style={{ margin: 0, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' }}>
        <div
          style={{
            display: 'flex',
            minHeight: '100vh',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            padding: '0 24px',
            textAlign: 'center',
          }}
        >
          <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>应用没能启动</h1>
          <p style={{ maxWidth: 420, fontSize: 14, color: '#666', margin: 0 }}>
            页面在加载最外层时出错了。可以重试一次；仍然失败请把下面的编号反馈给支持。
          </p>
          {error?.digest ? (
            <code style={{ fontSize: 12, color: '#888', background: '#f5f5f5', padding: '4px 8px', borderRadius: 6 }}>
              {error.digest}
            </code>
          ) : null}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              cursor: 'pointer',
              border: 0,
              borderRadius: 8,
              background: '#171717',
              color: '#fff',
              padding: '8px 16px',
              fontSize: 14,
            }}
          >
            重试
          </button>
        </div>
      </body>
    </html>
  );
}
