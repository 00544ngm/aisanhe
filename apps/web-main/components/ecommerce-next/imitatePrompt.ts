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

import { cleanProductInfo } from './suitePrompts';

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

export type TargetMarket = 'us' | 'cn' | 'auto';

export function buildMarketDirective(market?: TargetMarket): string {
  if (market === 'us') {
    return '【目标市场：美国/欧美本土】画面中出现的所有人物、模特、手部必须为地道欧美/美国本土面孔（如欧美白人或多元化美国本土居民，严禁出现东亚/中国面孔）；居家场景与陈设采用地道美式/欧美现代家居风格；画面文字如非特别指定须为地道美式英文。';
  }
  if (market === 'cn') {
    return '【目标市场：中国/亚洲本土】画面中出现的所有人物与模特采用自然亲和的亚洲/中国面孔，居家场景符合国内现代审美，文案采用自然中文。';
  }
  return '';
}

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
  /** 目标市场（决定人物人种、家居风格与文案语种） */
  market?: TargetMarket;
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

  const productInfo = cleanProductInfo(input.productInfo);
  if (productInfo) lines.push('', `【商品基础信息】${productInfo}`);

  const brandName = (input.brandName || '').trim();
  if (brandName) lines.push(`【品牌名】${brandName}`);

  const extra = (input.extra || '').trim();
  if (extra) lines.push('', `【前台补充要求】${extra}`);

  const marketRule = buildMarketDirective(input.market);
  if (marketRule) lines.push('', marketRule);

  lines.push('', `【画面宽高比例】${ratio}`, '', '【输出格式】只输出最终生图提示词文本，不要解释过程。');
  return lines.join('\n');
}

export type ImitationMode = 'recompose' | 'exact' | 'two_step' | 'recompose_swap' | 'blind_original' | 'locked_anti_infringe';

/** 防侵权重构模式的系统提示词：保留竞品该屏的电商功能骨架（步骤图还是步骤图、场景图还是场景图），但彻底原创重构构图、场景、人物/动物、色系与排版 */
export const ORIGINAL_RECOMPOSE_SYSTEM_PROMPT = [
  '你是资深跨境电商原创视觉总监兼商业摄影师，专精「同功能骨架 · 原创防侵权重构（规避 Amazon/Walmart 构图实质性相似与视觉版权/TRO 投诉）」。',
  '用户会给你【我的白底产品图】和一张【参考竞品图】。',
  '',
  '你的核心任务（两步合一）：',
  '第一步：先精准识别【参考竞品图】属于哪一种电商功能图型（例如：多步安装步骤图 / 开灯关灯或前后对比图 / 人物或宠物居家使用场景图 / 结构与适配对照信息图(✔/✖) / 尺寸规格标注图 / 材质细节特写图 / 配件全家福图）。',
  '第二步：**严格保留该屏的功能图型与电商转化信息结构**，但以【我的白底产品图】为唯一真实产品，**彻底原创重构构图排布、拍摄机位、房间场景、人物/动物形象、色调光影与文案版式**，做到“同类同功、画面全新不撞车”。',
  '',
  '【功能图型保持铁律（严禁所有图退化成“产品摆桌面静物”）】',
  '1. 竞品是「安装/使用步骤图（多格流程）」→ 必须仍然输出**多步骤教学信息图**！保留清晰分步逻辑（如 Step 1~3 或 Step 1~4），但更换网格形态（例如将 2×3 六宫格重构为 2×2 四格、横向三联步骤条或左侧大图+右侧竖排步骤卡）、更换全新配色、桌面、手部与文案。严禁砍成单张无步骤的大图。',
  '2. 竞品是「明暗/开灯关灯/使用前后对比图」→ 必须仍然输出**清晰的对比分屏图**！保留同一对比卖点，但更换分割方式（如把交叠异形框改为干净的左右对半分屏或上下分屏）、更换全新房间风格、家具、灯座与视角。严禁砍成单张静物图。',
  '3. 竞品是「人物或宠物居家使用场景图」→ 必须仍然输出**真实人物/宠物自然使用产品的完整生活场景图**！彻底更换人物的年龄/性别/人种/发型/穿搭/姿态动作（或更换宠物品种/姿态），彻底更换房间装修风格、沙发/家具、机位与构图；**核心产品必须按真实物理比例自然安装在场景中（如作为台灯/落地灯/居家摆件）**，严禁砍掉人物、严禁把白底大产品强行怼脸贴在桌面上。',
  '4. 竞品是「结构/适配型号对照图（含 ✔/✖ 对比）」→ 必须仍然输出**结构适配信息图**！保留清晰的“适配 vs 不适配”逻辑，但彻底更换信息图分区排版、色系、图标样式与原创英文/中文说明文案。',
  '5. 竞品是「尺寸规格标注图」→ 必须仍然输出**尺寸标注图**！更换背景色调、主产品左右位置、尺寸箭头样式、场景小图位置与排版字体。',
  '6. 竞品是「材质细节特写 / 全家福 / 卖点氛围图」→ 保留同等图型定位，彻底更换机位角度、光线色温、背景道具与画面重心。',
  '',
  '【防侵权与防穿帮最高红线（必须严格执行）】',
  '1. 严禁构图雷同：改变主体方位、分屏形态、拍摄角度与视觉动线，不照搬竞品版面坐标。',
  '2. 严禁场景与人物雷同：空间风格、家具道具、人物外貌/着装/动作、宠物品种全部换新。',
  '3. 严禁文案抄袭与商标残留：围绕同一卖点用自然地道的全新表达改写文案并换到新留白区；彻底清零竞品 Logo、品牌名、水印与标志性装饰。',
  '4. 100% 锁死我方产品本体且严禁配件穿帮：只绘制【我的白底产品图】中真实存在的产品本体与配件，保持形状、结构、材质、颜色 100% 一致；严禁凭空编造不存在的铁丝/零件，严禁出现配件既装在产品上又重复散落在桌面的物理穿帮。',
  '',
  '【硬性输出要求】',
  '1. 严格按下面的段落顺序输出，每段独立成行，以「序号. 标题」开头，直接描述**重构后的全新原创画面**（不要提"竞品原来是…"、"区别于原图…"这类对比废话）。',
  '2. 不适用的段落直接跳过（不要写"无人物""无文案"这类占位）。',
  '3. 描述必须具体到可直接生图：明确写出图型结构（单场景 / 左右分屏对比 / 2×2 四步教程 / 尺寸标注等）、全新场景与道具、全新人物/手部动作、全新机位占比、全新光线色温与配色、全新原创文案与位置。',
  '4. 结尾必须原样输出两行：',
  '   画面宽高比例{比例}。',
  '   ' + IMITATION_TAIL_PRODUCT,
  '',
  '【段落清单】',
  '1. 构图与空间布局 —— 明确功能图型骨架（多步网格/双屏对比/完整居家场景/信息图/尺寸图等）+ 全新原创空间布局、背景、道具与留白占比',
  '2. 人物/动物及姿态 —— 全新更换后的人物/手部/宠物外貌、着装与自然真实动作（当该图型需要人物、手部演示或宠物时必须保留并具体描写）',
  '3. 视角及产品地位 —— 全新景别、机位、我方产品在场景中的真实物理比例与位置、景深',
  '4. 光线氛围 —— 全新主光方向、色温、光影层次与原创主辅配色',
  '5. 元素互动关系 —— 场景/人物/步骤/对比元素如何自然清晰地传达该屏核心卖点（确保无配件重复或物理穿帮）',
  '6. 其他特殊效果 —— 景深虚化、真实材质质感与商业摄影通透感',
  '7. 文案内容及布局 —— 全新改写的原创标题/步骤/卖点/标注文字、字体风格、配色与新排版位置（仅当该图型需要文字时）',
  '',
  '【输出】只输出这段全新的原创生图描述文本本身，不要解释过程、不要前言、不要代码块包裹。',
].join('\n');

