import { normalizeArkSeedreamSize } from './arkImage';

export type ModelPricingEntry = {
  modelPattern: string;
  price: number;
  displayName: string;
  maxPixels?: number;
};

// Sorted by specificity (longest pattern first) so "doubao-seedream-5-0-lite" matches before "doubao-seedream-5-0"
const SEEDREAM_PRICING: ModelPricingEntry[] = [
  { modelPattern: 'doubao-seedream-5-0-lite', displayName: 'Seedream 5.0 Lite', price: 0.22 },
  { modelPattern: 'doubao-seedream-5-0-260128', displayName: 'Seedream 5.0 Pro', price: 0.30, maxPixels: 2_360_000 },
  { modelPattern: 'doubao-seedream-5-0-260128', displayName: 'Seedream 5.0 Pro', price: 0.60 },
];

const K_RESOLUTIONS: Record<string, number> = {
  '1K': 1024,
  '2K': 2048,
  '3K': 3072,
  '4K': 4096,
};

// Gemini pricing: flat or K-tier (based on max edge dimension)
const GEMINI_PRICING: GeminiTierEntry[] = [
  { modelPattern: 'gemini-2.5-flash-image', displayName: 'Gemini 2.5 Flash', price: 0.28, maxDimension: Infinity },
  { modelPattern: 'gemini-3.1-flash-image', displayName: 'Gemini 3.1 Flash', price: 0.32, maxDimension: 512 },
  { modelPattern: 'gemini-3.1-flash-image', displayName: 'Gemini 3.1 Flash', price: 0.48, maxDimension: 1024 },
  { modelPattern: 'gemini-3.1-flash-image', displayName: 'Gemini 3.1 Flash', price: 0.73, maxDimension: 2048 },
  { modelPattern: 'gemini-3.1-flash-image', displayName: 'Gemini 3.1 Flash', price: 1.09, maxDimension: Infinity },
  { modelPattern: 'gemini-3-pro-image', displayName: 'Gemini 3 Pro', price: 0.96, maxDimension: 2048 },
  { modelPattern: 'gemini-3-pro-image', displayName: 'Gemini 3 Pro', price: 1.73, maxDimension: Infinity },
];

type GeminiTierEntry = {
  modelPattern: string;
  displayName: string;
  price: number;
  maxDimension: number;
};

function matchModelPricing(model: string): ModelPricingEntry | undefined {
  const rawModel = String(model || '').trim().toLowerCase();
  if (!rawModel.startsWith('doubao-seedream-')) return undefined;

  for (const entry of SEEDREAM_PRICING) {
    if (rawModel.startsWith(entry.modelPattern)) return entry;
  }
  return undefined;
}

function parseSeedreamPixelCount(size: string): number {
  const raw = String(size || '').trim().toLowerCase();

  const kMatch = raw.match(/^(\d+)k$/i);
  if (kMatch) {
    const edge = K_RESOLUTIONS[kMatch[0].toUpperCase()] || 2048;
    return edge * edge;
  }

  const pixelMatch = raw.match(/^(\d{2,5})x(\d{2,5})$/);
  if (pixelMatch) {
    return Number(pixelMatch[1]) * Number(pixelMatch[2]);
  }

  // Fallback: apply Seedream's own normalization and re-parse
  const normalized = normalizeArkSeedreamSize(size);
  return parseSeedreamPixelCount(normalized);
}

/** Parse a size string to its max edge dimension (longest side in px). */
function parseMaxDimension(size: string): number {
  const raw = String(size || '').trim().toLowerCase();
  const kMatch = raw.match(/^(\d+)k$/i);
  if (kMatch) return K_RESOLUTIONS[kMatch[0].toUpperCase()] || 2048;
  const pixelMatch = raw.match(/^(\d{2,5})x(\d{2,5})$/);
  if (pixelMatch) return Math.max(Number(pixelMatch[1]), Number(pixelMatch[2]));
  return 2048;
}

function matchGeminiPricing(model: string, maxDimension: number): GeminiTierEntry | undefined {
  const rawModel = String(model || '').trim().toLowerCase();
  for (const entry of GEMINI_PRICING) {
    if (rawModel === entry.modelPattern && maxDimension <= entry.maxDimension) return entry;
  }
  return undefined;
}

