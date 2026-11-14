export const IMAGE_TO_IMAGE_REFERENCE_ERROR = '图生图必须先上传至少一张参考图。';
export const IMAGE_TO_IMAGE_INSTRUCTION_ERROR = '选择“无”时请填写生成指令。';
export const IMAGE_TO_IMAGE_DEFAULT_NEGATIVE_PROMPT =
  '水印、人脸、模特、版权角色、动漫卡通风格、低分辨率、模糊、扭曲变形、与主体无关的人物。';
export const IMAGE_VARIATION_LEVELS = ['none', 'strict', 'subtle', 'standard', 'strong'] as const;

export type ImageVariationLevel = (typeof IMAGE_VARIATION_LEVELS)[number];

export type ImageToImagePromptOptions = {
  userPrompt?: string;
  negativePrompt?: string;
  variationLevel?: ImageVariationLevel | string;
  variationEnabled?: boolean;
};

export type ImageToImageSubmissionOptions = ImageToImagePromptOptions & {
  referenceCount: number;
};

export type PreparedImageToImageSubmission = {
  error: string;
  prompt: string;
};

export type ImageToImageServerGuardOptions = {
  negativePrompt?: string;
  variationLevel?: ImageVariationLevel | string;
  variationEnabled?: boolean;
};

export function validateImageToImageReferences(referenceCount: number): string {
  return Number.isFinite(referenceCount) && referenceCount >= 1
    ? ''
    : IMAGE_TO_IMAGE_REFERENCE_ERROR;
}

export function hasExplicitLogoBan(negativePrompt: string): boolean {
  const text = negativePrompt.trim();
  return /(?:禁止|不要|不得|去除|移除|删除|清除|不出现)[^。\n，,]{0,16}(?:品牌(?:标识|标志|字样)?|logo)|(?:品牌(?:标识|标志|字样)?|logo)[^。\n，,]{0,16}(?:禁止|不要|不得|去除|移除|删除|清除|不出现)/i.test(text);
}

export function hasExplicitAllTextBan(negativePrompt: string): boolean {
  const text = negativePrompt.trim();
  return /(?:禁止|不要|不得|去除|移除|删除|清除|不出现)[^。\n，,]{0,12}(?:全部|所有|任何)?(?:可见)?(?:文字|文本|字符)|(?:全部|所有|任何)?(?:可见)?(?:文字|文本|字符)[^。\n，,]{0,12}(?:禁止|不要|不得|去除|移除|删除|清除|不出现)/i.test(text);
}

export function normalizeImageVariationLevel(
  value: unknown,
  legacyEnabled?: unknown
): ImageVariationLevel {
  if (
    typeof value === 'string' &&
    IMAGE_VARIATION_LEVELS.includes(value as ImageVariationLevel)
  ) {
    return value as ImageVariationLevel;
  }
  if (typeof legacyEnabled === 'boolean') return legacyEnabled ? 'subtle' : 'strict';
  return 'none';
}

export function isImageVariationEnabled(level: ImageVariationLevel): boolean {
  return level === 'subtle' || level === 'standard' || level === 'strong';
}

type MarketingInformationLayerOptions = {
  logoBanned: boolean;
  allTextBanned: boolean;
};

function buildMarketingInformationLayerSections({
  logoBanned,
  allTextBanned,
}: MarketingInformationLayerOptions): string[] {
  const sections = [
    '【营销信息完整保留：与对象同级的最高保护边界】',
    '先逐一识别参考图中的所有可见文案，包括中文、英文、其他语言、数字、单位、符号和标点；同时识别文案的原有语言、拼写、大小写、内容、顺序和语义关系。',
    '逐一识别文案排版、色块、标签框、说明框、标题区和承载面板，以及箭头、引导线、图标、表情、徽章、局部放大框及其指向关系。营销信息不得删除、翻译、改写、替换、合并或打乱语义。',
    '如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤和多面板结构，必须保留同一信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在九宫格、拼图、分屏、前后对比、步骤或多面板结构，则不得凭空新增。',
    '只输出一张独立、完整的最终图片文件；一张图片文件不表示删除这张图片内部原本存在的信息面板。',
    '所有图片差异化选项都不得删除、替换、重新设计或改写营销信息层。箭头、说明线或指向标记只允许为继续指向原对象做必要的小幅适配，不得改变指向对象、表达含义或阅读关系。',
  ];

  if (allTextBanned) {
    sections.push(
      '明确禁止全部文字时，只清除可见字符本身；色块、标签框、说明框、标题区和承载面板仍须保留，非文字图标、箭头、表情、局部放大框及信息结构仍须保留。'
    );
  } else if (logoBanned) {
    sections.push(
      '明确禁止品牌 Logo 时，只清除品牌 Logo、品牌标识和品牌字样；非品牌英文及其他所有非品牌文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，数字、符号、图标、箭头、色块、标签框和信息结构必须保留。不得删除任何承载文案或标识的物体、面板、标签框和其他承载物。'
    );
  } else {
    sections.push(
      '所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系，不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。'
    );
  }

  return sections;
}