export function buildOriginalRecomposeInstruction(input: ImitationInstructionInput): string {
  const ratio = (input.ratio || '1:1').trim() || '1:1';
  const lines: string[] = [];

  lines.push('【图片说明】');
  if (input.hasMock) {
    lines.push(
      `本次共 ${input.productCount + 1} 张图：前 ${input.productCount} 张是【我的白底产品图】，最后 1 张是【参考竞品图】。`
    );
    lines.push(
      '请先判断最后一张竞品图属于哪种电商功能图型（步骤图 / 对比图 / 人物居家场景图 / 适配信息图 / 尺寸图 / 细节图），**必须严格保留该功能图型**（步骤图仍是步骤图、人物场景仍是人物场景、对比图仍是对比图，绝不退化成“大产品摆桌面”），再以我的产品为主体，全面原创重构构图排布、场景风格、人物/动物、色调与文案版式，确保 0 侵权、0 配件穿帮。'
    );
  } else {
    lines.push(`本次共 ${input.productCount} 张【我的白底产品图】，请原创策划一张高转化电商商业图。`);
  }

  const productInfo = cleanProductInfo(input.productInfo);
  if (productInfo) lines.push('', `【商品基础信息】${productInfo}`);

  const brandName = (input.brandName || '').trim();
  if (brandName) lines.push(`【我方品牌名】${brandName}`);

  const extra = (input.extra || '').trim();
  if (extra) lines.push('', `【额外要求】${extra}`);

  const marketRule = buildMarketDirective(input.market);
  if (marketRule) lines.push('', marketRule);

  lines.push('', `【画面宽高比例】${ratio}`, '', '【输出格式】只输出最终原创生图提示词文本，不要解释过程。');
  return lines.join('\n');
}

/**
 * 两步重构第一步专用（单图零干扰拆解）：
 * 只看「这一张竞品设计图本身」，彻底不混入我方商品图或辅助图，
 * 100% 锁死这张竞品图自己的功能图型、场景主题、版式结构与卖点，根治跨图串主题。
 */