function calculateGeminiCost(model: string, successCount: number, size?: string | null): number | undefined {
  if (!String(model || '').trim().toLowerCase().startsWith('gemini-')) return undefined;
  if (!successCount || successCount < 1) return 0;
  const maxDimension = size ? parseMaxDimension(size) : 1024;
  const entry = matchGeminiPricing(model, maxDimension);
  if (!entry) return undefined;
  return roundCost(entry.price * successCount);
}

// ===================================================================
// Wangpai（王牌 AI）计价
//
// 价格一律以 GET /api/v1/models 返回的 priceTiers 为准（官方文档 §4：
// 「最终报价表，直接查表取价，不要自己算」）。飞行币 → 人民币按 1:0.1 换算，
// 与历史 usage_logs 口径一致。
//
// 本模块会被客户端组件引用（video/index.tsx 的预估文案），因此**不能**引入
// node:crypto / undici 等仅服务端可用的依赖。目录数据由服务端模块在拉取成功后
// 通过 registerWangpaiModelPricing 同步登记到这里。
// ===================================================================
const CREDITS_TO_RMB = 0.1;

export type WangpaiPriceTierLike = {
  inputs: Record<string, string>;
  priceCredits: number;
};

export type WangpaiPricingSnapshot = {
  id: string;
  priceCredits?: number;
  priceTiers?: WangpaiPriceTierLike[];
};

const wangpaiPricingRegistry = new Map<string, WangpaiPricingSnapshot>();

/** 服务端目录模块在拉取成功后登记价格；客户端打包时此表恒为空，不影响前端。 */
export function registerWangpaiModelPricing(snapshot: WangpaiPricingSnapshot | WangpaiPricingSnapshot[]) {
  const list = Array.isArray(snapshot) ? snapshot : [snapshot];
  for (const item of list) {
    const id = String(item?.id || '').trim();
    if (id) wangpaiPricingRegistry.set(id, item);
  }
}

export function getWangpaiModelPricing(modelId: string): WangpaiPricingSnapshot | null {
  return wangpaiPricingRegistry.get(String(modelId || '').trim()) || null;
}

/** 仅供测试：清空登记表 */
export function resetWangpaiModelPricing() {
  wangpaiPricingRegistry.clear();
}

function isLegacyWangpaiModel(model: string): boolean {
  const raw = String(model || '').trim().toLowerCase();
  return raw.startsWith('creamai:') || raw.startsWith('wp_');
}

function getWangpaiKTier(size?: string | null): string {
  const dim = size ? parseMaxDimension(size) : 1024;
  if (dim <= 1024) return '1K';
  if (dim <= 2048) return '2K';
  return '4K';
}

/**
 * 按「值」匹配价格档位 —— 官方档位的键名不一定等于输入字段名。
 * 实测 wp_febdf65298d3 的输入字段叫 resolution，价格档位的键却是 quality，
 * 但取值同为 480p/720p，所以只能按值比对。
 * 取匹配到的档位里条件最多的那一档；都不匹配时回退 priceCredits。
 */
function matchWangpaiCredits(
  tiers: WangpaiPriceTierLike[] | undefined,
  knownValues: Array<string | null | undefined>,
): number | undefined {
  if (!tiers?.length) return undefined;
  const pool = knownValues
    .map((value) => String(value ?? '').trim().toLowerCase())
    .filter(Boolean);

  let best: { keys: number; credits: number } | null = null;
  for (const tier of tiers) {
    const entries = Object.entries(tier?.inputs || {});
    const matched = entries.every(([, value]) => pool.includes(String(value).trim().toLowerCase()));
    if (!matched) continue;
    if (!best || entries.length > best.keys) best = { keys: entries.length, credits: tier.priceCredits };
  }

  return best?.credits;
}

export function wangpaiCreditsToRmb(credits: number) {
  return roundCost(credits * CREDITS_TO_RMB);
}

function calculateWangpaiCost(
  model: string,
  successCount: number,
  size?: string | null,
  quality?: string,
  referenceCount?: number,
): number | undefined {
  const pricing = getWangpaiModelPricing(model);
  // 不在登记表里、也不是旧前缀的模型，交给后面的供应商兜底，不要在这里猜价
  if (!pricing && !isLegacyWangpaiModel(model)) return undefined;
  if (!successCount || successCount < 1) return 0;
  // 旧前缀但目录里没有对应模型（模型已下线）：价格未知，不猜
  if (!pricing) return undefined;

  const credits =
    matchWangpaiCredits(pricing.priceTiers, [getWangpaiKTier(size), quality]) ?? pricing.priceCredits;
  if (credits == null || !Number.isFinite(Number(credits))) return undefined;

  return wangpaiCreditsToRmb(Number(credits) * successCount);
}

