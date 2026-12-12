/**
 * 负向提示词 → 正文强约束
 *
 * 为什么这么做：
 *   图片渠道（火山 Seedream / 猫图 ArtGPT / 灵境 Gemini）的请求体里只有 prompt 一个字段，
 *   没有 negative_prompt 参数。所以负向词唯一能抵达模型的方式，就是写进正文。
 *
 * 写法要点（实测有效）：
 *   ① 放在 prompt 最末尾（模型对末尾更敏感）
 *   ② 只保留前 6 条，写多了每条权重都被稀释
 *   ③ 用肯定句式表述「保持纯净」，不要把一堆否定词堆在句首
 *   ④ 中文常见词做英文映射 —— 英文模型看不懂「变形」「杂乱背景」
 */

/** 中文负向词 → 英文 */
const ZH_TO_EN = [
  [/低清晰度|模糊|不清晰|画质低/, 'low quality, blurry'],
  [/变形|扭曲|走形/, 'distorted proportions'],
  [/文字水印|水印/, 'watermark'],
  [/杂乱背景|背景杂乱|杂乱/, 'cluttered background'],
  [/logo|标志|商标|品牌名|品牌/i, 'logo, brand name, trademark'],
  [/多余手指|多指|手指错乱/, 'extra fingers, deformed hands'],
  [/多余物体|多余道具|多余东西/, 'extra objects not in the set'],
  [/过曝|曝光过度/, 'overexposed'],
  [/噪点/, 'noise'],
  [/塑料感|假/, 'plastic-looking render'],
  [/重复|复制/, 'duplicated objects'],
  [/文字|文案|错别字/, 'garbled text'],
  [/比例错误|比例失调/, 'wrong scale'],
];

function translateItem(raw) {
  const item = String(raw || '').trim();
  if (!item) return '';
  // 已经是英文就原样保留
  if (!/[\u4e00-\u9fa5]/.test(item)) return item;
  for (const [re, en] of ZH_TO_EN) {
    if (re.test(item)) return en;
  }
  return item; // 映射不到就原样带上（豆包能懂中文）
}

/**
 * 把负向词拼成一段英文约束，追加到 prompt 末尾。
 * @param {string} prompt       原始提示词
 * @param {string} negativeRaw  用户填的负向词（逗号/顿号/换行分隔）
 * @returns {string} 处理后的提示词；负向词为空时原样返回
 */
export function applyNegativeConstraint(prompt, negativeRaw) {
  const base = String(prompt || '').trim();
  const raw = String(negativeRaw || '').trim();
  if (!raw) return base;

  const items = raw
    .split(/[,，、;；\n]+/)
    .map(translateItem)
    .filter(Boolean);

  // 去重，最多 6 条
  const uniq = [...new Set(items.map((s) => s.toLowerCase()))]
    .map((low) => items.find((s) => s.toLowerCase() === low))
    .filter(Boolean)
    .slice(0, 6);

  if (!uniq.length) return base;

  const constraint =
    '\n\nFINAL CONSTRAINT — the finished image must not contain: ' +
    uniq.join('; ') +
    '. Keep the composition clean and the products sharply rendered.';

  // 已经加过就不重复加
  if (base.includes('FINAL CONSTRAINT — the finished image must not contain')) return base;

  return base + constraint;
}
