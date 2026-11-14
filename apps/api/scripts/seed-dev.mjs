/**
 * 开发 / 测试用的种子数据。
 *
 * `apps/api/test/api.test.mjs` 假定存在两个固定账号（demo@local.test 作为团队 owner、
 * managed1@local.test 作为受管成员），并且 demo 至少有一条可收藏的作品。
 * 这些数据原本散落在手写 SQL 里，换机器就丢，这里固化成脚本。
 *
 * 用法：node scripts/seed-dev.mjs
 * 幂等：已存在的账号 / 作品会被跳过，可以反复执行。
 */
import { query, initSchema, driver as DRIVER } from '../src/db.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gradientPng } from './lib/png.mjs';

const now = () => new Date().toISOString();
const id = (p) => p + crypto.randomBytes(10).toString('hex');

/**
 * 作品列表引用 /uploads/seed-demo*.png，但图片文件从来没人生成过 ——
 * 页面上就是两个破图。这里按需补齐（已存在则跳过，保持幂等）。
 */
function ensureDemoImages() {
  const dir = path.join(import.meta.dirname, '..', 'var', 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  const targets = [
    ['seed-demo.png', 768, 768],
    ['seed-demo-thumb.png', 256, 256],
  ];
  let created = 0;
  for (const [name, w, h] of targets) {
    const p = path.join(dir, name);
    if (fs.existsSync(p)) continue;
    fs.writeFileSync(p, gradientPng(w, h, [255, 110, 160], [116, 62, 220]));
    created++;
  }
  return { dir, created };
}

async function upsertUser({ email, name, orgId, orgRole, managed, isAdmin = false, credits = 500 }) {
  const found = (await query('SELECT * FROM users WHERE lower(email) = $1', [email])).rows[0];
  if (found) {
    await query(
      `UPDATE users SET name = $2, org_id = $3, org_role = $4, is_managed_member = $5,
              is_admin = $6, credits = CASE WHEN credits > 0 THEN credits ELSE $7 END, updated_at = $8
        WHERE id = $1`,
      [found.id, name, orgId, orgRole, managed ? 1 : 0, isAdmin ? 1 : 0, credits, now()]
    );
    return found.id;
  }
  const uid = id('cu');
  await query(
    `INSERT INTO users(id, email, name, password_hash, avatar, credits, plan, is_admin, token_version,
                       org_id, org_role, is_managed_member, created_at, updated_at)
     VALUES ($1,$2,$3,NULL,$4,$5,'free',$6,0,$7,$8,$9,$10,$10)`,
    [uid, email, name, '/avatars/defaults/2.png', credits, isAdmin ? 1 : 0, orgId, orgRole, managed ? 1 : 0, now()]
  );
  return uid;
}

async function ensureOrg(ownerId) {
  const found = (await query("SELECT * FROM organizations WHERE name = $1", ['Demo Studio'])).rows[0];
  if (found) return found.id;
  const oid = id('org');
  await query(
    `INSERT INTO organizations(id, name, owner_id, credits, status, created_at)
     VALUES ($1,$2,$3,$4,'active',$5)`,
    [oid, 'Demo Studio', ownerId, 10000, now()]
  );
  return oid;
}

async function ensureGeneration(userId, { prompt, type = 'image', model = 'gemini-2.5-flash-image' }) {
  const found = (await query(
    'SELECT id FROM generations WHERE user_id = $1 AND prompt = $2 LIMIT 1', [userId, prompt]
  )).rows[0];
  if (found) return found.id;
  const gid = id('cg');
  await query(
    `INSERT INTO generations(id, user_id, type, model, prompt, status, progress, output_type,
                             ratio, cost_credits, result_url, thumb_url, is_favorite,
                             completed_at, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,'done',100,'image','1:1',10,$6,$7,0,$8,$8,$8)`,
    [gid, userId, type, model, prompt,
     '/uploads/seed-demo.png', '/uploads/seed-demo-thumb.png', now()]
  );
  return gid;
}

async function main() {
  // 表结构已由 server 启动时建好；这里只在库文件为空时补建一次
  await initSchema(
    new URL(DRIVER === 'pg' ? '../schema.sql' : '../schema.sqlite.sql', import.meta.url).pathname
      .replace(/^\/([A-Za-z]:)/, '$1')
  );
  console.log(`[seed] driver=${DRIVER}`);

  // 0) 作品引用的演示图（代码里有 URL，文件却没有 —— 页面上会显示破图）
  const imgs = ensureDemoImages();
  console.log(`[seed] demo images: ${imgs.created} created -> ${imgs.dir}`);

  // 1) demo 账号（团队 owner）
  let demoId = await upsertUser({
    email: 'demo@local.test', name: 'Demo', orgId: null, orgRole: null, managed: false, isAdmin: true, credits: 5000,
  });
  const orgId = await ensureOrg(demoId);
  demoId = await upsertUser({
    email: 'demo@local.test', name: 'Demo', orgId, orgRole: 'owner', managed: false, isAdmin: true, credits: 5000,
  });

  // 2) managed1：同一组织的受管成员（越权用例的对端）
  const memberId = await upsertUser({
    email: 'managed1@local.test', name: 'Managed One', orgId, orgRole: 'member', managed: true, credits: 1000,
  });

  // 3) 各自一条作品：收藏 toggle 与跨用户 404 都需要真实数据
  const demoGen = await ensureGeneration(demoId, { prompt: 'seed: 演示作品（demo）' });
  const memberGen = await ensureGeneration(memberId, { prompt: 'seed: 演示作品（managed1）' });

  console.log('[seed] demo       =', demoId);
  console.log('[seed] managed1   =', memberId);
  console.log('[seed] org        =', orgId);
  console.log('[seed] generation =', demoGen, '/', memberGen);
  console.log('[seed] done');
  process.exit(0);
}

main().catch((e) => { console.error('[seed] failed:', e); process.exit(1); });