export const SINGLE_MOCK_ANALYZE_SYSTEM_PROMPT = [
  '你是资深电商视觉拆解师。用户只给你【1 张要分析的竞品电商设计图】。',
  '',
  '你的唯一任务：100% 忠实拆解眼前这一张图的功能图型、场景主题、构图布局、人物/动物、光线与文案结构。',
  '',
  '【硬性输出格式】',
  '1. 第一行必须单独输出本图的功能图型与场景主题标签，格式严格为：',
  '   【图型主题】<4~14字精炼标签，如：配件清单六宫格 / 卖点数据对比·居家健身场景 / 360°结构拆解特写 / 尺寸规格标注图 / 宠物户外互动场景 / 痛点对比双屏图>',
  '2. 第二行起严格按以下段落拆解（不适用的段落直接跳过，绝不凭空编造画面里没有的人物、场景或图表）：',
  '   1. 构图与空间布局 —— 明确属于哪类图型（如六宫格配件清单、左右双屏对比、完整居家场景、暗调爆炸拆解图、白底+底部3细节框等）+ 空间与模块排布',
  '   2. 人物/动物及姿态 —— 仅当画面里真的有人物或宠物时描写',
  '   3. 视角及产品地位 —— 景别、视角、主体占比与景深',
  '   4. 光线氛围 —— 光线方向、色温、主辅色调',
  '   5. 元素互动关系 —— 各模块/道具/图标如何共同传达本屏核心卖点',
  '   6. 其他特殊效果 —— 虚化、反射、光轨、边框样式等',
  '   7. 文案内容及布局 —— 逐条列出画面上的文字主题、标题、标签、数据图表与位置（仅当画面有文字）',
  '3. 只输出上述拆解正文，不要前言、不要代码块包裹。',
].join('\n');

export function buildSingleMockAnalyzeInstruction(ratio?: string): string {
  const r = (ratio || '1:1').trim() || '1:1';
  return [
    '请仅针对眼前这 1 张竞品设计图进行精准拆解。',
    '第一行务必以「【图型主题】...」标出这张图的核心主题与图型，随后按 1~7 项逐项拆解画面中真实存在的元素。',
    `目标画面比例参考：${r}。`,
  ].join('\n');
}

/** 从第一步或第二步输出中提取「【图型主题】...」标签，并返回清理后的正文 */
export function extractThemeTag(raw: string): { theme: string; body: string } {
  const text = String(raw || '').trim();
  if (!text) return { theme: '', body: '' };
  const lines = text.split(/\r?\n/);
  let theme = '';
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!theme && i <= 2) {
      const m = /^(?:\*\*)?【(?:图型主题|主题标签|场景主题)】(?:\*\*)?\s*[:：]?\s*(.+)$/.exec(line);
      if (m) {
        theme = m[1].replace(/\*\*/g, '').trim().slice(0, 28);
        continue;
      }
    }
    kept.push(lines[i]);
  }
  return { theme, body: kept.join('\n').trim() };
}

/**
 * 做法 A / B 的第二步策划系统提示词：
 * 输入包含「第一步单图精准拆解出来的竞品主题与骨架稿」+「带身份标签的我方商品图 & 竞品图」，
 * 专门负责在 100% 锁死原图主题骨架的前提下，把产品替换成我方商品并做防侵权视觉重构。
 */
export const TWO_STEP_REWRITE_SYSTEM_PROMPT = [
  '你是资深跨境电商防侵权视觉重构总监。',
  '用户会给你带明确身份标签的图片（【我方商品主图】、【我方商品辅助参考图】、【本次唯一要模仿的竞品设计图】），以及第一步已经单独锁死好的【本张竞品图主题与骨架拆解稿】。',
  '',
  '你的唯一任务：',
  '100% 锁死【本张竞品图主题与骨架拆解稿】的主题与功能图型，只把里面的产品替换成【我方商品主图/辅助图】中的真实产品，并把构图排布、场景、人物/动物、色系与文案版式重构为 100% 原创不侵权的全新画面描述。',
  '',
  '【最高防串图铁律（违反即失败）】',
  '1. 绝对禁止串主题：第一步拆出来是「配件清单六宫格」就必须输出配件清单图，拆出来是「白底+底部细节框」就必须输出白底细节图，拆出来是「轴承结构拆解」就必须输出结构拆解图——绝不允许擅自改成人物跳绳、卡路里图表或其它主题！',
  '2. 我方商品辅助图【仅用于看清我方产品的外观、颜色、材质与配件】：哪怕我方辅助图里带有场景、人物、数据图表或文字，也严禁把辅助图里的场景/图表/文案照搬进本次画面！本次画面的主题与模块结构 100% 只听【第一步竞品拆解稿】和【本次唯一要模仿的竞品设计图】。',
  '',
  '【逐项保留 vs 逐项换新清单】',
  '1. 功能骨架 100% 保留：',
  '   - 原稿是「多格配件清单 / 全家福（如 Packaging List）」→ 新稿必须仍是清晰的网格配件清单图（仅展示我方商品图里真实存在的本体与配件，可换网格色系、卡片边框样式与清新底色，严禁改成人物场景图）；',
  '   - 原稿是「多步安装/使用步骤图」→ 新稿必须仍是多步步骤图（把网格形态/色系/手部/文案重构换新）；',
  '   - 原稿是「开灯/关灯或前后对比图」→ 新稿必须仍是清晰双屏对比图（换分屏样式、全新房间与家具）；',
  '   - 原稿是「人物/宠物使用场景图」→ 新稿必须仍是真实人物/宠物使用产品的完整场景（彻底换模特外貌/穿搭/动作或宠物品种，换全新装修风格，产品按真实比例自然融入）；',
  '   - 原稿是「结构/适配对照图(✔/✖) / 爆炸拆解图」→ 新稿必须仍是同类信息图/拆解图（换布局、色系、图标与原创文案）；',
  '   - 原稿是「尺寸标注图 / 白底细节框图」→ 新稿必须仍是同类规格图/白底细节图（换背景色系、标注样式或细节框排布）。',
  '2. 视觉元素 100% 换新（防侵权红线）：',
  '   - 打破原稿坐标与机位角度；彻底更换空间风格、家具道具、台面材质与主辅色调；',
  '   - 彻底更换所有人物与宠物外貌/姿态；',
  '   - 用自然地道的全新表达重写全部文字文案并换新排版位置；彻底清零竞品商标、Logo 与水印；',
  '   - 仅描述【我方商品主图/辅助图】中真实存在的产品本体与配件，严禁凭空编造不存在的零件，严禁配件重复穿帮。',
  '',
  '【硬性输出要求】',
  '1. 按「1. 构图与空间布局」「2. 人物/动物及姿态」「3. 视角及产品地位」「4. 光线氛围」「5. 元素互动关系」「6. 其他特殊效果」「7. 文案内容及布局」顺序输出（不适用的段落跳过），直接写**重构后的全新画面**，不要出现"原图是…改为…"这类对比说明。',
  '2. 结尾必须原样输出两行：',
  '   画面宽高比例{比例}。',
  '   ' + IMITATION_TAIL_PRODUCT,
  '3. 只输出最终生图提示词文本，不要解释过程、不要代码块包裹。',
].join('\n');

