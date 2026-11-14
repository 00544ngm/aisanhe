/**
 * 重启对账测试 —— 锁定「提交生成后进程重启，记录永久卡 processing 且已扣费」这个洞。
 *
 * 背景：POST /api/generate 在事务里建记录并扣积分，然后才靠 `setTimeout(1500)` 把
 * 任务交给管线。定时器活在内存里，进程在窗口内重启，那条记录就永远停在 processing：
 * 用户看到"生成中"，永远不会完成，积分也不会退。
 *
 * 这里起一个真实实例（临时库 + 独立端口）+ 预置一条 1 小时前的 processing 记录，
 * 断言启动对账把它判失败并全额退款。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { findFreePort } from './free-port.mjs';

const apiRoot = path.resolve(import.meta.dirname, '..');
// 同上：固定端口会让第二次运行必红，还留下孤儿监听进程。
const PORT = await findFreePort();

async function waitHealth(timeoutMs = 30_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      if (r.ok) return true;
    } catch {
      /* 还没起来 */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

test('启动对账：卡住的 processing 记录被判失败并全额退款', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-reconcile-'));
  const dbFile = path.join(dir, 'r.db');

  const seed = new DatabaseSync(dbFile);
  seed.exec(fs.readFileSync(path.join(apiRoot, 'schema.sqlite.sql'), 'utf8'));
  // 990 = 已经扣过一次 10 分之后的余额；退款后应回到 1000
  seed
    .prepare('INSERT INTO users(id,email,name,password_hash,credits) VALUES(?,?,?,?,?)')
    .run('u1', 'reconcile@local.test', 'R', 'x', 990);
  seed
    .prepare(
      `INSERT INTO generations(id,user_id,type,model,prompt,status,progress,output_type,cost_credits,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      'stuck-1',
      'u1',
      'image',
      'seedream-4.0',
      'reconcile probe',
      'processing',
      10,
      'image',
      10,
      new Date(Date.now() - 60 * 60_000).toISOString()
    );
  seed.close();

  const srv = spawn(process.execPath, ['src/server.js'], {
    cwd: apiRoot,
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_DRIVER: 'sqlite',
      SQLITE_PATH: dbFile,
      AUTH_SECRET: 'reconcile-probe-secret-reconcile-probe',
      NODE_ENV: 'test',
      LOG_DIR: dir,
      LOG_LEVEL: 'error',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  srv.stdout.on('data', (b) => {
    log += b;
  });
  srv.stderr.on('data', (b) => {
    log += b;
  });

  let check;
  try {
    assert.ok(await waitHealth(), `服务未能就绪：\n${log.slice(-1500)}`);
    // 对账在 listen 回调里异步跑，给它一点时间
    await new Promise((r) => setTimeout(r, 1200));

    const d = new DatabaseSync(dbFile);
    check = {
      generation: d.prepare('SELECT status, error FROM generations WHERE id=?').get('stuck-1'),
      user: d.prepare('SELECT credits FROM users WHERE id=?').get('u1'),
      logs: d.prepare('SELECT delta, kind FROM credit_logs WHERE user_id=?').all('u1'),
    };
    d.close();
  } finally {
    srv.kill();
    // 等进程真的退出（最多 10s），别用固定 200ms —— 端口没释放的话下一次
    // 运行会 EADDRINUSE，而这正是「第一次绿、之后必红」的来源。
    await Promise.race([
      new Promise((r) => srv.once('exit', r)),
      new Promise((r) => setTimeout(r, 10_000)),
    ]);
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    } catch {
      /* 文件仍被占用时留给系统清理 */
    }
  }

  assert.equal(check.generation.status, 'failed', '超时的 processing 记录必须被判失败');
  assert.match(String(check.generation.error), /重启|中断|超时/, '错误信息应说明是重启导致');
  assert.equal(Number(check.user.credits), 1000, `必须全额退款（实测余额 ${check.user.credits}，期望 1000）`);
  const refund = check.logs.find((l) => l.kind === 'refund');
  assert.ok(refund, '必须留下一条 refund 流水，否则对不上账');
  assert.equal(Number(refund.delta), 10);
});
