/**
 * 本地种子：建一个测试组织，把账号设成 owner，并准备一个兑换码
 *
 *   node scripts/seed-team.js [ownerEmail] [memberEmail]
 *
 * 只写本地 SQLite。
 */
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';

const DB = process.env.SQLITE_PATH
  || path.join(import.meta.dirname, '..', 'var', 'wangpai.db');
if (!fs.existsSync(DB)) { console.error('找不到数据库:', DB); process.exit(1); }

const ownerEmail = (process.argv[2] || 'demo@local.test').toLowerCase();
const memberEmail = (process.argv[3] || '').toLowerCase();
const db = new DatabaseSync(DB);
const cuid = () => 'c' + Date.now().toString(36) + crypto.randomBytes(9).toString('hex').slice(0, 16);

const owner = db.prepare('SELECT id, email FROM users WHERE lower(email) = ?').get(ownerEmail);
if (!owner) { console.error('owner 用户不存在:', ownerEmail); process.exit(1); }

let org = db.prepare('SELECT * FROM organizations WHERE owner_id = ?').get(owner.id);
if (!org) {
  const id = cuid();
  db.prepare(`INSERT INTO organizations(id, name, owner_id, credits, status) VALUES (?,?,?,?, 'active')`)
    .run(id, 'Demo Org', owner.id, 0);
  org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(id);
}
db.prepare(`INSERT OR IGNORE INTO team_members(org_id, user_id, role) VALUES (?,?, 'owner')`).run(org.id, owner.id);
db.prepare(`UPDATE users SET org_id = ?, org_role = 'owner' WHERE id = ?`).run(org.id, owner.id);

let member = null;
if (memberEmail) {
  member = db.prepare('SELECT id, email FROM users WHERE lower(email) = ?').get(memberEmail);
  console.log('member 账号:', member ? member.email : `未注册(${memberEmail}) — 可用邀请码流程申请加入`);
}

const code = 'WPAN-TEST-' + crypto.randomBytes(3).toString('hex').toUpperCase();
db.prepare(`INSERT OR IGNORE INTO redeem_codes(code, amount, max_uses, used_count) VALUES (?,?,?,0)`)
  .run(code, 50, 1);

console.log('组织已就绪');
console.log('  orgId    :', org.id);
console.log('  orgName  :', org.name);
console.log('  owner    :', owner.email, `(${owner.id})`);
console.log('  redeemCode:', code, '(50 元宝)');