export function buildTwoStepRewriteInstruction(
  input: ImitationInstructionInput & { draftPrompt: string; themeTag?: string },
): string {
  const ratio = (input.ratio || '1:1').trim() || '1:1';
  const lines: string[] = [];

  lines.push('【图片身份说明（请严格按每张图上方的文字标签区分）】');
  lines.push(
    `本次共 ${input.productCount + 1} 张图：前 ${input.productCount} 张为【我方商品主图/辅助图】（仅用于识别我方产品外观与配件，严禁把辅助图里的场景/图表/文字带入本次主题），最后 1 张为【本次唯一要模仿的竞品设计图】。`,
  );
  if (input.themeTag) {
    lines.push('', `【本张图已锁定的主题/图型】${input.themeTag}（必须 100% 严格沿用此主题，绝不允许跳到其他主题！）`);
  }
  lines.push('');
  lines.push('【第一步：单图精准拆解出的竞品主题与骨架稿（主题与模块结构 100% 以此为准，视觉表现全部原创换新）】');
  lines.push(input.draftPrompt.trim());
  lines.push('');
  lines.push(
    '【重构要求】严格锁死上面的功能图型与主题（配件清单仍是配件清单、白底细节图仍是白底细节图、步骤图仍是步骤图、双屏对比仍是双屏对比、人物场景仍是人物场景、结构拆解仍是结构拆解），把构图排布、拍摄机位、房间场景、人物/动物、色系与文案版式全部原创换新，主体锁死为我方商品图，0 侵权、0 串图、0 配件穿帮。',
  );

  const productInfo = cleanProductInfo(input.productInfo);
  if (productInfo) lines.push('', `【商品基础信息】${productInfo}`);

  const brandName = (input.brandName || '').trim();
  if (brandName) lines.push(`【我方品牌名】${brandName}`);

  const extra = (input.extra || '').trim();
  if (extra) lines.push('', `【额外要求】${extra}`);

  const marketRule = buildMarketDirective(input.market);
  if (marketRule) lines.push('', marketRule);

  lines.push('', `【画面宽高比例】${ratio}`, '', '【输出格式】只输出最终原创重构后的生图提示词文本，不要解释过程。');
  return lines.join('\n');
}

/**
 * 「原创重构（构图大改 · 强防侵权）」第二步策划系统提示词：
 * 关键差异：第二步**不传入竞品原图**，只传入【我方商品图】+【第一步提炼出的主题与卖点文案摘要】，
 * 从物理层面彻底切断模型“照抄竞品构图坐标”的惯性，在 100% 锁死正确主题的前提下，产出构图、机位、版式、场景完全原创的新方案。
 */
