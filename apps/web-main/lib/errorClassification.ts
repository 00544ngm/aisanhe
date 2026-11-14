export type ErrorSide = 'user' | 'server' | 'unknown';

export function classifyTaskError(errorText: string): { side: ErrorSide; label: string } {
  const text = String(errorText || '').trim().toLowerCase();
  if (!text) return { side: 'unknown', label: '' };

  const userPatterns = [
    'content_moderated', '审核', '违规', 'sensitive',
    'invalid_reference', 'invalid_request', 'daily_cap_exceeded',
    "won't generate", 'blocked', 'refused', 'safety',
    'invalid api key', 'unauthorized', 'forbidden', 'permission',
    '参数错误', '余额不足',
    ' 401 ', ' 402 ', ' 429 ',
  ];
  const serverPatterns = [
    'upstream_error', 'generation_timeout',
    'timeout', 'timed out', 'provider_unavailable',
    '上游不可用', '服务商繁忙',
    ' 500 ', ' 502 ', ' 503 ', ' 504 ',
    'fetch failed', 'econnreset', 'etimedout', 'socket hang up',
    'econnrefused',
  ];

  for (const pat of userPatterns) {
    if (text.includes(pat)) return { side: 'user', label: '用户原因' };
  }
  for (const pat of serverPatterns) {
    if (text.includes(pat)) return { side: 'server', label: '服务端原因' };
  }
  return { side: 'unknown', label: '' };
}
