/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  /**
   * 不再声明 `eslint.ignoreDuringBuilds: true`。
   *
   * 本 app 实际没有引入 eslint（既无依赖也无配置），那条配置唯一的效果是让构建日志
   * 少一句 "Skipping linting"，反而制造「这里配了 lint」的错觉。
   * 静态检查改走真能跑的门：
   *   corepack pnpm --filter @wangpai/web-main typecheck   # tsc --noEmit
   */
  distDir: process.env.NEXT_DIST_DIR || (process.env.NEXT_BUILD === '1' ? '.next-build' : '.next'),
  /**
   * 生产构建（NEXT_BUILD=1）跳过 ESLint。
   * 构建机只装生产依赖，lint 插件不全（缺 @next/next），本地开发与 CI 仍走
   * `pnpm --filter @wangpai/web-main typecheck` 做静态检查。
   */
  eslint: { ignoreDuringBuilds: process.env.NEXT_BUILD === '1' },
  /**
   * 前后端对接：
   *   /api/* 全部在 beforeFiles 阶段代理到复刻后端（复用线上的 API 契约），
   *   因此本地 app/api/* 的桩不再被命中。设 API_PROXY=0 即可回退到本地桩。
   *
   * 其余路由（含 /media-cache/*、/uploads/* 等静态资源）仍由前端自己提供。
   */
  /**
   * 登录页不进任何缓存层：页面自身是 `export const dynamic = 'force-dynamic'`，
   * Next 会对动态路由发 `Cache-Control: no-store`（实测 /login 响应即此值）。
   * 这里不再重复声明 headers()，避免与框架写的头形成"两处定义、一处生效"的假象。
   */
  async rewrites() {
    const API_BACKEND = process.env.API_BACKEND || 'http://127.0.0.1:3200';
    // 静态媒体也走后端：public/media-cache 与 public/uploads 只是早期快照，
    // 新生成的媒体文件全在 impl/var/{media-cache,uploads} 下，必须由后端提供。
    const staticProxy =
      process.env.API_PROXY === '0'
        ? []
        : [
            { source: '/media-cache/:path*', destination: `${API_BACKEND}/media-cache/:path*` },
            { source: '/uploads/:path*', destination: `${API_BACKEND}/uploads/:path*` },
          ];
    const proxy =
      process.env.API_PROXY === '0'
        ? []
        : [
            // 文档页是前端渲染的（有左侧目录、代码块复制按钮、导航锚点），
            // 必须走 `app/(standalone)/api/v1/docs/page.tsx`。
            // 用负向前瞻把 /api/v1/docs 排除出代理 —— 写成自指的 destination
            // Next 会跳过，所以必须从 source 侧排除。
            {
              source: '/api/:path((?!v1/docs$|reverse$).*)',
              destination: `${API_BACKEND}/api/:path*`,
            },
          ];

    const captured = [];               // 捕获 HTML 直出（当前为空）
    return {
      beforeFiles: [...staticProxy, ...proxy, ...captured.map((r) => ({ source: `/${r}`, destination: `/pages/${r}.html` }))],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;