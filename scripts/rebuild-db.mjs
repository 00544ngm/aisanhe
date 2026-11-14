#!/usr/bin/env node
/**
 * 按当前 schema 重建 SQLite 库，并把现有数据搬过去。
 *
 * 为什么需要它：SQLite 不支持 `ALTER TABLE ADD CONSTRAINT`，所以一个建于外键声明
 * 之前的库永远拿不到引用完整性 —— 删用户不级联、`generations.user_id` 可以指向不
 * 存在的用户，而运行期的 `PRAGMA foreign_keys=ON` 检查只验开关、不验「有没有声明」，
 * 于是三道门（check-fk / health.ps1 / CI）对 41 张表零外键的库一致报绿。
 *
 * 做法：新建 → 关外键约束搬数据 → 重开 → foreign_key_check 验 → 行数比对 → 替换。
 * 任何一步不对就保留旧库并退出非 0，绝不半途替换。
 *
 * 用法：
 *   node scripts/rebuild-db.mjs                    # 默认重建 apps/var/wangpai.db
 *   node scripts/rebuild-db.mjs --db <path>        # 指定库
 *   node scripts/rebuild-db.mjs --dry-run          # 只报告会发生什么，不写盘
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCHEMA = path.join(ROOT, 'apps', 'api', 'schema.sqlite.sql');

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const dbPath = (() => {
  const i = argv.indexOf('--db');
  if (i >= 0 && argv[i + 1]) return path.resolve(argv[i + 1]);
  return path.join(ROOT, 'apps', 'var', 'wangpai.db');
})();

if (!fs.existsSync(dbPath)) {
  console.error(`[rebuild] 找不到库：${dbPath}`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const newPath = `${dbPath}.rebuild-${stamp}`;
const bakPath = `${dbPath}.bak-${stamp}`;

const oldDb = new DatabaseSync(dbPath, { readOnly: true });
const oldTables = oldDb
  .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
  .all()
  .map((r) => r.name);

console.log(`[rebuild] 源库 ${dbPath}`);
console.log(`[rebuild] 表数 ${oldTables.length}`);

// 先量一遍旧库到底缺多少外键，作为「确实需要重建」的判据
let oldFk = 0;
for (const t of oldTables) {
  try {
    oldFk += oldDb.prepare(`PRAGMA foreign_key_list("${t}")`).all().length;
  } catch {
    /* 视图或虚拟表，跳过 */
  }
}
console.log(`[rebuild] 旧库已声明外键 ${oldFk} 处`);

if (dryRun) {
  console.log('[rebuild] --dry-run：只报告，不写盘');
  oldDb.close();
  process.exit(0);
}

// 1. 建新库
if (fs.existsSync(newPath)) {
  console.error(`[rebuild] 目标已存在，拒绝覆盖：${newPath}`);
  process.exit(1);
}
const newDb = new DatabaseSync(newPath);
newDb.exec(fs.readFileSync(SCHEMA, 'utf8'));
newDb.exec('PRAGMA foreign_keys = OFF'); // 搬运期间必须关：建表顺序不保证父表先填

const newTables = newDb
  .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
  .all()
  .map((r) => r.name);

// 2. 逐表搬数据，只搬两边都有的列（schema 演进会加/删列）
const report = [];
let moved = 0;
let skippedTables = [];

