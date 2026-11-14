import { cookies } from 'next/headers';
import { resolveSession, backendGet } from '@/lib/server-data';
import { TeamContent } from '@/components/pages/TeamContent';
import { TeamInteractive } from '@/components/pages/TeamInteractive';
import { TeamMemberActions } from '@/components/pages/TeamMemberActions';
import { TeamAdminActions } from '@/components/pages/TeamAdminActions';

/**
 * /team
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/team.html`）。
 *
 * **数据来源**：服务端调复刻后端并把 cookie 转发过去。
 *   - `/api/team/overview`  已是成员才返回 200（非成员 403 → null → 渲染申请表单）
 *   - `/api/team/applications`  我的申请
 *   - `/api/team/invites`  仅组织管理员可读（403 → 空）
 * 表单提交与邀请码生成由 TeamInteractive 接线。
 */
export const dynamic = 'force-dynamic';

export default async function Page() {
  const cookieStore = await cookies();
  const jar = cookieStore.toString();

  const session = await resolveSession(jar);
  const [overview, apps, invites, reviewApps, adminMembers] = await Promise.all([
    backendGet<{ org?: unknown }>('/api/team/overview', jar),
    backendGet<{ applications: any[] }>('/api/team/applications', jar),
    backendGet<{ invites: any[] }>('/api/team/invites', jar),
    backendGet<{ applications: any[] }>('/api/team/applications/review?status=pending', jar),
    backendGet<{ members: any[] }>('/api/team/members', jar),
  ]);

  return (
    <>
      <TeamContent
        overview={overview && (overview as any).org ? (overview as any) : null}
        reviewApplications={reviewApps?.applications ?? []}
        adminMembers={adminMembers?.members ?? []}
        applications={apps?.applications ?? []}
        invites={invites?.invites ?? []}
        credits={Math.round(((session.user?.credits ?? 0) / 10) * 10) / 10}
      />
      <TeamInteractive />
      <TeamMemberActions />
      <TeamAdminActions />
    </>
  );
}
