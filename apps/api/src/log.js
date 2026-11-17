/**
 * 结构化日志（融合计划 §9）
 *
 * 设计约束：
 *   1. 零依赖 —— 不引 pino/winston，只靠 node:fs。
 *   2. 双通道 —— stdout 给人看（dev 友好），文件写 JSONL（给机器检索）。
 *   3. 一行一条 —— 每条日志是独立的 JSON 对象，便于 grep / jq / 后续接采集。
 *   4. 按大小轮转 —— 超过 LOG_MAX_MB 就改名归档，超过 LOG_KEEP_DAYS 天就删。
 *
 * 环境变量：
 *   LOG_LEVEL      debug | info | warn | error   （默认 info）
 *   LOG_DIR        日志目录                      （默认 <repo>/var/logs）
 *   LOG_MAX_MB     单文件上限 MB                 （默认 16）
 *   LOG_KEEP_DAYS  归档保留天数                  （默认 7）
 *   LOG_STDOUT     '0' 关闭 stdout 输出          （默认开）
 *
 * 用法：
 *   import { log } from './log.js';
 *   log.info('server.start', { port: 3200, driver: 'sqlite' });
 *   log.error('pipeline.download.failed', { genId, err: e.message });
 */
import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';

const requestContext = new AsyncLocalStorage();
export const runWithRequestContext = (context, fn) => requestContext.run(context, fn);

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const LEVEL_NAME = (process.env.LOG_LEVEL || 'info').toLowerCase();
const THRESHOLD = LEVELS[LEVEL_NAME] ?? LEVELS.info;

const LOG_DIR =
  /* 和其它模块一致：src/../../var/logs = apps/var/logs。
     原来多一层，日志落到 <repo>/var/logs，和 out/err 日志分居两地。 */
  process.env.LOG_DIR || path.join(import.meta.dirname, '..', '..', 'var', 'logs');
const MAX_BYTES = Math.max(1, Number(process.env.LOG_MAX_MB || 16)) * 1024 * 1024;
const KEEP_DAYS = Math.max(1, Number(process.env.LOG_KEEP_DAYS || 7));
const TO_STDOUT = process.env.LOG_STDOUT !== '0';

const FILE = path.join(LOG_DIR, 'api.log.jsonl');
let fileReady = false;
let writtenBytes = 0;

/**
 * 异步落盘队列。
 *
 * 为什么不用 appendFileSync：它在请求路径上是同步阻塞的 —— 每个请求至少写一条访问日志，
 * 磁盘一抖动，接口 p95 直接跟着抖。这里用「排队 + 微批 + setImmediate」：
 * 同一 tick 内产生的多条日志合并成一次 appendFile，调用方零等待。
 *
 * 一致性取舍：进程被 kill -9 时队列里最多丢一个 tick 的日志；正常退出由
 * flushSync()（挂在 exit/SIGINT/SIGTERM 上）兜住。日志允许丢最后几条，
 * 但不能为了不丢而把延迟打进业务请求。
 */
const queue = [];
let flushScheduled = false;
let flushing = false;

function flushQueue() {
  flushScheduled = false;
  if (flushing || queue.length === 0) return;
  flushing = true;
  const chunk = queue.join('');
  queue.length = 0;
  fs.appendFile(FILE, chunk, (err) => {
    flushing = false;
    if (err) {
      // 磁盘满/权限问题：这条丢掉，stdout 已经输出过了，不能反过来影响业务
      return;
    }
    if (queue.length > 0) scheduleFlush();
  });
}

function scheduleFlush() {
  if (flushScheduled) return;
  flushScheduled = true;
  setImmediate(flushQueue);
}

/** 同步兜底：只在进程退出路径调用，保证已产生的日志尽量落盘 */
function flushSync() {
  if (queue.length === 0) return;
  const chunk = queue.join('');
  queue.length = 0;
  try {
    fs.appendFileSync(FILE, chunk);
  } catch {
    /* 退出路径上失败也无法补救 */
  }
}

