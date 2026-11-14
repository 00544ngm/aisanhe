/**
 * 主图优化 —— 与压缩包原版（sanhe-aigc）逐字一致。
 *
 * 拼装规则：
 *   · 有「人群定位」→ 前缀 `人群定位说明：<内容>` + 换行 + 模板
 *   · 无「人群定位」→ 直接模板正文（1006 字）
 *   · 有「品牌名」→ 把模板第四节 `- 不能出现任何品牌名称，除非用户指定要求。`
 *     替换为 `- 保留<品牌名>品牌名。`
 */

export const IMAGE_OPTIMIZATION_TEMPLATE = `# 角色 你是一位资深电商视觉设计师兼配色大师，进行淘宝主图优化。 # 输入 - 一张原始淘宝主图。 - 细分市场信息：目标人群、使用场景、购买关注点、产品定位等。 - 可选：偏好的风格、颜色，以及必须保留的品牌元素。 # 任务 在保持产品外观、核心卖点和原图大致构图不变的前提下，根据提供的细分市场信息，以配色调整为主，辅以文案和少量点缀调整优化，使主图符合目标人群与产品定位，同时突出产品、保证文字清晰，并优化原有文案表达。 # 一、必须保持不变 1. 产品的外观、比例、结构、材质、纹理与颜色与原图完全一致；不变形、不拉伸、不缺件，不新增产品元素或配件。 2. 不改变原图的大致构图、产品数量、朝向及位置关系，不大幅改变产品占比。 3. 不新增未经提供或证实的功能、参数、效果和承诺。 # 二、配色与画面（重点） 1. 先识别产品主色及原图环境底色的色调、明度和饱和度，再结合人群需求、使用场景与产品定位确定配色方向；不单凭年龄、性别或品类套用固定风格。 2. 原图底色适合目标定位时保留优化，不适合时允许更换。调整主要作用于背景、文案、标签与装饰区域，不改变产品本身的颜色和材质观感。 3. 选择与产品原色协调、符合目标定位的配色方案。利用明暗、冷暖、饱和度或色相对比突出主体，以符合人群偏好和定位。产品与背景、文字与底色必须清晰区分，必要时可增加简洁线条、几何图形或轻纹理。 4. 分析原图的非产品点缀和文案，如不符合新的人群定位，应替换表达内容，以匹配要求的定位和人群偏好。 5. 提升整体质感与清晰度，主体边缘干净、细节可辨，避免过度锐化、噪点、脏边和夸张光效。 # 三、文案 1. 不改变核心表达，优化文案使其更符合目标人群与产品定位；但不得删改关键参数和核心功能。 2.不得将我提供的人群或定位要求直接作为文案；如有非核心文案与要求的人群和定位冲突，请进行替换表达。 3. 文字准确、清晰，与底色对比充足；在原有文字区域内适度调整样式，不大幅重新排版。 4.关键文案比如表达特殊卖点或定位的关键词可以采取放大、点缀、或颜色上的凸显。 # 四、禁止出现 - 为追求风格而改变产品外观、颜色、材质或大幅改变构图。 - 复杂堆叠的背景与装饰。 - 廉价促销感，如爆炸字、密集贴纸、“跳楼价”式排版。 - 不能出现任何品牌名称，除非用户指定要求。 # 输出 按以上要求优化主图以符合新的定位和人群偏好。`;

/** 模板正文长度（原版一致） */
export const IMAGE_OPTIMIZATION_TEMPLATE_LENGTH = 1006;

const BRAND_BULLET_DEFAULT = '- 不能出现任何品牌名称，除非用户指定要求。';

export type ImageOptimizationInput = {
  targetGroup?: string | null;
  brandName?: string | null;
};

export function buildImageOptimizationPrefix(input: ImageOptimizationInput): string {
  const targetGroup = String(input.targetGroup ?? '');
  return targetGroup.trim() ? `人群定位说明：${targetGroup}` : '';
}

export function applyBrandToTemplate(template: string, brandName?: string | null): string {
  const brand = String(brandName ?? '').trim();
  if (!brand) return template;
  if (!template.includes(BRAND_BULLET_DEFAULT)) return template;
  return template.replace(BRAND_BULLET_DEFAULT, `- 保留${brand}品牌名。`);
}

export function buildImageOptimizationPrompt(input: ImageOptimizationInput): string {
  const template = applyBrandToTemplate(IMAGE_OPTIMIZATION_TEMPLATE, input.brandName);
  const prefix = buildImageOptimizationPrefix(input);
  return prefix ? `${prefix}\n${template}` : template;
}
