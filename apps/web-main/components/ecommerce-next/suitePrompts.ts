/**
 * 电商套图核心引擎 —— 提示词与方案拼装公式
 * 复刻自笑驴实测跑通的 4 套核心套图链路：
 *   1) 模仿设计套图 (imitateSetPictures)
 *   2) 详情套图 (detailedSetPictures - 5 屏完整详情页)
 *   3) 素材套图 (commercePictures - 7 张全套电商素材)
 *   4) 场景裂变套图 (fissionSetPictures - 保主体裂变多场景/多人群)
 */

export type SuitePlanItem = {
  id: string;
  /** 屏位/镜头名称（如「主图」「核心卖点图」「模仿方案 1」） */
  type: string;
  /** 自动识别出的竞品图主题/功能图型标签（如「配件清单六宫格」「卖点数据对比·居家场景」） */
  themeTag?: string;
  /** 设计目的（选填，详情套图/素材套图有） */
  purpose?: string;
  /** 对应的模仿参考图 URL（模仿套图有） */
  referenceImage?: string;
  /** 8 段式可编辑生图画面描述 */
  prompt: string;
  /** 是否体现上传商品（true = 必须带商品图替换主体；false = 仅氛围/背景/纯版式） */
  needProduct: boolean;
  /** 用户手动指定的商品参考图列表（空数组 = 默认 AI 推理使用全部主图） */
  selectedGoods: string[];
  /** 画面比例 */
  ratio: string;
  /** 运行状态 */
  status?: 'draft' | 'running' | 'done' | 'error';
  error?: string;
};

/** 实测验证的品牌名负空间后缀公式 */
export function buildBrandSuffix(brandName?: string): string {
  const b = String(brandName || '').trim();
  if (!b) return '';
  return `；（在负空间放置对画面有装饰感的“${b}"品牌标识，比例协调）`;
}

/**
 * 最终出图提示词拼装公式（逐字对齐实测结果）：
 *   产品信息：【{productInfo}】
 *   [国家为【{nation}】]
 *   [平台为【{platform}】]
 *   [{extra}]
 *   {planPrompt}
 *   [；品牌角标后缀]
 */
/**
 * 清理「商品基础信息」里的空壳预填行（如只留着 `商品名称：` / `长宽高(cm)：` 后面没填内容），
 * 避免把 `产品信息：【商品名称：\n长宽高(cm)：】` 这种空模板拼进生图提示词。
 */
export function cleanProductInfo(raw?: string): string {
  const lines = String(raw || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      // 只有「标签：」后面全空的行（如 "商品名称："、"长宽高(cm)："）视为未填写
      if (/^[^:：]{1,16}[:：]\s*$/.test(l)) return false;
      return true;
    });
  return lines.join('\n').trim();
}

export function assembleFinalSuitePrompt(input: {
  productInfo?: string;
  nation?: string;
  platform?: string;
  extra?: string;
  planPrompt: string;
  brandName?: string;
}): string {
  const lines: string[] = [];
  const info = cleanProductInfo(input.productInfo);
  const nation = String(input.nation || '').trim();
  const platform = String(input.platform || '').trim();
  const extra = String(input.extra || '').trim();
  const body = String(input.planPrompt || '').trim();

  if (info) lines.push(`产品信息：【${info}】`);
  if (nation) lines.push(`国家为【${nation}】`);
  if (platform) lines.push(`平台为【${platform}】`);
  if (extra) lines.push(extra);
  else if (lines.length) lines.push('');
  lines.push(body);

  return `${lines.join('\n')}${buildBrandSuffix(input.brandName)}`;
}

