/**
 * 存储层：双驱动适配器
 *
 *   DB_DRIVER=sqlite （默认）→ Node 24 内置 node:sqlite，零依赖、不碰任何现有 PG 实例
 *   DB_DRIVER=pg            → 标准 Postgres（用 DATABASE_URL）
 *
 * 对外接口刻意做成 pg 的形状，这样 server.js 的业务代码不用改：
 *   query(text, params) -> { rows, rowCount }
 *   tx(async (c) => {...})                事务块
 *   pool.connect() -> { query, release }  兼容旧写法
 *
 * SQLite 驱动自动做方言转换：
 *   $n → ?（按出现顺序重排参数） · = ANY($n) → IN (?,?,…)
 *   now() → ISO 串 · count(*) FILTER (WHERE x) → SUM(CASE WHEN x THEN 1 ELSE 0 END)
 *   date_trunc('day',col)::date → substr(col,1,10) · 去掉 ::type 强制转换
 *   布尔列自动 0/1 ↔ true/false · 对象/数组自动 JSON 序列化
 */
import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';

const DRIVER = (process.env.DB_DRIVER || 'sqlite').toLowerCase();
const DB_FILE = process.env.SQLITE_PATH
  || path.join(import.meta.dirname, '..', '..', 'var', 'wangpai.db');

// SQLite 没有原生 BOOLEAN：列声明成 BOOLEAN 实际存 0/1。
// 这里负责把 0/1 还原成 true/false，让上层（以及 JSON 响应）与 PG 驱动一致。
//
// 硬编码白名单的问题是**新增布尔列会被静默漏掉**：列在 schema 里是 BOOLEAN，
// 走 sqlite 驱动却返回 0/1，前端 `if (row.x)` 之类的判断就会意外为真。
// 所以 initSchema() 时再从 schema 文本里解析一遍真实 BOOLEAN 列并合并进来。
const BOOL_COLUMNS = new Set([
  'is_admin', 'is_favorite', 'favorite', 'published', 'referral_enabled', 'is_managed_member',
]);

