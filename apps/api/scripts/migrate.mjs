/**
 * 迁移脚本：补列 + 版本记录。
 *
 * 背景：
 *   1. `initSchema()` 用的是 `CREATE TABLE IF NOT EXISTS`，老库不会因为 schema 文件改了而自动加列，
 *      于是运行时报 `table xxx has no column named site_id`。
 *   2. 原实现靠「手列 7 张表 9 个列」的硬编码 + 反复执行，没有版本概念：
 *      不知道哪些补丁跑过、跑失败算不算跑过、表结构到底处于哪个状态。
 *
 * 现在做三件事：
 *   A. 建 `schema_migrations` 表记录已应用的迁移（可查历史、可跳过已应用的）。
 *   B. 每条迁移在一个事务里执行；失败整体回滚并且**不写版本记录**，下次重跑会重试。
 *   C. 保留「缺列则 ADD COLUMN」的声明式补丁（幂等：已存在就跳过，但仍记版本）。
 *
 * 用法：
 *   node scripts/migrate.mjs           # 应用所有待执行迁移
 *   node scripts/migrate.mjs --status  # 只看状态，不执行
 */
import { query, tx, driver } from '../src/db.js';

/**
 * 迁移清单。**只追加，不修改历史条目**（改了历史条目会导致已应用的库和新库状态不一致）。
 * 每条的 `id` 一旦发布就不能变 —— 它是 schema_migrations 的主键。
 */
