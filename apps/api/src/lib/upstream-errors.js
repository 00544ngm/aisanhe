/**
 * 上游错误的分类与用户可见文案。
 *
 * 目的有两个：
 *   1) 决定要不要重试 —— 账号欠费/参数错重试一百次也没用，5xx 才值得再试；
 *   2) 给前端一句人话 —— 不同的失败原因，用户能做的事不一样
 *      （换提示词 / 稍后再试 / 联系客服）。
 *
 * 原则：上游的原始报文只进服务端日志，绝不直接给用户看。
 */

export const ERR = {
  ACCOUNT: 'account',        // 欠费 / 未开通 / 余额不足
  AUTH: 'auth',              // 鉴权失败（key 无效、被禁用）
  BAD_REQUEST: 'bad_request',// 参数不合法、参考图不合规
  CONTENT: 'content',        // 内容不合规（审核拦截）
  NO_CAPACITY: 'no_capacity',// 上游没有可用账号 / 排队已满
  RATE_LIMIT: 'rate_limit',  // 限流
  TIMEOUT: 'timeout',        // 超时
  UPSTREAM: 'upstream',      // 上游 5xx / 故障
  UNKNOWN: 'unknown',
};

/** 每类错误的「是否值得重试」+「给用户看的话」 */
const SPEC = {
  [ERR.ACCOUNT]: { retry: false, user: '该模型暂时不可用，已为你退还积分。请换个模型试试。', level: 'error' },
  [ERR.AUTH]: { retry: false, user: '该模型暂时不可用，已为你退还积分。', level: 'error' },
  [ERR.BAD_REQUEST]: { retry: false, user: '参考素材或参数不符合要求，请调整后重试。已退还积分。', level: 'warn' },
  [ERR.CONTENT]: { retry: false, user: '内容不符合要求，请修改提示词后重试。已退还积分。', level: 'warn' },
  [ERR.NO_CAPACITY]: { retry: true, user: '当前排队较多，正在为你重试…', level: 'warn' },
  [ERR.RATE_LIMIT]: { retry: true, user: '请求过于频繁，正在为你重试…', level: 'warn' },
  [ERR.TIMEOUT]: { retry: true, user: '生成超时，已为你退还积分，可以再试一次。', level: 'warn' },
  [ERR.UPSTREAM]: { retry: true, user: '服务暂时不稳定，正在为你重试…', level: 'warn' },
  [ERR.UNKNOWN]: { retry: true, user: '生成失败，已退还积分，请重试。', level: 'warn' },
};

export function specOf(kind) {
  return SPEC[kind] ?? SPEC[ERR.UNKNOWN];
}

export function isRetryable(kind) {
  return specOf(kind).retry;
}

export function userTextOf(kind) {
  return specOf(kind).user;
}

/**
 * 从上游的 HTTP 状态码 + 响应正文判断错误类型。
 * 上游喜欢在正文里塞 code / message（例如 Volcengine 的 AccountOverdueError），
 * 所以状态码不够用时再看正文里的关键词。
 */
export function classifyUpstream({ status = 0, body = '', kindHint = '' } = {}) {
  const text = String(body || '').toLowerCase();
  const hint = String(kindHint || '').toLowerCase();

  // 正文关键词优先级最高：同一个 403 既可能是欠费也可能是 key 失效
  if (/accountoverdue|overdue|balance|insufficient|欠费|余额不足|未开通|arrears/.test(text + hint)) return ERR.ACCOUNT;
  if (/unauthorized|invalid.?api.?key|invalid.?token|authenticat|鉴权|密钥无效|disabled.?key/.test(text + hint)) return ERR.AUTH;
  if (/no.?available.?account|no.?capacity|当前没有可用账号|排队|queue.?full|busy|繁忙/.test(text + hint)) return ERR.NO_CAPACITY;
  if (/content.?policy|sensitive|risk.?control|审核|不合规|violat/.test(text + hint)) return ERR.CONTENT;
  if (/rate.?limit|too.?many.?requests|限流|频繁/.test(text + hint)) return ERR.RATE_LIMIT;
  if (/timeout|timed.?out|超时/.test(text + hint)) return ERR.TIMEOUT;
  if (/bad.?request|invalid.?parameter|参数|not.?support|不支持|multipart|b64/.test(text + hint)) return ERR.BAD_REQUEST;

  if (status === 401) return ERR.AUTH;
  if (status === 402) return ERR.ACCOUNT;
  if (status === 403) return ERR.AUTH;
  if (status === 400 || status === 422) return ERR.BAD_REQUEST;
  if (status === 429) return ERR.RATE_LIMIT;
  if (status === 408 || status === 504) return ERR.TIMEOUT;
  if (status >= 500) return ERR.UPSTREAM;
  return ERR.UNKNOWN;
}
