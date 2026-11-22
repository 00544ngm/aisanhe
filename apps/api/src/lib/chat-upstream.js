/**
 * OpenAI 兼容的对话上游（/chat 真实回复）。
 *
 * 设计要点：
 *   - 复用 providers 表：只挑 `style = 'openai'` 且凭据环境变量真的存在的行，
 *     Dragon NewAPI 优先、CF 备用域兜底（顺序按 id 写死，不做随机）。
 *   - 只做「OpenAI Chat Completions」这一种线协议；不引入 SDK，避免新增依赖。
 *   - 流式解析 SSE：`data: {...}` / `data: [DONE]`；上游中途出错就把已收到的文本
 *     交回去（由调用方决定是否保留），完全没内容才算失败。
 *   - 不记录 prompt / 回复正文到日志；只回 provider / model / usage。
 */

export const DEFAULT_CHAT_MODEL = 'grok-4.7-build-fast';

/** 允许对话的模型白名单：只放当前上游真实存在且支持文本的模型。 */
export const CHAT_MODELS = new Set([
  'grok-4.7-build-fast',
]);

export function pickChatModel(raw) {
  const model = String(raw || '').trim();
  return CHAT_MODELS.has(model) ? model : DEFAULT_CHAT_MODEL;
}

/** 按 Dragon NewAPI → CF 备用域的顺序准备可用 provider。 */
export async function resolveChatProviders(q) {
  /* 对话/识图走哪些渠道。
   *
   * 原来只收 style='openai'（Dragon 两个），于是识图只有 grok-4.7-build-fast 一个模型可选；
   * 火山 Ark 的 /api/v3 本身也是 OpenAI 兼容的 chat/completions，而且带 doubao-seed-2-x 这一批
   * 原生中文 VLM —— 做「九段式电商视觉分析」比 grok 更对味、也更便宜。
   * 这里把 volcengine 一并纳入，排在 openai 之后作后备（不改变原有优先顺序）。
   */
  const rows = (await q(
    `SELECT * FROM providers WHERE status = 'active' AND style IN ('openai', 'volcengine')
     ORDER BY CASE style WHEN 'openai' THEN 0 ELSE 1 END,
              CASE id WHEN 'provider-newapi' THEN 0 WHEN 'provider-dragon-cf' THEN 1 ELSE 2 END`
  )).rows;
  return rows
    .filter((p) => p.base_url && p.credential_ref && process.env[p.credential_ref])
    .map((p) => ({
      id: p.id,
      baseUrl: String(p.base_url).replace(/\/+$/, ''),
      key: process.env[p.credential_ref],
    }));
}

const clip = (s) => String(s || '').slice(0, 8000);

/** 把内部消息格式转成 OpenAI 的 messages（只保留 user / assistant，取最近 20 条）。 */
export function toUpstreamMessages(rows, pending) {
  const list = rows
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-20)
    .map((m) => ({ role: m.role, content: clip(m.content) }));
  if (pending) list.push({ role: 'user', content: clip(pending) });
  return list;
}

async function readSse(body, onDelta, signal) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let usage = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      let json;
      try {
        json = JSON.parse(payload);
      } catch {
        continue;
      }
      if (json.usage) usage = json.usage;
      const delta = json.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta) {
        text += delta;
        if (signal?.aborted) throw new Error('aborted');
        onDelta(delta);
      }
    }
  }
  return { text, usage };
}

/**
 * 逐个 provider 尝试流式补全；成功返回 { text, usage, provider, model }。
 * 全部失败时抛最后一个错误（调用方负责降级）。
 */
export async function streamChat({ providers, model, messages, onDelta, signal, timeoutMs = 90000, extra }) {
  let lastError = null;
  for (const provider of providers) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const abort = () => ctrl.abort();
    signal?.addEventListener('abort', abort, { once: true });
    try {
      const res = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${provider.key}`,
        },
        body: JSON.stringify({ model, messages, stream: true, temperature: 0.7, ...(extra || {}) }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => '');
        throw new Error(`upstream ${res.status}${detail ? ` ${detail.slice(0, 120)}` : ''}`);
      }
      const { text, usage } = await readSse(res.body, onDelta, ctrl.signal);
      if (!text.trim()) throw new Error('upstream 返回空内容');
      return { text, usage, provider: provider.id, model };
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
  throw lastError ?? new Error('没有可用的对话上游');
}

/** 非流式封装：给 REST 调用方复用同一套 provider 选择与降级。 */
export async function completeChat({ providers, model, messages, signal, extra }) {
  return streamChat({ providers, model, messages, onDelta: () => {}, signal, extra });
}