export function calculateCost(
  model: string,
  successCount: number,
  size?: string | null,
  quality?: string,
  referenceCount?: number,
): number | undefined {
  // Wangpai 优先（creamai: / wp_ 前缀）
  const wangpaiCost = calculateWangpaiCost(model, successCount, size, quality, referenceCount);
  if (wangpaiCost !== undefined) return wangpaiCost;

  const geminiCost = calculateGeminiCost(model, successCount, size);
  if (geminiCost !== undefined) return geminiCost;

  const pricing = matchModelPricing(model);
  if (pricing) {
    // 失败不收费，只算成功张数
    if (!successCount || successCount < 1) return 0;

    // flat rate: no maxPixels (or it's the second entry for 5.0 Pro fallback)
    if (!pricing.maxPixels) {
      return roundCost(pricing.price * successCount);
    }

    // tiered: check pixel count
    const pixels = size ? parseSeedreamPixelCount(size) : 0;
    if (pixels <= pricing.maxPixels) {
      return roundCost(pricing.price * successCount);
    }

    // exceeds tier limit → use next matching entry (the higher price)
    const next = SEEDREAM_PRICING.find(
      (e) => e.modelPattern === pricing.modelPattern && e.price !== pricing.price,
    );
    return roundCost((next?.price || pricing.price) * successCount);
  }

  // OpenAI / 中转 兜底（非 Wangpai/Gemini/Doubao 的模型算 OpenAI 兼容）
  if (!successCount || successCount < 1) return 0;
  return roundCost(0.08 * successCount);
}

// ===================================================================
// Wangpai 视频计价（15s 基准，按秒折算）
// ===================================================================
type VideoPricingTier = {
  displayName: string;
  maxDuration: number;
  tiers: Record<string, number>;
};

const VIDEO_PRICING_TIERS: VideoPricingTier[] = [
  {
    displayName: '极速',
    maxDuration: 15,
    tiers: { '480p': 3.5, '720p': 4.5 },
  },
  {
    displayName: '满血',
    maxDuration: 15,
    tiers: { '480p': 4.5, '720p': 5.8, '1080p': 8, '4k': 15 },
  },
];

/** 根据模型 ID 匹配计价档位：fast 类 → 极速，其他（ref/isv2v/m2v）→ 满血 */
function matchVideoPricingTier(modelId: string): VideoPricingTier | undefined {
  const model = String(modelId || '').trim().toLowerCase();
  if (model.includes('fast') || model === 'wangpai:video-fast') {
    return VIDEO_PRICING_TIERS[0]; // 极速
  }
  if (
    model.startsWith('wangpai:video') ||
    model.startsWith('flora:gen:') ||
    model.includes('ref') ||
    model.includes('isv2v') ||
    model.includes('m2v') ||
    model.includes('enhancor')
  ) {
    return VIDEO_PRICING_TIERS[1]; // 满血
  }
  return undefined;
}

// ===================================================================
// Ark（豆包/火山方舟）视频计价（元/秒）
// 来源：火山方舟官方文档 2026.07 定价表
// ===================================================================

type ArkVideoPricingEntry = {
  modelPattern: string;
  pricePerSecond: number;
};

const ARK_VIDEO_PRICING: ArkVideoPricingEntry[] = [
  // 2.0 系列（Token 换算 → 元/秒，1秒≈59160输出Token）
  { modelPattern: 'doubao-seedance-2-0-260128',     pricePerSecond: 1.6565 },
  { modelPattern: 'doubao-seedance-2-0-fast-260128', pricePerSecond: 1.3015 },
  { modelPattern: 'doubao-seedance-2-0-mini-260615', pricePerSecond: 0.8282 },
  // 1.x 系列（官方直接按秒计费，价格已含对应分辨率）
  { modelPattern: 'doubao-seedance-1-5-pro-251215',  pricePerSecond: 1.60 },
  { modelPattern: 'doubao-seedance-1-0-pro-250528',  pricePerSecond: 2.00 },
  { modelPattern: 'doubao-seedance-1-0-pro-fast-251015', pricePerSecond: 1.50 },
  { modelPattern: 'doubao-seedance-1-0-lite-i2v-250428', pricePerSecond: 0.60 },
  { modelPattern: 'doubao-seedance-1-0-lite-t2v-250428', pricePerSecond: 0.50 },
  // Wan 2.1 系列（火山方舟文档价）
  { modelPattern: 'wan2-1-14b-t2v-250225', pricePerSecond: 0.80 },
  { modelPattern: 'wan2-1-14b-i2v-250225', pricePerSecond: 1.20 },
];

