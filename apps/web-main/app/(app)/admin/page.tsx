import { cookies } from 'next/headers';
import { backendGet, resolveSession } from '@/lib/server-data';
import { AdminShell } from '@/components/pages/AdminShell';
import { AdminActions } from '@/components/pages/AdminActions';

/**
 * /admin（平台管理台）
 *
 * **等价构建**：线上 `/api/admin/*` 这一域对普通账号**全部只返回 403**（我们没有管理员账号，
 * 观测不到任何管理台响应），因此后端接口与本页都按合理的后台逻辑实现，字段命名对齐线上能观测到的碎片
 * （`admin/users`、`admin/stats`、`admin/daily-report` 的路径名称来自前端产物）。
 *
 * 前端：按标签页**按需取数**（一次只拉当前标签的数据），非管理员直接渲染无权限视图
 * （后端同一请求也会 403，两层都拦）。所有写操作由 `AdminActions` 接线并写审计日志。
 */
export const dynamic = 'force-dynamic';

const TABS = ['overview', 'pages', 'library', 'models', 'content', 'space-intro', 'users', 'pending', 'codes', 'orgs', 'support', 'feedback', 'gen-feedback', 'keys', 'sites', 'providers', 'catalog', 'pricing', 'margin', 'usage', 'payments', 'audit'] as const;
type Tab = (typeof TABS)[number];

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; days?: string; status?: string; from?: string; to?: string; group?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? '') ? (sp.tab as Tab) : 'overview';
  const jar = (await cookies()).toString();
  const session = await resolveSession(jar);

  if (!session.user?.isAdmin) {
    return <AdminShell tab={tab} denied />;
  }

  const data: Record<string, any> = {};
  const take = async (key: string, path: string) => {
    data[key] = await backendGet(path, jar);
  };

  if (tab === 'overview') {
    await Promise.all([
      take('stats', '/api/admin/stats'),
      take('system', '/api/admin/system'),
      take('daily', '/api/admin/daily-report'),
      take('monitor', '/api/admin/monitor'),
    ]);
  } else if (tab === 'pages') {
    await Promise.all([
      take('cmsEntries', '/api/admin/cms/entries'),
      take('cmsRegistry', '/api/admin/cms/registry'),
    ]);
  } else if (tab === 'library') {
    await take('prompts', '/api/admin/prompts');
  } else if (tab === 'models') {
    await take('models', '/api/admin/models');
  } else if (tab === 'content') {
    await take('content', '/api/admin/content');
  } else if (tab === 'users') {
    const qs = new URLSearchParams({ limit: '200' });
    if (sp.from) qs.set('from', sp.from);
    if (sp.to) qs.set('to', sp.to);
    if (sp.group) qs.set('group', sp.group);
    if (sp.sort) qs.set('sort', sp.sort);
    await take('users', `/api/admin/users?${qs.toString()}`);
  } else if (tab === 'pending') {
    await Promise.all([
      take('teamApps', '/api/admin/pending-applications'),
      take('referrals', '/api/admin/referral-passes?status=pending'),
    ]);
  } else if (tab === 'codes') {
    await take('codes', '/api/admin/codes');
  } else if (tab === 'support') {
    await take('support', '/api/admin/support');
  } else if (tab === 'feedback') {
    await take('feedback', '/api/admin/feedback');
  } else if (tab === 'gen-feedback') {
    await take('genFeedback', '/api/admin/gen-feedbacks?limit=100');
  } else if (tab === 'keys') {
    await take('keys', '/api/admin/api-keys');
  } else if (tab === 'sites') {
    await take('sites', '/api/admin/sites');
  } else if (tab === 'orgs') {
    await take('orgs', '/api/admin/orgs');
  } else if (tab === 'providers') {
    await take('providers', '/api/admin/providers');
  } else if (tab === 'catalog') {
    await take('providers', '/api/admin/providers');
  } else if (tab === 'pricing') {
    await take('pricing', '/api/admin/model-pricing');
  } else if (tab === 'margin') {
    await take('margin', `/api/admin/margin?days=${Math.min(365, Math.max(1, Number(sp.days) || 30))}`);
  } else if (tab === 'usage') {
    await take('usage', `/api/admin/api-usage?days=${Math.min(90, Math.max(1, Number(sp.days) || 7))}`);
  } else if (tab === 'payments') {
    await Promise.all([
      take('paymentOrders', `/api/admin/payment-orders?status=${sp.status === 'all' ? 'all' : 'claimed'}`),
      take('paymentQr', '/api/admin/payment-qr'),
    ]);
  } else if (tab === 'audit') {
    await take('audit', '/api/admin/audit?limit=50');
  }

  return (
    <>
      <AdminShell tab={tab} data={data} viewer={session.user?.name ?? ''} permissions={session.user?.adminPermissions ?? []} />
      <AdminActions tab={tab} />
    </>
  );
}

