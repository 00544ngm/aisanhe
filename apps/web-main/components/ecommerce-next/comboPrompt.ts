/**
 * 组合场景（A 主品 + B 辅品）提示词。
 *
 * 模板正文由客户提供，**一个字都不要改**：
 *   COMBO_TEMPLATE 与客户给的原文逐字一致。
 * 需要补的信息（卖点、用户补充）以独立段落追加在模板之后，
 * 不修改模板本身的任何一行。
 *
 * 关键约定（模板里已经写明，代码必须与之对齐）：
 *   Image 1 = 主品 A，Image 2 = 辅品 B
 *   因此 runCombo 提交时必须 references = [A, B]，顺序不能反。
 */

export const COMBO_TEMPLATE = `[GOAL]
We are a Walmart.com (US) seller of a bundle: Product A (main) + Product B (add-on). Image 1 = competitor image of A. Image 2 = competitor image of B. Create a NEW bundle image: A is the hero, B is clearly shown as included. Keep Image 1's information but look clearly different from both images. US buyers: people, places and props look authentically American. English only, US spelling.

[PRIORITY]
If rules conflict: 1) A and B identical to their references, all logos removed; 2) Image 1's information kept, nothing dropped or added; 3) A hero, B clearly visible; 4) image type rules; 5) look different. Never drop information, add claims or change a product to look more different.

[REFERENCE ROLES]
Image 1 decides image type, setting, selling point and all text. Image 2 is used ONLY for B's appearance; never use its background, scene, text, labels or layout.

[IMAGE TYPE]
A) Image 1 has a plain white background and no text = main image: pure white background (#FFFFFF), A large in the center or front, B smaller beside or behind it, both fully visible. No surface, props, scene, text or icons.
B) Any other image: follow all sections.

[PRODUCTS - LOCKED]
A and B keep the exact shape, outline, color, finish, material, proportions and structure of their references. Do not redesign, merge or swap them. Exactly one B. Realistic relative sizes.
Remove every logo, brand name and printed word on both products and everywhere else; leave surfaces plain. Never invent a brand name.

[A vs B]
A: largest, most central, sharpest, about 65-75% of the product area. B: about 25-35%, sharp, same color as Image 2, fully visible, never cropped, blurred, faded or far in the background. Pair them the way a real user would; B never blocks A or its key action.

[TEXT - type B]
- All text comes ONLY from Image 1. Reproduce every text item; copy numbers, sizes and specs exactly, imperial first (if metric only, add the exact imperial value). Keep each value on the item it describes.
- Reword headlines slightly, same meaning; you may add "Bundle". Never add features or claims.
- Add exactly ONE B label: "Includes" + B's generic product type name (no brand). Its line or arrow points to B.
- If Image 1 has no text, the output has no text except that B label.
- Never write "A", "B", "Product A/B", "Image 1/2" or any other word from these instructions in the image.
- Same number of scenes, steps and detail close-ups as Image 1.

[SCENE]
Same kind of location as Image 1: plain or studio background stays plain or studio; a car stays a car; a room stays the same kind of room; outdoor stays the same kind of outdoor place. Same kinds of objects, different designs, new positions, better lighting. Add B naturally.

[ORDER & ANGLE]
Change prop order, sides and spacing so positions do not match Image 1. Change the camera angle about 20-30 degrees or mirror; if that distorts a product, use crop and re-arrangement. Replace branded items with generic ones.

[PEOPLE - if shown in Image 1]
Same number of people and same action, each clearly different: skin tone (light -> medium or deep; deep -> light or medium), hair, face and clothing color; sleeve or cuff if Image 1 shows bare forearms; change one plain accessory; different nails; hands enter from a different side. Exactly 5 fingers per hand, no extra or merged limbs. Never trace the reference person.

[DESIGN - type B]
- Rearrange modules and grid structure; tables keep the same rows, columns and values.
- Headline in a different zone, font, size and container; never cover the products.
- Close-ups, icons and badges: new shape and style, same count and features.
- Accent color by fixed mapping from Image 1's main accent: blue -> deep green #1F6F43; green, teal, red, orange or pink -> navy #1F3A93; yellow, gold, black, gray or none -> deep green #1F6F43; purple -> teal #0F7C80. Use only this color plus white and dark gray.

[RULES]
No watermarks, AI marks, overlay text, or words on walls or props. Short, correctly spelled text. Photorealistic commercial e-commerce style, 1:1, 2000x2000.

[CHECK BEFORE OUTPUT]
Main image pure white, no text? A and B identical, no logos? A hero, B sharp? Text only from Image 1, numbers correct, one B label pointing at B, no "A"/"B" letters? Same location type? Accent color per mapping?`;

export type ComboStyle = 'auto' | 'whitebg' | 'lifestyle';
export type ComboScale = 'auto' | 'a_larger' | 'equal';

export type ComboAnalysis = {
  productA: {
    name: string;
    appearance: string;
    logosFound?: string[];
  };
  productB: {
    name: string;
    appearance: string;
    logosFound?: string[];
  };
  image1Type?: 'white_bg' | 'lifestyle_infographic';
  naturalScale?: string;
  recommendedUsScene?: string;
};

