export const ADMIN_ROLES = Object.freeze({
  /* `owner` 是数据库里 `users.admin_role` 的实际取值（站点拥有者），
     但早期角色表里只有 superadmin/content/support/finance/auditor —— 没有 owner。
     于是 adminPermissionsOf() 对 owner 返回空数组，
     hasAdminPermission() 恒为 false，requireAdmin 对所有非 superadmin 管理员一律 403 ——
     连自己登录管理台都进不去。

     这里把 owner 与 superadmin 等价（都是全权）。保留两个键是为了兼容
     两种写法：DB 里存 owner，代码里也有地方按 superadmin 判断。 */
  owner: ['*'],
  superadmin: ['*'],
  content: ['stats.read', 'system.read', 'cms.read', 'cms.write', 'cms.publish', 'content.read', 'content.write', 'models.read', 'models.write'],
  support: ['stats.read', 'support.read', 'support.write', 'feedback.read', 'feedback.write'],
  finance: ['stats.read', 'users.read', 'users.credits', 'codes.read', 'codes.write', 'orgs.read', 'orgs.write', 'referrals.read', 'referrals.write'],
  auditor: ['stats.read', 'system.read', 'audit.read'],
});

export function adminRoleOf(user) {
  if (!user?.is_admin) return null;
  return user.admin_role || 'superadmin';
}

export function adminPermissionsOf(user) {
  const role = adminRoleOf(user);
  return role ? ADMIN_ROLES[role] || [] : [];
}

export function hasAdminPermission(user, permission) {
  const permissions = adminPermissionsOf(user);
  return permissions.includes('*') || permissions.includes(permission);
}

export function adminPermissionFor(req) {
  const raw = `${req.baseUrl || ''}${req.path || ''}`;
  const path = raw.replace(/^\/api\/admin/, '').replace(/^\/admin/, '') || '/';
  const read = req.method === 'GET';
  if (path.startsWith('/cms')) {
    if (read) return 'cms.read';
    if (/publish|unpublish/.test(path)) return 'cms.publish';
    return 'cms.write';
  }
  if (path.startsWith('/models')) return read ? 'models.read' : 'models.write';
  if (path.startsWith('/content') || path.startsWith('/prompts')) return read ? 'content.read' : 'content.write';
  if (path.startsWith('/users')) {
    if (read) return 'users.read';
    if (path.includes('/credits')) return 'users.credits';
    if (req.body && (Object.hasOwn(req.body, 'isAdmin') || Object.hasOwn(req.body, 'adminRole'))) return 'users.roles';
    return 'users.write';
  }
  if (path.startsWith('/codes')) return read ? 'codes.read' : 'codes.write';
  if (path.startsWith('/orgs')) return read ? 'orgs.read' : 'orgs.write';
  if (path.startsWith('/team-applications') || path.startsWith('/pending-applications')) return read ? 'teams.read' : 'teams.write';
  if (path.startsWith('/referral-passes')) return read ? 'referrals.read' : 'referrals.write';
  if (path.startsWith('/support')) return read ? 'support.read' : 'support.write';
  if (path.startsWith('/feedback') || path.startsWith('/gen-feedbacks')) return read ? 'feedback.read' : 'feedback.write';
  if (path.startsWith('/api-keys')) return read ? 'keys.read' : 'keys.write';
  if (path.startsWith('/sites')) return read ? 'sites.read' : 'sites.write';
  if (path.startsWith('/providers')) return read ? 'providers.read' : 'providers.write';
  if (path.startsWith('/audit')) return 'audit.read';
  if (path.startsWith('/system')) return 'system.read';
  if (path.startsWith('/stats') || path.startsWith('/daily-report')) return 'stats.read';
  return 'admin.full';
}
