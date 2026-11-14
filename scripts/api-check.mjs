// 全量 API 路由实测巡检。
//
// 目的：审核反复提到「202 条路由只有 78 个用例」，覆盖率低不是靠补测试用例能解决的——
// 先得知道**哪些路由是坏的**。这个脚本从源码里把所有路由声明抠出来，逐条打真实请求，
// 用状态码判活。它不替代契约测试（契约测试验语义），只做广度扫描：把 500 和意外 404 找出来。
//
// 用法（需 api 已在 3200 跑）：
//   node scripts/api-check.mjs
//   node scripts/api-check.mjs --verbose     打印每条结果
//   node scripts/api-check.mjs --base http://127.0.0.1:3200
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'apps', 'api', 'src');

const args = process.argv.slice(2);
const VERBOSE = args.includes('--verbose');
const baseIdx = args.indexOf('--base');
let BASE = baseIdx >= 0 ? args[baseIdx + 1] : 'http://127.0.0.1:3200';
// --self：自己起一个临时实例（临时库 + 随机端口）再巡检。
// 为什么需要：这条命令原来只能在「本机已经把 api 跑起来」时执行，于是它进不了
// CI、也进不了 verify —— 205 条路由的广度扫描只在有人记得手动跑的时候才发生。
const SELF = args.includes('--self');

