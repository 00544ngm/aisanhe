// 口令策略 —— 注册、改密、管理员重置等所有写入路径共用同一条规则。
//
// 由来（第五轮审核）：routes/user.js 的改密只校验 `length < 8`，而 routes/auth.js
// 的注册要求「≥10 位且同时含字母与数字」。改密是策略降级通道：先注册一个合规口令，
// 再"改"成 8 位纯字母，策略就形同虚设。规则必须只有一个来源，否则迟早再次分叉。

export const MIN_PASSWORD_LENGTH = 10;

/**
 * 校验口令强度。
 * @param {unknown} pw 明文口令
 * @returns {null | string} 合规返回 null，不合规返回可直接给用户的错误文案
 */
export function passwordPolicyError(pw) {
  const s = String(pw ?? '');
  if (s.length < MIN_PASSWORD_LENGTH) return `密码至少 ${MIN_PASSWORD_LENGTH} 位`;
  if (!/[A-Za-z]/.test(s)) return '密码需同时包含字母与数字';
  if (!/[0-9]/.test(s)) return '密码需同时包含字母与数字';
  return null;
}
