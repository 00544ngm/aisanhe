/**
 * 本地签发一把开放 API Key（复刻线下的 wp_live_ 形态）
 *
 *   node scripts/create-key.js <email> [scopes] [dailyCap]
 *   node scripts/create-key.js demo@local.test               # 默认 scopes（不含 credits）
 *   node scripts/create-key.js demo@local.test "models,generations,uploads,account,usage,credits"
 *
 * 只写本地 SQLite（impl/var/wangpai_clone.db），不碰任何其它数据库。
 */
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';

const DB = process.env.SQLITE_PATH
  || path.join(import.meta.dirname, '..', 'var', 'wangpai.db');

const email = process.argv[2] || 'demo@local.test';
const scopesArg = process.argv[3] || 'models,generations,uploads,account,usage';
const dailyCap = process.argv[4] ? Number(process.argv[4]) : null;

if (!fs.existsSync(DB)) {
  console.error(`找不到数据库：${DB}\n先启动一次后端（会自动建表），或设 SQLITE_PATH`);
  process.exit(1);
}

const db = new DatabaseSync(DB);
const user = db.prepare('SELECT id, email FROM users WHERE lower(email) = lower(?)').get(email);
if (!user) {
  console.error(`用户不存在：${email}（可用 /api/auth/register 先注册）`);
  process.exit(1);
}

// wp_live_ + 43 位 urlsafe（与线上 key 形态一致）
const secret = crypto.randomBytes(32).toString('base64url').slice(0, 43);
const key = `wp_live_${secret}`;
const hash = crypto.createHash('sha256').update(key).digest('hex');
const scopes = JSON.stringify(scopesArg.split(',').map((s) => s.trim()).filter(Boolean));
const id = 'c' + Date.now().toString(36) + crypto.randomBytes(9).toString('hex').slice(0, 16);

db.prepare(
  `INSERT INTO api_keys(id, user_id, name, key_hash, prefix, scopes, daily_cap, webhook_secret)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
).run(id, user.id, 'local-dev', hash, key.slice(0, 12), scopes, dailyCap, null);

console.log('已签发 API Key');
console.log('  user   :', user.email, `(${user.id})`);
console.log('  scopes :', scopes);
console.log('  dailyCap:', dailyCap);
console.log('  key    :', key);
console.log('\n用法：');
console.log(`  curl -s -H "Authorization: Bearer ${key}" http://127.0.0.1:3200/api/v1/models | head -c 200`);
console.log(`  node D:\\1688\\niudun\\recon\\api_v1_conformance.mjs --key ${key}`);
