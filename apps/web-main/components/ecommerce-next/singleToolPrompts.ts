'use client';

export type SingleToolKey =
  | 'translate'
  | 'real_scene'
  | 'studio_shot'
  | 'model_show'
  | 'product_details'
  | 'product_usage'
  | 'selling_point'
  | 'buyer_show'
  | 'upscale_hd';

export type SingleToolMeta = {
  key: SingleToolKey;
  label: string;
  desc: string;
  defaultExtraPlaceholder: string;
  needsProductInfo?: boolean;
  hasAssistRef?: boolean;
  hasLanguage?: boolean;
  hasModelRef?: boolean;
  hasBrand?: boolean;
  sellingPointMode?: 'required' | 'optional';
};

export const SINGLE_TOOLS: SingleToolMeta[] = [
  {
    key: 'translate',
    label: '图片翻译',
    desc: '保留原图产品与版式风格，将画面文案精准翻译为目标语言',
    defaultExtraPlaceholder: '例如：保留品牌 Logo 不翻译、英文采用现代无衬线字体',
    hasLanguage: true,
  },
  {
    key: 'real_scene',
    label: '实景拍摄',
    desc: '将商品自然融入真实生活、家居或办公场景，光影逼真',
    defaultExtraPlaceholder: '例如：法式原木窗边桌面、午后暖光、柔和树影、留白构图',
    needsProductInfo: true,
    hasAssistRef: true,
    hasBrand: true,
  },
  {
    key: 'studio_shot',
    label: '棚拍图',
    desc: '影棚级商业布光与干净质感，突出产品轮廓与材质',
    defaultExtraPlaceholder: '例如：纯白或浅暖灰高调背景、顶部 45° 柔光箱、30° 俯拍居中',
    needsProductInfo: true,
    hasAssistRef: true,
    hasBrand: true,
  },
  {
    key: 'model_show',
    label: '模特展示图',
    desc: '真人模特手持、穿戴或自然互动展示，可选上传指定模特参考图',
    defaultExtraPlaceholder: '例如：亚洲年轻女模特、自然微笑、温暖木质调室内、中全景构图',
    needsProductInfo: true,
    hasAssistRef: true,
    hasModelRef: true,
    hasBrand: true,
  },
  {
    key: 'product_details',
    label: '产品细节图',
    desc: '微距材质工艺特写，或带尺寸标注线的专业细节展示',
    defaultExtraPlaceholder: '例如：微距聚焦表面纹理与做工细节；或白底三视图标注长宽高尺寸',
    needsProductInfo: true,
    hasAssistRef: true,
    hasBrand: true,
  },
  {
    key: 'product_usage',
    label: '使用特写图',
    desc: '近景捕捉手部交互与真实使用瞬间，富有生活故事感',
    defaultExtraPlaceholder: '可输入生成要求，如放大使用场景，展示商品作用',
    needsProductInfo: true,
    hasAssistRef: true,
    hasBrand: true,
  },
  {
    key: 'selling_point',
    label: '卖点图',
    desc: '商业摄影场景 + 负空间高级排版，直观呈现核心卖点',
    defaultExtraPlaceholder: '可以要求如何凸显卖点的画面，如用厨房强吸水的感觉凸显卖点',
    needsProductInfo: true,
    hasAssistRef: true,
    hasBrand: true,
    sellingPointMode: 'required',
  },
  {
    key: 'buyer_show',
    label: '买家秀',
    desc: '真实手机随手拍质感，日常自然光线，无摆拍广告味',
    defaultExtraPlaceholder: '可输入生成要求，如自然体现家庭使用效果',
    needsProductInfo: true,
    hasAssistRef: true,
    sellingPointMode: 'optional',
  },
  {
    key: 'upscale_hd',
    label: '一键变高清',
    desc: '严格保持原图构图、产品外观与文字不变，大幅提升画质锐度与质感',
    defaultExtraPlaceholder: '例如：去除模糊噪点与压缩伪影，增强材质与边缘清晰度',
  },
];

