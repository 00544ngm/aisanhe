export type ArkSeedreamBodyInput = {
  model: string;
  prompt: string;
  references?: string[];
  size?: string;
  outputFormat?: string;
  responseFormat?: string;
  watermark?: boolean;
};

export function isArkSeedreamProvider(baseUrl: string, model: string) {
  const rawBase = String(baseUrl || '').trim().toLowerCase();
  const rawModel = String(model || '').trim().toLowerCase();
  if (rawModel.startsWith('doubao-seedream-')) return true;
  if (!rawBase) return false;

  try {
    const url = new URL(rawBase.includes('://') ? rawBase : `https://${rawBase}`);
    return url.hostname.endsWith('volces.com') && url.pathname.includes('/api/v3');
  } catch {
    return rawBase.includes('volces.com') && rawBase.includes('/api/v3');
  }
}

export function normalizeArkSeedreamSize(size?: string | null) {
  const value = String(size || '').trim();
  if (/^[234]K$/i.test(value) || /^1K$/i.test(value)) return value.toUpperCase();

  const match = value.match(/^(\d{2,5})x(\d{2,5})$/i);
  if (!match) return '2K';

  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width > 0 && height > 0 && width !== height) return `${width}x${height}`;

  const pixels = width * height;
  const ratio = width / height;
  if (pixels >= 2560 * 1440 && pixels <= 4096 * 4096 && ratio >= 1 / 16 && ratio <= 16) {
    return `${width}x${height}`;
  }

  return '2K';
}

export function supportsArkSeedreamSequentialGeneration(model: string) {
  const rawModel = String(model || '').trim().toLowerCase();
  // 5.0 Pro rejects sequential_image_generation parameter
  return !rawModel.startsWith('doubao-seedream-5-0-pro');
}

export function supportsArkSeedreamOutputFormat(model: string) {
  const rawModel = String(model || '').trim().toLowerCase();
  return !/^doubao-seedream-4(?:[-.]|$)/.test(rawModel);
}

export function buildArkSeedreamBody(input: ArkSeedreamBodyInput) {
  const references = (input.references || []).map((item) => String(item || '').trim()).filter(Boolean);
  const body: Record<string, unknown> = {
    model: input.model,
    prompt: input.prompt,
    size: normalizeArkSeedreamSize(input.size),
    response_format: input.responseFormat || 'url',
    watermark: input.watermark ?? false,
  };

  // 5.0 Pro disallows sequential_image_generation; others require it for single-image mode
  if (supportsArkSeedreamSequentialGeneration(input.model)) {
    body.sequential_image_generation = 'disabled';
  }

  if (supportsArkSeedreamOutputFormat(input.model)) {
    body.output_format = input.outputFormat || 'png';
  }

  if (references.length === 1) body.image = references[0];
  if (references.length > 1) body.image = references;

  return body;
}

export function arkSeedreamGenerationsUrl(baseUrl: string) {
  return `${String(baseUrl || '').replace(/\/+$/, '')}/images/generations`;
}