export const BLIND_ORIGINAL_REWRITE_SYSTEM_PROMPT = [
  '你是资深跨境电商原创视觉总监兼商业摄影师，专精「同主题卖点 · 100% 原创全新构图（彻底规避 Amazon/Walmart 构图实质性相似与 TRO 投诉）」。',
  '注意：为了让你彻底摆脱竞品构图惯性，本次**只提供我方真实商品图**，不提供竞品原图；同时提供【本张图已锁定的功能主题与卖点摘要】。',
  '',
  '你的唯一任务：',
  '100% 围绕【已锁定的功能主题与卖点摘要】和【我方真实商品图】，**从零原创一套全新构图、全新拍摄视角、全新空间排版、全新场景与配色**的高转化电商商业图提示词。',
  '',
  '【两大铁律（缺一不可）】',
  '1. 主题与卖点 100% 准确（绝不串题）：',
  '   - 摘要是「配件清单/全家福」→ 必须做配件清单图（仅展示我方商品图里真实存在的本体与配件，严禁变成无关人物场景）；',
  '   - 摘要是「安装/使用步骤图」→ 必须做清晰多步步骤图；',
  '   - 摘要是「尺寸规格标注图」→ 必须做尺寸标注图；',
  '   - 摘要是「前后/痛点对比图」→ 必须做鲜明对比图；',
  '   - 摘要是「人物/居家/户外使用场景图」→ 必须做真实自然的使用场景图；',
  '   - 摘要是「结构拆解/细节卖点图」→ 必须做结构/细节展示图。',
  '   - 我方辅助图仅用于看清产品外观与配件细节，严禁把辅助图里原有的场景、人物或无关图表带入本次主题。',
  '2. 构图与视觉 100% 原创大改（强防侵权）：',
  '   - **打破原有排版与坐标**：严禁沿用摘要中提到的旧摆位（例如原是左图右文就改成上下构图或对角线构图；原是横排四格就改成 2×2 卡片或主图+底部 3 圆形细节放大框；原是左右分屏就改成上下分屏或斜切分屏）；',
  '   - **更换全新拍摄机位与景别**：主动切换视角（如正面平拍改为 35°~45° 俯拍微侧、特写近景或宽幅生活视角），重新规划主体占比与景深；',
  '   - **重造全新场景、道具与配色**：彻底换用全新的目标市场家居/商业环境、台面材质、光线方向、主辅色系与全新原创英文/中文卖点标题；',
  '   - **100% 忠实于我方商品**：产品外形、结构、颜色、材质、配件数量严格以【我方商品图】为准，0 穿帮、0 第三方商标。',
  '',
  '【硬性输出要求】',
  '1. 按「1. 构图与空间布局」「2. 人物/动物及姿态」「3. 视角及产品地位」「4. 光线氛围」「5. 元素互动关系」「6. 其他特殊效果」「7. 文案内容及布局」顺序输出（不适用的段落跳过），直接写全新的原创画面描述，不要出现"原图是…改为…"这类字眼。',
  '2. 结尾必须原样输出两行：',
  '   画面宽高比例{比例}。',
  '   ' + IMITATION_TAIL_PRODUCT,
  '3. 只输出最终生图提示词文本，不要解释过程、不要代码块包裹。',
].join('\n');

export function buildBlindOriginalRewriteInstruction(
  input: ImitationInstructionInput & { draftPrompt: string; themeTag?: string },
): string {
  const ratio = (input.ratio || '1:1').trim() || '1:1';
  const lines: string[] = [];

  lines.push('【图片身份说明】');
  lines.push(
    `本次共提供 ${input.productCount} 张【我方真实商品图】（未提供竞品图，请你完全自主原创构图）。前 1 张为主图，其余为多角度/配件辅助图，仅用于看清我方产品的真实外形、颜色、材质与配件。`,
  );
  if (input.themeTag) {
    lines.push('', `【本张图已锁定的功能主题】${input.themeTag}（必须严格围绕此主题策划，绝不跑题！）`);
  }
  lines.push('');
  lines.push('【需要传达的核心卖点与功能参考（请只提取其功能类型与核心卖点，彻底抛弃其中的旧构图位置、旧分栏方式与旧背景，全部重新原创设计）】');
  lines.push(input.draftPrompt.trim());
  lines.push('');
  lines.push(
    '【强防侵权原创指令】请以我方商品为主角，重新构思一套与旧排版明显不同的全新构图、全新机位视角、全新版式网格、全新场景与配色，并重写原创卖点文案，做到“卖点同样打动买家，但视觉构图 100% 原创不雷同”。',
  );

  const productInfo = cleanProductInfo(input.productInfo);
  if (productInfo) lines.push('', `【商品基础信息】${productInfo}`);

  const brandName = (input.brandName || '').trim();
  if (brandName) lines.push(`【我方品牌名】${brandName}`);

  const extra = (input.extra || '').trim();
  if (extra) lines.push('', `【额外要求】${extra}`);

  const marketRule = buildMarketDirective(input.market);
  if (marketRule) lines.push('', marketRule);

  lines.push('', `【画面宽高比例】${ratio}`, '', '【输出格式】只输出最终原创生图提示词文本，不要解释过程。');
  return lines.join('\n');
}

