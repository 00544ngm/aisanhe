'use client';

/**
 * 全局错误边界。
 *
 * Next.js App Router 里 `app/error.tsx` 会接住「本段路由树内未捕获的渲染/加载错误」，
 * 比把整页打成白屏好得多：至少用户能看到一句人话 + 一个重试按钮。
 *
 * 注意：它必须是 client component（要用 reset()），且不能捕获 app/layout.tsx 自身的错误
 * —— 那一层由 `app/global-error.tsx` 兜底。
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-xl font-semibold">页面出了点问题</h1>
      <p className="max-w-md text-sm text-neutral-500">
        这一步没能完成。可以重试一次；如果一直失败，请把下面的错误编号反馈给支持。
      </p>
      {error?.digest ? (
        <code className="rounded bg-neutral-100 px-2 py-1 text-xs text-neutral-600">
          {error.digest}
        </code>
      ) : null}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm text-white hover:bg-neutral-800"
        >
          重试
        </button>
        <a
          href="/"
          className="rounded-lg border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-50"
        >
          回首页
        </a>
      </div>
    </div>
  );
}
