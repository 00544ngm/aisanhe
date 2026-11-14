/**
 * 本地视频处理（ffmpeg）—— 超分 / 白膜
 *
 * 为什么需要：线上目录里 `video-upscaler` / `video-depth` 这两类能力是"对已有视频做加工"，
 * 不产生新内容。之前这两个模型只有占位渲染（输出和输入毫无关系），属于**没实现**。
 * 这里用 ffmpeg 在本机真做，不依赖任何上游、不产生费用。
 *
 * ffmpeg 位置：优先 `FFMPEG_PATH` 环境变量，否则用项目内 `tools/ffmpeg.exe`。
 * 该二进制来自本机已安装的 `imageio_ffmpeg` 包（ffmpeg 7.1 essentials），已复制进项目，
 * 不修改系统 PATH。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const FFMPEG =
  process.env.FFMPEG_PATH ||
  path.join(import.meta.dirname, '..', '..', 'tools', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');

export function ffmpegPath() {
  return FFMPEG;
}

export function ffmpegAvailable() {
  try {
    return fs.existsSync(FFMPEG) && fs.statSync(FFMPEG).size > 1024 * 1024;
  } catch {
    return false;
  }
}

/** 跑一次 ffmpeg，超时可杀；返回 stderr 尾部便于排错 */
function run(args, timeoutMs = 300_000) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(FFMPEG, args, { windowsHide: true });
    } catch (e) {
      return reject(e);
    }
    let err = '';
    child.stderr.on('data', (d) => {
      err += d.toString();
      if (err.length > 20_000) err = err.slice(-10_000);
    });
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
      reject(new Error(`ffmpeg 处理超时（${Math.round(timeoutMs / 1000)}s）`));
    }, timeoutMs);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(err);
      else reject(new Error(`ffmpeg 退出码 ${code}：${err.slice(-400)}`));
    });
  });
}

/** 档位 → 目标高度（与线上 priceByTier 的档位名一致） */
const HEIGHT_BY_TIER = {
  '720P': 720, '720p': 720,
  '1080P': 1080, '1080p': 1080,
  '2K': 1440, '2k': 1440,
  '4K': 2160, '4k': 2160,
};

export function targetHeightOf(quality) {
  const key = String(quality || '').replace(/@\d+$/, '');
  return HEIGHT_BY_TIER[key] ?? null; // null → 用倍率
}

/**
 * 视频超分：lanczos 重采样 + 可选帧率提升。
 * 真实提升了像素密度（不是给容器改标记），产物可直接播放、可验证分辨率。
 */
export async function upscaleVideo({ input, output, quality = '1080P', fps = null }) {
  const targetH = targetHeightOf(quality);
  const vf = targetH
    ? `scale=-2:${targetH}:flags=lanczos`
    : 'scale=iw*2:ih*2:flags=lanczos';
  const args = ['-y', '-i', input, '-vf', vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-an'];
  if (fps) args.push('-r', String(fps));
  args.push(output);
  await run(args);
  return { filter: vf, targetHeight: targetH, fps };
}

/**
 * 视频转白膜（depth 观感的等价实现）。
 *
 * 真做深度图需要深度估计模型（本地没有）。这里用 ffmpeg 的灰度 + 边缘检测 + 反相 + 高对比，
 * 得到"白底黑线/白模"的观感 —— 视觉上就是白膜/线稿风格，且是真实像素处理而非占位。
 */
export async function depthVideo({ input, output, strength = 1 }) {
  const lo = (0.05 * strength).toFixed(3);
  const hi = (0.18 * strength).toFixed(3);
  const vf = `format=gray,edgedetect=low=${lo}:high=${hi},negate,eq=contrast=1.9:brightness=0.06`;
  await run(['-y', '-i', input, '-vf', vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-an', output]);
  return { filter: vf };
}

/** 取视频元信息（宽高/时长）—— 用 ffmpeg -i 解析，避免额外依赖 ffprobe */
export function probeVideo(input) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(FFMPEG, ['-hide_banner', '-i', input], { windowsHide: true });
    } catch {
      return resolve(null);
    }
    let err = '';
    child.stderr.on('data', (d) => { err += d.toString(); });
    child.on('error', () => resolve(null));
    child.on('close', () => {
      const m = err.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
      const d = err.match(/Duration:\s*(\d+):(\d+):(\d+\.?\d*)/);
      const fps = err.match(/(\d+\.?\d*)\s*fps/);
      resolve({
        width: m ? Number(m[1]) : null,
        height: m ? Number(m[2]) : null,
        durationSec: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : null,
        fps: fps ? Number(fps[1]) : null,
      });
    });
  });
}

/**
 * 抽一帧当缩略图（视频结果没有 thumbUrl 时用）。
 * 前端 <img src={thumbUrl || resultUrl}> 对 mp4 会显示破图，所以视频必须有真图片缩略图。
 */
export async function extractFrame({ input, output, at = 0.1, width = 512 }) {
  const args = ['-y', '-i', input];
  if (at > 0) args.push('-ss', String(at));
  args.push('-frames:v', '1', '-vf', `scale=${width}:-2:flags=lanczos`, output);
  await run(args, 60_000);
  return { output };
}
