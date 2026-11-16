/**
 * 本地媒体加工分派 —— 把"对已有视频做加工"的模型（超分 / 白膜）接到 ffmpeg。
 *
 * 线上目录里这两类能力是：
 *   - `video-upscaler`：vCube 视频增强（priceByTier 720P/1080P/2K/4K，可选 24/60fps）
 *   - `video-depth`   ：视频转白膜
 * 它们不生成新内容，只加工输入视频。之前复刻版对它们只有占位渲染（输出和输入无关），
 * 这里改成用本机 ffmpeg 真处理：分辨率/像素真实变化，产物可验证。
 *
 * 输入来源：`generations.reference_urls` 里的第一个视频（站内 `/uploads/x.mp4` 或
 * `/media-cache/x.mp4`）。没有输入视频时返回 null，调用方回落占位渲染。
 */
import fs from 'node:fs';
import path from 'node:path';
import { upscaleVideo, depthVideo, ffmpegAvailable, probeVideo } from './upscale.js';
import { writeMedia } from './render.js';

let MODELS = null;
function loadModels() {
  if (MODELS) return MODELS;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'data', 'models.json'), 'utf8'));
    MODELS = Array.isArray(raw) ? raw : (raw.models ?? []);
  } catch {
    MODELS = [];
  }
  return MODELS;
}

export function capabilitiesOf(modelId) {
  const m = loadModels().find((x) => x.id === modelId);
  return m?.capabilities ?? [];
}

/** 这个模型是否属于"本地可加工"类型 */
export function localProcessKind(modelId) {
  const caps = capabilitiesOf(modelId);
  if (caps.includes('video-depth')) return 'depth';
  if (caps.includes('video-upscaler')) return 'upscale';
  return null;
}

function refsOf(gen) {
  try {
    // reference_urls 是 JSONB，pg 返回的已经是数组；对数组 JSON.parse 会抛错被吞掉 → 参考素材全丢。
    const raw = gen.reference_urls;
    const a = Array.isArray(raw)
      ? raw
      : typeof raw === 'string'
        ? (() => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } })()
        : [];
    return a.filter(Boolean).map(String);
  } catch {
    return [];
  }
}

/** 站内 URL → 本地绝对路径（只允许 /uploads 与 /media-cache 两个目录） */
function localPathOf(url, varDir) {
  const clean = String(url).replace(/^https?:\/\/[^/]+/i, '').replace(/^\//, '');
  if (!/^(uploads|media-cache)\//.test(clean)) return null;
  const abs = path.join(varDir, clean);
  const norm = path.resolve(abs);
  if (!norm.startsWith(path.resolve(varDir))) return null; // 防目录穿越
  return fs.existsSync(norm) ? norm : null;
}

/**
 * 尝试本地加工。
 * @returns {Promise<null | { resultUrl: string, thumbUrl: string|null, kind: 'video', processed: string, detail: object }>}
 */
export async function localVideoProcess({ gen, varDir }) {
  const kind = localProcessKind(gen.model);
  if (!kind) return null;
  if (!ffmpegAvailable()) return null;

  const refs = refsOf(gen);
  const inputUrl = refs.find((u) => /\.(mp4|mov|webm)(\?|$)/i.test(u)) ?? refs[0] ?? null;
  if (!inputUrl) return null;
  const inputPath = localPathOf(inputUrl, varDir);
  if (!inputPath) return null;

  const tmpDir = path.join(varDir, 'tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const tmpOut = path.join(tmpDir, `${gen.id}-${kind}.mp4`);

  try {
    const before = await probeVideo(inputPath);
    let detail;
    if (kind === 'depth') {
      detail = await depthVideo({
        input: inputPath,
        output: tmpOut,
        strength: Number(gen.quality && /high/i.test(gen.quality) ? 1.3 : 1),
      });
    } else {
      // quality 形如 "1080P" / "720P@60"
      const quality = String(gen.quality || '1080P');
      const fpsMatch = quality.match(/@(\d+)/);
      detail = await upscaleVideo({
        input: inputPath,
        output: tmpOut,
        quality,
        fps: fpsMatch ? Number(fpsMatch[1]) : null,
      });
    }

    if (!fs.existsSync(tmpOut) || fs.statSync(tmpOut).size < 1024) {
      throw new Error('ffmpeg 未产出有效文件');
    }
    const after = await probeVideo(tmpOut);
    const buf = fs.readFileSync(tmpOut);
    const written = writeMedia({ varDir, generationId: gen.id, kind: 'video', buffer: buf });

    // 缩略图复用本地渲染的占位图（视频首帧抽取需要额外一次 ffmpeg，这里保持轻量）
    return {
      resultUrl: written.url,
      thumbUrl: null,
      kind: 'video',
      processed: kind,
      detail: { inputUrl, before, after, filter: detail.filter, bytes: buf.length },
    };
  } finally {
    try { fs.unlinkSync(tmpOut); } catch { /* ignore */ }
  }
}