export const TRANSLATE_LANGUAGES = [
  { value: '英文（English）', label: '英文（English）' },
  { value: '简体中文', label: '简体中文' },
  { value: '繁体中文', label: '繁体中文' },
  { value: '日文（日本語）', label: '日文（日本語）' },
  { value: '韩文（한국어）', label: '韩文（한국어）' },
  { value: '德文（Deutsch）', label: '德文（Deutsch）' },
  { value: '法文（Français）', label: '法文（Français）' },
  { value: '西班牙文（Español）', label: '西班牙文（Español）' },
  { value: '泰文（ภาษาไทย）', label: '泰文（ภาษาไทย）' },
  { value: '越南文（Tiếng Việt）', label: '越南文（Tiếng Việt）' },
];

export type SingleToolInput = {
  tool: SingleToolKey;
  productInfo: string;
  targetLang: string;
  sellingPoint: string;
  brandName: string;
  extra: string;
  hasModelRef: boolean;
};

export function buildSingleToolPrompt(input: SingleToolInput): string {
  const info = input.productInfo.trim();
  const extra = input.extra.trim();
  const selling = input.sellingPoint.trim();
  const brand = input.brandName.trim();
  const infoPrefix = info ? `[商品信息：${info}]，` : '';
  const brandClause = brand ? `（在画面负空间放置对画面有装饰感的“${brand}”品牌标识，比例协调）` : '';

  switch (input.tool) {
    case 'translate':
      return [
        `请对输入电商图片进行高精度图片翻译，将图片中的所有营销文案、标题、卖点说明与标注文字自然翻译为【${input.targetLang}】。`,
        '【核心约束】',
        '1. 严格保持原图中的商品本体、外观、颜色、形状、材质、光影及构图 100% 不变，绝不改动或重绘产品；',
        '2. 保持原图的排版结构、文字区域位置、层级主次、字体风格、配色对比与背景融合度，使翻译后的文字自然融入画面，无涂抹感或杂乱残留；',
        '3. 译文地道符合当地电商表达习惯，字迹清晰锐利无错别字、无乱码。',
        extra ? `【补充要求】${extra}` : '',
      ].filter(Boolean).join('\n');

    case 'real_scene':
      return [
        `${infoPrefix}请为输入产品生成一张商业级实景拍摄照片：`,
        '【核心约束】严格保持参考原图中产品的外观、结构、颜色、纹理、图案与物理比例 100% 一致，绝不篡改或重绘产品自身任何细节，物体大小比例必须符合真实物理常识。',
        `【场景与风格】${extra || '自然温馨的真实生活桌面或室内实景，搭配与商品尺寸协调的精简前景/背景道具，三分构图留有呼吸空间，呈现高级电商生活方式摄影感。'}`,
        '【光影与画质】柔和自然侧逆光，温暖通透的高光与自然柔和投影，浅景深背景自然虚化，8K 超高清商业摄影，锐利焦点，照片级真实质感。',
        brandClause,
      ].filter(Boolean).join('\n');

    case 'studio_shot':
      return [
        `${infoPrefix}请为输入产品生成一张专业影棚商业拍摄图（Studio Photography）：`,
        '【核心约束】严格保持参考原图中产品的外观、形状、配色、纹理和细节 100% 一致，严禁改变或编造任何产品特征，比例符合真实尺寸。',
        `【布光与背景】${extra || '纯净极简影棚背景（柔和光影渐变），主光为左上方 45° 大柔光箱，右侧辅以细腻轮廓光勾勒边缘，光比 3:1，底部呈现干净自然的落地接触阴影。'}`,
        '【构图与画质】微俯视 30° 居中构图，大景深（f/8–f/11）全主体锐利清晰，高级杂志封面级色彩还原，8K 超高清无噪点。',
        brandClause,
      ].filter(Boolean).join('\n');

    case 'model_show':
      return [
        `${infoPrefix}请为输入产品生成一张电商模特展示图：`,
        input.hasModelRef
          ? '【人物与产品约束】基于提供的模特参考图，严格保持模特相同的五官特征、发型与身材比例；同时严格保持产品外观、颜色、材质与细节 100% 一致，绝不改变产品样式。'
          : '【产品约束】严格保持输入产品的外观、颜色、材质、图案与真实尺寸比例 100% 一致，绝不改变产品样式。',
        `【姿态与场景】${extra || '模特自然手持、穿戴或优雅展示商品，姿态松弛自信、面带温和微笑，处于柔和自然光洒入的质感室内或街拍环境，背景适度虚化突出人物与商品主体。'}`,
        '【画质】中全景或中近景电商时尚商业摄影，真实皮肤纹理与自然光影，8K 高细节。',
        brandClause,
      ].filter(Boolean).join('\n');

    case 'product_details':
      return [
        `${infoPrefix}请为输入产品生成一张高质感产品细节展示图：`,
        '【核心约束】严格保持参考原图中产品的外观、颜色、图案与物理结构 100% 一致，绝不虚构或修改产品原有特征，比例严谨符合物理逻辑。',
        `【细节表现】${extra || '采用微距近景聚焦展示产品的核心材质肌理、边缘工艺与精致做工，柔和侧光勾勒表面细腻质感，画面一侧适度留白，高级克制。'}`,
        '【画质】焦点精准锐利，背景奶油般柔和虚化（若要求尺寸标注图则为干净浅底配清晰工程尺寸线与无衬线数字标注），8K 商业级清晰度。',
        brandClause,
      ].filter(Boolean).join('\n');

    case 'product_usage':
      return [
        `${infoPrefix}请为输入产品生成一张真实生动的使用特写商业摄影图：`,
        '【核心约束】严格保持输入产品的外观、材质、色彩和细节 100% 一致，绝不改变产品设计；手部与产品的大小比例必须严格符合真实物理尺寸。',
        `【交互瞬间】${extra || '特写捕捉真实自然的手部正在使用、操作或握持该产品的动态瞬间，呈现产品核心功能与使用体验，桌面与环境道具自然克制。'}`,
        '【光影与画质】侧逆自然光烘托材质温润质感，背景适度虚化富有生活故事感，8K 超高清，锐利焦点，照片级真实感。',
        brandClause,
      ].filter(Boolean).join('\n');

    case 'selling_point': {
      const copyLine = selling
        ? `【核心卖点与文案排版】围绕核心卖点「${selling}」构思视觉表现，并在画面负空间干净排版契合该卖点的中文主/副标题。字体高级克制、层级分明，文字与底色对比清晰，绝无错别字或乱码。`
        : '【版式与文案】采用三分法留白构图，在画面负空间干净排版契合商品调性的精炼中文主副标题，杂志级极简高级排版，文字清晰无乱码。';
      return [
        `${infoPrefix}请为输入产品生成一张高级电商卖点图：`,
        '【核心约束】严格保持输入产品的外观、形状、配色与所有细节 100% 一致，绝不改变产品本体，尺寸比例真实自然。',
        `【场景与氛围】${extra || '精致商业场景与和谐大地/中性高级色调，柔和自然侧光突出产品质感，画面干净不杂乱，拒绝廉价促销贴纸感。'}`,
        copyLine,
        '【画质】8K 超高清电商详情页商业摄影，光影细腻高级。',
        brandClause,
      ].filter(Boolean).join('\n');
    }

    case 'buyer_show':
      return [
        `${infoPrefix}请为输入产品生成一张真实手机实拍效果的买家秀照片：`,
        '【核心约束】严格遵循原产品外观、颜色、图案和细节，日常真实感，非专业棚拍构图，物体大小比例符合真实生活常识。',
        selling ? `【自然体现卖点】在真实使用画面中自然展现「${selling}」的效果。` : '',
        `【实拍参数】${extra || '日常家居桌面或客厅茶几实景，自然室内光或黄昏光线，微斜视角随手拍，轻微手机镜头透视与自然 HDR 质感，背景带有真实生活小物件。'}`,
        '【限制】不可复用原图白底或原图背景，不可添加任何文字、水印或贴纸。',
      ].filter(Boolean).join('\n');

    case 'upscale_hd':
      return [
        '请对输入图片进行无损高清精修与画质提升：',
        '【核心约束】严格 100% 保持原图的构图、产品外观、颜色、纹理、背景以及所有原生文字与标识不变，绝不篡改、增删或重绘任何内容。',
        `【精修目标】${extra || '彻底消除模糊、噪点与压缩锯齿，精准重建材质微纹理、产品边缘锐度与通透光影层次，呈现 8K 商业级超高清清晰度。'}`,
      ].join('\n');
  }
}