/** 从建表语句里抽出所有 BOOLEAN 列名，扩充 BOOL_COLUMNS（幂等） */
function absorbBoolColumns(schemaText) {
  if (!schemaText) return;
  const blocks = schemaText.matchAll(
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["'`]?\w+["'`]?\s*\(([\s\S]*?)\n\s*\)\s*;/gi
  );
  for (const [, body] of blocks) {
    for (const line of body.split('\n')) {
      const m = /^\s*["'`]?(\w+)["'`]?\s+BOOLEAN\b/i.exec(line);
      if (m) BOOL_COLUMNS.add(m[1]);
    }
  }
}

let sqliteDb = null;

async function ensureSqlite() {
  if (sqliteDb) return sqliteDb;
  const { DatabaseSync } = await import('node:sqlite');
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  sqliteDb = new DatabaseSync(DB_FILE);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  // SQLite 默认 **不** 启用外键约束（SQLITE_DEFAULT_FOREIGN_KEYS 未开时 foreign_keys=0）。
  // schema 里那 27 条 REFERENCES 只是声明，不开这个 PRAGMA 就是纯注释。
  // node:sqlite 的 DatabaseSync 有 enableForeignKeyConstraints 选项且默认 true，
  // 但「靠驱动默认值」是脆的：换成 better-sqlite3 / sqlite3 / 另一版 node 就可能静默失效。
  // 所以显式打开，并且**验证它真的开了** —— 打不开就让启动失败，而不是继续跑一个没有约束的库。
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
  const fkState = sqliteDb.prepare('PRAGMA foreign_keys').get();
  if (!Number(fkState?.foreign_keys)) {
    throw new Error('SQLite 未能启用 foreign_keys（PRAGMA foreign_keys 仍为 0），拒绝在无约束状态下运行');
  }
  return sqliteDb;
}

let pgPool = null;
async function pg() {
  if (!pgPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DB_DRIVER=pg 时必须提供 DATABASE_URL（源码不再内置明文连接串）');
    const { default: pgMod } = await import('pg');
    pgMod.types.setTypeParser(20, Number);
    pgMod.types.setTypeParser(700, Number);
    pgMod.types.setTypeParser(701, Number);
    pgMod.types.setTypeParser(1700, Number);
    pgPool = new pgMod.Pool({ connectionString: url });
  }
  return pgPool;
}

function normalize(v) {
  if (v === undefined) return null;
  if (v === true) return 1;
  if (v === false) return 0;
  if (v instanceof Date) return v.toISOString();
  if (v && typeof v === 'object' && !(v instanceof Uint8Array)) return JSON.stringify(v);
  return v;
}

function reviveRow(row) {
  if (!row || typeof row !== 'object') return row;
  for (const key of Object.keys(row)) {
    if (BOOL_COLUMNS.has(key) && (row[key] === 0 || row[key] === 1)) row[key] = row[key] === 1;
  }
  return row;
}

function toSqlite(text, params = []) {
  let sql = String(text);
  const values = [];

  // `col = ANY($n)` 必须整体替换成 `col IN (?,?,…)`。
  // 早期版本只替换了 `ANY($n)` 部分，结果是 `col = (?,?)` —— sqlite 直接报语法错，
  // 批量删除 / 批量查询全部 500。
  sql = sql.replace(/=\s*ANY\s*\(\s*\$(\d+)\s*\)/gi, (_m, n) => {
    const arr = params[Number(n) - 1];
    const list = Array.isArray(arr) ? arr : [arr];
    if (!list.length) return 'IN (NULL)';
    list.forEach((v) => values.push(normalize(v)));
    return 'IN (' + list.map(() => '?').join(',') + ')';
  });

  // 其余形态（如 `NOT ANY($n)` 的少见写法）保持在原位展开
  sql = sql.replace(/ANY\s*\(\s*\$(\d+)\s*\)/gi, (_m, n) => {
    const arr = params[Number(n) - 1];
    const list = Array.isArray(arr) ? arr : [arr];
    if (!list.length) return '(NULL)';
    list.forEach((v) => values.push(normalize(v)));
    return '(' + list.map(() => '?').join(',') + ')';
  });

  sql = sql
    .replace(/\bnow\(\)/gi, "strftime('%Y-%m-%dT%H:%M:%fZ','now')")
    .replace(/count\(\*\)\s*FILTER\s*\(\s*WHERE\s+([^)]+)\)/gi, 'SUM(CASE WHEN $1 THEN 1 ELSE 0 END)')
    .replace(/date_trunc\('day'\s*,\s*[^)]+\)::date/gi, 'substr(created_at,1,10)')
    .replace(/::(?:text|int|integer|date|timestamptz|timestamp|boolean|numeric)/gi, '');

  sql = sql.replace(/\$(\d+)/g, (_m, n) => {
    values.push(normalize(params[Number(n) - 1]));
    return '?';
  });

  return { sql, values };
}

// PRAGMA 也返回行集（table_info / foreign_key_list / index_list …），漏了它会让
// 迁移与结构自检拿到空数组，误判「表不存在」。
const RETURNS_ROWS = (sql) => /^\s*(select|with|pragma)\b/i.test(sql) || /\breturning\b/i.test(sql);

async function runOne(exec, text, params) {
  const { sql, values } = toSqlite(text, params);
  const stmt = exec.prepare(sql);
  if (RETURNS_ROWS(sql)) {
    const rows = stmt.all(...values).map(reviveRow);
    return { rows, rowCount: rows.length };
  }
  const info = stmt.run(...values);
  return { rows: [], rowCount: info.changes ?? 0 };
}

// SQLite 事务串行化队列（见下方 tx() 注释）。query() 也必须走同一条链，原因见 query()。
let sqliteTxChain = Promise.resolve();

// 标记「当前异步上下文已经在一个 SQLite 事务里」，值是 { db, aborted, closedReason }。
//
// 为什么需要它：query() 走同一条串行链之后，事务回调里若调用 query()（或嵌套
// tx()），它会排到链尾 —— 而链此刻正被外层事务占着，于是自己等自己，整条链永久
// 挂死，之后所有数据库操作一起卡住（第六轮审核探针：三项各 3s 超时）。
// 有了这个标记，事务内的调用直接复用当前连接，不排队。
//
// aborted 标记解决另外两个同源问题（第七轮审核）：
// 1. 超时后调用方拿到错误，但事务回调还在跑 —— 它后续的语句会落进下一个事务里。
//    超时时先把 aborted 置真，回调里再来的写入一律抛错，尽快收敛。
// 2. 回调里启动的「游离」异步任务（忘了 await 的 promise、setTimeout）会继承这个
//    AsyncLocalStorage 上下文，事务结束之后仍然直接写库、绕过队列，一旦撞上别人
//    的 ROLLBACK 就被静默吞掉（审核实测 rowCount=1 但终值没变）。事务一结束就把
//    aborted 置真，这些迟到的写入立刻抛错，而不是静默丢数据。
const txContext = new AsyncLocalStorage();