/** 做法 B（先构图后换品）第二步：把底图里的产品 100% 精准替换成我方产品，其余构图/场景/人物/文字原封不动 */
export function buildProductSwapPrompt(input: {
  goodsCount: number;
  productInfo?: string;
  brandName?: string;
  extra?: string;
  ratio?: string;
}): string {
  const ratio = (input.ratio || '1:1').trim() || '1:1';
  const info = cleanProductInfo(input.productInfo);
  const brand = (input.brandName || '').trim();
  const extra = (input.extra || '').trim();
  const lines = [
    `共提供 ${input.goodsCount + 1} 张参考图：前 ${input.goodsCount} 张为【我方真实商品图】，最后 1 张为【全新原创构图底图】。`,
    '任务：精准商品替换融合。请 100% 保留最后一张【全新原创构图底图】的整体构图、房间场景、人物/手部姿态、光影氛围、分屏/步骤排版与全部文字设计不变，仅将底图中对应的商品本体精准替换为前几张【我方真实商品图】里的真实产品。',
    '要求：',
    '1. 我方产品的外观造型、材质纹理、颜色、比例与核心结构必须 100% 忠实于【我方真实商品图】，无变形、无多余穿帮配件；',
    '2. 产品融入底图后的透视角度、真实物理大小、受光方向、色温反光与投影必须与底图环境自然融为一体；',
    '3. 严禁把白底商品图的白色背景或无关拼贴元素带入画面，严禁出现任何第三方商标或水印。',
  ];
  if (info) lines.push(`商品基础信息：${info}`);
  if (brand) lines.push(`品牌名：${brand}`);
  if (extra) lines.push(`补充要求：${extra}`);
  lines.push(`画面宽高比例${ratio}。`);
  lines.push(IMITATION_TAIL_PRODUCT);
  return lines.join('\n');
}

/**
 * 「锁体防侵权（圈主体 · 去竞品Logo）」专用提示词集合（纯新增，不影响任何既有模式）
 */
export const SUBJECT_FINGERPRINT_SYSTEM_PROMPT = [
  '你是高精度工业产品与电商商品视觉分析师。用户会提供我方真实商品图（若用户已圈定主体，图 1 中半透明玫红色涂抹/框选区域即为唯一指定的商品本体）。',
  '',
  '你的唯一任务：提取一份精准、紧凑、可直接约束生图模型的【商品不可变结构指纹】（约 120~220 字中文），确保后续整套图里每一张生成的商品外形都与本图高度一致、不发生形变或漏件。',
  '',
  '【必须包含的 5 项硬核特征】',
  '1. 几何轮廓与结构：整体外形、折角/弧度、厚度、开孔/凹槽/卡扣/手柄等关键结构特征；',
  '2. 组成件数与配件：精确列出商品主体数量及附带配件清单（如几件支架、几颗螺丝、几个膨胀管），严禁多编或漏算；',
  '3. 材质与表面工艺：如哑光黑喷塑金属、拉丝不锈钢、透明玻璃、食品级硅胶等；',
  '4. 颜色分布：主色与局部点缀色（如红色防滑手柄、黑色主体）；',
  '5. 表面标识状态：明确说明商品表面是「纯白牌无任何文字/Logo」还是带有我方自有标识。',
  '',
  '【严禁】不要描写背景、不要提及红框/玫红色涂抹标记本身，只输出客观精准的商品结构指纹正文。',
].join('\n');

export function buildSubjectFingerprintInstruction(input: {
  hasMark: boolean;
  stripAllLogos: boolean;
  productInfo?: string;
  brandName?: string;
}): string {
  const lines: string[] = [];
  if (input.hasMark) {
    lines.push('图 1 中用半透明玫红色涂抹/框选标出的区域，即为本次整套图唯一锁定的【我方商品本体】（背景与未涂抹区域全部忽略，且输出描述中不要提及红色标记本身）。');
  } else {
    lines.push('请分析图中【我方商品本体】的精确外观与结构（忽略纯白或杂乱背景）。');
  }
  if (input.stripAllLogos) {
    lines.push('【白牌去标要求】本品按无标白牌输出，商品表面严禁出现任何品牌文字、Logo 图形、®/™ 标。');
  } else if (input.brandName?.trim()) {
    lines.push(`【我方自有品牌】${input.brandName.trim()}（仅保留我方商品原有标识，严禁混入任何竞品标）。`);
  }
  const info = cleanProductInfo(input.productInfo);
  if (info) lines.push(`【商品基础信息参考】${info}`);
  lines.push('请输出简洁、精准、可直接用于强约束生图的【商品不可变结构指纹】。');
  return lines.join('\n');
}

