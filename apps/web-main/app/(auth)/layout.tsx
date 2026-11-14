/**
 * Auth route group layout.
 *
 * 登录 / 注册这类"进门之前"的页面不套 AppFrame（左侧边栏 + 顶栏 + 金币条），
 * 否则点「登录」会先跳进应用壳、再在壳里显示表单——看起来像"跑到内容页里登录"。
 * 这里只提供一块中性底，页面自己决定内容。
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="auth-standalone-root">{children}</div>;
}
