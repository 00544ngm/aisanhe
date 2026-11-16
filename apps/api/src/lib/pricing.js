import { query as q } from '../db.js';

/**
 * 定价引擎：卖价 = 成本 × 倍率，且不低于成本本身。
 *
 * 为什么要有这个文件：
 * 之前卖价是 models.json 里手填的 priceCredits，成本放在 model_pricing.cost_price，
 * 两者完全脱节 —— 没有任何代码在比较它们。结果是 34 个上架模型里 31 个连成本价都没有，
 * 剩下 3 个倍率只有 1.00~1.07（等于白干）。卖得越多亏得越多，而且看不出来。
 *
 * 口径：
 *   - 成本单位是「币」，与卖价、扣费完全一致（1 元 = 10 币 = 100 credits）
 *   - 按秒计费的模型，cost_price 也是「币/秒」，这里只处理单价，乘时长由调用方负责
 *   - 没有成本价的模型不参与定价，沿用目录里的 priceCredits（等于"未知成本，按原价卖"）
 */

/** 默认加价倍率。低于 1.0 的配置会被夹到 1.0 —— 定价可以薄利，但不能倒贴。 */
export const DEFAULT_MARKUP = Number(process.env.PRICING_MARKUP || 1.8);

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * 按成本算卖价。
 * @param {number} cost 上游成本（币）
 * @param {number} [markup] 倍率，省略用默认值
 * @returns {{ sell: number, markup: number, floorApplied: boolean }}
 */
export function sellFromCost(cost, markup = DEFAULT_MARKUP) {
  const c = Number(cost);
  if (!Number.isFinite(c) || c <= 0) return { sell: null, markup, floorApplied: false };
  const m = Number.isFinite(Number(markup)) ? Math.max(1, Number(markup)) : DEFAULT_MARKUP;
  const raw = round2(c * m);
  // 四舍五入后万一掉到成本以下（成本 0.03、倍率 1.0 之类），抬回成本
  const sell = raw < c ? round2(c) : raw;
  return { sell, markup: m, floorApplied: raw < c };
}

let cache = { at: 0, map: new Map() };
const TTL_MS = 30_000;

/**
 * 读取所有模型的成本价。30 秒缓存，避免每次生成都打库。
 * @returns {Promise<Map<string, { costPrice: number, unit: string }>>}
 */
export async function costMap() {
  if (Date.now() - cache.at < TTL_MS && cache.map.size) return cache.map;
  const map = new Map();
  try {
    const { rows } = await q(
      `SELECT upstream_model, unit, cost_price, sell_price
         FROM model_pricing
        WHERE cost_price IS NOT NULL AND status = 'active'`,
    );
    for (const r of rows) {
      const c = Number(r.cost_price);
      if (!Number.isFinite(c) || c <= 0) continue;
      const sp = Number(r.sell_price);
      map.set(String(r.upstream_model), {
        costPrice: c,
        unit: String(r.unit || 'image'),
        sellPrice: Number.isFinite(sp) && sp > 0 ? sp : null,
      });
    }
  } catch {
    // 表不存在或查询失败时不要影响主流程，退回"没有成本价"
  }
  cache = { at: Date.now(), map };
  return map;
}

/** 手动失效缓存（后台改价后调用） */
export function invalidateCostCache() {
  cache = { at: 0, map: new Map() };
}

/**
 * 给一个模型算出最终卖价。
 * 有成本 → 成本 × 倍率；没成本 → 沿用目录价（原样返回，不动它）。
 *
 * @param {{ id: string, priceCredits?: number }} model
 * @param {Map<string, { costPrice: number }>} costs
 */
export function priceOf(model, costs) {
  const dir = Number(model?.priceCredits);
  const cost = costs.get(String(model?.id));
  if (!cost) {
    return { sell: Number.isFinite(dir) ? dir : null, cost: null, markup: null, source: 'catalog' };
  }
  const { sell, markup } = sellFromCost(cost.costPrice);
  return { sell, cost: cost.costPrice, markup, source: 'cost' };
}

/**
 * 一次算完整个目录，返回 id → { sell, cost, markup }。
 * 供 /api/generate/models 和后台看板共用，保证前后端口径一致。
 */
export async function priceTable(models) {
  const costs = await costMap();
  const out = new Map();
  for (const m of models ?? []) out.set(String(m.id), priceOf(m, costs));
  return out;
}

/* ---------------- 同步接口：给扣费链路用 ----------------
   priceCreditsOf 是同步函数（在下单事务里算钱），不能 await。
   所以把成本表预热进内存，这里只做纯计算。 */

let warm = new Map();

/** 启动时/定时调用，把成本表灌进内存 */
export async function warmCosts() {
  warm = await costMap();
  return warm.size;
}

/**
 * 同步取卖价。没有成本价的模型返回 null，由调用方退回目录价。
 * @param {string} modelId
 * @returns {number|null}
 */
export function sellForSync(modelId) {
  const row = warm.get(String(modelId));
  if (!row) return null;
  /* 优先用表里已经定好的 sell_price —— 那是人工确认过的最终价。
     每次都拿 cost × markup 重算，估算成本（原价 ÷ 倍率）会因浮点四舍五入
     抖出 0.79 / 169.99 这种噪声价，客户看着像在乱跳。 */
  if (row.sellPrice !== null && row.sellPrice !== undefined) return row.sellPrice;
  const { sell } = sellFromCost(row.costPrice);
  return sell;
}

/** 当前内存里有多少个模型有成本价（健康检查用） */
export function warmSize() {
  return warm.size;
}
/**
 * 同步取该模型的加价倍率（= 已定售价 ÷ 成本）。
 * 分档定价的模型（image-2 按分辨率、h3-1 按时长×清晰度）不能用单一价覆盖，
 * 但整体也该跟着成本抬起来 —— 所以统一乘这个倍率，保住档位之间的相对结构。
 */
export function markupForSync(modelId) {
  const row = warm.get(String(modelId));
  if (!row || !row.costPrice) return null;
  const cost = Number(row.costPrice);
  const sell = row.sellPrice !== null && row.sellPrice !== undefined ? Number(row.sellPrice) : null;
  if (!sell || !cost) return null;
  return Math.round((sell / cost) * 1000) / 1000;
}