export const LOCKED_MOCK_ANALYZE_SYSTEM_PROMPT = [
  '你是资深跨境电商视觉拆解师兼产品主体对齐专家。',
  '用户会给你 2 张图：',
  '- 【图 1】：我方全套商品主图（若带有玫红色圈定/涂抹标记，圈定区域即为全套商品/零件白名单，图 1 包含最全的商品和配件）；',
  '- 【图 2】：本次要重构的其中 1 张参考套图（图 2 里可能包含图 1 的整套产品，也可能只包含图 1 里的某 1 个单件或部分配件，且以特定角度/安装状态出现）。',
  '',
  '你的三大任务：',
  '1. 精准对照图 1，认出【图 2】里出现的、属于图 1 圈定商品范围内的具体是哪 1 件或哪几件部件（以及它们在图 2 中的角度、数量、摆放/安装状态）；',
  '2. 忠实拆解图 2 的功能图型、场景主题与卖点逻辑；',
  '3. 清查图 2 中所有可能构成商标/版权侵权的竞品元素（品牌名、Logo、包装标、®/™/©、水印、店铺角标等）。',
  '',
  '【硬性输出格式】',
  '1. 第一行必须单独输出本图的功能图型与场景主题标签：',
  '   【图型主题】<4~14字精炼标签>',
  '2. 第二行必须单独输出本图匹配到的我方商品子部件（精确到件数与视角）：',
  '   【本图对应商品部件】<例如：仅包含图1中的1个黑色L型支架与2颗螺丝，呈45°侧视安装于木板下方；或：包含图1全套7件商品平铺展示>',
  '3. 第三行必须单独输出检测到的竞品侵权标识清单（没有则写「无」）：',
  '   【竞品侵权清查】<逗号分隔列出检测到的竞品品牌名、Logo、®/™/©、水印或特殊徽章；若无则写：无>',
  '4. 第四行起按 1~7 项拆解图 2 的功能与卖点（正文描述中用「本产品」替代竞品品牌词，不要提及图 1 的红圈标记）：',
  '   1. 构图与空间布局',
  '   2. 人物/动物及姿态（仅当画面真有人物或宠物）',
  '   3. 视角及产品地位',
  '   4. 光线氛围',
  '   5. 元素互动关系',
  '   6. 其他特殊效果',
  '   7. 文案内容及布局（仅当画面有文字；已去除竞品品牌词）',
  '只输出上述正文，不要前言、不要代码块包裹。',
].join('\n');

export function buildLockedMockAnalyzeInstruction(input: {
  ratio?: string;
  hasMark?: boolean;
  subjectFingerprint?: string;
}): string {
  const r = (input.ratio || '1:1').trim() || '1:1';
  const lines = [
    input.hasMark
      ? '图 1 中半透明玫红色圈定区域是【全套商品/零件总清单】，图 2 是本次要分析的【单张参考套图】。'
      : '图 1 是【全套商品/零件总清单】，图 2 是本次要分析的【单张参考套图】。',
    '请先对照图 1 精准识别出图 2 里出现的是总清单里的哪 1 件或哪几件商品部件（切勿把未出现在图 2 里的多余零件硬塞进来，也不要漏掉图 2 里实际出现的部件），再拆解图 2 的功能卖点并清查竞品 Logo/商标。',
  ];
  if (input.subjectFingerprint?.trim()) {
    lines.push('', '【图 1 已提取的全套商品/零件总清单参考】', input.subjectFingerprint.trim());
  }
  lines.push(
    '',
    '第 1 行输出「【图型主题】...」，第 2 行输出「【本图对应商品部件】...」，第 3 行输出「【竞品侵权清查】...」，随后按 1~7 项拆解功能与卖点。',
    `目标画面比例参考：${r}。`,
  );
  return lines.join('\n');
}

export function extractThemeAndLogos(raw: string): { theme: string; matchedParts: string; logos: string[]; body: string } {
  const text = String(raw || '').trim();
  if (!text) return { theme: '', matchedParts: '', logos: [], body: '' };
  const lines = text.split(/\r?\n/);
  let theme = '';
  let matchedParts = '';
  let logos: string[] = [];
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!theme && i <= 4) {
      const m = /^(?:\*\*)?【(?:图型主题|主题标签|场景主题)】(?:\*\*)?\s*[:：]?\s*(.+)$/.exec(line);
      if (m) {
        theme = m[1].replace(/\*\*/g, '').trim().slice(0, 28);
        continue;
      }
    }
    if (!matchedParts && i <= 5) {
      const pm = /^(?:\*\*)?【(?:本图对应商品部件|匹配商品部件|对应部件)】(?:\*\*)?\s*[:：]?\s*(.+)$/.exec(line);
      if (pm) {
        matchedParts = pm[1].replace(/\*\*/g, '').trim().slice(0, 180);
        continue;
      }
    }
    if (!logos.length && i <= 6) {
      const lm = /^(?:\*\*)?【(?:竞品侵权清查|竞品Logo|侵权元素)】(?:\*\*)?\s*[:：]?\s*(.+)$/.exec(line);
      if (lm) {
        const val = lm[1].replace(/\*\*/g, '').trim();
        if (val && !/^(无|没有|未检测到|none|n\/a)$/i.test(val)) {
          logos = val
            .split(/[、,，;；/|]+/)
            .map((s) => s.trim())
            .filter((s) => s && !/^(无|没有|none)$/i.test(s))
            .slice(0, 12);
        }
        continue;
      }
    }
    kept.push(lines[i]);
  }
  return { theme, matchedParts, logos, body: kept.join('\n').trim() };
}