const MIGRATIONS = [
  {
    id: '20261108_03_model_pricing',
    note: '自有 API：模型别名定价表 + 按 key 的每日对话用量',
    statements: [
      `CREATE TABLE IF NOT EXISTS model_pricing (
        id TEXT PRIMARY KEY,
        alias TEXT NOT NULL UNIQUE,
        provider_id TEXT,
        upstream_model TEXT NOT NULL,
        unit TEXT NOT NULL DEFAULT '1k_tokens',
        cost_price REAL NOT NULL DEFAULT 0,
        sell_price REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        note TEXT,
        created_at TEXT,
        updated_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS api_usage_daily (
        key_id TEXT NOT NULL,
        day TEXT NOT NULL,
        calls INTEGER NOT NULL DEFAULT 0,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        completion_tokens INTEGER NOT NULL DEFAULT 0,
        credits INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (key_id, day)
      )`,
    ],
  },
  {
    id: '20261108_02_user_google_sub',
    note: 'Google 登录：users.google_sub（唯一，仅非空时约束）',
    columns: { users: { google_sub: 'TEXT' } },
    statements: [
      'CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_uq ON users(google_sub) WHERE google_sub IS NOT NULL',
    ],
  },
  {
    id: '20261108_01_user_totp',
    note: '两步验证：users.totp_secret / users.totp_enabled_at',
    columns: {
      users: {
        totp_secret: 'TEXT',
        totp_enabled_at: driver === 'pg' ? 'TIMESTAMPTZ' : 'TEXT',
      },
    },
  },
  {
    id: '20261027_01_site_id',
    note: '多租户：给按站点隔离的表补 site_id（缺失时运行期会 500）',
    columns: {
      users: { site_id: 'TEXT' },
      projects: { site_id: 'TEXT' },
      generations: { site_id: 'TEXT' },
      api_keys: { site_id: 'TEXT' },
      notifications: { site_id: 'TEXT' },
      announcements: { site_id: 'TEXT' },
      spaces: { site_id: 'TEXT' },
    },
  },
  {
    id: '20261027_02_generation_favorite',
    note: '作品收藏：generations.is_favorite',
    columns: {
      generations: { is_favorite: driver === 'pg' ? 'BOOLEAN NOT NULL DEFAULT FALSE' : 'INTEGER NOT NULL DEFAULT 0' },
    },
  },
  {
    id: '20261103_01_api_key_minute_cap',
    note: 'API Key 用户自设每分钟提交上限',
    columns: {
      api_keys: { minute_cap: 'INTEGER' },
    },
  },
  {
    id: '20261105_01_cms_revisions',
    note: '全站内容草稿、发布与历史版本',
    statements: [
      `CREATE TABLE IF NOT EXISTS cms_entries (
        id TEXT PRIMARY KEY,
        site_id TEXT NOT NULL DEFAULT '__global__',
        page_key TEXT NOT NULL,
        slot_key TEXT NOT NULL,
        locale TEXT NOT NULL DEFAULT 'zh-CN',
        status TEXT NOT NULL DEFAULT 'draft',
        draft TEXT NOT NULL,
        published TEXT,
        revision INTEGER NOT NULL DEFAULT 1,
        published_revision INTEGER,
        change_note TEXT,
        created_at ${driver === 'pg' ? 'TIMESTAMPTZ' : 'TEXT'} NOT NULL,
        updated_at ${driver === 'pg' ? 'TIMESTAMPTZ' : 'TEXT'} NOT NULL,
        published_at ${driver === 'pg' ? 'TIMESTAMPTZ' : 'TEXT'},
        created_by TEXT,
        updated_by TEXT,
        published_by TEXT
      )`,
      'CREATE UNIQUE INDEX IF NOT EXISTS cms_entries_location ON cms_entries(site_id,page_key,slot_key,locale)',
      'CREATE INDEX IF NOT EXISTS idx_cms_public ON cms_entries(page_key,locale,status,site_id)',
      `CREATE TABLE IF NOT EXISTS cms_revisions (
        id TEXT PRIMARY KEY,
        entry_id TEXT NOT NULL REFERENCES cms_entries(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL,
        status TEXT NOT NULL,
        content TEXT NOT NULL,
        actor_id TEXT,
        note TEXT,
        created_at ${driver === 'pg' ? 'TIMESTAMPTZ' : 'TEXT'} NOT NULL,
        UNIQUE(entry_id,revision)
      )`,
    ],
  },
  {
    id: '20261105_02_admin_roles',
    note: '管理端角色与细分权限',
    columns: {
      users: { admin_role: 'TEXT' },
    },
  },
  {
    id: '20261105_03_job_leases',
    note: '多实例生成任务租约与过期接管',
    columns: {
      jobs: {
        worker_id: 'TEXT',
        lease_expires_at: driver === 'pg' ? 'TIMESTAMPTZ' : 'TEXT',
      },
    },
    statements: [
      'CREATE INDEX IF NOT EXISTS idx_jobs_lease ON jobs(status,lease_expires_at)',
    ],
  },
  {
    id: '20261105_04_api_key_scopes_text',
    note: 'PostgreSQL API Key scopes 与 SQLite 统一为 JSON 文本',
    pgStatements: [
      `DO $migrate$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='api_keys' AND column_name='scopes' AND data_type='ARRAY'
        ) THEN
          ALTER TABLE api_keys ALTER COLUMN scopes TYPE TEXT USING to_jsonb(scopes)::text;
        END IF;
      END
      $migrate$`,
      `ALTER TABLE api_keys ALTER COLUMN scopes SET DEFAULT '["models","generations","uploads","account","usage"]'`,
    ],
  },
  {
    id: '20261105_05_space_tags_text',
    note: 'PostgreSQL 空间标签与 SQLite 统一为 JSON 文本',
    pgStatements: [
      `DO $migrate$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='spaces' AND column_name='tags' AND data_type='ARRAY'
        ) THEN
          ALTER TABLE spaces ALTER COLUMN tags TYPE TEXT USING to_jsonb(tags)::text;
        END IF;
      END
      $migrate$`,
      `ALTER TABLE spaces ALTER COLUMN tags SET DEFAULT '[]'`,
    ],
  },
];

async function ensureMigrationsTable() {
  const ddl =
    driver === 'pg'
      ? `CREATE TABLE IF NOT EXISTS schema_migrations (
           id          TEXT PRIMARY KEY,
           note        TEXT,
           applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
         )`
      : `CREATE TABLE IF NOT EXISTS schema_migrations (
           id          TEXT PRIMARY KEY,
           note        TEXT,
           applied_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
         )`;
  await query(ddl);
}

async function appliedIds() {
  const r = await query('SELECT id FROM schema_migrations').catch(() => ({ rows: [] }));
  return new Set(r.rows.map((x) => x.id));
}

