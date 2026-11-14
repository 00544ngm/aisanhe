// 质量门：校验 SQLite 与 PG 两份 schema 的外键声明是否一致，并检查存量库的孤儿引用。
//
// 为什么需要：两份 schema 长期漂移 —— 曾经 PG 版 21 张表带 REFERENCES、SQLite 版 0 张，
// 同一份业务代码在两种驱动下拿到不同的约束语义。这个脚本把差异变成可执行断言。
//
// 用法：
//   node scripts/check-fk.mjs                  对比两份 schema（不一致则 exit 1）
//   node scripts/check-fk.mjs --db <db-path>   额外检查该 SQLite 库的孤儿引用与 fk 违规
//
// 依赖：node:sqlite（Node >= 22.5）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PG = path.join(ROOT, 'apps/api/schema.sql');
const LITE = path.join(ROOT, 'apps/api/schema.sqlite.sql');

/** 从 DDL 文本抽 (表, 列) → 引用表 的映射 */
function fromDdl(text) {
  const out = new Map();
  const re = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["'`]?(\w+)["'`]?\s*\(([\s\S]*?)\n\s*\)\s*;/gi;
  let m;
  while ((m = re.exec(text))) {
    const table = m[1];
    for (const line of m[2].split('\n')) {
      // 列可以是行首，也可以藏在同一行的逗号之后（uploads / feedback_attachments 就是一行写多列），
      // 所以分隔符要同时接受「行首」和「逗号」。
      const c = /(?:^|,)\s*["'`]?(\w+)["'`]?\s+[A-Za-z][^,]*?REFERENCES\s+["'`]?(\w+)["'`]?\s*\(/i.exec(line);
      if (c) out.set(`${table}.${c[1]}`, c[2]);
    }
  }
  return out;
}

const pg = fromDdl(fs.readFileSync(PG, 'utf8'));
const lite = fromDdl(fs.readFileSync(LITE, 'utf8'));

const onlyPg = [...pg.keys()].filter((k) => !lite.has(k)).sort();
const onlyLite = [...lite.keys()].filter((k) => !pg.has(k)).sort();

console.log('=== 外键一致性 ===');
console.log(`  PG 版    ${pg.size} 处`);
console.log(`  SQLite 版 ${lite.size} 处`);

let bad = 0;
if (onlyPg.length) {
  bad += onlyPg.length;
  console.log(`\n  ✖ 仅 PG 有（SQLite 缺失）${onlyPg.length} 处：`);
  for (const k of onlyPg) console.log(`      ${k.padEnd(36)} → ${pg.get(k)}`);
}
if (onlyLite.length) {
  bad += onlyLite.length;
  console.log(`\n  ✖ 仅 SQLite 有（PG 缺失）${onlyLite.length} 处：`);
  for (const k of onlyLite) console.log(`      ${k.padEnd(36)} → ${lite.get(k)}`);
}
const mismatch = [...pg.keys()].filter((k) => lite.has(k) && pg.get(k) !== lite.get(k));
if (mismatch.length) {
  bad += mismatch.length;
  console.log(`\n  ✖ 两边指向不同表 ${mismatch.length} 处：`);
  for (const k of mismatch) console.log(`      ${k.padEnd(36)} PG→${pg.get(k)}  SQLite→${lite.get(k)}`);
}
if (!bad) console.log('  ✓ 两份 schema 外键声明完全一致');

// 存量库检查：默认库存在就查，不需要调用方记得加 --db。
//
// 由来（第五轮审核）：这条「零外键即失败」的绊线本身有效，但 package.json 的
// check:fk 与 ci.yml 都不带 --db，只有 health.ps1 带 —— 于是 verify 与 CI 只比对
// 两份 DDL 文本，库回潮了没人知道，新加的判定在流水线里是死代码。
// 现在改为：未指定 --db 时自动查默认库；显式指定但不存在的路径仍按错误处理。
const DEFAULT_DB = path.join(ROOT, 'apps/var/wangpai.db');
const dbIdx = process.argv.indexOf('--db');
const explicitDb = dbIdx !== -1 ? process.argv[dbIdx + 1] : null;
const dbPath = explicitDb || (fs.existsSync(DEFAULT_DB) ? DEFAULT_DB : null);

if (!dbPath) {
  console.log('\n=== 存量库检查 ===');
  console.log(`  · 未找到 ${path.relative(ROOT, DEFAULT_DB).replace(/\\/g, '/')}，跳过实库检查`);
  console.log('    CI 请先执行 node apps/api/scripts/init-schema.mjs 建库，再用 --db 指定');
} else if (explicitDb && !fs.existsSync(explicitDb)) {
  console.error(`\n[check-fk] 库文件不存在：${explicitDb}`);
  process.exit(2);
} else {
  if (!explicitDb) console.log('\n[check-fk] 未指定 --db，自动检查默认存量库');
  const { DatabaseSync } = await import('node:sqlite');
  const d = new DatabaseSync(dbPath);

  const tables = d
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => r.name);

  console.log(`\n=== 存量库检查 ${dbPath} ===`);
  console.log(`  表数 ${tables.length}`);

  // 用 PRAGMA foreign_key_list 读实际声明的外键（比正则可靠）
  let fkCols = 0;
  const declared = [];
  for (const t of tables) {
    let list = [];
    try {
      list = d.prepare(`PRAGMA foreign_key_list(${t})`).all();
    } catch {
      continue;
    }
    for (const fk of list) {
      fkCols += 1;
      declared.push({ table: t, from: fk.from, to: fk.table });
    }
  }
  console.log(`  已声明外键列 ${fkCols} 处`);

  // 存量库必须真的有外键。SQLite 不支持 ALTER TABLE ADD CONSTRAINT，所以建于
  // 外键声明之前的老库永远是 0 处 —— 那不是「提示信息」，而是这个库缺了全部
  // 引用完整性：删用户不级联、generations.user_id 可以指向不存在的用户。
  // 早先这里只打印一行 ℹ，于是 check-fk、health.ps1、CI 三道门对 41 张表零外键
  // 的库一致报绿，把最该拦住的状态拦不住。现在按失败处理，逼着跑重建脚本。
  if (fkCols === 0 && tables.length > 5) {
    bad += 1;
    console.log(`  ✖ ${tables.length} 张表一处外键都没有：该库建于外键声明之前，缺少全部引用完整性`);
    console.log('    修法：node scripts/rebuild-db.mjs（按当前 schema 重建并搬运数据）');
  }

  // 孤儿检查：只查 schema 里声明过的关系，避免像早期脚本那样按列名猜（会误判）
  let orphans = 0;
  for (const fk of declared) {
    try {
      const n = d
        .prepare(
          `SELECT count(*) c FROM "${fk.table}" WHERE "${fk.from}" IS NOT NULL ` +
            `AND "${fk.from}" NOT IN (SELECT id FROM "${fk.to}")`
        )
        .get().c;
      if (n > 0) {
        orphans += n;
        console.log(`  ⚠ ${fk.table}.${fk.from} → ${fk.to}  孤儿 ${n}`);
      }
    } catch (e) {
      console.log(`  · ${fk.table}.${fk.from} 无法检查：${e.message}`);
    }
  }

  // SQLite 自己的完整性检查（需要打开开关才有效）
  try {
    d.exec('PRAGMA foreign_keys = ON');
    const violations = d.prepare('PRAGMA foreign_key_check').all();
    console.log(`  fk_check ${violations.length === 0 ? '通过（无违规）' : `发现 ${violations.length} 条违规`}`);
    if (violations.length) bad += violations.length;
  } catch (e) {
    console.log(`  fk_check 无法执行：${e.message}`);
  }

  if (!orphans) console.log('  ✓ 未发现孤儿引用');
  d.close();
}

process.exit(bad ? 1 : 0);