// ---------------------------------------------------------------- 1. 抠路由声明
// 路由文件里统一是 `r.get('/xxx', ...)` / `auth.post('/xxx', ...)` 这种形态，
// 前缀由 server.js 的 app.use 决定，所以要一起读出来做拼接。
const ROUTE_RE = /\b(?:r|auth|dev|app|v|u|g|w|n|s|a|c)\s*\.\s*(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g;

// server.js 里的挂载关系：createXxxRouter → app.use('/api/xxx', ...)
const MOUNT_RE = /app\.use\(\s*['"`]([^'"`]+)['"`]\s*,\s*([A-Za-z_$][\w$]*)\s*\)/g;
// 以及函数内部返回的 router：router.get(...) 用的变量名
const FACTORY_RE = /export\s+function\s+(create\w*Router)\s*\([^)]*\)\s*\{/g;

function collect() {
  const out = [];
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) files.push(p);
    }
  };
  walk(SRC);

  // 先建「文件 → 该文件导出的 factory 名」以及「文件内 router 变量名 → 前缀」
  const serverPath = path.join(SRC, 'server.js');
  const serverSrc = fs.existsSync(serverPath) ? fs.readFileSync(serverPath, 'utf8') : '';

  // createAuthRouter({...}) 之类调用里带的挂载点：app.use('/api/auth', authRouter)
  // 简化处理：把 server.js 里出现过的 app.use('<前缀>', <var>) 全部收下，
  // 再按「变量名 ↔ 文件」的 import 关系分配到源文件。
  const mounts = [];
  let m;
  const mountRe = new RegExp(MOUNT_RE);
  while ((m = mountRe.exec(serverSrc))) mounts.push({ prefix: m[1], varName: m[2] });

  // 变量名 → 模块文件（从 import 语句里推）
  const varToFile = new Map();
  const importRe = /import\s+\{([^}]+)\}\s+from\s+['"`](\.\/[^'"`]+|\.\.\/[^'"`]+)['"`]/g;
  while ((m = importRe.exec(serverSrc))) {
    const names = m[1].split(',').map((s) => s.trim().split(/\s+as\s+/).pop().trim()).filter(Boolean);
    const target = path.resolve(path.dirname(serverPath), m[2]);
    for (const n of names) varToFile.set(n, target.endsWith('.js') ? target : `${target}.js`);
  }

  // 每个路由文件：把 <var>.get('/xxx') 里的 '/xxx' 与本文件被挂载的前缀拼起来
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');

    // 找出这个文件对应哪些挂载前缀
    const prefixes = [];
    for (const [varName, file] of varToFile) {
      if (path.resolve(file) !== path.resolve(f)) continue;
      for (const mt of mounts) if (mt.varName === varName) prefixes.push(mt.prefix);
    }
    // routes/auth.js 导出 { auth, dev }，两套前缀；server.js 里是 use('/api/auth', auth)
    // 上面的解析已覆盖（auth 与 dev 都是 import 名）。
    // v1/admin/team 等老文件用内部常量拼前缀，这里补一份兜底映射。
    if (prefixes.length === 0) {
      const base = path.basename(f, '.js');
      const FALLBACK = {
        v1: '/api/v1', admin: '/api/admin', team: '/api/team', content: '/api',
        extra: '/api', notify: '/api', user: '/api/user', generate: '/api/generate',
        workspace: '/api', storage: '/api', auth: '/api/auth',
      };
      if (FALLBACK[base]) prefixes.push(FALLBACK[base]);
    }
    if (prefixes.length === 0) continue;

    const re = new RegExp(ROUTE_RE);
    let rm;
    while ((rm = re.exec(src))) {
      const method = rm[1].toUpperCase();
      const sub = rm[2];
      // 跳过明显不是 API 的（静态文件路径、模板片段）
      if (!sub.startsWith('/')) continue;
      if (sub.includes('${')) continue; // 纯动态拼出来的跳过，没法静态填参
      for (const prefix of prefixes) {
        const full = (prefix.replace(/\/$/, '') + sub).replace(/\/{2,}/g, '/');
        out.push({ method, url: full, file: rel, line: src.slice(0, rm.index).split('\n').length });
      }
    }
  }

  // 去重（同一个路由可能被多个前缀登记）
  const seen = new Set();
  return out.filter((r) => {
    const k = `${r.method} ${r.url}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------------------------------------------------------------- 2. 打请求
// 路径里的 :id / :name 之类换成占位值——目的是「打到处理器」，不是「拿正确数据」，
// 所以 404/400 都算路由活着；只有 5xx 和「404 且 body 是 HTML（说明没匹配到 Express 路由）」才算坏。
function fillParams(url) {
  return url
    .replace(/:[A-Za-z_]\w*/g, 'nonexistent-probe-id')
    .replace(/\*/g, 'probe');
}

const KNOWN_5XX_OK = new Set([
  // 这些路由在「无外部依赖」时会合理地 5xx，不算 bug（probe 阶段记下来，别当失败）
]);

let cookie = '';

async function login() {
  // dev-login 需要 DEV_LOGIN=1；拿不到就用空 cookie 跑「未认证」这一遍
  const r = await fetch(`${BASE}/api/dev/login?email=demo@local.test`, { redirect: 'manual' });
  // 注意：Node 的 fetch 在 redirect:'manual' 时也要用 get('set-cookie') ——
  // getSetCookie() 在这个版本会返回空数组，直接取字符串更可靠。
  const raw = r.headers.getSetCookie?.() ?? [];
  const list = raw.length ? raw : [r.headers.get('set-cookie')].filter(Boolean);
  for (const c of list) {
    for (const part of String(c).split(/,(?=\s*[A-Za-z_][\w-]*=)/)) {
      const kv = part.split(';')[0].trim();
      if (kv.startsWith('wangpai_token=')) cookie = kv;
    }
  }
  return Boolean(cookie);
}

async function probe(route, withAuth) {
  const url = BASE + fillParams(route.url);
  const headers = {};
  if (withAuth && cookie) headers.cookie = cookie;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, {
      method: route.method,
      headers,
      // POST/PUT/PATCH 给个空 JSON，避免因 body 解析直接崩
      body: ['POST', 'PUT', 'PATCH'].includes(route.method) ? '{}' : undefined,
      signal: ctrl.signal,
      redirect: 'manual',
    });
    const text = await r.text();
    const isHtml = /^\s*<(!doctype|html)/i.test(text);
    return { status: r.status, isHtml, len: text.length };
  } catch (e) {
    return { status: 0, isHtml: false, len: 0, err: e.message };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------- 3. 判定
// 这两条会真的改变会话/账号状态，探活时不能打：
//   - /api/auth/logout 会递增 token_version，一旦打中，同一轮后续请求全变 401
//     （第一版就是被这条坑的：68 条路由全报 401，看着像鉴权坏了，其实是自己把票撕了）
//   - DELETE /api/user/profile 是注销账号
const DESTRUCTIVE = new Set(['POST /api/auth/logout', 'DELETE /api/user/profile']);

// SSE 是长连接，永远不会有「响应结束」这个时刻，用普通请求打它只会等到超时。
// 它是否活着由 test-smoke 里专门的一条用例验证。
const STREAMING = new Set(['GET /api/events']);

function verdict(route, res, withAuth) {
  if (res.status === 0) return { ok: false, why: `请求失败：${res.err}` };
  if (res.status >= 500) return { ok: false, why: `${res.status} 服务端错误` };
  // Express 没有匹配路由时默认回 404 + HTML；我们所有 API 都是 JSON，
  // 所以「404 + HTML」= 路由真的不存在（声明了却没挂上，或前缀算错）
  if (res.status === 404 && res.isHtml) return { ok: false, why: '404 HTML —— 路由声明存在但没挂载到该路径' };
  if (withAuth && res.status === 401) return { ok: null, why: '401 需要别的身份/更细权限' };
  return { ok: true, why: `${res.status}` };
}

// ---------------------------------------------------------------- 自举实例
/**
 * 起一个用完即扔的实例：临时目录里建库（schema.sqlite.sql 全量建表）、
 * 塞一份最小种子（一个管理员 + 一个站点 + 团队），再 spawn 服务。
 *
 * 种子刻意最小：probe 只判「5xx」与「404 + HTML」，4xx 一律算通过
 * （401 = 需要更高权限，也单独记 SKIP）。所以这里不需要造业务数据，
 * 只要保证登录能成功、team/admin 路由能进到自己的鉴权分支。
 */
/**
 * 从 `start` 起找一个能真正 bind 的空闲端口。
 *
 * 只"试探性 listen 再关掉"是不够的：Windows 上刚关掉的监听端口可能还处在
 * TIME_WAIT/被别的进程瞬间抢走。这里用一个很短的 bind 探测，失败就 +1 重试，
 * 找不到就抛错 —— 宁可让巡检失败，也不能把 290 次写请求打到别人的服务上。
 */
async function pickFreePort(start, tries = 20) {
  for (let i = 0; i < tries; i += 1) {
    const port = start + i;
    const free = await new Promise((resolve) => {
      const srv = net.createServer();
      srv.unref();
      srv.once('error', () => resolve(false));
      srv.listen(port, '127.0.0.1', () => {
        srv.close(() => resolve(true));
      });
    });
    if (free) return port;
  }
  throw new Error(`从 ${start} 起连续 ${tries} 个端口都被占用，无法启动巡检实例`);
}

async function bootstrap() {
  const { mkdtempSync, rmSync, readFileSync } = await import('node:fs');
  const os = await import('node:os');
  const { spawn } = await import('node:child_process');
  const { DatabaseSync } = await import('node:sqlite');

  const dir = mkdtempSync(path.join(os.tmpdir(), 'wp-apicheck-'));
  const dbFile = path.join(dir, 'check.db');
  const apiRoot = path.join(ROOT, 'apps', 'api');

  const seed = new DatabaseSync(dbFile);
  seed.exec(readFileSync(path.join(apiRoot, 'schema.sqlite.sql'), 'utf8'));
  seed.exec(`PRAGMA foreign_keys = OFF;`);
  seed
    .prepare(
      `INSERT INTO users(id,email,name,password_hash,credits,avatar,is_admin,plan,site_id)
       VALUES(?,?,?,?,?,?,?,?,?)`
    )
    .run('probe-user', 'demo@local.test', 'Demo', 'x', 5000, null, 1, 'pro', 'probe-site');
  seed
    .prepare("INSERT INTO sites(id,slug,name,domain,status) VALUES(?,?,?,?,?)")
    .run('probe-site', 'probe', 'Probe', null, 'active');
  seed
    .prepare('INSERT INTO organizations(id,name,owner_id,credits,status) VALUES(?,?,?,?,?)')
    .run('probe-org', 'Probe Org', 'probe-user', 1000, 'active');
  seed
    .prepare('INSERT INTO team_members(org_id,user_id,role,credit_limit) VALUES(?,?,?,?)')
    .run('probe-org', 'probe-user', 'owner', null);
  seed.close();

  // 端口不能按 pid 取模：撞上残留实例时，290 次写请求会打到别人的服务上
  // （第六轮审核 #17）。改成真探测：从 3290 起逐个试 bind，取第一个空闲的。
  const port = await pickFreePort(3290);
  const srv = spawn(process.execPath, ['src/server.js'], {
    cwd: apiRoot,
    env: {
      ...process.env,
      PORT: String(port),
      DB_DRIVER: 'sqlite',
      SQLITE_PATH: dbFile,
      AUTH_SECRET: 'api-check-probe-secret-api-check',
      NODE_ENV: 'test',
      SKIP_CAPTCHA: '1',
      DEV_LOGIN: '1',
      LOG_DIR: dir,
      LOG_LEVEL: 'error',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let boot = '';
  srv.stdout.on('data', (b) => {
    boot += b;
  });
  srv.stderr.on('data', (b) => {
    boot += b;
  });

  const cleanup = () => {
    try {
      srv.kill();
    } catch {
      /* 已经退了 */
    }
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    } catch {
      /* 文件仍被占用就留给系统 */
    }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => {
    cleanup();
    process.exit(130);
  });

  const t0 = Date.now();
  while (Date.now() - t0 < 45_000) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (r.ok) {
        console.log(`自举实例已就绪：http://127.0.0.1:${port}（临时库 ${dbFile}）`);
        return `http://127.0.0.1:${port}`;
      }
    } catch {
      /* 还没起来 */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  cleanup();
  throw new Error(`自举实例未能在 45 秒内就绪：\n${boot.slice(-2000)}`);
}

// ---------------------------------------------------------------- main
if (SELF) BASE = await bootstrap();

const routes = collect();
console.log(`发现 ${routes.length} 条 API 路由（源码静态提取）`);

const hasLogin = await login();
console.log(hasLogin ? '已通过 /api/dev/login 取得会话 cookie' : '未取得 cookie（DEV_LOGIN 未开），只跑未认证一遍');
console.log('');

const problems = [];
let skippedDestructive = 0;
for (const pass of hasLogin ? [false, true] : [false]) {
  for (const route of routes) {
    if (pass && DESTRUCTIVE.has(`${route.method} ${route.url}`)) {
      skippedDestructive += 1;
      if (VERBOSE) console.log(`  SKIP  [auth] ${route.method.padEnd(6)} ${route.url}  破坏性（会撕票/注销），不探测`);
      continue;
    }
    if (STREAMING.has(`${route.method} ${route.url}`)) {
      if (VERBOSE) console.log(`  SKIP  ${route.method.padEnd(6)} ${route.url}  SSE 长连接，不适用请求-响应探测`);
      continue;
    }
    // 发信类真的会往外发邮件，探活时跳过；只确认它存在于源码里即可
    if (pass && /\/auth\/(send-code|magic-link\/send)$/.test(route.url)) {
      if (VERBOSE) console.log(`  SKIP  [auth] ${route.method.padEnd(6)} ${route.url}  会真实发信，不探测`);
      continue;
    }
    const res = await probe(route, pass);
    const v = verdict(route, res, pass);
    const tag = v.ok === true ? 'OK  ' : v.ok === null ? 'SKIP' : 'FAIL';
    if (VERBOSE) {
      console.log(`  ${tag}  ${pass ? '[auth]' : '[anon]'} ${route.method.padEnd(6)} ${route.url}  ${v.why}`);
    }
    if (v.ok === false) {
      problems.push({ ...route, pass: pass ? 'auth' : 'anon', status: res.status, why: v.why, len: res.len });
    }
  }
}

console.log('');
if (problems.length === 0) {
  console.log(`✓ ${routes.length * (hasLogin ? 2 : 1)} 次请求全部无 5xx、无「404 HTML」`);
  process.exit(0);
}

console.log(`✗ 发现 ${problems.length} 条可疑路由：`);
for (const p of problems) {
  console.log(`  [${p.pass}] ${p.method.padEnd(6)} ${p.url}`);
  console.log(`         ${p.why}   (${p.file}:${p.line})`);
}
process.exit(1);
