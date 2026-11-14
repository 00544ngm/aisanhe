#!/usr/bin/env node
// 数据库热备份。
//
// 为什么不用 copy：SQLite 在 WAL 模式下，直接从文件系统复制 wangpai.db 可能
// 拿到「主库还没 checkpoint 的旧内容」，或者复制到一半正好被写。VACUUM INTO
// 是 SQLite 自己的在线备份机制，会读一致的快照并写成一个整理过的单文件库。
//
// 用法：
//   node scripts/backup-db.mjs                 备份到 apps/var/backups/，保留最近 7 份
//   node scripts/backup-db.mjs --keep 30       保留 30 份
//   node scripts/backup-db.mjs --list          只列出现有备份，不备份
//   node scripts/backup-db.mjs --db <path>     指定库文件（默认 apps/var/wangpai.db）
//
// 恢复（手工，故意不做成一条命令 —— 覆盖生产库不该只敲一个参数）：
//   1. scripts/down.ps1 停掉所有服务
//   2. 把目标备份复制成 apps/var/wangpai.db
//   3. 删掉同目录的 wangpai.db-wal 与 wangpai.db-shm
//   4. scripts/up.ps1 重启，然后跑 node scripts/check-fk.mjs --db apps/var/wangpai.db

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(import.meta.dirname, '..');

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const DB_PATH = path.resolve(ROOT, argValue('--db', path.join('apps', 'var', 'wangpai.db')));
const BACKUP_DIR = path.join(path.dirname(DB_PATH), 'backups');
const KEEP = Math.max(1, Number(argValue('--keep', '7')) || 7);
const LIST_ONLY = process.argv.includes('--list');

function stamp() {
  // 2026-10-28T05-31-12-345Z：去掉冒号与点，Windows 文件名安全
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function bytes(n) {
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(2) + ' MB';
  if (n >= 1024) return (n / 1024).toFixed(1) + ' KB';
  return n + ' B';
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => /^wangpai-.*\.db$/.test(f))
    .map((f) => {
      const full = path.join(BACKUP_DIR, f);
      return { name: f, full, size: fs.statSync(full).size, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

function verify(file) {
  const db = new DatabaseSync(file);
  try {
    const names = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r) => r.name);
    // 外键总数要逐表数：PRAGMA foreign_key_list(users) 只反映 users 表自己引用了谁，
    // 而外键大多写在别的表上指向 users，只看 users 会永远是 0。
    let fk = 0;
    for (const name of names) {
      fk += db.prepare('PRAGMA foreign_key_list(' + JSON.stringify(name) + ')').all().length;
    }
    const integrity = db.prepare('PRAGMA integrity_check').get();
    return { tables: names.length, fk, integrity: Object.values(integrity || {})[0] };
  } finally {
    db.close();
  }
}

function main() {
  if (LIST_ONLY) {
    const items = listBackups();
    if (!items.length) {
      console.log('[backup] 还没有任何备份（' + BACKUP_DIR + '）');
      return;
    }
    console.log('[backup] 共 ' + items.length + ' 份，目录 ' + BACKUP_DIR);
    for (const item of items) {
      console.log('  ' + item.name + '  ' + bytes(item.size).padStart(9) + '  ' + new Date(item.mtime).toISOString());
    }
    return;
  }

  if (!fs.existsSync(DB_PATH)) {
    console.error('[backup] 找不到库文件：' + DB_PATH);
    process.exit(1);
  }

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const target = path.join(BACKUP_DIR, 'wangpai-' + stamp() + '.db');

  const source = new DatabaseSync(DB_PATH);
  try {
    // VACUUM INTO 要求目标不存在
    source.exec("VACUUM INTO '" + target.replace(/\\/g, '/').replace(/'/g, "''") + "'");
  } finally {
    source.close();
  }

  const size = fs.statSync(target).size;
  const check = verify(target);
  if (!check.tables) {
    console.error('[backup] 备份文件里一张表都没有，判定失败：' + target);
    process.exit(1);
  }

  console.log('[backup] 已写入 ' + target);
  console.log('         大小 ' + bytes(size) + ' · 表 ' + check.tables + ' · users 外键 ' + check.fk + ' 处 · integrity ' + check.integrity);

  const items = listBackups();
  const stale = items.slice(KEEP);
  for (const item of stale) {
    fs.rmSync(item.full, { force: true });
    console.log('[backup] 清理过期备份 ' + item.name);
  }
  console.log('[backup] 现有 ' + Math.min(items.length, KEEP) + ' 份（保留策略 --keep ' + KEEP + '）');
}

main();