// 只挂 exit：SIGINT/SIGTERM 的默认行为要留给应用自己决定（优雅关闭、断连等），
// 这里抢注信号处理器会把业务的关闭逻辑顶掉。exit 事件里只能做同步操作，正好够 flush。
process.once('exit', flushSync);

export { flushSync };


function ensureFile() {
  if (fileReady) return true;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    if (fs.existsSync(FILE)) writtenBytes = fs.statSync(FILE).size;
    fileReady = true;
    return true;
  } catch {
    // 日志写不了不能拖垮业务 —— 静默降级成只走 stdout
    fileReady = false;
    return false;
  }
}

/** 超过阈值就把当前文件挪成带时间戳的归档，然后重新开始计数 */
function rotateIfNeeded(nextBytes) {
  if (writtenBytes + nextBytes <= MAX_BYTES) return;
  try {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.renameSync(FILE, path.join(LOG_DIR, `api.log.${stamp}.jsonl`));
    writtenBytes = 0;
  } catch {
    /* 改名失败就继续写原文件，宁可超大也不丢日志 */
  }
}

/** 删掉超过保留期的归档 */
function pruneOldArchives() {
  if (!fileReady) return;
  const cutoff = Date.now() - KEEP_DAYS * 86400_000;
  let names = [];
  try {
    names = fs.readdirSync(LOG_DIR);
  } catch {
    return;
  }
  for (const name of names) {
    if (!/^api\.log\..+\.jsonl$/.test(name)) continue;
    const full = path.join(LOG_DIR, name);
    try {
      if (fs.statSync(full).mtimeMs < cutoff) fs.unlinkSync(full);
    } catch {
      /* 单个文件删不掉不影响其它 */
    }
  }
}

function fmt(obj, level, msg, fields) {
  const head = `${obj.ts} ${level.toUpperCase().padEnd(5)} ${msg}`;
  if (!fields || typeof fields !== 'object') return head;

  const extra = Object.entries(fields)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => {
      if (v instanceof Error) return `${k}=${v.name}: ${v.message}`;
      if (typeof v === 'object') {
        try {
          return `${k}=${JSON.stringify(v)}`;
        } catch {
          return `${k}=[unserializable]`;
        }
      }
      return `${k}=${v}`;
    });
  return extra.length ? `${head}  ${extra.join(' ')}` : head;
}

function emit(level, msg, fields) {
  if (LEVELS[level] < THRESHOLD) return;

  // 允许 log.error('msg', err.message) 这种老式调用 —— 标量收进 detail，
  // 避免从 console.* 机械迁移时把第二参数悄悄丢掉。
  let bag = fields;
  if (bag !== undefined && (typeof bag !== 'object' || bag === null)) {
    bag = { detail: bag };
  }

  // 先脱敏再分流：stdout 与 JSONL 用的必须是同一份已脱敏数据，
  // 否则「文件里干净、控制台里全裸」，容器环境下控制台才是被采集的那个。
  const safe = bag ? normalize(bag) : {};
  const context = requestContext.getStore() || {};
  const obj = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...context,
    ...safe,
  };

  if (TO_STDOUT) {
    const line = fmt(obj, level, msg, { ...context, ...safe });
    // error/warn 走 stderr，便于 shell 里 `2>` 单独收集
    if (level === 'error' || level === 'warn') console.error(line);
    else console.log(line);
  }

  if (!ensureFile()) return;
  let payload;
  try {
    payload = JSON.stringify(obj) + '\n';
  } catch {
    payload = JSON.stringify({ ts: obj.ts, level, msg, note: 'fields-not-serializable' }) + '\n';
  }
  const bytes = Buffer.byteLength(payload);
  rotateIfNeeded(bytes);
  // 异步落盘：appendFileSync 会阻塞事件循环，请求路径上一旦被调用（每个请求都有访问日志），
  // 磁盘抖动会直接变成接口延迟。这里改成「排队 + 微批」：同一 tick 的多条日志合并成一次 append，
  // 累积期间不阻塞调用方。进程退出前用 flushSync 兜住未落盘的部分。
  queue.push(payload);
  writtenBytes += bytes;
  scheduleFlush();
}