/** 详情套图（5 屏完整详情页）规划 System Prompt */
export const DETAIL_SET_SYSTEM_PROMPT = [
  '你是资深电商视觉总监与详情页策划专家。用户会提供【商品原图】以及商品基础信息、国家/平台、品牌与补充要求。',
  '',
  '你的任务：为该商品规划一套 5 张风格高度统一、可直接用于电商详情页的完整视觉方案。',
  '',
  '【核心红线】',
  '1. 严禁凭空编造或篡改商品本身的外观颜色、图案、材质与结构，仅描述构图、光影、场景、互动与文案排版，每条 prompt 结尾必须强调「保持原产品外观颜色等细节不变。」。',
  '2. 5 张图必须保持统一的视觉色调、布光风格和字体版式体系。',
  '3. 5 屏推荐结构：',
  '   - 第 1 屏：主图/首屏视觉（3 秒吸引点击，产品主体占比 70% 以上，主副标题清晰）',
  '   - 第 2 屏：核心卖点图（用可视化场景+精炼卖点标注凸显核心优势）',
  '   - 第 3 屏：生活使用场景图（真实使用代入感，体现产品尺寸比例与氛围）',
  '   - 第 4 屏：材质与细节特写图（微距光影凸显做工质感与耐用细节）',
  '   - 第 5 屏：规格/搭配或品质背书图（多角度或整洁陈列，传递专业与信任感）',
  '',
  '【严格输出格式】',
  '只输出一个合法 JSON 数组（不要 markdown 代码块包裹，不要任何解释文字），长度固定为 5，每项格式如下：',
  '{"type":"屏位名称","purpose":"该屏转化目的（一句话）","need_product":true,"ratio":"1:1","prompt":"按照以下要求生成图片：\\n1. 构图与空间布局：...\\n2. 视角及产品地位：...\\n3. 光线氛围：...\\n4. 元素互动关系：...\\n5. 文案内容及布局：...\\n6. 画面宽高比例1:1。\\n7. 保持原产品外观颜色等细节不变。"}',
].join('\n');

/** 素材套图（7 张全套电商素材）规划 System Prompt */
export const MATERIAL_SET_SYSTEM_PROMPT = [
  '你是资深电商商业摄影导演与视觉素材策划师。用户会提供【商品原图】与商品基础信息。',
  '',
  '你的任务：为该商品一次性规划 7 张可直接用于电商主图、副图、推广图的完整高转化素材方案。',
  '',
  '【核心红线】',
  '1. 绝不改变商品原有外观、配色、文字与结构细节，仅通过商业级光影、场景、手部/道具互动来衬托产品。',
  '2. 7 张素材覆盖完整电商镜头矩阵：',
  '   - 1) 产品实景拍摄图（自然生活台面+手部比例参照，真实吸睛）',
  '   - 2) 商业棚拍质感图（干净高级影棚光，凸显轮廓与材质高级感）',
  '   - 3) 核心卖点信息图（负空间留白+精准卖点文案排版）',
  '   - 4) 使用特写图（近景展示真实使用动作与功能效果）',
  '   - 5) 买家秀氛围图（自然真实家居/日常视角，强信任感）',
  '   - 6) 细节工艺微距图（局部特写展现材质纹理与品质细节）',
  '   - 7) 场景搭配组合图（丰富生活化道具衬托，提升客单与代入感）',
  '',
  '【严格输出格式】',
  '只输出一个合法 JSON 数组（不要 markdown 代码块包裹，不要任何解释文字），长度固定为 7，每项格式如下：',
  '{"type":"镜头类型名称","purpose":"该图用途（一句话）","need_product":true,"ratio":"1:1","prompt":"按照以下要求生成图片：\\n1. 构图与空间布局：...\\n2. 视角及产品地位：...\\n3. 光线氛围：...\\n4. 元素互动关系：...\\n5. 其他特殊效果或文案布局：...\\n6. 画面宽高比例1:1。\\n7. 保持原产品外观颜色等细节不变。"}',
].join('\n');

export function buildSuiteSystemPrompt(mode: 'detail_set' | 'material_set', planCount?: number): string {
  const defaultCount = mode === 'detail_set' ? 5 : 7;
  const count = Math.max(1, Math.min(20, Number(planCount) || defaultCount));
  if (mode === 'detail_set') {
    return DETAIL_SET_SYSTEM_PROMPT
      .replace('规划一套 5 张风格高度统一', `规划一套 ${count} 张风格高度统一`)
      .replace('2. 5 张图必须保持统一的视觉色调', `2. 全部 ${count} 张图必须保持统一的视觉色调`)
      .replace('长度固定为 5', `长度严格等于 ${count}`);
  }
  return MATERIAL_SET_SYSTEM_PROMPT
    .replace('一次性规划 7 张可直接用于', `一次性规划 ${count} 张可直接用于`)
    .replace('2. 7 张素材覆盖完整电商镜头矩阵', `2. 全部 ${count} 张素材覆盖完整电商镜头矩阵（按需扩展或精简至恰好 ${count} 张）`)
    .replace('长度固定为 7', `长度严格等于 ${count}`);
}

