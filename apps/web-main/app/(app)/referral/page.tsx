import { cookies } from 'next/headers';
import { resolveSession, backendGet } from '@/lib/server-data';
import { ReferralContent } from '@/components/pages/ReferralContent';
import { ReferralInteractive } from '@/components/pages/ReferralInteractive';

/**
 * /referral（邀请登机牌）
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/referral.html`）。
 *
 * **数据来源**：`/api/referral` 返回这张登机牌的状态
 * （none / pending / approved / rejected + 邀请码 + 返利统计）。
 * 线上未申请账号只能看到空登机牌与「申请签发」表单，其余响应不可观测，
 * 所以后端按等价业务逻辑实现：申请 → 待审 → 管理员签发专属链接 → 2% 返利。
 */
export const dynamic = 'force-dynamic';

export default async function Page() {
  const jar = (await cookies()).toString();
  const [session, ref, cms] = await Promise.all([
    resolveSession(jar),
    backendGet<{ pass: any }>('/api/referral', jar),
    backendGet('/api/cms/referral?locale=zh-CN'),
  ]);

  return (
    <>
      <ReferralContent pass={ref?.pass ?? null} userName={session.user?.name} content={cms?.entries?.hero} />
      <ReferralInteractive />
    </>
  );
}
