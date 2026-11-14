// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_team.html
//
// 已改造为**数据驱动**：组织概览与「我的申请」由 page.tsx 从复刻后端取好传入
// （/api/team/overview、/api/team/applications）；表单提交交给 TeamInteractive 接线。
// 原有 CSS 类名与 DOM 结构保持不变。
//
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';

type Member = {
  id: string; name?: string; email?: string; avatar?: string;
  role?: string; creditLimit?: number | null;
};
type Overview = {
  org: { id: string; name: string; credits?: number; status?: string; createdAt?: string };
  viewer?: { role?: string; creditLimit?: number | null; isOrgAdmin?: boolean };
  memberCount?: number;
  members?: Member[];
  pendingApplications?: number;
  usage?: { mine?: { generations?: number; creditsSpent?: number }; org?: { generations?: number; creditsSpent?: number } };
};
type Application = {
  id: string; orgName?: string; kind?: string; status?: string;
  reason?: string | null; createdAt?: string; reviewedAt?: string | null;
};

export function TeamContent({
  overview = null,
  applications = [],
  reviewApplications = [],
  adminMembers = [],
  invites = [],
  credits = 0,
}: {
  overview?: Overview | null;
  applications?: Application[];
  reviewApplications?: Array<{ id: string; status?: string; user?: { name?: string; email?: string }; name?: string; email?: string }>;
  adminMembers?: Array<{ user: { id: string; name?: string; email?: string; isManagedMember?: boolean; plan?: string }; role?: string; creditLimit?: number | null; credits?: number }>;
  invites?: Array<{ id: string; code: string; role?: string; usedCount?: number; maxUses?: number; expiresAt?: string; url?: string; revokedAt?: string | null }>;
  credits?: number;
}) {
  const fmt = (iso?: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}年${p(d.getMonth() + 1)}月${p(d.getDate())}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const isMember = !!overview?.org;
  const isAdmin = !!overview?.viewer?.isOrgAdmin;
  const statusText = (s?: string) => (s === 'approved' ? '已通过' : s === 'rejected' ? '已拒绝' : '审核中');
  const liveInvites = (invites || []).filter((i) => !i.revokedAt);

  return (
    <>
      <div className="TeamPage_frame__75ev_">
        <div className="TeamPage_scroll__TUI_L">
          <div className="TeamApplications_panel__EsjZW" style={{ padding: '24px clamp(16px, 3vw, 28px)', width: '100%' }}>
            <div>
              <h1 style={{ fontSize: '26px', margin: '0px 0px 8px' }}>团队一起创作，积分统一管理</h1>
              <p className="TeamApplications_muted__iwiOg">
                开通团队后，主账号可以邀请成员、管理用量。想加入已有团队，可以向管理员索取团队编号后申请。
              </p>
            </div>
            <div className="TeamApplications_notice__EJtx6">
              开通或加入成功后，个人积分全部归入团队。积分只能划入、不能转回；被管理员移出后也不返还。
            </div>

            {isMember ? (
              /* ============ 已是组织成员：真实组织信息 + 成员列表 ============ */
              <>
                <section className="TeamApplications_card__B1Jdx" style={{ display: 'block' }}>
                  <div className="TeamApplications_toolbar__1PhL6">
                    <h2 style={{ fontSize: '17px', margin: '0px' }}>{overview.org.name}</h2>
                    <span className="TeamApplications_muted__iwiOg">
                      我的角色：{overview.viewer?.role === 'owner' ? '所有者' : overview.viewer?.role === 'admin' ? '管理员' : '成员'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', fontSize: 13, margin: '10px 0 4px' }}>
                    <span>团队额度 <strong>{overview.org.credits ?? 0}</strong> 元宝</span>
                    <span>成员 <strong>{overview.memberCount ?? 0}</strong> 人</span>
                    <span>待审申请 <strong>{overview.pendingApplications ?? 0}</strong></span>
                    <span>团队任务 <strong>{overview.usage?.org?.generations ?? 0}</strong> 次</span>
                    <span>团队消耗 <strong>{overview.usage?.org?.creditsSpent ?? 0}</strong> 积分</span>
                    <span>状态 <strong>{overview.org.status === 'active' ? '已开通' : overview.org.status}</strong></span>
                  </div>
                  {overview.viewer?.creditLimit != null && (
                    <p className="TeamApplications_muted__iwiOg">我的额度上限：{overview.viewer.creditLimit} 积分</p>
                  )}
                </section>

                <section className="TeamApplications_card__B1Jdx" style={{ display: 'block' }}>
                  <div className="TeamApplications_toolbar__1PhL6">
                    <h2 style={{ fontSize: '17px', margin: '0px' }}>团队成员</h2>
                  </div>
                  <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
                    {(overview.members || []).map((m) => (
                      <li
                        key={m.id}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0',
                          borderBottom: '1px solid var(--border-subtle)', fontSize: 13,
                        }}
                      >
                        <img
                          src={m.avatar || '/avatars/defaults/2.png'}
                          alt={m.name || ''}
                          width={30}
                          height={30}
                          style={{ borderRadius: '50%' }}
                        />
                        <strong style={{ minWidth: 90 }}>{m.name || '—'}</strong>
                        <span className="TeamApplications_muted__iwiOg" style={{ flex: 1 }}>{m.email}</span>
                        <span>{m.role === 'owner' ? '所有者' : m.role === 'admin' ? '管理员' : '成员'}</span>
                        {isAdmin && m.role !== 'owner' ? (
                          <span style={{ display: 'flex', gap: 6, marginLeft: 8 }}>
                            <button type="button" data-member-action="role" data-member-id={m.id} data-member-role={m.role} style={{ padding: '3px 9px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 11.5, cursor: 'pointer' }}>
                              {m.role === 'admin' ? '降为成员' : '升为管理员'}
                            </button>
                            <button type="button" data-member-action="credit-limit" data-member-id={m.id} data-limit={m.creditLimit ?? ''} style={{ padding: '3px 9px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 11.5, cursor: 'pointer' }}>
                              额度
                            </button>
                            <button type="button" data-member-action="password" data-member-id={m.id} style={{ padding: '3px 9px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 11.5, cursor: 'pointer' }}>
                              重置密码
                            </button>
                            <button type="button" data-member-action="remove" data-member-id={m.id} data-name={m.name || ''} style={{ padding: '3px 9px', borderRadius: 6, border: '1px solid #7a2e2e', background: 'transparent', color: '#ff8787', fontSize: 11.5, cursor: 'pointer' }}>
                              移除
                            </button>
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>

                {isAdmin && (
                  <section className="TeamApplications_card__B1Jdx" style={{ display: 'block' }}>
                    <div className="TeamApplications_toolbar__1PhL6">
                      <h2 style={{ fontSize: '17px', margin: '0px' }}>待审申请（{reviewApplications.length}）</h2>
                    </div>
                    {reviewApplications.length === 0 ? (
                      <p className="TeamApplications_muted__iwiOg">没有待审的加入申请。</p>
                    ) : (
                      <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
                        {reviewApplications.map((a: any) => (
                          <li key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 13 }}>
                            <strong style={{ minWidth: 90 }}>{a.user?.name || a.name || '—'}</strong>
                            <span className="TeamApplications_muted__iwiOg" style={{ flex: 1 }}>{a.user?.email || a.email || ''}</span>
                            <span style={{ fontSize: 11.5, opacity: 0.7 }}>{a.status || 'pending'}</span>
                            <button type="button" data-team-admin="approve-app" data-id={a.id} style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid var(--accent,#4f8cff)', background: 'var(--accent,#4f8cff)', color: '#fff', fontSize: 11.5, cursor: 'pointer' }}>通过</button>
                            <button type="button" data-team-admin="reject-app" data-id={a.id} style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid #7a2e2e', background: 'transparent', color: '#ff8787', fontSize: 11.5, cursor: 'pointer' }}>拒绝</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {isAdmin && (
                  <section className="TeamApplications_card__B1Jdx" style={{ display: 'block' }}>
                    <div className="TeamApplications_toolbar__1PhL6">
                      <h2 style={{ fontSize: '17px', margin: '0px' }}>受管成员（{adminMembers.filter((m: any) => m.user?.isManagedMember).length}）</h2>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
                      <input id="managed-name" placeholder="姓名" style={{ height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 12.5, width: 110 }} />
                      <input id="managed-email" placeholder="邮箱" style={{ height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 12.5, width: 180 }} />
                      <input id="managed-password" placeholder="初始密码（≥8 位）" type="password" style={{ height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 12.5, width: 150 }} />
                      <button type="button" data-team-admin="create-managed" style={{ height: 32, padding: '0 14px', borderRadius: 8, border: '1px solid var(--accent,#4f8cff)', background: 'var(--accent,#4f8cff)', color: '#fff', fontSize: 12.5, cursor: 'pointer' }}>添加</button>
                      <span data-team-msg style={{ fontSize: 12, color: 'var(--text-secondary)', alignSelf: 'center' }}></span>
                    </div>
                    <ul style={{ listStyle: 'none', margin: '4px 0 0', padding: 0 }}>
                      {adminMembers.filter((mm: any) => mm.user?.isManagedMember).map((mm: any) => (
                        <li key={mm.user.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 13 }}>
                          <strong style={{ minWidth: 90 }}>{mm.user.name}</strong>
                          <span className="TeamApplications_muted__iwiOg" style={{ flex: 1 }}>{mm.user.email}</span>
                          <button type="button" data-team-admin="reset-managed" data-id={mm.user.id} style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 11.5, cursor: 'pointer' }}>重置密码</button>
                          <button type="button" data-team-admin="remove-managed" data-id={mm.user.id} data-name={mm.user.name} style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid #7a2e2e', background: 'transparent', color: '#ff8787', fontSize: 11.5, cursor: 'pointer' }}>移除</button>
                        </li>
                      ))}
                      {adminMembers.filter((mm: any) => mm.user?.isManagedMember).length === 0 && (
                        <p className="TeamApplications_muted__iwiOg">还没有受管成员。受管成员由管理员代建，密码也由管理员设置。</p>
                      )}
                    </ul>
                  </section>
                )}

                {isAdmin && (
                  <section className="TeamApplications_card__B1Jdx" style={{ display: 'block' }}>
                    <div className="TeamApplications_toolbar__1PhL6">
                      <h2 style={{ fontSize: '17px', margin: '0px' }}>团队兑换</h2>
                    </div>
                    <p className="TeamApplications_muted__iwiOg">用兑换码给团队加积分（只有团队管理员可用）。</p>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <input id="team-redeem-code" placeholder="输入兑换码" style={{ height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'inherit', fontSize: 12.5, width: 220 }} />
                      <button type="button" data-team-admin="team-redeem" style={{ height: 32, padding: '0 14px', borderRadius: 8, border: '1px solid var(--accent,#4f8cff)', background: 'var(--accent,#4f8cff)', color: '#fff', fontSize: 12.5, cursor: 'pointer' }}>兑换</button>
                      <span data-team-msg style={{ fontSize: 12, color: 'var(--text-secondary)', alignSelf: 'center' }}></span>
                    </div>
                  </section>
                )}

                {isAdmin && (
                  <section className="TeamApplications_card__B1Jdx" style={{ display: 'block' }}>
                    <div className="TeamApplications_toolbar__1PhL6">
                      <h2 style={{ fontSize: '17px', margin: '0px' }}>邀请成员</h2>
                      <button className="TeamApplications_button__Va6IU TeamApplications_primary__cNbCr" id="team-create-invite">
                        生成邀请码
                      </button>
                    </div>
                    {liveInvites.length === 0 ? (
                      <p className="TeamApplications_muted__iwiOg">还没有有效的邀请码。</p>
                    ) : (
                      <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
                        {liveInvites.map((i) => (
                          <li key={i.id} style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 13 }}>
                            <code style={{ flex: 1 }}>{i.code}</code>
                            <span>{i.usedCount ?? 0}/{i.maxUses ?? 1}</span>
                            <span className="TeamApplications_muted__iwiOg">有效至 {fmt(i.expiresAt)}</span>
                            <button type="button" data-invite-action="revoke" data-invite-id={i.id} style={{ padding: '3px 9px', borderRadius: 6, border: '1px solid #7a2e2e', background: 'transparent', color: '#ff8787', fontSize: 11.5, cursor: 'pointer' }}>
                              撤销
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </>
            ) : (
              /* ============ 还不是成员：申请表单 ============ */
              <section className="TeamApplications_card__B1Jdx TeamApplications_form__PyV4a">
                <div className="TeamApplications_toolbar__1PhL6">
                  <button className="TeamApplications_button__Va6IU TeamApplications_primary__cNbCr" id="team-open-btn" data-mode="open">
                    申请开通团队
                  </button>
                  <button className="TeamApplications_button__Va6IU " id="team-join-btn" data-mode="join">
                    申请加入团队
                  </button>
                </div>
                <label className="TeamApplications_label__4bkl9">
                  <span id="team-name-label">团队名称</span>
                  <input
                    className="TeamApplications_input__sDBR4"
                    id="team-name"
                    maxLength={80}
                    placeholder="例如：星河工作室"
                    defaultValue=""
                  />
                </label>
                <label className="TeamApplications_label__4bkl9">
                  申请说明（可选）
                  <textarea className="TeamApplications_input__sDBR4" id="team-reason" maxLength={500} rows={3}></textarea>
                </label>
                <div className="TeamApplications_muted__iwiOg">
                  当前个人积分：{credits} 元宝。审核通过时按实际余额划入。
                </div>
                <button className="TeamApplications_button__Va6IU TeamApplications_primary__cNbCr" id="team-submit" data-mode="open">
                  提交申请
                </button>
                <div className="TeamApplications_muted__iwiOg" id="team-form-msg" style={{ minHeight: 18 }}></div>
              </section>
            )}

            <section className="TeamApplications_card__B1Jdx" style={{ display: 'block' }}>
              <div className="TeamApplications_toolbar__1PhL6">
                <h2 style={{ fontSize: '17px', margin: '0px' }}>我的申请</h2>
                <button className="TeamApplications_button__Va6IU" id="team-refresh">刷新状态</button>
              </div>
              {applications.length === 0 ? (
                <p className="TeamApplications_muted__iwiOg">还没有提交过申请</p>
              ) : (
                <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
                  {applications.map((a) => (
                    <li
                      key={a.id}
                      style={{
                        display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap',
                        padding: '9px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: 13,
                      }}
                    >
                      <strong style={{ minWidth: 100 }}>{a.orgName || '—'}</strong>
                      <span className="TeamApplications_muted__iwiOg">{a.kind === 'open' ? '开通申请' : '加入申请'}</span>
                      <span>{statusText(a.status)}</span>
                      <span className="TeamApplications_muted__iwiOg">提交于 {fmt(a.createdAt)}</span>
                      {a.reviewedAt && <span className="TeamApplications_muted__iwiOg">审核于 {fmt(a.reviewedAt)}</span>}
                      {a.reason && <span className="TeamApplications_muted__iwiOg" style={{ flexBasis: '100%' }}>说明：{a.reason}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
