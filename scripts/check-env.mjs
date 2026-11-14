#!/usr/bin/env node
/**
 * 环境变量清单门禁：比对「源码实际读取的 process.env.X」与「.env.example 列出的」。
 *
 * 为什么需要它：第四轮审核发现 `.env.example` 88 行里没有 `TURNSTILE_SECRET`，
 * 而代码共读 39 个变量、文档只列 24 个。后果不是「文档不全」这么轻 ——
 * 新部署者按文档配完，注册接口恒定 400「人机验证失败」，他唯一的出路是把
 * `SKIP_CAPTCHA=1` 打开，于是把一个安全闸永久关掉。两个缺陷互相放大。
 *
 * 判定：
 *   · 代码在读、文档没写 → 失败（exit 1）。这类变量是「配置漏了就坏」的。
 *   · 文档写了、代码没读 → 只警告。`[文档]` / `[P1]` 标记的变量属于有意记录。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCAN_DIRS = [
  'apps/api/src',
  'apps/api/scripts',
  'apps/api/test',
  'apps/web-main',
  'apps/web-canvas/src',
  'scripts',
];
const SKIP_PATH = /node_modules|[\\/]\.next|[\\/]\.next-build|[\\/]dist[\\/]|[\\/]\.git[\\/]/;
const CODE_EXT = /\.(js|mjs|cjs|ts|tsx)$/;
// 自身要跳过：本文件的注释里就写着 `process.env.X` 作为说明文字，
// 扫进来会凭空多出一个叫 X 的「变量」。
const SELF = path.join(ROOT, 'scripts', 'check-env.mjs');

const used = new Set();

function walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (SKIP_PATH.test(p)) continue;
    if (e.isDirectory()) {
      walk(p);
      continue;
    }
    if (!CODE_EXT.test(e.name) || p === SELF) continue;
    const text = fs.readFileSync(p, 'utf8');
    for (const m of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) used.add(m[1]);
    for (const m of text.matchAll(/process\.env\[['"]([A-Z][A-Z0-9_]*)['"]\]/g)) used.add(m[1]);
  }
}

for (const d of SCAN_DIRS) walk(path.join(ROOT, d));

const envPath = path.join(ROOT, '.env.example');
const envText = fs.readFileSync(envPath, 'utf8');
// 注释掉的 `# NAME=` 也算已文档化：这些都是「默认关闭的开关」，是有意为之
const documented = new Set(
  [...envText.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1])
);

const missing = [...used].filter((x) => !documented.has(x)).sort();
const stale = [...documented].filter((x) => !used.has(x)).sort();

console.log('=== 环境变量清单 ===');
console.log(`  源码读取 ${used.size} 个`);
console.log(`  .env.example 列出 ${documented.size} 个`);

if (stale.length) {
  console.log(`\n  ⚠ 文档有、代码未读 ${stale.length} 个（标 [P1]/[文档] 属正常）`);
  console.log('    ' + stale.join(', '));
}

if (missing.length) {
  console.error(`\n  ✖ 代码在读、文档漏写 ${missing.length} 个（配置漏了就会功能不全或直接坏掉）：`);
  for (const name of missing) console.error(`    - ${name}`);
  console.error('\n  修法：在 .env.example 里补上并写清它管什么、不设会怎样。');
  process.exit(1);
}

console.log('\n  ✓ 所有被读取的环境变量都已文档化');
