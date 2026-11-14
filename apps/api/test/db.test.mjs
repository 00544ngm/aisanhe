/**
 * 数据层并发测试 —— 直接打 db.js，不走 HTTP。
 *
 * 为什么不用 HTTP 测并发：`Promise.all` 发 5 个 fetch 到本地 server 时，请求在
 * Express 与 Node 事件循环里被天然摊开，实测**无法复现**事务互踩（取消串行化后
 * HTTP 层那条用例依然全绿）。真正能稳定复现的是同一进程内 5 个 tx() 同时进入。
 *
 * 这组用例锁定的是「SQLite 单连接 + 会话式事务」的核心约束：
 * 两个 tx() 在同一连接上叠 BEGIN，一个抛 "cannot start a transaction within a
 * transaction"，而先 COMMIT 的那个会把对方未完成的事务一起提交 —— 后者是静默的
 * 数据错误，比报错更危险。db.js 用 sqliteTxChain 把 tx() 串行化来消除它。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const apiRoot = path.resolve(import.meta.dirname, '..');

/** 建一个独立临时库并动态 import db.js（db.js 在模块顶层读 env，必须先设再 import） */
async function freshDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-dbconc-'));
  process.env.DB_DRIVER = 'sqlite';
  process.env.SQLITE_PATH = path.join(dir, 'conc.db');

  // 加时间戳绕过 ESM 模块缓存，让每个用例拿到干净的模块实例
  const url = pathToFileURL(path.join(apiRoot, 'src', 'db.js')).href + `?t=${Date.now()}`;
  const db = await import(url);
  await db.initSchema(path.join(apiRoot, 'schema.sqlite.sql'));
  return {
    db,
    // Windows 上 SQLite 连接没关时目录删不掉（EPERM）。db.js 没有暴露 close，
    // 所以这里尽力而为：删不掉就留着，%TEMP% 会被系统清理，不能让清理失败掩盖真实断言。
    cleanup: () => {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
      } catch {
        /* 文件被占用，忽略 */
      }
    },
  };
}

test('tx(): 5 个并发事务全部成功（串行化生效）', async () => {
  const { db, cleanup } = await freshDb();
  try {
    const out = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        db
          .tx(async (c) => {
            await c.query('SELECT 1');
            // 故意在事务中间让出事件循环：不给让出点的话，事务会在同一 tick 内跑完，
            // 并发根本插不进来，这条用例就成了永真断言
            await new Promise((r) => setTimeout(r, 5));
            await c.query('SELECT 1');
            return { tag: `tx${i}`, ok: true };
          })
          .catch((e) => ({ tag: `tx${i}`, ok: false, err: e.message }))
      )
    );

    const failed = out.filter((x) => !x.ok);
    assert.deepEqual(failed, [], `并发事务不应失败，实测失败：${JSON.stringify(failed)}`);
  } finally {
    cleanup();
  }
});

test('tx(): 并发的写入不会丢失，且余额扣减次数与提交次数一致', async () => {
  const { db, cleanup } = await freshDb();
  try {
    await db.query(
      `INSERT INTO users(id,email,name,credits) VALUES ('u1','u1@test','U1',1000)`
    );

    // 5 个并发事务各扣 10 分：最终必须恰好剩 950
    await Promise.all(
      Array.from({ length: 5 }, () =>
        db.tx(async (c) => {
          await c.query('UPDATE users SET credits = credits - 10 WHERE id = $1', ['u1']);
          await new Promise((r) => setTimeout(r, 3));
        })
      )
    );

    const { rows } = await db.query('SELECT credits FROM users WHERE id = $1', ['u1']);
    assert.equal(Number(rows[0].credits), 950, '5 次各扣 10 分后应剩 950（丢一次就是事务被吞了）');
  } finally {
    cleanup();
  }
});

test('tx(): 中途抛错必须整体回滚，不留下半条记录', async () => {
  const { db, cleanup } = await freshDb();
  try {
    await db.query(`INSERT INTO users(id,email,name,credits) VALUES ('u2','u2@test','U2',500)`);

    await assert.rejects(
      () =>
        db.tx(async (c) => {
          await c.query('UPDATE users SET credits = 0 WHERE id = $1', ['u2']);
          throw new Error('boom');
        }),
      /boom/
    );

    const { rows } = await db.query('SELECT credits FROM users WHERE id = $1', ['u2']);
    assert.equal(Number(rows[0].credits), 500, '事务抛错后余额必须回到 500');
  } finally {
    cleanup();
  }
});

