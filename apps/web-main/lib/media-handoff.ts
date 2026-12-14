'use client';

/**
 * 跨模块素材流转（图像生成 → 图生视频 / 电商修图）。
 * 通过 sessionStorage 传递一次性的媒体 URL 与提示词，目标页加载后自动消费并清空。
 */

export type HandoffTarget = 'video' | 'image' | 'ecommerce';

export type MediaHandoffPayload = {
  target: HandoffTarget;
  url: string;
  prompt?: string;
  at: number;
};

const STORAGE_KEY = 'wangpai.handoff.media';
const MAX_AGE_MS = 5 * 60 * 1000;

export function handoffMedia(target: HandoffTarget, url: string, prompt?: string): void {
  if (typeof window === 'undefined' || !url) return;
  try {
    const payload: MediaHandoffPayload = { target, url, prompt: prompt || '', at: Date.now() };
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* 隐私模式忽略 */
  }
  const dest =
    target === 'ecommerce'
      ? '/ecommerce'
      : target === 'video'
        ? '/generate?type=video'
        : '/generate?type=image';
  window.location.href = dest;
}

export function consumeMediaHandoff(target: HandoffTarget): MediaHandoffPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MediaHandoffPayload>;
    if (!parsed || parsed.target !== target || !parsed.url) return null;
    if (parsed.at && Date.now() - parsed.at > MAX_AGE_MS) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    window.sessionStorage.removeItem(STORAGE_KEY);
    return {
      target,
      url: String(parsed.url),
      prompt: parsed.prompt ? String(parsed.prompt) : '',
      at: Number(parsed.at || Date.now()),
    };
  } catch {
    return null;
  }
}
