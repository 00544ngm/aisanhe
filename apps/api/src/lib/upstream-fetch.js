import { fetch as proxyFetch, ProxyAgent } from 'undici';

let agent = null;
let agentUrl = '';

function proxyFor(url, hostsOverride) {
  const proxyUrl = String(process.env.UPSTREAM_PROXY_URL || '').trim();
  if (!proxyUrl) return null;
  const hostname = new URL(url).hostname.toLowerCase();
  if (['127.0.0.1', 'localhost', '::1'].includes(hostname)) return null;
  const hosts = String(hostsOverride || process.env.UPSTREAM_PROXY_HOSTS || '*')
    .split(',').map((host) => host.trim().toLowerCase()).filter(Boolean);
  const matched = hosts.includes('*') || hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  if (!matched) return null;
  if (!agent || agentUrl !== proxyUrl) {
    agent = new ProxyAgent(proxyUrl);
    agentUrl = proxyUrl;
  }
  return agent;
}

/**
 * 只在「请求根本没送达」时重试的网络错误码。
 *
 * 为什么只重试这些：这些错误意味着 TCP/TLS 握手阶段就失败了，请求体没有被
 * 上游处理，重试不会重复下单。而 5xx、超时后的 abort 都可能已经建单，
 * 交给业务层用 idempotency-key 处理。
 *
 * 背景：artart.icu 走 Cloudflare，Node 首次连接偶尔 10 秒以上握手超时，
 * 紧接着重试 1~2 秒就通。原版 upstreamFetch 一次就放弃，整单直接失败
 * （日志里表现为 "fetch failed"，用户看到「生成失败，已退还积分」）。
 */
const RETRYABLE_CONNECT = new Set([
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
  'ECONNRESET',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

function connectCode(err) {
  let cur = err;
  for (let i = 0; i < 4 && cur; i += 1) {
    const code = String(cur.code || '');
    if (RETRYABLE_CONNECT.has(code)) return code;
    const causeCode = String(cur.cause?.code || '');
    if (RETRYABLE_CONNECT.has(causeCode)) return causeCode;
    cur = cur.cause;
  }
  return '';
}

async function withRetry(run, attempts = 3) {
  let lastErr = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await run();
    } catch (err) {
      lastErr = err;
      const code = connectCode(err);
      if (!code) throw err;                       // 不是连接层错误，别重试
      if (i === attempts - 1) break;
      // 200ms / 600ms 退避，够 Cloudflare 这一跳缓过来
      await new Promise((r) => setTimeout(r, i === 0 ? 200 : 600));
    }
  }
  throw lastErr;
}

export function upstreamFetch(url, options = {}) {
  const dispatcher = proxyFor(url);
  return withRetry(() => (dispatcher ? proxyFetch(url, { ...options, dispatcher }) : fetch(url, options)));
}

/**
 * 指定 host 白名单的版本：用于本身不在 UPSTREAM_PROXY_HOSTS 里、
 * 但必须经代理才能访问的服务（例如 127.0.0.1 之外的 oauth2.googleapis.com）。
 */
export function upstreamFetchFor(url, options = {}, hosts) {
  const dispatcher = proxyFor(url, hosts);
  return withRetry(() => (dispatcher ? proxyFetch(url, { ...options, dispatcher }) : fetch(url, options)));
}
