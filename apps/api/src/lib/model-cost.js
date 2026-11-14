import { query as q } from '../db.js';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 网页端模型的单次上游成本（元宝）。
 *
 * 上游账单口径不统一（图片按张、视频按秒、文本按 token），
 * 这里只解决「网页一次生成大概花了多少钱」，供毛利看板使用。
 * 成本由管理员在后台录入，未录入的模型不计入毛利，只统计收入。
 */

let ready = null;

export function ensureModelCost() {
  if (!ready) {
    ready = (async () => {
      await q(
        `CREATE TABLE IF NOT EXISTS model_cost (
           model_id TEXT PRIMARY KEY,
           unit TEXT NOT NULL,
           cost_price DOUBLE PRECISION,
           note TEXT,
           updated_at TEXT
         )`
      );
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

function unitOf(type) {
  if (type === 'second' || type === '1k_tokens') return type;
  if (type === 'video' || type === 'audio') return 'second';
  return 'image';
}

/** 首次启动：用「模型定价」里同名上游模型的成本做初始值 */
export async function seedModelCost() {
  await ensureModelCost();
  const { rows } = await q('SELECT model_id FROM model_cost LIMIT 1');
  if (rows.length) return 0;
  let models = [];
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), 'data', 'models.json'), 'utf8');
    const parsed = JSON.parse(raw);
    models = Array.isArray(parsed) ? parsed : parsed.models ?? [];
  } catch {
    models = [];
  }
  if (!models.length) return 0;
  const pricing = (await q(
    `SELECT upstream_model, unit, cost_price FROM model_pricing
      WHERE cost_price IS NOT NULL AND status = 'active'`
  )).rows;
  const byUpstream = new Map(pricing.map((p) => [String(p.upstream_model), p]));
  let n = 0;
  for (const m of models) {
    const p = byUpstream.get(String(m.id));
    if (!p) continue;
    await q(
      `INSERT INTO model_cost(model_id, unit, cost_price, note, updated_at)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT(model_id) DO NOTHING`,
      [m.id, p.unit, Number(p.cost_price), '初始值：取自模型定价', new Date().toISOString()]
    );
    n += 1;
  }
  return n;
}

export async function listCosts() {
  await ensureModelCost();
  const { rows } = await q('SELECT model_id, unit, cost_price, note, updated_at FROM model_cost');
  const map = new Map();
  for (const r of rows) {
    map.set(String(r.model_id), {
      unit: r.unit,
      costPrice: r.cost_price === null ? null : Number(r.cost_price),
      note: r.note ?? null,
      updatedAt: r.updated_at ?? null,
    });
  }
  return map;
}

export async function setCost(modelId, { unit, costPrice, note }) {
  await ensureModelCost();
  const u = unitOf(unit);
  const price = costPrice === null || costPrice === undefined ? null : Number(costPrice);
  await q(
    `INSERT INTO model_cost(model_id, unit, cost_price, note, updated_at)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT(model_id) DO UPDATE SET unit = $2, cost_price = $3, note = $4, updated_at = $5`,
    [modelId, u, price, note ?? null, new Date().toISOString()]
  );
}