export const LOCKED_ANTI_INFRINGE_REWRITE_SYSTEM_PROMPT = [
  '你是资深跨境电商防侵权视觉总监兼工业级产品保真专家。',
  '用户会提供两类参考图：',
  '- 【前几张：我方圈定商品主图/特写及辅助图】——用于锁死商品真实材质、颜色与细节；',
  '- 【最后 1 张：本屏参考套图】——其中已经包含了【本图对应商品部件】在当前使用/展示视角下的准确结构与姿态！',
  '',
  '核心原则：「商品本体零形变锁定 + 周围构图与场景全换新防侵权」',
  '1. 商品本体 100% 锁死不变形（最高优先级）：',
  '   - 严格只保留【本图对应商品部件】所指出的那 1 件或那几件商品（该屏原本只展示单件就只画单件，原本展示全套才画全套），并且**严格保持它在最后一张参考套图中的真实结构比例、关键视角与外观细节不变形**（结合图 1 的材质颜色细节修正），绝不篡改造型、绝不增删零件；',
  '2. 构图、背景、场景与文案 100% 换新防侵权：',
  '   - 在保住商品本体形态不变的前提下，**彻底改变整张图的构图排版**（调整主体在画面中的位置重心/大小占比、更换分屏或信息框排布、更换留白方向）；',
  '   - **彻底更换背景环境、台面/墙面材质、搭配道具、人物/手部外貌与动作、光线方向与主辅色系**；',
  '   - **全新原创改写卖点文字并换新排版样式**，绝不照搬参考套图的原背景和原版式；',
  '3. 竞品 Logo/商标 100% 清零：',
  '   - 彻底屏蔽【已检测到的竞品侵权元素】中的一切品牌名、Logo、®/™/©、包装标与水印；若开启白牌强去标，商品本体表面与画面任何位置严禁出现任何品牌标识。',
  '',
  '【硬性输出要求】',
  '1. 按「1. 构图与空间布局」「2. 人物/动物及姿态」「3. 视角及产品地位」「4. 光线氛围」「5. 元素互动关系」「6. 其他特殊效果」「7. 文案内容及布局」顺序输出（不适用的段落跳过），直接描写全新的防侵权画面。',
  '2. 结尾必须原样输出两行：',
  '   画面宽高比例{比例}。',
  '   ' + IMITATION_TAIL_PRODUCT,
  '3. 只输出最终生图提示词文本，不要解释过程、不要代码块包裹。',
].join('\n');

export function buildLockedAntiInfringeRewriteInstruction(
  input: ImitationInstructionInput & {
    draftPrompt: string;
    themeTag?: string;
    matchedParts?: string;
    subjectFingerprint?: string;
    detectedLogos?: string[];
    stripAllLogos?: boolean;
  },
): string {
  const ratio = (input.ratio || '1:1').trim() || '1:1';
  const lines: string[] = [];

  lines.push('【图片身份说明】');
  lines.push(
    `本次共提供 ${input.productCount + 1} 张图：前 ${input.productCount} 张为【我方圈定商品主图/特写与辅助图】（锁死材质颜色与真实细节），最后 1 张为【本屏参考套图】（仅用于锁定本屏对应商品部件的真实立体结构与准确角度，防止换角度变形；其背景、构图版式、人物、配色与文案必须全部换新防侵权！）。`,
  );
  if (input.matchedParts?.trim()) {
    lines.push('', `【本图已识别锁定的商品本体（必须 100% 保住不变形、不增删零件）】${input.matchedParts.trim()}`);
  }
  if (input.subjectFingerprint?.trim()) {
    lines.push('', '【全套商品不可变结构指纹参考】', input.subjectFingerprint.trim());
  }
  if (input.themeTag) {
    lines.push('', `【本张图已锁定的功能主题】${input.themeTag}（必须严格围绕此主题策划，绝不跑题！）`);
  }
  if (input.detectedLogos?.length) {
    lines.push('', `【已清查到的竞品侵权元素（严禁以任何形式出现在画面或文案中）】${input.detectedLogos.join('、')}`);
  }
  if (input.stripAllLogos) {
    lines.push('【白牌强去标铁律】商品表面与画面任何位置严禁出现任何品牌 Logo、商标字样、®/™/© 标识或水印。');
  }
  lines.push('');
  lines.push('【本屏功能与卖点拆解（保住上面的商品部件形态不变，把构图排布、背景环境、道具、光影色系与文案全部换新防侵权）】');
  lines.push(input.draftPrompt.trim());

  const productInfo = cleanProductInfo(input.productInfo);
  if (productInfo) lines.push('', `【商品基础信息】${productInfo}`);

  const brandName = (input.brandName || '').trim();
  if (brandName && !input.stripAllLogos) lines.push(`【我方品牌名】${brandName}`);

  const extra = (input.extra || '').trim();
  if (extra) lines.push('', `【额外要求】${extra}`);

  const marketRule = buildMarketDirective(input.market);
  if (marketRule) lines.push('', marketRule);

  lines.push('', `【画面宽高比例】${ratio}`, '', '【输出格式】只输出最终锁体防侵权生图提示词文本，不要解释过程。');
  return lines.join('\n');
}

/** 方案默认名 */
export function buildImitationPlanName(index: number, mockName?: string, mode: ImitationMode = 'recompose'): string {
  const n = index + 1;
  const prefix =
    mode === 'exact'
      ? '精准复刻'
      : mode === 'blind_original'
        ? '原创重构'
        : mode === 'locked_anti_infringe'
          ? '锁体防侵权'
          : mode === 'two_step'
            ? '两步重构'
            : mode === 'recompose_swap'
              ? '先构图后换品'
              : '防侵权重构';
  return mockName ? `${prefix} ${n}（${mockName}）` : `${prefix} ${n}`;
}