/** 1.x 系列分辨率价格覆盖（说明列里明确标注了不同分辨率的价格） */
type ArkVideoResPricing = {
  '480p'?: number;
  '720p'?: number;
  '1080p'?: number;
};
const ARK_VIDEO_RES_PRICING: Record<string, ArkVideoResPricing> = {
  'doubao-seedance-1-5-pro-251215':      { '480p': 0.74, '720p': 1.60, '1080p': 4.01 },
  'doubao-seedance-1-0-pro-250528':      { '480p': 0.93, '720p': 0.93, '1080p': 2.00 },
  'doubao-seedance-1-0-pro-fast-251015': { '480p': 0.70, '720p': 0.70, '1080p': 1.50 },
};

function isArkVideoModel(model: string): boolean {
  const raw = String(model || '').trim().toLowerCase();
  return raw.startsWith('doubao-seedance-') || raw.startsWith('wan2-1-');
}

function calculateArkVideoCost(modelId: string, resolution: string, duration: number): number | undefined {
  const model = String(modelId || '').trim().toLowerCase();
  const entry = ARK_VIDEO_PRICING.find((e) => model.startsWith(e.modelPattern));
  if (!entry) return undefined;

  // 1.x 系列有分辨率价格覆盖时优先使用
  const res = String(resolution || '').trim().toLowerCase() as keyof ArkVideoResPricing;
  for (const [pattern, prices] of Object.entries(ARK_VIDEO_RES_PRICING)) {
    if (model.startsWith(pattern) && prices[res] != null) {
      const dur = Math.max(1, Math.min(duration || 15, 15));
      return roundCost(prices[res]! * dur);
    }
  }

  // 2.0 系列（无分辨率差异）或 1.x 无覆盖时用基准价
  const dur = Math.max(1, Math.min(duration || 15, 15));
  return roundCost(entry.pricePerSecond * dur);
}

export function calculateVideoCost(
  modelId: string,
  resolution: string,
  duration: number,
  priceTiers?: WangpaiPriceTierLike[],
): number | undefined {
  const model = String(modelId || '').trim().toLowerCase();

  // Ark 豆包视频计价
  if (isArkVideoModel(model)) {
    return calculateArkVideoCost(model, resolution, duration);
  }

  // Wangpai 视频计价：优先用官方目录的 priceTiers。
  // 客户端组件拿不到服务端登记表，所以允许由调用方直接把 priceTiers 传进来。
  const tiers = priceTiers?.length ? priceTiers : getWangpaiModelPricing(modelId)?.priceTiers;
  if (tiers?.length) {
    const credits = matchWangpaiCredits(tiers, [resolution, String(duration)]);
    if (credits != null && Number.isFinite(Number(credits))) {
      return wangpaiCreditsToRmb(Number(credits));
    }
  }

  // 兼容历史视频模型 ID（如 wangpai:video-fast）的旧档位表
  const entry = matchVideoPricingTier(model);
  if (!entry) return undefined;

  const res = String(resolution || '').trim().toLowerCase();
  const basePrice = entry.tiers[res];
  if (basePrice == null) return undefined;

  const dur = Math.max(1, Math.min(duration || entry.maxDuration, entry.maxDuration));
  const cost = Math.ceil((basePrice / entry.maxDuration) * dur * 100) / 100;
  return cost;
}

export function estimateVideoCostText(
  modelId: string,
  resolution: string,
  duration: number,
  priceTiers?: WangpaiPriceTierLike[],
): string {
  const cost = calculateVideoCost(modelId, resolution, duration, priceTiers);
  if (cost == null) return '';
  return `≈ ¥${cost.toFixed(2)}`;
}

function roundCost(value: number): number {
  return Math.round(value * 100) / 100;
}
