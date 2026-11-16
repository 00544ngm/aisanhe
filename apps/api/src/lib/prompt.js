/**
 * 提示词增强（本地规则版）
 *
 * 为什么要有这个文件：`/api/generate/optimize-prompt` 收 2 积分，此前实现是
 * 「不管输入是什么，一律追加固定后缀 centered composition, soft natural light,
 * clean minimal background, refined product photography」—— 用户付了积分，
 * 拿到的是一个与自己提示词无关的常量串，接口名与行为不符。
 *
 * 这里不接外部 LLM（没有可用凭据，且 2 积分的定价对应的是一个即时本地操作，
 * 不是异步推理任务）。改成真正按内容分析的规则增强：
 *   1. 检测用户已经写了的要素（镜头 / 光线 / 构图 / 风格 / 质量 / 背景）；
 *   2. 只补缺的那些，已写的不重复堆叠；
 *   3. 按目标类型（image / video）给不同的补充词表 —— 视频要运镜，图不要；
 *   4. 追加负面提示词段落（用户没写时）。
 *
 * 局限说在前面：它不会「理解」语义，只是要素检测 + 差异化补齐。
 * 但对 2 积分的本地操作，这个契约是诚实的：可见地按输入变化，且可预测。
 */

/** 要素检测表。key 是要素名，value 是「用户已经写了」的判定正则 */
const FACETS = {
  shot: /close-?up|macro|wide[- ]angle|telephoto|portrait shot|full[- ]body|特写|近景|中景|远景|全景|俯拍|仰拍|航拍|大特写/i,
  light: /light|lighting|backlit|rim light|golden hour|studio|softbox|柔光|侧光|逆光|顺光|自然光|打光|光线|光效/i,
  composition: /composition|framing|centered|centre|rule of thirds|symmetr|构图|三分|居中|对称|留白/i,
  style: /style|anime|cinematic|watercolor|oil paint|cyberpunk|photoreal|pixel art|风格|动漫|电影感|赛博|水彩|油画|写实|国风|扁平/i,
  quality: /\b(4k|8k|hd|uhd)\b|high detail|sharp focus|ultra[- ]detailed|高清|超清|细节|锐利/i,
  background: /background|backdrop|背景|场景/i,
  negative: /negative\s*:|负面|不要[:：]/i,
};

/** 各目标缺省补齐词。顺序即拼接顺序：先说拍什么，再说怎么拍 */
const FILL_IMAGE = [
  ['composition', 'centered composition'],
  ['light', 'soft natural light'],
  ['background', 'clean minimal background'],
  ['quality', 'high detail, sharp focus'],
];

const FILL_VIDEO = [
  ['shot', 'medium shot with slow camera push-in'],
  ['light', 'motivated cinematic lighting'],
  ['style', 'cinematic color grading'],
  ['quality', 'high detail, stable motion'],
];

/* 音频（语音生成）要补的是「怎么念」，不是「怎么拍」：
   情绪、语速、停顿、音色、场景用途。画面类词表套上来会把提示词带偏。 */
const FILL_AUDIO = [
  ['shot', 'clear articulation, natural pacing'],
  ['light', 'warm friendly tone'],
  ['style', 'conversational delivery'],
  ['quality', 'clean recording, no background noise'],
];

const DEFAULT_NEGATIVE_IMAGE =
  'blurry, low resolution, watermark, text artifacts, extra fingers, distorted face, oversaturated';
const DEFAULT_NEGATIVE_VIDEO =
  'flicker, frame jitter, morphing artifacts, watermark, subtitles, abrupt cut';
const DEFAULT_NEGATIVE_AUDIO =
  'clipping, background noise, echo, monotone, robotic voice, abrupt cut';

/**
 * 归一化：把各种分隔符统一成 ", "，去掉重复短语与空项。
 * 中文逗号、顿号、分号在复刻站里都出现过，用户混用很常见。
 */
function normalizeTerms(input) {
  return String(input || '')
    .replace(/[，、；;]/g, ',')
    .split(',')
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .filter((s, i, arr) => arr.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === i);
}

/**
 * @param {string} rawPrompt 用户原始提示词
 * @param {{ target?: 'image'|'video'|'audio', maxChars?: number }} [options]
 * @returns {{ prompt: string, added: string[], skipped: string[] }}
 *   added   本次真正补进去的短语
 *   skipped 用户已写过因而跳过的要素名（便于前端告知「你已写了光线，未重复添加」）
 */
export function optimizePrompt(rawPrompt, options = {}) {
  const target = options.target === 'video' ? 'video' : options.target === 'audio' ? 'audio' : 'image';
  const maxChars = Number(options.maxChars) > 0 ? Number(options.maxChars) : 1200;

  const original = String(rawPrompt || '').trim();
  const terms = normalizeTerms(original);
  const has = {};
  for (const [name, re] of Object.entries(FACETS)) has[name] = re.test(original);

  const fill = target === 'video' ? FILL_VIDEO : target === 'audio' ? FILL_AUDIO : FILL_IMAGE;
  const added = [];
  const skipped = [];
  for (const [facet, phrase] of fill) {
    if (has[facet]) {
      skipped.push(facet);
      continue;
    }
    added.push(phrase);
    terms.push(...phrase.split(',').map((s) => s.trim()));
    has[facet] = true; // 同一要素只补一次
  }

  let prompt = terms.join(', ');

  // 负面词单独一段：用户的正文里已经有了就不动，避免把用户的负面词挤到正文里
  if (!has.negative) {
    const negative = target === 'video' ? DEFAULT_NEGATIVE_VIDEO : target === 'audio' ? DEFAULT_NEGATIVE_AUDIO : DEFAULT_NEGATIVE_IMAGE;
    prompt += `\nnegative: ${negative}`;
  }

  if (prompt.length > maxChars) {
    // 超长时优先保留用户原文，截断补的部分而不是截用户的词
    const roomForOriginal = Math.min(original.length, Math.floor(maxChars / 2));
    prompt = `${original.slice(0, roomForOriginal)}, ${added.join(', ')}`.slice(0, maxChars);
  }

  return { prompt, added, skipped };
}

export const FACET_NAMES = Object.keys(FACETS);
