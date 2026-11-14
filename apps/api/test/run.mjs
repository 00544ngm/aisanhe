/**
 * api 契约测试的自举入口（hermetic）
 *
 * 为什么需要它：
 *   原先 `pnpm test` 直接跑 api.test.mjs，隐含三个外部条件 ——
 *   「已有一个 API 在 3200 跑着」「它是 DEV_LOGIN=1 起的」「它的库里正好有 demo/managed1」。
 *   换台机器、换个端口、或按生产配置起服务，测试就红。而 DEV_LOGIN 恰恰是我们
 *   从 services.json 里移除的高危开关，不能为了测试再把它写回去。
 *
 * 这里自己起一个**用完即弃**的实例：
 *   临时目录放 SQLite 库 → spawn node src/server.js（PORT=空闲端口, DEV_LOGIN=1, NODE_ENV=test）
 *   → 等 /api/health 200 → 注册 demo/managed1 并提权 → 跑 node --test
 *   → 无论成败都 kill 子进程并删除临时目录
 *
 * 用法：node test/run.mjs
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findFreePort } from './free-port.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.join(HERE, '..');
// 端口不能用固定值：上一次崩掉的测试或另一份并发运行会把它占住，
// 表现是「第一次绿、之后必红」。TEST_PORT 仍可显式覆盖（排障时想固定端口用）。
const PORT = Number(process.env.TEST_PORT) || (await findFreePort());
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DRIVER = process.env.DB_DRIVER || 'sqlite';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wangpai-api-test-'));
const dbFile = path.join(tmpRoot, 'test.db');
const logDir = path.join(tmpRoot, 'logs');

/** 子进程统一在这里登记，任何退出路径都要能收拾干净 */
let server = null;

function killServer() {
  if (!server || server.killed) return;
  try {
    // Windows 下 vite/node 会再 spawn 一层，/T 连子进程一起收
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      server.kill('SIGKILL');
    }
  } catch {
    /* 已经死了就算了 */
  }
  server = null;
}

function cleanup() {
  killServer();
  try {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  } catch {
    /* 临时目录删不掉不影响测试结论 */
  }
}

process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });
process.on('SIGTERM', () => { cleanup(); process.exit(143); });

