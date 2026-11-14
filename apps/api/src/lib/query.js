/**
 * query string 里的整数参数。
 *
 * 为什么不能直接 `Number(req.query.x || 20)`：'abc' 是真值，Number('abc') 是 NaN，
 * Math.max(NaN, 1) 还是 NaN，最后 NaN 一路进到 SQL 的 LIMIT / OFFSET。有的驱动
 * 直接报错变成 500，有的当 0 处理返回空结果 —— 两种都不是调用方想要的。
 * 同一个坑还有 `new Date(NaN).toISOString()`（RangeError: Invalid time value）。
 */
export function intParam(raw, { fallback, min, max }) {
  // 空串 / 未传 == 没给，用 fallback；显式给 0 才夹到 min。
  if (raw === undefined || raw === null || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const i = Math.trunc(n);
  if (i < min) return min;
  if (typeof max === 'number' && i > max) return max;
  return i;
}