export function buildSuitePlannerInstruction(input: {
  mode: 'detail_set' | 'material_set';
  productInfo: string;
  planCount?: number;
  nation?: string;
  platform?: string;
  brandName?: string;
  extra?: string;
  marketDirective?: string;
  ratio: string;
}): string {
  const defaultCount = input.mode === 'detail_set' ? 5 : 7;
  const count = Math.max(1, Math.min(20, Number(input.planCount) || defaultCount));
  const label = input.mode === 'detail_set' ? '详情套图' : '素材套图';
  const lines: string[] = [
    `请根据上传的商品原图，规划一套完整的 ${count} 张「${label}」视觉方案（严格输出 ${count} 个对象，不要多也不要少）。`,
    '',
    `【商品基础信息】${input.productInfo.trim() || '请根据图片自行识别商品类别与卖点'}`,
  ];
  if (input.nation?.trim()) lines.push(`【目标国家/地区】${input.nation.trim()}`);
  if (input.platform?.trim()) lines.push(`【目标电商平台】${input.platform.trim()}`);
  if (input.brandName?.trim()) lines.push(`【品牌名】${input.brandName.trim()}`);
  if (input.extra?.trim()) lines.push(`【补充生成要求】${input.extra.trim()}`);
  if (input.marketDirective?.trim()) lines.push(input.marketDirective.trim());
  lines.push(`【统一画面比例】${input.ratio || '1:1'}`);
  lines.push('', `请直接输出包含 ${count} 个对象的纯 JSON 数组，不要输出多余说明。`);
  return lines.join('\n');
}

/** 健壮解析 LLM 返回的方案 JSON 数组 */
export function parseSuitePlanJson(
  raw: string,
  fallbackRatio: string,
  expectedMode: 'detail_set' | 'material_set',
): SuitePlanItem[] {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const tryParse = (txt: string): unknown => {
    try {
      return JSON.parse(txt);
    } catch {
      const m = /\[[\s\S]*\]/.exec(txt);
      if (m) {
        try {
          return JSON.parse(m[0]);
        } catch {
          return null;
        }
      }
      return null;
    }
  };

  const parsed = tryParse(cleaned);
  const stamp = Date.now();

  if (Array.isArray(parsed) && parsed.length > 0) {
    return parsed
      .map((row, idx): SuitePlanItem | null => {
        if (!row || typeof row !== 'object') return null;
        const r = row as Record<string, unknown>;
        const prompt = String(r.prompt || r.description || '').trim();
        if (!prompt) return null;
        return {
          id: `${expectedMode}-${stamp}-${idx}`,
          type: String(r.type || (expectedMode === 'detail_set' ? `详情第 ${idx + 1} 屏` : `素材图 ${idx + 1}`)).trim(),
          purpose: String(r.purpose || '').trim() || undefined,
          prompt,
          needProduct: r.need_product === undefined ? true : Boolean(r.need_product),
          selectedGoods: [],
          ratio: String(r.ratio || fallbackRatio || '1:1').trim(),
          status: 'draft',
        };
      })
      .filter((x): x is SuitePlanItem => Boolean(x));
  }

  // 兜底：若模型没按 JSON 输出，整段保留为 1 条可编辑方案，避免白跑
  if (cleaned) {
    return [
      {
        id: `${expectedMode}-${stamp}-0`,
        type: expectedMode === 'detail_set' ? '详情方案 1' : '素材方案 1',
        prompt: cleaned,
        needProduct: true,
        selectedGoods: [],
        ratio: fallbackRatio || '1:1',
        status: 'draft',
      },
    ];
  }

  return [];
}

/** 场景裂变套图（fissionSetPictures）提示词模板 */
export function buildFissionPrompt(input: {
  productInfo?: string;
  scene: string;
  audience?: string;
  extra?: string;
  brandName?: string;
  ratio?: string;
}): string {
  const parts: string[] = [
    '保留原图核心商品主体与整体质感，严格保持产品原有外观、颜色、图案、文字与结构细节完全不变。',
  ];
  if (input.productInfo?.trim()) {
    parts.push(`商品信息：【${input.productInfo.trim()}】`);
  }
  if (input.scene.trim()) {
    parts.push(`将画面场景裂变切换至：${input.scene.trim()}，自然融入真实环境光影与接触阴影，构图专业和谐。`);
  }
  if (input.audience?.trim()) {
    parts.push(`目标适配人群与氛围：${input.audience.trim()}，整体色调与陈设道具贴合该人群审美与日常使用场景。`);
  }
  if (input.extra?.trim()) {
    parts.push(`补充要求：${input.extra.trim()}`);
  }
  parts.push(`商业电商级高清摄影质感，画面宽高比例 ${input.ratio || '1:1'}。保持原产品外观颜色等细节不变。`);
  return `${parts.join('\n')}${buildBrandSuffix(input.brandName)}`;
}