/**
 * 读某张表已有列。
 *
 * 必须用调用方传进来的 querier（事务内的 q），不能用模块级 query()：
 * SQLite 只有一个连接，tx() 会把整条事务排在 sqliteTxChain 上并一直占着，
 * 而模块级 query() 也排在同一条链 —— 在事务内调它就是自己等自己，永久挂起。
 * 这种挂起不报错、不超时，进程因为事件循环空了直接 exit 0，
 * 表现为「打印完待执行清单就没了，退出码却是 0」。
 */
async function existingColumns(run, table) {
  if (driver === 'pg') {
    const r = await run(
      'SELECT column_name AS name FROM information_schema.columns WHERE table_name = $1',
      [table]
    );
    return r.rows.map((x) => x.name);
  }
  const r = await run(`PRAGMA table_info(${table})`);
  return r.rows.map((x) => x.name);
}



/** 应用一条迁移：整条在一个事务里，失败回滚且不记版本 */
async function applyOne(mig) {
  const result = await tx(async ({ query: q }) => {
    const added = [];
    const skipped = [];
    for (const [table, cols] of Object.entries(mig.columns || {})) {
      const have = new Set(await existingColumns(q, table));
      if (have.size === 0) {
        skipped.push(`${table}（表不存在）`);
        continue;
      }
      for (const [col, def] of Object.entries(cols)) {
        if (have.has(col)) {
          skipped.push(`${table}.${col}（已存在）`);
          continue;
        }
        await q(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
        added.push(`${table}.${col} ${def}`);
      }
    }
    for (const statement of mig.statements || []) {
      await q(statement);
      added.push(statement.split(/\s+/).slice(0, 5).join(' '));
    }
    if (driver === 'pg') {
      for (const statement of mig.pgStatements || []) {
        await q(statement);
        added.push(statement.split(/\s+/).slice(0, 5).join(' '));
      }
    }
    // 这里原先是个 `driver === 'pg' ? '...' : '...'` 三元，两支字符串完全一样，
    // 看着像方言差异其实没有 —— 唯一的差异是 $1/$2 占位符，而 SQLite 驱动
    // 会在 toSqlite() 里统一重写成 ?。留着只会让人以为漏了分支。
    await q('INSERT INTO schema_migrations(id, note) VALUES ($1, $2)', [mig.id, mig.note || '']);
    return { added, skipped };
  });
  return result;
}

async function main() {
  const statusOnly = process.argv.includes('--status');

  await ensureMigrationsTable();
  const done = await appliedIds();

  console.log(`[migrate] driver=${driver}  已应用 ${done.size} 条 / 共 ${MIGRATIONS.length} 条`);
  for (const id of done) console.log(`  ✔ ${id}`);

  const pending = MIGRATIONS.filter((m) => !done.has(m.id));
  if (pending.length === 0) {
    console.log('[migrate] 没有待执行的迁移');
    // 同理不能 process.exit(0)：stdout 接管道时写入是异步的。
    process.exitCode = 0;
    return;
  }

  console.log(`[migrate] 待执行 ${pending.length} 条:`);
  for (const m of pending) console.log(`  · ${m.id}  ${m.note || ''}`);
  if (statusOnly) {
    console.log('[migrate] --status 模式，未执行');
    process.exitCode = 0;
    return;
  }

  let ok = 0;
  for (const m of pending) {
    try {
      const { added, skipped } = await applyOne(m);
      for (const a of added) console.log(`  + ${a}`);
      for (const s of skipped) console.log(`  - ${s}`);
      console.log(`[migrate] ✔ ${m.id}`);
      ok++;
    } catch (e) {
      console.error(`[migrate] ✖ ${m.id} 失败，已回滚且未记录版本：${e?.message || e}`);
      process.exitCode = 1;
      return;
    }
  }
  console.log(`[migrate] done, ${ok} 条迁移已应用`);
  // 不能用 process.exit(0)：stdout 接管道时写入是异步的，直接退出会把缓冲区里
  // 的迁移日志一起丢掉 —— 表现为「待执行 2 条」之后什么都没有，exit code 却是 0。
  process.exitCode = 0;
}

main().catch((e) => {
  console.error('[migrate] failed:', e);
  process.exitCode = 1;
});
