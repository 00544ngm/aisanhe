/**
 * 模仿设计套图 —— 提示词模板
 *
 * 本文件**照搬自线上原版**（43.173.104.92:C:\sanhe-aigc\src\app\workspace\_shared\imitationPrompt.ts），
 * 提示词一字未改。改这里之前请先确认原版是否也改了 —— 出图效果与这段文字强绑定。
 *
 * 本模块的「反推」步骤：把每一张「模仿套图」（竞品设计图）交给视觉模型分析，
 * 产出九段式详细视觉描述，该描述再原样作为「出图」步骤的生图提示词。
 *
 * 段落骨架复刻自线上实测产出（3 个真实样本归纳）：
 *   1. 构图与空间布局    ← 总是出现
 *   2. 人物及姿态        ← 画面有人物时
 *   3. 视角及产品地位    ← 总是出现
 *   4. 光线氛围          ← 总是出现
 *   5. 元素互动关系      ← 总是出现
 *   6. 其他特殊效果      ← 总是出现
 *   7. 文案内容及布局    ← 画面有文字时
 *      画面宽高比例{x}。
 *      **保持原产品外观颜色等细节不变。**
 *
 * 本文件零依赖，客户端引用即可。
 */

/** 出图步骤里，每条方案的固定收尾 */
export const IMITATION_TAIL_PRODUCT = '**保持原产品外观颜色等细节不变。**';

/** 反推步骤的系统提示词 —— 必须原样作为独立的 system 消息发送，不能拼进 user 文本，
 *  也不能在末尾追加「不要编号 / 不要解释」之类的收尾（会直接毁掉九段式结构）。 */
export const IMITATION_SYSTEM_PROMPT = [
  '你是资深电商视觉设计师兼场景摄影师。用户会给你【我的产品图】和【要模仿的竞品设计图】。',
  '',
  '你的任务：只分析【要模仿的竞品设计图】的视觉设计，输出一段可直接用于 AI 生图的详细中文描述。',
  '',
  '【最高优先级红线】',
  '1. 描述里出现的"核心产品"，指的都是【我的产品图】里的产品，绝不能描述成竞品图里的产品。',
  '2. 只模仿竞品图的：构图、空间布局、人物姿态、视角、光线、元素互动、文案版式。',
  '3. 不修改产品本身的外观、颜色、材质、结构与比例。',
  '',
  '【硬性输出要求】',
  '1. 严格按下面的段落顺序输出，每段独立成行，以「序号. 标题」开头。',
  '2. 只描述竞品图里实际存在的内容，不要凭空添加元素。',
  '3. 不适用的段落直接跳过（不要写"无人物""无文案"这类占位）。',
  '4. 描述要具体到可执行：场景地点、背景元素、台面材质、道具、主体摆放与占比；',
  '   光线方向/色温(K)/光型/强度百分比/阴影模糊度(px)/高光位置/主辅色调；',
  '   景别、视角、主体位置、占画面宽高比例、景深；',
  '   文字逐条给出内容、字体、颜色、描边、距边缘百分比、字号占画面宽度比例。',
  '5. 结尾必须原样输出两行：',
  '   画面宽高比例{比例}。',
  '   ' + IMITATION_TAIL_PRODUCT,
  '',
  '【段落清单】',
  '1. 构图与空间布局 —— 场景地点、背景元素、台面材质、主体摆放、留白占比',
  '2. 人物及姿态 —— 人物外貌/着装/动作/表情（仅当画面有人物）',
  '3. 视角及产品地位 —— 景别、视角、主体位置、占画面宽高比例、景深',
  '4. 光线氛围 —— 主光方向、色温、光型、强度百分比、阴影模糊度、高光位置、主辅色调',
  '5. 元素互动关系 —— 各元素如何呼应，如何体现产品用途',
  '6. 其他特殊效果 —— 虚化程度、反射、通透感、有无运动模糊/光晕',
  '7. 文案内容及布局 —— 逐条列出文字内容+字体+颜色+描边+位置百分比+字号比例（仅当画面有文字）',
  '',
  '【输出】只输出这段描述文本本身，不要解释过程、不要前言、不要代码块包裹。',
].join('\n');

export type ImitationInstructionInput = {
  /** 商品基础信息（商品名称 / 长宽高） */
  productInfo?: string;
  /** 品牌名 */
  brandName?: string;
  /** 前台补充要求 */
  extra?: string;
  /** 我的产品图张数 */
  productCount: number;
  /** 本次方案是否有对应的模仿图 */
  hasMock: boolean;
  /** 画面比例，写入收尾 */
  ratio?: string;
};

/** 拼装「反推」步骤的用户指令（原样照搬） */
export function buildImitationInstruction(input: ImitationInstructionInput): string {
  const ratio = (input.ratio || '1:1').trim() || '1:1';
  const lines: string[] = [];

  lines.push('【图片说明】');
  if (input.hasMock) {
    lines.push(
      `本次共 ${input.productCount + 1} 张图：前 ${input.productCount} 张是【我的产品图】，最后 1 张是【要模仿的竞品设计图】。`
    );
    lines.push('请只针对最后这一张竞品图来分析，前几张只用于理解我的产品长什么样。');
  } else {
    lines.push(`本次共 ${input.productCount} 张【我的产品图】。`);
    lines.push('没有提供竞品图，请基于我的产品推理一个合适的电商展示场景。');
  }

  const productInfo = (input.productInfo || '').trim();
  if (productInfo) lines.push('', `【商品基础信息】${productInfo}`);

  const brandName = (input.brandName || '').trim();
  if (brandName) lines.push(`【品牌名】${brandName}`);

  const extra = (input.extra || '').trim();
  if (extra) lines.push('', `【前台补充要求】${extra}`);

  lines.push('', `【画面宽高比例】${ratio}`, '', '【输出格式】只输出最终生图提示词文本，不要解释过程。');
  return lines.join('\n');
}

/** 方案默认名 */
export function buildImitationPlanName(index: number, mockName?: string): string {
  const n = index + 1;
  return mockName ? `模仿方案 ${n}（${mockName}）` : `模仿方案 ${n}`;
}
