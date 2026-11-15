'use client';

/**
 * 把内部错误翻译成用户看得懂、又不会泄露渠道的文案。
 *
 * 背景：生成失败时原来的卡片直接把 `generations.error` 原文印出来，
 * 里面可能有「王牌 API HTTP 400 {"error":"model not found"...}」这种东西 ——
 * 既暴露我们上游是谁，用户也完全看不懂。
 *
 * 规则：白名单里的（我们自己写给用户的话：提示词过长 / 余额不足…）原样显示，
 * 其余一律给通用文案。详细原因去后台日志看。
 */

const USER_SAFE: RegExp[] = [
  /提示词/,
  /参考图/,
  /余额/,
  /积分/,
  /额度/,
  /上限/,
  /未登录/,
  /已退还/,
  /内容不合规/,
  /文件/,
];

const FALLBACK = '生成失败，已退还积分，请重试';

export function errorText(raw?: string | null): string {
  const text = String(raw || '').trim();
  if (!text) return FALLBACK;
  // 只放行短的、明确的用户向文案；技术错误（含 HTTP/JSON/域名/渠道名）一律兜底
  const technical = /HTTP\s*\d{3}|[{}]|https?:\/\/|[A-Za-z_]+\.[A-Za-z]{2,}|code/i.test(text);
  if (!technical && text.length <= 60 && USER_SAFE.some((re) => re.test(text))) return text;
  return FALLBACK;
}