test('pool.connect(): SQLite 下明确拒绝，避免绕过串行队列', async () => {
  const { db, cleanup } = await freshDb();
  try {
    await assert.rejects(() => db.pool.connect(), /pool\.connect\(\) 不支持 SQLite/);
  } finally {
    cleanup();
  }
});

test('query(): 普通写入不会被别人的事务回滚吞掉', async () => {
  // 第五轮审核发现：tx() 排队了，但普通 query() 没排队。单连接下它会被卷进
  // 别人正在开着的事务里 —— 那条语句的返回值是"成功"，而对方一旦 ROLLBACK，
  // 这次写入就静默消失。比报错危险，因为调用方拿到的 rowCount 是 1。
  // 现网 pipeline.js / admin-content.js 有 8 处裸写正踩这条路径。
  const { db, cleanup } = await freshDb();
  try {
    await db.query(
      'INSERT INTO users(id, email, name, password_hash, credits) VALUES ($1,$2,$3,$4,$5)',
      ['u3', 'plain@local.test', 'Plain', 'x', 100]
    );

    const txp = db
      .tx(async (c) => {
        await c.query('UPDATE users SET credits = credits + 1 WHERE id = $1', ['u3']);
        await new Promise((r) => setTimeout(r, 60)); // 制造让出点
        throw new Error('rollback-me');
      })
      .catch(() => 'rolled-back');

    const qp = (async () => {
      await new Promise((r) => setTimeout(r, 20)); // 落在事务窗口内
      return db.query('UPDATE users SET credits = 777 WHERE id = $1', ['u3']);
    })();

    const [txRes, qRes] = await Promise.all([txp, qp]);
    assert.equal(txRes, 'rolled-back');
    assert.equal(qRes.rowCount, 1, '普通写自己应报成功');

    const { rows } = await db.query('SELECT credits FROM users WHERE id = $1', ['u3']);
    assert.equal(
      Number(rows[0].credits),
      777,
      `普通写入被事务回滚吞掉了（终值 ${rows[0].credits}，期望 777）：query() 必须与 tx() 共用串行队列`
    );
  } finally {
    cleanup();
  }
});


test('tx(): 超时之后后续查询仍能返回，串行链不会被永久占住', async () => {
  // 第七轮审核：超时只让调用方拿到错误，链还挂在一个永不 settle 的 run() 上，
  // 之后 db.query 2.5s 不返回 —— 一个卡住的事务就能让整库静默停摆。
  process.env.SQLITE_TX_TIMEOUT_MS = '1000';
  const { db, cleanup } = await freshDb();
  try {
    const stuck = db.tx(() => new Promise(() => {}));
    await assert.rejects(stuck, /超过 1000ms 未结束/);

    const r = await Promise.race([
      db.query('SELECT 1 AS ok'),
      new Promise((_, rej) => setTimeout(() => rej(new Error('串行链被卡住：5s 内 db.query 未返回')), 5000)),
    ]);
    assert.equal(r.rows[0].ok, 1);
  } finally {
    delete process.env.SQLITE_TX_TIMEOUT_MS;
    cleanup();
  }
});

test('tx(): 事务结束后从回调里逃逸的异步写入被拒绝，不再静默丢数据', async () => {
  // 第七轮审核：回调里忘了 await 的任务会继承 AsyncLocalStorage 上下文，
  // 事务结束之后仍直接写库、绕过队列；撞上别人的 ROLLBACK 就被吞掉，
  // 表现为 wrote rowCount=1 但终值没变。
  const { db, cleanup } = await freshDb();
  try {
    await db.query("INSERT INTO users(id,email,name,password_hash) VALUES('u1','a@b.c','A','x')");
    let escaped = null;
    await db.tx(async (c) => {
      await c.query("UPDATE users SET credits=100 WHERE id='u1'");
      setTimeout(() => {
        escaped = db.query("UPDATE users SET credits=555 WHERE id='u1'").then(
          () => ({ ok: true }),
          (e) => ({ ok: false, code: e.code }),
        );
      }, 30);
    });
    await new Promise((r) => setTimeout(r, 150));
    const out = await escaped;
    assert.equal(out.ok, false, '事务结束后逃逸的写入必须被拒绝，不能静默成功');
    assert.equal(out.code, 'SQLITE_TX_CLOSED');
    const row = (await db.query("SELECT credits FROM users WHERE id='u1'")).rows[0];
    assert.equal(Number(row.credits), 100, '值不应被逃逸写入改动');
  } finally {
    cleanup();
  }
});
