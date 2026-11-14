import crypto from 'node:crypto';
import Redis from 'ioredis';
import { log } from '../log.js';

let client = null;
let connecting = null;
let lastError = null;
let lastWarning = 0;

const SCRIPT = `
  redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
  if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then return 0 end
  redis.call('ZADD', KEYS[1], ARGV[2], ARGV[4])
  redis.call('PEXPIRE', KEYS[1], ARGV[5])
  return 1
`;

async function connection() {
  if (!process.env.REDIS_URL) return null;
  if (client?.status === 'ready') return client;
  if (connecting) return connecting;
  if (!client) {
    client = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (times) => Math.min(times * 250, 3000),
    });
    client.on('error', (error) => { lastError = error?.message || String(error); });
  }
  connecting = client.connect()
    .then(() => { lastError = null; return client; })
    .catch((error) => {
      lastError = error?.message || String(error);
      throw error;
    })
    .finally(() => { connecting = null; });
  return connecting;
}

export async function sharedRateLimit({ bucket, key, max, windowMs }, localFallback) {
  if (!process.env.REDIS_URL) return localFallback();
  const hashed = crypto.createHash('sha256').update(String(key)).digest('hex');
  const prefix = process.env.RATE_LIMIT_PREFIX || 'wangpai';
  const redisKey = `${prefix}:rate:${bucket}:${hashed}`;
  try {
    const redis = await connection();
    const now = Date.now();
    const result = await redis.eval(
      SCRIPT, 1, redisKey, now - windowMs, now, Math.max(1, Number(max) || 1),
      crypto.randomUUID(), Math.max(1000, windowMs),
    );
    return Number(result) === 1;
  } catch (error) {
    lastError = error?.message || String(error);
    if (Date.now() - lastWarning > 30_000) {
      lastWarning = Date.now();
      log.warn('ratelimit.redis.failed', { bucket, message: lastError });
    }
    const allowFallback = process.env.NODE_ENV !== 'production' && process.env.RATE_LIMIT_FAILURE_OPEN === '1';
    return allowFallback ? localFallback() : false;
  }
}

export function sharedRateLimitStatus() {
  return {
    configured: Boolean(process.env.REDIS_URL),
    ready: client?.status === 'ready',
    error: lastError,
    failureMode: process.env.NODE_ENV === 'production' || process.env.RATE_LIMIT_FAILURE_OPEN !== '1' ? 'closed' : 'open',
  };
}

export async function checkSharedRateLimit() {
  if (!process.env.REDIS_URL) return sharedRateLimitStatus();
  try {
    const redis = await connection();
    await redis.ping();
    lastError = null;
  } catch (error) {
    lastError = error?.message || String(error);
  }
  return sharedRateLimitStatus();
}

export async function closeSharedRateLimit() {
  const current = client;
  client = null;
  connecting = null;
  if (current && current.status !== 'end') current.disconnect();
}