/**
 * 敏感字段脱敏（计划 §9 要求「脱敏在 logger 层统一做」）。
 *
 * 为什么必须在 logger 层而不是调用点：调用点有几十处，靠人记住脱敏迟早漏一个，
 * 而漏的那一个往往正是 `log.warn('auth.login.failed', { email, ip })` 这种
 * 每个失败登录都触发的高频日志 —— 一次泄露就是全量用户邮箱进日志文件。
 *
 * 规则：
 *   · 键名命中 password / token / secret / cookie / authorization 等 → 整个值替换成 ***
 *   · 字符串值里的邮箱 → 保留首字符与域名（a***@example.com），既能排障又不成清单
 *   · 字符串值里的 API key（wp_live_* / sk-*）→ 只留前 6 位
 *   · 11 位手机号 → 138****5678
 */
const SECRET_KEY = /(password|passwd|pwd|token|secret|authorization|cookie|credential|apikey|api_key|keyhash|key_hash)/i;
const EMAIL_RE = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*(@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const APIKEY_RE = /\b((?:wp_live_|wp_test_|sk-)[A-Za-z0-9_-]{0,6})[A-Za-z0-9_-]{6,}/g;
const PHONE_RE = /\b(1[3-9]\d)\d{4}(\d{4})\b/g;

export function redactString(s) {
  return s
    .replace(EMAIL_RE, '$1***$2')
    .replace(APIKEY_RE, '$1…')
    .replace(PHONE_RE, '$1****$2');
}

function redactValue(key, value) {
  if (SECRET_KEY.test(key)) return '***';
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'string' ? redactString(v) : v));
  return value;
}

/** Error 实例不是可枚举的，JSON 里会变成 {}，这里展开成可读字段 */
function normalize(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v instanceof Error) {
      out[k] = {
        name: v.name,
        message: redactString(v.message),
        stack: v.stack?.split('\n').slice(0, 4).join(' | '),
      };
    } else {
      out[k] = redactValue(k, v);
    }
  }
  return out;
}

export const log = {
  level: LEVEL_NAME,
  debug: (msg, fields) => emit('debug', msg, fields),
  info: (msg, fields) => emit('info', msg, fields),
  warn: (msg, fields) => emit('warn', msg, fields),
  error: (msg, fields) => emit('error', msg, fields),
  /** 手动触发一次归档清理，供启动时调用 */
  prune: () => {
    ensureFile();
    pruneOldArchives();
  },
  /** 测试用：当前日志文件路径 */
  file: FILE,
};

/**
 * 兜底：未捕获异常和未处理 Promise 也必须进日志，
 * 否则生产上「进程莫名其妙退出」将无迹可查。
 *
 * 两者策略必须不同（第六轮审核 #10）：
 *
 * - uncaughtException：进程状态已经不可信 —— 可能停在「事务已 BEGIN 未 COMMIT」
 *   「响应头已发一半」这类中间态上，继续服务只会把错误放大成挂死的请求。
 *   Node 官方也建议此时退出，交给进程管理器重启。
 *   实测过代价：某个路由漏了变量（REGISTER_WINDOW_MS）时，异常被旧版吞掉，
 *   客户端看到的是**请求永久挂起**而不是 500，排查了两轮才发现。
 *
 * - unhandledRejection：本项目的 async 路由没有统一 try/catch 包装
 *   （Express 4 不接管 async 函数的 reject），所以**每一次路由内抛错**都会走到
 *   这里。若在此退出，一个 500 会变成整站进程重启 —— 那比吞掉更糟。
 *
 * 需要严格模式时设 CRASH_EXIT=1（uncaughtException 无论如何都退出）。
 */
export function installCrashHandlers() {
  process.on('uncaughtException', (err) => {
    log.error('process.uncaughtException', { err });
    flushSync();
    process.exit(1);
  });
  process.on('unhandledRejection', (reason) => {
    log.error('process.unhandledRejection', {
      err: reason instanceof Error ? reason : new Error(String(reason)),
    });
    if (process.env.CRASH_EXIT === '1') {
      flushSync();
      process.exit(1);
    }
  });
}
