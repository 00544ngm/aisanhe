/**
 * 404 页。
 *
 * App Router 里 `notFound()` 与「路由根本不匹配」都会落到这个文件。
 * 之前项目没有它，Next 用内建英文页兜底，与中文站点整体观感不一致。
 */
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-6xl font-semibold tracking-tight text-neutral-300">404</p>
      <h1 className="text-xl font-semibold">这个页面不存在</h1>
      <p className="max-w-md text-sm text-neutral-500">
        链接可能已经过期，或者地址写错了。回到首页重新开始吧。
      </p>
      <div className="flex gap-3">
        <Link
          href="/"
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm text-white hover:bg-neutral-800"
        >
          回首页
        </Link>
        <Link
          href="/workspace"
          className="rounded-lg border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-50"
        >
          去工作台
        </Link>
      </div>
    </div>
  );
}
