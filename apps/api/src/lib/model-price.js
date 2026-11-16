/**
 * 模型目录的「有效价」：models.json 是出厂目录，管理台的 model_overrides 是运营改价。
 *
 * 之前 model_overrides 只在管理台列表里显示，生成计费和 /generate/models 都直接读
 * models.json，导致「改价」看起来生效、实际扣费不变。这里统一出口：
 *   - 计费：priceCreditsOf() 通过 applyOverride() 拿有效价
 *   - 目录：/generate/models 返回 applyOverride() 后的列表
 */
import { query } from '../db.js';

let overrides = new Map();

export async function refreshModelOverrides() {
  try {
    const rows = (await query('SELECT * FROM model_overrides')).rows;
    overrides = new Map(rows.map((r) => [r.model_id, r]));
  } catch {
    // 表还没建好时退回出厂目录
    overrides = new Map();
  }
  return overrides.size;
}

export function applyOverride(model) {
  if (!model) return model;
  const o = overrides.get(model.id);
  if (!o) return model;
  const next = { ...model };
  if (o.price_credits !== null && o.price_credits !== undefined) next.priceCredits = Number(o.price_credits);
  if (o.enabled !== null && o.enabled !== undefined) next.enabled = Boolean(o.enabled);
  if (o.display_name) next.name = String(o.display_name);
  // 展示位置（运营手动指定）：image / video / audio / assistant / hidden；空 = 不限制
  if (o.category) next.category = String(o.category);
  return next;
}

export async function effectiveModels(models) {
  await refreshModelOverrides();
  /* 管理台「停用」的模型不能出现在目录里。
     原来只做了 applyOverride（把 enabled=false 挂到对象上），但没人读它 ——
     于是后台点停用完，生成页照样能看到、能选、能提交。这里直接过滤掉。 */
  return models
    .map(applyOverride)
    .filter((m) => m && m.enabled !== false);
}