function buildVariationLevelSections(level: ImageVariationLevel): string[] {
  if (level === 'none') return [];
  if (level === 'subtle') {
    return [
      '【图片差异化：轻微差异（兼容原细微差异化）】',
      '必须至少产生一处小幅、肉眼可见的空间变化，不能只更换背景。允许移动一个现有配件、轻微调整线材走向，或轻微调整产品整体摆放位置或角度。',
      '变化只能发生在对象的位置、角度或间距；不得增加、删除、替换或重新设计任何对象，不得把产品换成另一款产品。',
    ];
  }
  if (level === 'standard') {
    return [
      '【图片差异化：标准差异】',
      '允许多个现有对象适度调整位置、左右关系、间距和角度，并适度调整画面构图；所有参考对象仍必须完整、清晰地出现。',
      '变化只能发生在空间关系和构图；不得增加、删除、替换或重新设计任何对象，不得改变产品主体或配件本身。',
    ];
  }
  if (level === 'strong') {
    return [
      '【图片差异化：明显差异】',
      '允许较大幅度重新排列全部现有对象，改变拍摄视角、空间关系和画面构图；每个参考对象仍必须完整、清晰地出现。',
      '明显差异只限空间布局和拍摄表现；产品主体和全部配件本身不得改变，不得增加、删除、替换或重新设计任何对象。',
    ];
  }
  return [
    '【图片差异化：严格参考】',
    '产品主体、结构、部件位置和整体形态保持不变；所有对象的位置、角度、间距和整体构图保持不变，只执行背景规则及不冲突的用户要求。',
  ];
}

export function buildImageToImageServerGuard({
  negativePrompt = '',
  variationLevel,
  variationEnabled,
}: ImageToImageServerGuardOptions): string {
  const logoBanned = hasExplicitLogoBan(negativePrompt);
  const allTextBanned = hasExplicitAllTextBan(negativePrompt);
  const level = normalizeImageVariationLevel(variationLevel, variationEnabled);
  const sections = [
    '【图生图执行优先级】对象完整保留与营销信息完整保留共同具有最高优先级；即产品对象层与营销信息层完整保留共同具有最高优先级，其次执行负向禁止项的表面处理或字符处理、图片差异化档位、产品身份和背景类别。',
    '先逐一识别参考图中的产品主体、部件、控制器、线材、附件、包装、容器和承载物；输出必须一对一保留，产品主体和全部配件本身不得改变。',
    '不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。',
  ];

  sections.push(
    ...buildMarketingInformationLayerSections({ logoBanned, allTextBanned })
  );

  if (allTextBanned) {
    sections.push('必须清除全部可见文字，但只能编辑文字所在物体的表面，并用原有材质和颜色自然补全表面；必须保留承载物，不得删除整个物体。');
  } else if (logoBanned) {
    sections.push('必须从物体表面移除全部品牌 Logo、品牌标识及品牌字样，并用原有材质和颜色自然补全表面；必须保留承载物，不得删除整个物体。非品牌英文及其他所有非品牌文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系。');
  }

  sections.push(
    logoBanned || allTextBanned
      ? '除明确要求移除的禁止项外，严格以参考图保持产品数量、主体形状、颜色、材质、比例、包装、功能和产品身份，不得替换成另一款产品。'
      : '严格以参考图保持产品数量、主体形状、颜色、材质、比例、品牌/Logo、包装、功能和产品身份，不得替换成另一款产品。'
  );

  sections.push(...buildVariationLevelSections(level));

  return sections.join('\n');
}

