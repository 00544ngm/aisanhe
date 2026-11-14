import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const directory = fs.mkdtempSync(path.join(process.cwd(), 'var', 'upload-quota-test-'));
process.env.DB_DRIVER = 'sqlite';
process.env.SQLITE_PATH = path.join(directory, 'quota.db');
process.env.USER_UPLOAD_DAILY_MB = '0.0001';

const { query, tx, initSchema, closeDatabase } = await import('../src/db.js');
const { insertUploadWithQuota } = await import('../src/lib/upload-quota.js');

test('上传日配额：第二份超限文件不会留下记录', async () => {
  await initSchema(path.join(process.cwd(), 'schema.sqlite.sql'));
  await query(`INSERT INTO users(id,email,name,credits) VALUES ('quota-user','quota@local.test','Quota',100)`);
  await insertUploadWithQuota(tx, {
    id: 'upload-one', userId: 'quota-user', url: '/uploads/one.png', name: 'one.png', size: 60, mime: 'image/png', purpose: 'test',
  });
  await assert.rejects(
    insertUploadWithQuota(tx, {
      id: 'upload-two', userId: 'quota-user', url: '/uploads/two.png', name: 'two.png', size: 60, mime: 'image/png', purpose: 'test',
    }),
    (error) => error.code === 'USER_UPLOAD_QUOTA',
  );
  const total = (await query(`SELECT count(*) AS n FROM uploads WHERE user_id='quota-user'`)).rows[0].n;
  assert.equal(total, 1);
  await closeDatabase();
  fs.rmSync(directory, { recursive: true, force: true });
});