async function waitHealth(timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return true;
    } catch {
      /* 还没起来，继续等 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function registerAndPromote() {
  // 两个账号：demo（管理员，覆盖 admin 面）、managed1（组织成员，覆盖越权面）
  const accounts = [
    { email: 'demo@local.test', password: 'Demo123456!x', name: 'Demo', admin: true },
    { email: 'managed1@local.test', password: 'Demo123456!x', name: 'Managed One', admin: false },
  ];

  for (const a of accounts) {
    const r = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: a.email, password: a.password, name: a.name }),
    });
    if (!r.ok) throw new Error(`注册 ${a.email} 失败: ${r.status} ${await r.text()}`);
  }

  if (TEST_DRIVER === 'pg') {
    const { default: pg } = await import('pg');
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`UPDATE users SET is_admin=true,admin_role='superadmin',credits=5000,plan='pro' WHERE email='demo@local.test'`);
      await client.query(`UPDATE users SET credits=200 WHERE email='managed1@local.test'`);
      const demo = (await client.query(`SELECT id FROM users WHERE email='demo@local.test'`)).rows[0];
      const member = (await client.query(`SELECT id FROM users WHERE email='managed1@local.test'`)).rows[0];
      const generationSql = `
        INSERT INTO generations(id,user_id,type,model,prompt,status,progress,output_type,cost_credits,
          result_url,thumb_url,completed_at)
        VALUES ($1,$2,'video','seedance-1.0-pro',$3,'succeeded',100,'video',5,$4,$5,$6)`;
      for (let i = 1; i <= 3; i++) {
        const at = new Date().toISOString();
        await client.query(generationSql, [
          `seed-gen-${i}`, demo.id, `种子作品 ${i}：一位旅人站在日落的海边`,
          '/media-cache/seed-demo.mp4', '/uploads/seed-demo-thumb.png', at,
        ]);
      }
      await client.query(`INSERT INTO sites(id,slug,name,domain,status) VALUES ('seed-site','seed','Seed Site',NULL,'active')`);
      await client.query(generationSql, [
        'seed-gen-managed1', member.id, '对端成员的作品：用于验证跨用户所有权隔离',
        '/media-cache/seed-demo.mp4', '/uploads/seed-demo-thumb.png', new Date().toISOString(),
      ]);
      await client.query(`INSERT INTO organizations(id,name,owner_id,credits) VALUES ('seed-org-team','Seed Team',$1,1000)`, [demo.id]);
      await client.query(`INSERT INTO team_members(org_id,user_id,role) VALUES ('seed-org-team',$1,'owner'),('seed-org-team',$2,'member')`, [demo.id, member.id]);
      const rawKey = 'wp_live_testkey0000000000000000000000000000000000000000000000000000';
      await client.query(
        `INSERT INTO api_keys(id,user_id,name,key_hash,prefix,scopes,daily_cap) VALUES ($1,$2,$3,$4,$5,$6,NULL)`,
        ['seed-api-key', demo.id, '测试用 Key', createHash('sha256').update(rawKey).digest('hex'), 'wp_live_test',
         JSON.stringify(['models', 'generations', 'uploads', 'account', 'usage'])],
      );
      const fullKey = 'wp_live_fullkey1111111111111111111111111111111111111111111111111111';
      await client.query(
        `INSERT INTO api_keys(id,user_id,name,key_hash,prefix,scopes,daily_cap) VALUES ($1,$2,$3,$4,$5,$6,NULL)`,
        ['seed-api-key-full', demo.id, '测试用全能力 Key', createHash('sha256').update(fullKey).digest('hex'), 'wp_live_full',
         JSON.stringify(['models', 'generations', 'uploads', 'account', 'usage', 'credits'])],
      );
      await client.query(
        `INSERT INTO magic_links(token,user_id,expires_at) VALUES ($1,$2,$3)`,
        ['seed-magic-token', demo.id, new Date(Date.now() + 15 * 60_000).toISOString()],
      );
      await client.query(`INSERT INTO redeem_codes(code,amount,max_uses,used_count) VALUES ('seed-race-code',100,1,0)`);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      await client.end();
    }
    return;
  }

  // 注册接口不接受 is_admin（这是对的），测试需要管理员就直改测试库 —— 库是临时的
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(dbFile);
  db.exec(`UPDATE users SET is_admin = 1, credits = 5000, plan = 'pro' WHERE email = 'demo@local.test'`);
  db.exec(`UPDATE users SET credits = 200 WHERE email = 'managed1@local.test'`);

  // 契约测试里「批量删除 / 废纸篓 / 分享」这些用例要求账号下已有作品。
  // 这些作品只能靠真实生成产出（要花钱且要等），所以直接在临时库里造两条已完成记录。
  const demo = db.prepare(`SELECT id FROM users WHERE email = 'demo@local.test'`).get();
  if (demo) {
    const mk = db.prepare(`
      INSERT INTO generations
        (id, user_id, type, model, prompt, status, progress, output_type, cost_credits,
         result_url, thumb_url, completed_at)
      VALUES (?, ?, 'video', 'seedance-1.0-pro', ?, 'succeeded', 100, 'video', 5, ?, ?, ?)
    `);
    for (let i = 1; i <= 3; i++) {
      const ts = new Date().toISOString();
      mk.run(
        `seed-gen-${i}`,
        demo.id,
        `种子作品 ${i}：一位旅人站在日落的海边`,
        '/media-cache/seed-demo.mp4',
        '/uploads/seed-demo-thumb.png',
        ts,
      );
    }
  }

  // ---- 给「跨用户所有权」与「团队越权」两个用例造前置数据 ----
  // 这两条用例此前一直走 t.diagnostic 分支（等于空转），因为它们假定库里
  // 已经存在「对端 member 的作品」和「团队里的 member」。真跑起来库是空建的，
  // 断言从来没被执行过 —— 这种"绿"没意义，所以数据在这里造实。
  // 站点归属用例：resolveSite() 在没有 ?site= / Host 匹配时，会兜底取"第一条 active 站点"。
  // 库里一条 sites 都没有时 site_id 恒为 null，那条断言就只能验 null —— 等于没验。
  db.prepare(`INSERT INTO sites(id, slug, name, domain, status) VALUES (?, ?, ?, NULL, 'active')`)
    .run('seed-site', 'seed', 'Seed Site');

  const m1 = db.prepare(`SELECT id FROM users WHERE email = 'managed1@local.test'`).get();
  if (demo && m1) {
    // ① 对端用户也要有作品，否则跨用户访问 /api/generations/:id 只能测到 404 的"不存在"分支
    const mkM1 = db.prepare(`
      INSERT INTO generations
        (id, user_id, type, model, prompt, status, progress, output_type, cost_credits,
         result_url, thumb_url, completed_at)
      VALUES (?, ?, 'video', 'seedance-1.0-pro', ?, 'succeeded', 100, 'video', 5, ?, ?, ?)
    `);
    mkM1.run(
      'seed-gen-managed1',
      m1.id,
      '对端成员的作品：用于验证跨用户所有权隔离',
      '/media-cache/seed-demo.mp4',
      '/uploads/seed-demo-thumb.png',
      new Date().toISOString(),
    );

    // ② 建一个组织，demo 是 owner、managed1 是 member，
    //    这样 /api/team/overview 才有 members，member 越权用例才有真实 target.id
    const orgId = 'seed-org-team';
    db.prepare(`INSERT INTO organizations(id, name, owner_id, credits) VALUES (?, ?, ?, ?)`)
      .run(orgId, 'Seed Team', demo.id, 1000);
    const addMember = db.prepare(`INSERT INTO team_members(org_id, user_id, role) VALUES (?, ?, ?)`);
    addMember.run(orgId, demo.id, 'owner');
    addMember.run(orgId, m1.id, 'member');
  }

  // ---- 给 /api/v1 开放 API 造一把真实 key ----
  // v1 是对外契约（Bearer wp_live_*），api.test.mjs 此前只验了「无 key → 401」，
  // 认证之后的行为一条没测。这里按 v1.js 的 hashKey（sha256 hex）造一把，
  // scopes 故意不含 'credits'，用来验证 requireScope 真的拦得住。
  if (demo) {
    const rawKey = 'wp_live_testkey0000000000000000000000000000000000000000000000000000';
    const keyHash = createHash('sha256').update(rawKey).digest('hex');
    db.prepare(`
      INSERT INTO api_keys(id, user_id, name, key_hash, prefix, scopes, daily_cap)
      VALUES (?, ?, ?, ?, ?, ?, NULL)
    `).run(
      'seed-api-key',
      demo.id,
      '测试用 Key',
      keyHash,
      'wp_live_test',
      JSON.stringify(['models', 'generations', 'uploads', 'account', 'usage']),
    );
    // 同时给 demo 留一把「全部能力」的 key，credits 接口要用
    const rawFull = 'wp_live_fullkey1111111111111111111111111111111111111111111111111111';
    db.prepare(`
      INSERT INTO api_keys(id, user_id, name, key_hash, prefix, scopes, daily_cap)
      VALUES (?, ?, ?, ?, ?, ?, NULL)
    `).run(
      'seed-api-key-full',
      demo.id,
      '测试用全能力 Key',
      createHash('sha256').update(rawFull).digest('hex'),
      'wp_live_full',
      JSON.stringify(['models', 'generations', 'uploads', 'account', 'usage', 'credits']),
    );
  }

  // 一次性登录链接：供 magic-link/consume 的并发双花用例使用。
  // 服务端没有真实发信通道（未配 MAIL_* 时 /send 返 501），所以直接种一条。
  if (demo) {
    db.prepare(
      `INSERT INTO magic_links(token, user_id, expires_at) VALUES (?, ?, ?)`
    ).run('seed-magic-token', demo.id, new Date(Date.now() + 15 * 60_000).toISOString());
  }

  // 兑换码：给「并发抢名额」用例准备一个 max_uses=1 的码
  db.prepare("INSERT INTO redeem_codes(code, amount, max_uses, used_count) VALUES (?, ?, ?, ?)")
    .run("seed-race-code", 100, 1, 0);

  db.close();
}

async function main() {
  fs.mkdirSync(logDir, { recursive: true });

  if (process.env.TEST_DEBUG === '1') console.error('[step] 0/4 spawn server, db=' + dbFile);
  server = spawn(process.execPath, ['src/server.js'], {
    cwd: API_ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_DRIVER: TEST_DRIVER,
      SQLITE_PATH: dbFile,
      AUTH_SECRET: 'test-only-secret',
      NODE_ENV: 'test',
      RATE_LIMIT_PREFIX: `wangpai-test-${PORT}`,
      DEV_LOGIN: '1',      // 仅本进程的测试实例，且 server.js 另有回环校验
      SKIP_CAPTCHA: '1',
      LOG_DIR: logDir,
      LOG_LEVEL: 'warn',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverErr = '';
  let serverOut = '';
  server.stderr.on('data', (b) => { serverErr += b.toString(); });
  // stdout 必须有人读：spawn 时给 'pipe' 却没人监听，管道写满（Windows 约 64KB）后
  // 子进程会阻塞在 write() 上，整个测试就吊死在那儿。日志迁移到 log.js 之后
  // 每条请求都会往 stdout 写一行，很容易填满 —— 这就是「测试跑着跑着不动了」的根因。
  server.stdout.on('data', (b) => {
    serverOut = (serverOut + b.toString()).slice(-4000); // 只留最后 4KB 用于报错
  });
  server.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[test] 测试实例意外退出 code=${code}\n${serverErr || serverOut}`);
    }
  });

  if (process.env.TEST_DEBUG === '1') console.error('[step] 1/4 等 health');
  const up = await waitHealth();
  if (!up) {
    console.error('[test] 测试实例启动超时，stderr：\n' + serverErr);
    process.exit(1);
  }

  if (process.env.TEST_DEBUG === '1') console.error('[step] 2/4 注册与造数据');
  await registerAndPromote();

  const testArgs = ['--test', '--test-timeout=30000'];
  if (process.env.TEST_PATTERN) testArgs.push('--test-name-pattern', process.env.TEST_PATTERN);
  testArgs.push('test/api.test.mjs');
  const runner = spawn(process.execPath, testArgs, {
    cwd: API_ROOT,
    env: { ...process.env, TEST_BASE: BASE },
    stdio: 'inherit',
  });

  if (process.env.TEST_DEBUG === '1') console.error('[step] 3/4 跑 node --test');
  const code = await new Promise((resolve) => runner.on('exit', resolve));
  cleanup();
  process.exit(code ?? 1);
}

main().catch((e) => {
  console.error('[test] 自举失败：', e);
  cleanup();
  process.exit(1);
});