export function buildImageToImagePrompt({
  userPrompt = '',
  negativePrompt = '',
  variationLevel,
  variationEnabled,
}: ImageToImagePromptOptions): string {
  const logoBanned = hasExplicitLogoBan(negativePrompt);
  const allTextBanned = hasExplicitAllTextBan(negativePrompt);
  const level = normalizeImageVariationLevel(variationLevel, variationEnabled);
  const brandMustNotBePreserved = logoBanned || allTextBanned;
  const identityAttributes = brandMustNotBePreserved
    ? '产品数量、形状、结构、颜色、材质、比例、包装和功能特征'
    : '产品数量、形状、结构、颜色、材质、比例、品牌/Logo、包装和功能特征';

  const sections = [
    '【不可覆盖的图生图规则】',
    '【对象完整保留：最高保护边界】',
    '0. 先逐一识别参考图中每一个独立可见对象，包括产品主体、部件、控制器、线材、附件、包装、容器和承载物。输出中必须一对一保留这些对象，数量、类别和归属关系必须一致。',
    '产品主体和全部配件本身不得改变；每个对象的外形、结构、颜色、材质、功能、比例和关键细节必须保持不变。不得增加、删除、替换或重新设计任何对象；除非用户明确指定删除某个具体物体，泛化的禁止 Logo、文字或品牌要求不能删除物体。',
  ];

  sections.push(
    ...buildMarketingInformationLayerSections({ logoBanned, allTextBanned })
  );

  if (logoBanned || allTextBanned) {
    sections.push('【负向禁止项：仅限物体表面处理】');
    if (allTextBanned) {
      sections.push('必须清除全部可见文字，包括品牌字样、Logo 文字、标签文字和其他字符；只能编辑文字所在物体的表面，并用该物体原有材质和颜色自然补全表面。必须保留承载物，不得裁掉、遮挡、替换、缩小到不可见或删除整个物体。');
    } else {
      sections.push('必须移除禁止项：只清除物体表面的品牌 Logo、品牌标识及品牌字样，并用该物体原有材质和颜色自然补全表面。必须保留承载物，不得裁掉、遮挡、替换、缩小到不可见或删除整个物体，也不得复原或生成替代品牌标识。');
    }
  }

  sections.push(
    `1. 必须把上传的参考图作为唯一产品身份来源。严格保持${identityAttributes}；除明确允许的表面禁止项处理和当前图片差异化空间规则外，不得替换主体、重新设计主体或生成另一款产品。`,
    allTextBanned
      ? '2. 按最高优先级负向要求只清除全部可见字符，不得执行任何文字保留规则；文字所在色块、标签框、说明框、标题区和承载面板仍须保留。'
      : logoBanned
        ? '2. 除必须移除的品牌 Logo、品牌标识和品牌字样外，参考图中的非品牌英文及其他所有非品牌文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译、随意改写或生成乱码。'
        : '2. 参考图中的所有可见英文必须继续保持英文；所有可见文案必须逐字保留原有语言、拼写、大小写、内容、顺序和语义关系；不得翻译成中文，不得翻译成其他语言，不得随意改写或生成乱码。',
    '3. 先判断参考图的背景类型：如果是纯白背景，输出仍必须是干净纯白背景，不得改成场景图或添加无关道具；如果不是白底，必须识别原背景的语义场景类别，并替换成一个不同但属于同一场景类别、用途一致的新环境，例如厨房必须换成另一个厨房，不得照搬原布局，也不得改成客厅、户外等其他类别。其他场景以此类推。',
    '4. 只输出一张独立、完整的最终图片文件。如果参考图原本存在九宫格、拼图、分屏、前后对比、步骤、多面板、缩略图集合或同画布多版本，必须保留其原有信息结构、面板关系、阅读顺序和语义用途；如果参考图原本不存在这些结构，则不得凭空新增。一张图片文件不表示删除这张图片内部原本存在的信息面板。',
  );

  sections.push(...buildVariationLevelSections(level));

  const cleanedUserPrompt = userPrompt.trim();
  if (cleanedUserPrompt) {
    sections.push(
      '【用户补充要求】',
      cleanedUserPrompt,
      '用户补充要求如与上述不可覆盖规则冲突，以上述不可覆盖规则为准。'
    );
  }

  return sections.join('\n');
}

export function prepareImageToImageSubmission({
  referenceCount,
  userPrompt,
  negativePrompt,
  variationLevel,
  variationEnabled,
}: ImageToImageSubmissionOptions): PreparedImageToImageSubmission {
  const error = validateImageToImageReferences(referenceCount);
  if (error) return { error, prompt: '' };

  const level = normalizeImageVariationLevel(variationLevel, variationEnabled);
  if (level === 'none' && !String(userPrompt || '').trim()) {
    return { error: IMAGE_TO_IMAGE_INSTRUCTION_ERROR, prompt: '' };
  }

  return {
    error: '',
    prompt: buildImageToImagePrompt({
      userPrompt,
      negativePrompt,
      variationLevel: level,
    }),
  };
}