/**
 * 在模板之后追加结构化锁定信息（主体识别结果、去商标铁律、出图模式、比例预设、卖点补充）。
 * COMBO_TEMPLATE 原文保持逐字不变。
 */
export function buildComboPrompt(opts: {
  note?: string;
  userPrompt?: string;
  style?: ComboStyle;
  scale?: ComboScale;
  analysis?: ComboAnalysis | null;
}): string {
  const note = String(opts.note || '').trim();
  const userPrompt = String(opts.userPrompt || '').trim();
  const style: ComboStyle = opts.style || 'auto';
  const scale: ComboScale = opts.scale || 'auto';
  const analysis = opts.analysis || null;

  const extra: string[] = [];

  if (analysis?.productA?.name || analysis?.productB?.name) {
    extra.push('[VISION-LOCKED PRODUCT IDENTITIES — STRICT ANTI-DISTORTION]');
    if (analysis.productA?.name || analysis.productA?.appearance) {
      extra.push(
        `- Product A (Image 1, main hero): ${analysis.productA.name || 'main item'}. Exact appearance to preserve: ${analysis.productA.appearance || 'identical to Image 1'}.`,
      );
    }
    if (analysis.productB?.name || analysis.productB?.appearance) {
      extra.push(
        `- Product B (Image 2, add-on): ${analysis.productB.name || 'add-on item'}. Exact appearance to preserve: ${analysis.productB.appearance || 'identical to Image 2'}.`,
      );
    }
    extra.push(
      '- Keep Product A and Product B as TWO completely separate, physically distinct objects. ZERO feature bleeding, ZERO merging, ZERO color/texture transfer between A and B, and ZERO structural redesign.',
    );
  }

  // 强制去商标 / 去 Logo / 去品牌字（沃尔玛无标/防侵权合规铁律）
  const detectedLogos = [
    ...(analysis?.productA?.logosFound || []),
    ...(analysis?.productB?.logosFound || []),
  ].filter(Boolean);
  extra.push('[STRICT LOGO, BRAND & TRADEMARK REMOVAL — MANDATORY]');
  extra.push(
    '- COMPLETELY REMOVE every brand logo, trademark, emblem, monogram, brand name, hangtag lettering, printed slogan, and watermark from Product A, Product B, packaging, labels, and background. Leave all formerly branded surfaces completely plain, smooth, and unbranded with natural matching material texture.',
  );
  if (detectedLogos.length) {
    extra.push(
      `- Specifically detected marks that MUST NOT appear anywhere in the output: ${detectedLogos.join(', ')}.`,
    );
  }

  // 出图模式控制
  if (style === 'whitebg') {
    extra.push('[OUTPUT STYLE OVERRIDE — WALMART PURE WHITE HERO BUNDLE]');
    extra.push(
      '- Force Walmart.com compliant MAIN HERO image: pure seamless white background (#FFFFFF) with ZERO gray vignette, ZERO gradient, ZERO props, ZERO text, ZERO icons, ZERO badges.',
    );
    extra.push(
      '- Product A is the primary hero; Product B is placed naturally beside or slightly in front of A with clear separation. Both occupy 80-85% of the frame, lit by a single cohesive commercial softbox studio light with soft realistic floor contact shadows.',
    );
  } else if (style === 'lifestyle') {
    const sceneDesc =
      analysis?.recommendedUsScene ||
      'a clean, bright modern American home interior setting where Product A and Product B are naturally used together';
    extra.push('[OUTPUT STYLE OVERRIDE — AUTHENTIC US LIFESTYLE BUNDLE]');
    extra.push(
      `- Place Product A and Product B together in ${sceneDesc}. Natural North American window daylight, shallow depth of field, authentic lived-in but uncluttered US residential aesthetic.`,
    );
    extra.push(
      '- Keep Product A and Product B as the crisp focal subjects in the foreground; background elements remain soft and minimal, with NO text overlays, NO watermarks, and NO brand logos anywhere.',
    );
  }

  // 相对比例锁定
  if (scale === 'a_larger') {
    extra.push('[RELATIVE SCALE LOCK]');
    extra.push(
      '- Product A is clearly larger (~70-75% of the product cluster) as the hero item; Product B is noticeably smaller (~25-30%) as a compact included add-on, fully visible beside or in front of A.',
    );
  } else if (scale === 'equal') {
    extra.push('[RELATIVE SCALE LOCK]');
    extra.push(
      '- Product A and Product B are balanced in visual scale (~55% A and ~45% B), placed side by side in a cohesive pair, both sharp and completely visible without blocking each other.',
    );
  } else if (analysis?.naturalScale) {
    extra.push('[RELATIVE SCALE LOCK]');
    extra.push(`- Preserve realistic physical proportions: ${analysis.naturalScale}.`);
  }

  if (note) {
    extra.push('[SELLING POINTS / EXTRA REQUIREMENTS]');
    extra.push(note);
  }
  if (userPrompt) {
    extra.push('[ADDITIONAL USER NOTES]');
    extra.push(userPrompt);
  }

  return extra.length ? `${COMBO_TEMPLATE}\n\n${extra.join('\n')}` : COMBO_TEMPLATE;
}
