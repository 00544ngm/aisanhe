// 前端调用的 API ↔ 后端声明的路由 交叉核对。
//
// 审核提过「202 条路由只有 78 个用例」，但覆盖率低的反面更值得先查：
// **前端有没有在调一个后端根本不存在的接口**。那种 bug 在页面上表现为
// 按钮点了转圈然后失败，而 tsc 完全管不到（路径是字符串）。
//
// 用法：node scripts/api-crossref.mjs [--verbose]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const VERBOSE = process.argv.includes('--verbose');

// ---------------------------------------------------------------- 1. 后端声明
const API_SRC = path.join(ROOT, 'apps', 'api', 'src');

function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      walk(p, ext, out);
    } else if (ext.some((x) => e.name.endsWith(x))) {
      out.push(p);
    }
  }
  return out;
}

// server.js 里的挂载关系：createXxxRouter 的返回变量 → 前缀
function backendRoutes() {
  const serverPath = path.join(API_SRC, 'server.js');
  const serverSrc = fs.readFileSync(serverPath, 'utf8');

  // import { createFooRouter } from './routes/foo.js'
  const varToFile = new Map();
  let m;
  const importRe = /import\s+\{([^}]+)\}\s+from\s+['"`](\.\/[^'"`]+|\.\.\/[^'"`]+)['"`]/g;
  while ((m = importRe.exec(serverSrc))) {
    const names = m[1].split(',').map((s) => s.trim().split(/\s+as\s+/).pop().trim()).filter(Boolean);
    let target = path.resolve(path.dirname(serverPath), m[2]);
    if (!target.endsWith('.js')) target += '.js';
    for (const n of names) varToFile.set(n, target);
  }

  // app.use('/api/xxx', fooRouter)
  // 注意：本项目里大量挂载是多行的 —— app.use('/api', createGenerateRouter({ ... }))
  // 跨了七八行，单行正则一个也匹配不到（第一版就是这么漏掉 30 个路径的）。
  // 所以按 `app.use(` 切块，在块内找第一个 '/api...' 和 factory/变量名。
  const mounts = new Map(); // 文件 → [前缀]
  const addMount = (file, prefix) => {
    if (!file) return;
    if (!mounts.has(file)) mounts.set(file, []);
    if (!mounts.get(file).includes(prefix)) mounts.get(file).push(prefix);
  };
  const chunks = serverSrc.split(/app\.use\(/).slice(1);
  for (const chunk of chunks) {
    const head = chunk.slice(0, 600); // 一次挂载不会超过这个长度
    const pfx = /^\s*['"`]([^'"`]+)['"`]/.exec(head);
    if (!pfx || !pfx[1].startsWith('/api')) continue;
    const prefix = pfx[1];
    // 右值是 createXxxRouter(...) 或已 import 的变量
    const fac = /,\s*create(\w+Router)\s*\(/.exec(head);
    if (fac) {
      const file = varToFile.get(`create${fac[1]}`);
      addMount(file, prefix);
      continue;
    }
    const v = /,\s*([A-Za-z_$][\w$]*)\s*[,)]/.exec(head);
    if (v) addMount(varToFile.get(v[1]), prefix);
  }
  // server.js 里 `const auth = createAuthRouter(...)` 或
  // `const { auth, dev } = createAuthRouter({...})` 两种写法都要能反查到 factory。
  // 后者是 routes/auth.js 的形态（一次导出两个 router，挂两个前缀），
  // 只处理前一种会把 dev.* 的路由错误归到 auth 前缀下，凭空造出 /api/auth/users。
  for (const [varName, file] of [...varToFile.entries()]) {
    if (!varName.startsWith('create')) continue;
    const single = new RegExp(`const\\s+(\\w+)\\s*=\\s*${varName}\\s*\\(`);
    const sm = single.exec(serverSrc);
    if (sm) varToFile.set(sm[1], file);
    const destructured = new RegExp(`const\\s*\\{([^}]+)\\}\\s*=\\s*${varName}\\s*\\(`);
    const dm = destructured.exec(serverSrc);
    if (dm) {
      for (const part of dm[1].split(',')) {
        const name = part.trim().split(':').pop().trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) varToFile.set(name, file);
      }
    }
  }

  // 兜底：老文件内部自带前缀
  const FALLBACK = {
    'v1.js': ['/api/v1'], 'admin.js': ['/api/admin'], 'team.js': ['/api/team'],
    'content.js': ['/api'], 'extra.js': ['/api'], 'notify.js': ['/api'],
    'user.js': ['/api/user'], 'generate.js': ['/api'], 'workspace.js': ['/api'],
    'storage.js': ['/api'], 'auth.js': ['/api/auth'], 'pipeline.js': [],
  };

  const out = new Map(); // 'METHOD /path' → {file,line}
  // 路由器变量名不止 r/auth/v1 —— 还有 v1、a、ar、cr、mr、docs 等。
  // 用「任意标识符 + .get(」再排除明显不是路由的对象方法，比枚举变量名稳。
  // 排除项是 URL/Headers/Map/FormData 这类同名 API，它们在源码里也会出现 .get(。
  const NOT_ROUTER = new Set([
    'res', 'req', 'headers', 'map', 'buckets', 'formData', 'params', 'searchParams',
    'localStorage', 'sessionStorage', 'cookie', 'store', 'state', 'window', 'document',
    'this', 'e', 'ev', 'event', 'target', 'el', 'node', 'sel', 'q', 'rows', 'cache',
  ]);

  // 一个文件可能导出多个 router（routes/auth.js 同时导出 auth 与 dev），
  // 分别挂在不同前缀下。若只用文件级前缀，`dev.get('/users')` 会被算成
  // `/api/auth/users`（假路由），从而让真正缺失的路径通过检查。
  // 所以先建「文件 → { 变量名 → 前缀 }」，路由里用的变量名对得上就用精确前缀，
  // 对不上（比如工厂内部的 `r`）才退回文件级前缀。
  const varPrefixes = new Map(); // 文件 → Map<varName, prefix[]>
  for (const [prefix, varName] of (() => {
    const pairs = [];
    for (const chunk of serverSrc.split(/app\.use\(/).slice(1)) {
      const head = chunk.slice(0, 600);
      const pfx = /^\s*['"`]([^'"`]+)['"`]/.exec(head);
      if (!pfx || !pfx[1].startsWith('/api')) continue;
      const fac = /,\s*create(\w+Router)\s*\(/.exec(head);
      if (fac) { pairs.push([pfx[1], `create${fac[1]}`]); continue; }
      const v = /,\s*([A-Za-z_$][\w$]*)\s*[,)]/.exec(head);
      if (v) pairs.push([pfx[1], v[1]]);
    }
    return pairs;
  })()) {
    const file = varToFile.get(varName);
    if (!file) continue;
    if (!varPrefixes.has(file)) varPrefixes.set(file, new Map());
    const m2 = varPrefixes.get(file);
    if (!m2.has(varName)) m2.set(varName, []);
    m2.get(varName).push(prefix);
    // 记录「这个文件对应过这个前缀」，供工厂内部变量（r）兜底
    if (!mounts.has(file)) mounts.set(file, []);
    if (!mounts.get(file).includes(prefix)) mounts.get(file).push(prefix);
  }

  const routeRe = /\b([A-Za-z_$][\w$]*)\s*\.\s*(get|post|put|patch|delete|all)\s*\(\s*['"`]([^'"`]+)['"`]/g;
  for (const f of walk(API_SRC, ['.js'])) {
    const src = fs.readFileSync(f, 'utf8');
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    const perVar = varPrefixes.get(path.resolve(f));
    const fileLevel = mounts.get(path.resolve(f)) ?? FALLBACK[path.basename(f)] ?? [];
    if (fileLevel.length === 0 && !perVar) continue;
    routeRe.lastIndex = 0;
    let rm;
    while ((rm = routeRe.exec(src))) {
      if (NOT_ROUTER.has(rm[1])) continue;
      const method = rm[2].toUpperCase();
      const sub = rm[3];
      if (!sub.startsWith('/')) continue;
      // 变量名精确匹配优先；否则退到文件级（工厂内部的 `r` 就走这条）
      const prefixes = perVar?.get(rm[1]) ?? fileLevel;
      if (prefixes.length === 0) continue;
      for (const p of prefixes) {
        const full = (p.replace(/\/$/, '') + sub).replace(/\/{2,}/g, '/');
        out.set(`${method} ${full}`, { file: rel, line: src.slice(0, rm.index).split('\n').length });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- 2. 前端调用
// 抓 `'/api/xxx'`、`` `/api/xxx/${id}` ``、`fetch('/api/xxx')` 等等。
// 只要字符串字面量的开头是 /api/ 就算，模板变量统一替换成 :param。
const FRONTENDS = [
  path.join(ROOT, 'apps', 'web-main'),
  path.join(ROOT, 'apps', 'web-canvas'),
];

const CALL_RE = /['"`](\/api\/[A-Za-z0-9_\-./${}:]*)['"`]/g;

function frontendCalls() {
  const out = [];
  for (const dir of FRONTENDS) {
    for (const f of walk(dir, ['.ts', '.tsx', '.js', '.jsx', '.mjs'])) {
      // 跳过测试与类型声明
      if (/[\\/]__tests__[\\/]|\.test\.|\.spec\.|\.d\.ts$/.test(f)) continue;
      const src = fs.readFileSync(f, 'utf8');
      const rel = path.relative(ROOT, f).replace(/\\/g, '/');
      const re = new RegExp(CALL_RE);
      let m;
      while ((m = re.exec(src))) {
        // 跳过注释里的路径。第一版把 AssetsDetailDialog.tsx:23 的一句
        // 「评论走本地 /api/posts 只读展示」当成真实调用报了出来 —— 注释不是代码。
        const lineStart = src.lastIndexOf('\n', m.index) + 1;
        const before = src.slice(lineStart, m.index);
        if (/\/\/|\/\*|^\s*\*/.test(before)) continue;

        let raw = m[1];
        // 去掉查询串与哈希：路由匹配不关心它们
        raw = raw.split('?')[0].split('#')[0];
        if (raw === '/api' || raw === '/api/') continue;
        // 模板变量 → 通配
        raw = raw.replace(/\$\{[^}]*\}/g, ':p').replace(/\/:p/g, '/:p');
        out.push({ raw, normalized: raw.replace(/\/+$/, ''), file: rel, line: src.slice(0, m.index).split('\n').length });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- 3. 比对
// 把后端路由转成正则：`/api/user/history/:id` → /^\/api\/user\/history\/[^/]+$/
function toRegex(routePath) {
  const body = routePath
    .split('/')
    .map((seg) => {
      if (seg.startsWith(':')) return '[^/]+';
      if (seg === '*') return '.*';
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return new RegExp(`^${body}$`);
}

const backend = backendRoutes();
const backendList = [...backend.entries()].map(([k, v]) => {
  const [method, p] = k.split(' ');
  return { method, path: p, re: toRegex(p), ...v };
});

const calls = frontendCalls();
const unique = new Map();
for (const c of calls) {
  const k = `${c.normalized}`;
  if (!unique.has(k)) unique.set(k, c);
}

const missing = [];
const matched = [];
// 纯前缀（如 `/api/v1`）当前端拿来拼 baseURL 用，本身不代表某条具体路由。
// 后端 `/api/v1` 挂着 docsRouter，前端这样写是合法的，不能算缺失。
const BARE_PREFIX = new Set(['/api', '/api/v1', '/api/v1/']);
for (const [key, c] of unique) {
  if (BARE_PREFIX.has(key)) {
    matched.push({ ...c, backend: '(baseURL 前缀)', backendFile: '—' });
    continue;
  }
  // 前端调用不一定带 method（很多是裸字符串），这里只要**任一**方法能匹配就算存在
  const hit = backendList.find((b) => b.re.test(key));
  if (hit) matched.push({ ...c, backend: `${hit.method} ${hit.path}`, backendFile: `${hit.file}:${hit.line}` });
  else missing.push(c);
}

console.log(`后端路由 ${backend.size} 条，前端引用的 /api 路径 ${unique.size} 个`);
console.log('');

if (VERBOSE) {
  for (const m of matched) console.log(`  OK    ${m.normalized}  →  ${m.backend}`);
  console.log('');
}

if (missing.length === 0) {
  console.log(`✓ 前端引用的 ${unique.size} 个 /api 路径全部能在后端找到对应路由`);
} else {
  console.log(`✗ 有 ${missing.length} 个前端路径在后端找不到：`);
  for (const m of missing) {
    console.log(`  ${m.normalized}`);
    console.log(`      ${m.file}:${m.line}`);
  }
}

// 反向：后端声明但前端从不调用（只做提示，不算错——开放 API / 管理端可能没页面）
const frontendPaths = [...unique.keys()];
const unused = backendList.filter((b) => !frontendPaths.some((p) => b.re.test(p)));
if (unused.length > 0) {
  console.log('');
  console.log(`提示：有 ${unused.length} 条后端路由没有被任何前端代码引用（可能是开放 API 或仅供外部调用）`);
  if (VERBOSE) for (const u of unused.slice(0, 40)) console.log(`  ${u.method.padEnd(6)} ${u.path}   ${u.file}:${u.line}`);
}

process.exit(missing.length === 0 ? 0 : 1);
