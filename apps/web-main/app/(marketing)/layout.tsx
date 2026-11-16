import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { backendGet } from '@/lib/server-data';

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const [navigation, global] = await Promise.all([
    backendGet('/api/cms/navigation?locale=zh-CN'),
    backendGet('/api/cms/global?locale=zh-CN'),
  ]);
  return (
    <>
      <SiteHeader content={navigation?.entries?.main} />
      {children}
      <SiteFooter content={global?.entries?.footer} />
      {/* 登录弹层已下线。头部「登录 / 注册」现在直接跳 /login（左表单 + 右视频），
          通过 lib/auth-modal.ts 的 openAuth()。这里不再需要弹窗宿主。 */}
    </>
  );
}