for (const t of oldTables) {
  if (!newTables.includes(t)) {
    skippedTables.push(t);
    continue;
  }
  const oldCols = oldDb.prepare(`PRAGMA table_info("${t}")`).all().map((c) => c.name);
  const newCols = newDb.prepare(`PRAGMA table_info("${t}")`).all().map((c) => c.name);
  const cols = oldCols.filter((c) => newCols.includes(c));
  if (!cols.length) {
    skippedTables.push(t);
    continue;
  }

  const rows = oldDb.prepare(`SELECT ${cols.map((c) => `"${c}"`).join(',')} FROM "${t}"`).all();
  // 用插入前后的 count 差来统计，不依赖 run().changes —— node:sqlite 在
  // INSERT OR IGNORE 命中冲突时 changes 的语义与直觉不符（实测插入成功也返回 0）。
  const countOf = () => Number(newDb.prepare(`SELECT count(*) c FROM "${t}"`).get().c);
  let inserted = 0;
  if (rows.length) {
    // 用 OR IGNORE：旧库建于「约束还没补全」的年代，实测 site_settings 里就有
    // 重复 key（旧表没有 UNIQUE，新 schema 有）。这类行必须丢一条，否则整表搬不过去。
    // 丢弃数量会逐表报出来，不静默吞掉。
    const sql = `INSERT OR IGNORE INTO "${t}" (${cols.map((c) => `"${c}"`).join(',')}) ` +
      `VALUES (${cols.map(() => '?').join(',')})`;
    const stmt = newDb.prepare(sql);
    const before = countOf();
    newDb.exec('BEGIN');
    try {
      for (const r of rows) stmt.run(...cols.map((c) => r[c]));
      newDb.exec('COMMIT');
    } catch (e) {
      newDb.exec('ROLLBACK');
      console.error(`[rebuild] ✖ 搬运 ${t} 失败：${e.message}`);
      console.error('[rebuild] 已中止，旧库未动；新库留在 ' + newPath + ' 供排查');
      oldDb.close();
      newDb.close();
      process.exit(1);
    }
    inserted = countOf() - before;
  }
  report.push({
    table: t,
    rows: rows.length,
    inserted,
    ignored: rows.length - inserted,
    droppedCols: oldCols.filter((c) => !newCols.includes(c)),
  });
  moved += inserted;
}
newDb.exec('PRAGMA foreign_keys = ON');

// 3. 校验：外键违规 + 行数一致
const violations = newDb.prepare('PRAGMA foreign_key_check').all();
const integrity = newDb.prepare('PRAGMA integrity_check').get();

const mismatch = [];
for (const { table, rows, inserted, ignored } of report) {
  const n = Number(newDb.prepare(`SELECT count(*) c FROM "${table}"`).get().c);
  if (ignored) {
    console.warn(`  ⚠ ${table}: 旧库 ${rows} 行里有 ${ignored} 行撞唯一约束被丢弃`);
  }
  // 只拦真异常：旧库有数据、新库却一行都没有（搬运彻底失败）。
  // 不做「行数必须相等」的校验 —— schema 自己会塞种子行（如 site_settings），
  // 那会让新库比搬入行多，属于正常。
  if (rows > 0 && n === 0) mismatch.push({ table, sourceRows: rows, targetRows: n });
  if (inserted < 0) mismatch.push({ table, inserted });
}

let newFk = 0;
for (const t of newTables) {
  try {
    newFk += newDb.prepare(`PRAGMA foreign_key_list("${t}")`).all().length;
  } catch {
    /* ignore */
  }
}

console.log('');
for (const r of report) {
  const note = r.droppedCols.length ? `  （丢弃旧列：${r.droppedCols.join(',')}）` : '';
  console.log(`  · ${r.table.padEnd(24)} ${String(r.rows).padStart(6)} 行${note}`);
}
if (skippedTables.length) console.log(`  · 旧库独有、新 schema 已无的表：${skippedTables.join(',')}`);
console.log('');
console.log(`[rebuild] 搬运行数 ${moved}`);
console.log(`[rebuild] 外键声明 ${oldFk} → ${newFk} 处`);
console.log(`[rebuild] integrity_check: ${integrity.integrity_check}`);

let ok = true;
if (violations.length) {
  ok = false;
  console.error(`[rebuild] ✖ foreign_key_check 发现 ${violations.length} 条违规，拒绝替换：`);
  for (const v of violations.slice(0, 10)) console.error('   ', JSON.stringify(v));
}
if (mismatch.length) {
  ok = false;
  console.error(`[rebuild] ✖ 行数不一致，拒绝替换：${JSON.stringify(mismatch.slice(0, 10))}`);
}
if (newFk === 0) {
  ok = false;
  console.error('[rebuild] ✖ 新库依旧 0 处外键 —— schema.sqlite.sql 可能丢了约束，先修 schema');
}

oldDb.close();
newDb.close();

if (!ok) {
  console.error(`[rebuild] 已中止，旧库未动；新库留在 ${newPath} 供排查`);
  process.exit(1);
}

// 4. 替换（先备份，三段 WAL 一起搬，否则数据不一致）
for (const suffix of ['', '-wal', '-shm']) {
  const src = dbPath + suffix;
  if (fs.existsSync(src)) fs.renameSync(src, bakPath + suffix);
}
fs.renameSync(newPath, dbPath);
console.log(`[rebuild] ✓ 已替换。备份：${bakPath}`);
console.log('[rebuild] 确认无误后可删除备份；出问题时把 .bak-* 三件套改回原名即可回滚。');