// 事务最长存活时间。超时不是「让它自己停」（JS 没法抢占同步调用），而是让调用方
// 拿到明确错误、并让后续请求能继续排队 —— 否则链挂在一个永不 settle 的 Promise
// 上，整库静默停摆（第七轮审核探针：超时之后 db.query 2.5s 不返回）。
const SQLITE_TX_TIMEOUT_MS = Math.max(1000, Number(process.env.SQLITE_TX_TIMEOUT_MS) || 30_000);

function closedError(why) {
  const e = new Error(`SQLite 事务上下文已结束（${why}），禁止继续写库`);
  e.code = 'SQLITE_TX_CLOSED';
  return e;
}

export async function query(text, params = []) {
  if (DRIVER === 'pg') {
    const r = await (await pg()).query(text, params);
    return { rows: r.rows, rowCount: r.rowCount };
  }
  // 已在事务里：直接用事务连接，绝不能排到链后面（会自己等自己）。
  const active = txContext.getStore();
  if (active) {
    if (active.aborted) throw closedError(active.closedReason || '已结束');
    return runOne(active.db, text, params);
  }
  // 为什么普通查询也要排队：
  // SQLite 只有一条连接、一个事务上下文。如果一个语句落在别人 BEGIN 之后、
  // COMMIT/ROLLBACK 之前，它就被算进那个事务里 —— 那个事务回滚时，这条语句
  // 早已"成功返回"给调用方，写入却一起消失了，而且没有任何报错。
  // 实测（第五轮审核探针）：事务内 sleep(60ms) 期间执行
  //   UPDATE users SET credits=777 ...
  // 返回 rowCount=1，最终落值仍是 100（被另一请求的 ROLLBACK 吞掉）。
  // 生产代码里有 8 处这样的裸写（pipeline.js、admin-content.js 的状态更新），
  // 一旦与用户请求的 tx() 撞上就是静默丢数据。
  //
  // 串行化不会降低吞吐：node:sqlite 的语句执行本身是同步的，单线程 Node
  // 也不可能让两条语句真正并行，排队只是把「交错」改成「有序」。
  const run = async () => runOne(await ensureSqlite(), text, params);
  const p = sqliteTxChain.then(run, run);
  sqliteTxChain = p.then(() => {}, () => {});
  return p;
}

export async function tx(fn) {
  if (DRIVER === 'pg') {
    const client = await (await pg()).connect();
    try {
      await client.query('BEGIN');
      const out = await fn({
        query: (t, v) => client.query(t, v).then((r) => ({ rows: r.rows, rowCount: r.rowCount })),
      });
      await client.query('COMMIT');
      return out;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
  // SQLite 只有一条连接：两个并发请求各自 tx() 会在同一连接上叠 BEGIN，
  // node:sqlite 直接抛 "cannot start a transaction within a transaction"，
  // 而且先 COMMIT 的那个会把后一个的事务一起提交掉 —— 是真实的并发数据错误。
  // 这里用 Promise 链把 tx() 串行化：SQLite 写入本来就串行，牺牲的并发度换正确性。
  //
  // 嵌套 tx() 直接复用外层事务（SQLite 没有嵌套事务语义，硬开会把外层的
  // BEGIN 变成 SAVEPOINT 之外的东西，行为不可控；复用时内外层一起提交/回滚）。
  const outer = txContext.getStore();
  if (outer) {
    if (outer.aborted) throw closedError(outer.closedReason || '已结束');
    return fn({ query: (t, v) => runOne(outer.db, t, v) });
  }

  const run = async () => {
    const db = await ensureSqlite();
    db.exec('BEGIN');
    const state = { db, aborted: false, closedReason: '' };
    let timer;
    try {
      const work = txContext.run(state, () => fn({
        query: (t, v) => {
          if (state.aborted) throw closedError(state.closedReason || '超时回滚中');
          return runOne(db, t, v);
        },
      }));
      // 超时之后 work 仍会自己落地（可能是抛错），先挂个空处理，
      // 否则 Promise.race 已经结束，这个 rejection 会变成 unhandledRejection。
      work.catch(() => {});

      const timeout = new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`SQLite 事务超过 ${SQLITE_TX_TIMEOUT_MS}ms 未结束，可能忘记了 await`)),
          SQLITE_TX_TIMEOUT_MS,
        );
      });

      const out = await Promise.race([work, timeout]);
      db.exec('COMMIT');
      return out;
    } catch (e) {
      // 先关上下文再回滚：这样回调里还在排队的语句不会挤进下一个事务。
      state.aborted = true;
      state.closedReason = String(e?.message || '').includes('未结束') ? '超时' : '出错回滚';
      try {
        db.exec('ROLLBACK');
      } catch {
        // 事务可能已被 SQLite 自动回滚（例如语句级错误），再 ROLLBACK 会抛
        // "cannot rollback - no transaction is active"；此时以原始错误为准。
      }
      throw e;
    } finally {
      clearTimeout(timer);
      // 提交路径也要关：挡住继承本上下文、迟到执行的游离写。
      if (!state.aborted) {
        state.aborted = true;
        state.closedReason = '已提交';
      }
    }
  };
  const queued = sqliteTxChain.then(run, run);
  sqliteTxChain = queued.then(() => {}, () => {});
  return queued;
}


