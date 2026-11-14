// 双引擎数据访问层：DATABASE_URL 存在时走 PG，否则保持 SQLite。
// 只暴露异步接口，避免调用方依赖同步语义；SQL 统一用 ? 占位符，内部转 $n。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const usePg = Boolean(process.env.DATABASE_URL);

let sqlite = null;
let pool = null;

async function getPg() {
  if (pool) return pool;
  const { default: pg } = await import('pg');
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
  return pool;
}

async function getSqlite() {
  if (sqlite) return sqlite;
  const { DatabaseSync } = await import('node:sqlite');
  const file = process.env.SQLITE_PATH || path.resolve(here, '../../../var/wangpai.db');
  sqlite = new DatabaseSync(file);
  return sqlite;
}

// ? -> $1, $2 …（跳过字符串字面量与标识符内的问号）
export function toPgPlaceholders(sql) {
  let out = '';
  let n = 0;
  let quote = null;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (quote) {
      out += ch;
      if (ch === quote) {
        if (sql[i + 1] === quote) { out += sql[++i]; } else { quote = null; }
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; out += ch; continue; }
    if (ch === '?') { n += 1; out += `$${n}`; continue; }
    out += ch;
  }
  return out;
}

export async function all(sql, params = []) {
  if (usePg) {
    const p = await getPg();
    const r = await p.query(toPgPlaceholders(sql), params);
    return r.rows;
  }
  const d = await getSqlite();
  return d.prepare(sql).all(...params);
}

export async function get(sql, params = []) {
  const rows = await all(sql, params);
  return rows[0] ?? null;
}

export async function run(sql, params = []) {
  if (usePg) {
    const p = await getPg();
    const r = await p.query(toPgPlaceholders(sql), params);
    return { changes: r.rowCount ?? 0, rows: r.rows };
  }
  const d = await getSqlite();
  return d.prepare(sql).run(...params);
}

export async function closeDb() {
  if (pool) { await pool.end(); pool = null; }
  if (sqlite) { sqlite.close(); sqlite = null; }
}

export { usePg };
