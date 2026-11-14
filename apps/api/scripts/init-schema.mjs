/**
 * 建表：按驱动把对应 schema 文件灌进空库（`CREATE TABLE IF NOT EXISTS`，可反复执行）。
 *
 * 与 migrate.mjs 的分工：
 *   - 本脚本 → **建表**（新库初始化；老库只会补上缺的表，不会补列）
 *   - migrate.mjs → **补列**（老库缺列时用；带 schema_migrations 版本记录）
 *
 * 两者都要在首次拉起服务前跑一遍，顺序无所谓（都是幂等的）。
 *
 * 用法：
 *   node scripts/init-schema.mjs
 */
import path from 'node:path';
import { initSchema, driver } from '../src/db.js';

const file = driver === 'pg' ? 'schema.sql' : 'schema.sqlite.sql';
const full = path.join(import.meta.dirname, '..', file);

try {
  await initSchema(full);
  console.log(`[init-schema] driver=${driver}  已建表：${file}`);
  console.log('[init-schema] 下一步可跑 node scripts/migrate.mjs 补列');
  process.exit(0);
} catch (e) {
  console.error(`[init-schema] 失败（${file}）：`, e?.message || e);
  process.exit(1);
}