export const pool = {
  query: (t, v) => query(t, v),
  connect: async () => {
    if (DRIVER === 'pg') {
      const client = await (await pg()).connect();
      return {
        query: (t, v) => client.query(t, v).then((r) => ({ rows: r.rows, rowCount: r.rowCount })),
        release: () => client.release(),
      };
    }
    // SQLite 分支故意不支持会话式事务。
    // 早期实现返回 { query, release: () => {} }，看着能用，实际绕过了 tx() 的串行队列：
    // 两个并发请求各自在唯一的那条连接上 BEGIN，一个抛 "cannot start a transaction
    // within a transaction"，另一个的 COMMIT 会把对方未完成的事务一起提交（实测可复现）。
    // 这是「扣了款但任务没建成」一类账目错误的来源，所以这里直接拒绝，逼调用方改用 tx()。
    throw new Error(
      'pool.connect() 不支持 SQLite 驱动：单连接下会话式事务会与其他请求互相踩踏。请改用 db.tx(fn)。'
    );
  },
};

export async function closeDatabase() {
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
}

export async function initSchema(schemaPath) {
  const text = fs.readFileSync(schemaPath, 'utf8');
  if (DRIVER === 'pg') {
    const client = await (await pg()).connect();
    try {
      await client.query(`SELECT pg_advisory_lock(hashtext('wangpai-schema-init'))`);
      for (const statement of text.split(/;\s*(?:\r?\n|$)/)) {
        if (!statement.trim()) continue;
        try {
          await client.query(statement);
        } catch (error) {
          if (error?.code === '42P07' || error?.code === '42710') continue;
          throw error;
        }
      }
      absorbBoolColumns(text);
      return 'pg';
    } finally {
      await client.query(`SELECT pg_advisory_unlock(hashtext('wangpai-schema-init'))`);
      client.release();
    }
  }
  const db = await ensureSqlite();
  db.exec(text.replace(/CREATE EXTENSION[^;]+;/gi, ''));

  // 建完表才知道这份 schema 到底声明了哪些布尔列 —— 在这里一次性吸收，
  // 之后新增布尔列不必再记得回来改白名单。
  //
  // 注意：SQLite 版 schema 把布尔列写成 `INTEGER NOT NULL DEFAULT 0`（SQLite 没有 BOOLEAN），
  // 光解析它一个字都抽不到。真正权威的定义在 PG 版 schema.sql（BOOLEAN），
  // 两份 schema 保持字段级同步，所以以 PG 版为准，再叠加当前文件（若本身就是 PG 版）。
  const pgSchema = path.join(path.dirname(schemaPath), 'schema.sql');
  try {
    if (fs.existsSync(pgSchema)) absorbBoolColumns(fs.readFileSync(pgSchema, 'utf8'));
  } catch { /* 没有 PG 版就只吃当前 schema */ }
  absorbBoolColumns(text);
  return 'sqlite';
}

export const driver = DRIVER;
export const dbFile = DB_FILE;
