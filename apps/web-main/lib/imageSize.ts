export const IMAGE_SIZE_BY_RATIO: Record<string, Record<string, string>> = {
  '1024x1024': {
    '1:1': '1024x1024',
    '3:4': '864x1152',
    '4:3': '1152x864',
    '9:16': '768x1360',
    '16:9': '1360x768',
  },
  '1536x1536': {
    '1:1': '1536x1536',
    '3:4': '1152x1536',
    '4:3': '1536x1152',
    '9:16': '1152x2048',
    '16:9': '2048x1152',
  },
  '2048x2048': {
    '1:1': '2048x2048',
    '3:4': '1536x2048',
    '4:3': '2048x1536',
    '9:16': '1536x2736',
    '16:9': '2736x1536',
  },
};

export type ImageSizeOption = {
  value: string;
  label: string;
};

export type ImageSizeRequest = {
  baseSize: string;
  ratio: string;
  resolvedSize: string;
  resolution: string;
  width: number;
  height: number;
  promptHint: string;
};

export const FRONTEND_IMAGE_SIZE_OPTIONS: ImageSizeOption[] = [
  { value: '1024x1024', label: '1K（1024px）' },
  { value: '1536x1536', label: '1.5K（1536px）' },
  { value: '2048x2048', label: '2K（2048px）' },
];

export const IMAGE_RATIO_LABELS: Record<string, string> = {
  '1:1': '1:1 正方形',
  '3:4': '3:4 纵向',
  '4:3': '4:3 横向',
  '9:16': '9:16 竖屏',
  '16:9': '16:9 横屏',
};

const FOLLOW_FRONTEND_SIZE_OPTION: ImageSizeOption = { value: '', label: '跟随前台选择' };
const OPENAI_AUTO_SIZE_OPTION: ImageSizeOption = { value: 'auto', label: '自动（auto）' };
const ARK_SEEDREAM_SIZE_OPTIONS: ImageSizeOption[] = ['1K', '2K', '3K', '4K'].map((value) => ({
  value,
  label: `Seedream ${value}`,
}));

export function getFixedImageSizeOptions(): ImageSizeOption[] {
  const seen = new Set<string>();
  const options: ImageSizeOption[] = [];

  for (const base of FRONTEND_IMAGE_SIZE_OPTIONS) {
    const byRatio = IMAGE_SIZE_BY_RATIO[base.value] || {};
    for (const [ratio, value] of Object.entries(byRatio)) {
      if (seen.has(value)) continue;
      seen.add(value);
      options.push({
        value,
        label: `${base.label} · ${IMAGE_RATIO_LABELS[ratio] || ratio}（${value}）`,
      });
    }
  }

  return options;
}

export function getModelSizeOptions(providerStyle?: string | null): ImageSizeOption[] {
  const style = String(providerStyle || '').trim().toLowerCase();
  if (style === 'ark' || style === 'seedream' || style === 'doubao') {
    return [FOLLOW_FRONTEND_SIZE_OPTION, ...ARK_SEEDREAM_SIZE_OPTIONS];
  }
  return [FOLLOW_FRONTEND_SIZE_OPTION, OPENAI_AUTO_SIZE_OPTION, ...getFixedImageSizeOptions()];
}

export function deriveRequestedImageSize(rawSize: string, ratio: string) {
  const base = String(rawSize || '1024x1024').trim();
  const cleanRatio = String(ratio || '1:1').trim();
  return IMAGE_SIZE_BY_RATIO[base]?.[cleanRatio] || base;
}

function parsePixelSize(size: string) {
  const match = String(size || '').match(/^(\d+)x(\d+)$/);
  if (!match) return { width: 0, height: 0 };
  return { width: Number(match[1]), height: Number(match[2]) };
}

function resolutionFromBaseSize(baseSize: string) {
  const { width, height } = parsePixelSize(baseSize);
  const edge = Math.max(width, height);
  if (edge >= 1900) return '2K';
  if (edge >= 1400) return '1.5K';
  return '1K';
}

function orientationText(width: number, height: number) {
  if (width === height) return '正方形构图';
  return width > height ? '横屏构图' : '竖屏构图';
}

function forbiddenOrientationText(width: number, height: number) {
  if (width === height) return '横图或竖图';
  return width > height ? '正方形或竖图' : '正方形或横图';
}

export function buildImageSizeRequest(rawSize: string, ratio: string): ImageSizeRequest {
  const baseSize = String(rawSize || '1024x1024').trim() || '1024x1024';
  const cleanRatio = String(ratio || '1:1').trim() || '1:1';
  const resolvedSize = deriveRequestedImageSize(baseSize, cleanRatio);
  const { width, height } = parsePixelSize(resolvedSize);
  const resolution = resolutionFromBaseSize(baseSize);
  const promptHint =
    width > 0 && height > 0
      ? `画面比例必须为 ${cleanRatio}，输出画布尺寸按 ${resolvedSize} ${orientationText(width, height)}；不要改成${forbiddenOrientationText(width, height)}。`
      : `画面比例必须为 ${cleanRatio}，不要改成其他比例。`;

  return {
    baseSize,
    ratio: cleanRatio,
    resolvedSize,
    resolution,
    width,
    height,
    promptHint,
  };
}

export function isOpenAIImageSizeShapeValid(size: string) {
  const match = String(size || '').match(/^(\d+)x(\d+)$/);
  if (!match) return size === 'auto';

  const width = Number(match[1]);
  const height = Number(match[2]);
  const longEdge = Math.max(width, height);
  const shortEdge = Math.min(width, height);
  const pixels = width * height;

  return (
    width % 16 === 0 &&
    height % 16 === 0 &&
    longEdge <= 3840 &&
    longEdge / shortEdge <= 3 &&
    pixels >= 655360 &&
    pixels <= 8294400
  );
}
