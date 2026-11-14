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

export function upstreamFetch(url, options = {}) {
  const dispatcher = proxyFor(url);
  return dispatcher ? proxyFetch(url, { ...options, dispatcher }) : fetch(url, options);
}

/**
 * 指定 host 白名单的版本：用于本身不在 UPSTREAM_PROXY_HOSTS 里、
 * 但必须经代理才能访问的服务（例如 127.0.0.1 之外的 oauth2.googleapis.com）。
 */
export function upstreamFetchFor(url, options = {}, hosts) {
  const dispatcher = proxyFor(url, hosts);
  return dispatcher ? proxyFetch(url, { ...options, dispatcher }) : fetch(url, options);
}
