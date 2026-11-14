import { AuthModal } from '@/components/marketing/AuthModal';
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
      {/* 头部「登录 / 注册」就地弹层，不再跳到应用壳里的 /login */}
      <AuthModal />
    </>
  );
}
