import fs from 'node:fs';
import path from 'node:path';
import { sendMail } from '../apps/api/src/lib/mailer.js';

/**
 * 巡检脚本：读 /api/health 与 /api/ready，判定告警，落 JSONL，并可选外发。
 *
 * 退出码：0 正常；1 有告警。适合交给计划任务每 5 分钟跑一次。
 *
 * 环境变量：
 *   MONITOR_API_BASE      默认 http://127.0.0.1:3200
 *   MONITOR_QUEUE_PENDING 队列积压阈值，默认 20
 *   MONITOR_TIMEOUT_MS    单次请求超时，默认 5000
 *   ALERT_WEBHOOK_URL     告警外发（POST JSON，兼容飞书/钉钉自定义机器人需自行加壳）
 *   ALERT_EMAIL           告警收件邮箱（同时需要 SMTP_* 配置）
 *   ALERT_COOLDOWN_MIN    同类告警冷却分钟数，默认 30（避免 5 分钟一条刷屏）
 */
const ROOT = path.resolve(import.meta.dirname, '..');
const base = process.env.MONITOR_API_BASE || 'http://127.0.0.1:3200';
const pendingLimit = Math.max(1, Number(process.env.MONITOR_QUEUE_PENDING || 20));
const timeoutMs = Math.max(1000, Number(process.env.MONITOR_TIMEOUT_MS || 5000));
const cooldownMs = Math.max(1, Number(process.env.ALERT_COOLDOWN_MIN || 30)) * 60_000;
const logDir = process.env.MONITOR_LOG_DIR || path.join(ROOT, 'var', 'logs');
const stateFile = path.join(logDir, 'monitor-state.json');
fs.mkdirSync(logDir, { recursive: true });

async function read(pathname) {
  try {
    const response = await fetch(base + pathname, { signal: AbortSignal.timeout(timeoutMs) });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch (error) {
    return { status: 0, body: { error: error?.message || String(error) } };
  }
}

function readState() {
  try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; }
}

async function notify(record, fresh) {
  const text = [
    `SanHe AI 巡检告警：${fresh.join(', ')}`,
    `时间：${record.ts}`,
    `health=${record.health} ready=${record.ready} db=${record.database} cache=${record.cache}`,
    `队列待处理=${record.pending} 支付待确认超时=${record.paymentStale}`,
  ].join('\n');
  const deliveries = [];
  if (process.env.ALERT_WEBHOOK_URL) {
    try {
      const r = await fetch(process.env.ALERT_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, record, alerts: fresh }),
        signal: AbortSignal.timeout(8000),
      });
      deliveries.push(`webhook:${r.status}`);
    } catch (error) {
      deliveries.push(`webhook:error:${error?.message || error}`);
    }
  }
  if (process.env.ALERT_EMAIL) {
    const sent = await sendMail({ to: process.env.ALERT_EMAIL, subject: `[SanHe AI] 巡检告警：${fresh.join(',')}`, text });
    deliveries.push(`mail:${sent.ok ? 'ok' : sent.reason || 'failed'}`);
  }
  return deliveries;
}

const health = await read('/api/health');
const ready = await read('/api/ready');
const pending = Number(ready.body?.queue?.pending || 0) + Number(ready.body?.queue?.running || 0);
const paymentStale = Number(ready.body?.payments?.claimedStale || 0);
const alerts = [];
if (health.status !== 200) alerts.push('api_unhealthy');
if (ready.status !== 200) alerts.push('api_not_ready');
if (ready.body?.database === false) alerts.push('database_unavailable');
if (ready.body?.cache?.configured && !ready.body?.cache?.ready) alerts.push('cache_unavailable');
if (pending > pendingLimit) alerts.push('queue_backlog');
if (paymentStale > 0) alerts.push('payment_stale');

const now = Date.now();
const state = readState();
// 连续失败达到阈值才告警，避免重启/短暂抖动误报
const alertAfter = Math.max(1, Number(process.env.ALERT_AFTER || 2));
const failStreak = alerts.length ? Number(state.__failStreak || 0) + 1 : 0;
const prevStreak = Number(state.__failStreak || 0);
state.__failStreak = failStreak;
const confirmed = failStreak >= alertAfter ? alerts : [];
const fresh = confirmed.filter((key) => {
  const last = Number(state[key] || 0);
  return !last || now - last > cooldownMs;
});
if (fresh.length) {
  for (const key of fresh) state[key] = now;
}
// 已恢复的告警清掉冷却，下次复发立即通知
let stateChanged = fresh.length > 0 || alerts.length === 0 || failStreak !== prevStreak;
for (const key of Object.keys(state)) {
  if (key.startsWith('__')) continue;
  if (!confirmed.includes(key)) { delete state[key]; stateChanged = true; }
}
if (stateChanged) fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));

const record = {
  ts: new Date().toISOString(),
  ok: alerts.length === 0,
  health: health.status,
  ready: ready.status,
  database: ready.body?.database ?? null,
  cache: ready.body?.cache?.ready ?? null,
  mailConfigured: ready.body?.mail?.configured ?? null,
  pending,
  pendingLimit,
  paymentStale,
  alerts,
  confirmed,
  failStreak,
  notified: fresh,
};
if (fresh.length) record.deliveries = await notify(record, fresh);

fs.appendFileSync(path.join(logDir, 'monitor-history.jsonl'), JSON.stringify(record) + '\n');
if (confirmed.length) fs.appendFileSync(path.join(logDir, 'monitor-alerts.jsonl'), JSON.stringify(record) + '\n');
console.log(JSON.stringify(record));
if (confirmed.length) process.exitCode = 1;
