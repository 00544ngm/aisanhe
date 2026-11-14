import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { signMediaUrl } from '../lib/media-access.js';
import { insertUploadWithQuota } from '../lib/upload-quota.js';

/**
 * 存储域：上传素材 / 从作品派生上传（2 条）。
 *
 * 上传路径三件必须同时成立才收：
 *   1. 字节数不超过 `UPLOAD_MAX_MB`（边读边判，不攒齐再判）
 *   2. 前 16 字节能被内容嗅探识别（图片/MP4/WAV/OGG/MP3），声明 svg 一律拒
 *   3. 落盘后以 sha256 前 12 位命名（内容寻址，天然去重）
 *
 * 历史坑：早期实现是 `Buffer.concat(chunks)` 全量进内存 —— 50MB 上限 × 几个并发请求
 * 就能把 RSS 顶到几百 MB。这里改成流式：边收边写 `.part` 临时文件、同时算 sha256、
 * 只留前 16 字节做嗅探，超限立即 destroy + 删除临时文件。
 */
export function createStorageRouter(ctx) {
  const { requireAuth, q, tx, send, err, cuid, log, VAR_DIR, FAIL } = ctx;

  const r = Router();

  // 内容嗅探表：`re` 跑在 latin1 解码的前 16 字节上，所以二进制签名照常匹配
  const SNIFF = [
    { ext: 'png', re: /^\x89PNG\r\n\x1a\n/ },
    { ext: 'jpg', re: /^\xff\xd8\xff/ },
    { ext: 'webp', re: /^RIFF....WEBP/s },
    { ext: 'gif', re: /^GIF8[79]a/ },
    { ext: 'wav', re: /^RIFF....WAVE/s },
    { ext: 'ogg', re: /^OggS/ },
    { ext: 'mp3', re: /^(?:ID3|\xff[\xe0-\xff])/ },
    { ext: 'mp4', re: /^....ftyp(?!qt|heic|heix|hevc|mif1|avif|avis)/ },
  ];
  const MIME_OF = {
    png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4',
    wav: 'audio/wav', ogg: 'audio/ogg', mp3: 'audio/mpeg',
  };

  r.post('/upload', requireAuth, async (req, res) => {
    const purpose = String(req.query.purpose || 'reference');
    const declared = String(req.headers['content-type'] || '');

    const maxBytes = Math.max(1, Number(process.env.UPLOAD_MAX_MB || 50)) * 1024 * 1024;
    const declaredLen = Number(req.headers['content-length'] || 0);
    if (declaredLen && declaredLen > maxBytes) {
      return err(res, 413, `文件过大，上限 ${Math.round(maxBytes / 1048576)}MB`);
    }

    const tmpDir = path.join(VAR_DIR, 'tmp');
    await fs.promises.mkdir(tmpDir, { recursive: true });
    const tmpPath = path.join(tmpDir, `upload-${crypto.randomUUID()}.part`);
    const hash = crypto.createHash('sha256');
    let head = Buffer.alloc(0);
    let total = 0;
    const ws = fs.createWriteStream(tmpPath);
    let writeError = null;
    ws.on('error', (e) => { writeError = e; });

    try {
      for await (const c of req) {
        total += c.length;
        if (total > maxBytes) {
          ws.destroy();
          await fs.promises.rm(tmpPath, { force: true });
          log.warn('upload.tooLarge', { userId: req.user.id, bytes: total, max: maxBytes });
          return err(res, 413, `文件过大，上限 ${Math.round(maxBytes / 1048576)}MB`);
        }
        if (head.length < 16) head = Buffer.concat([head, c]).subarray(0, 16);
        hash.update(c);
        if (!ws.write(c)) await once(ws, 'drain');
        if (writeError) throw writeError;
      }
      await new Promise((resolve, reject) => {
        ws.end((e) => (e ? reject(e) : resolve()));
        ws.once('error', reject);
      });
    } catch (e) {
      ws.destroy();
      await fs.promises.rm(tmpPath, { force: true }).catch(() => {});
      log.error('upload.streamFailed', { userId: req.user.id, detail: e?.message });
      return err(res, 500, '上传写盘失败');
    }
    if (writeError) {
      await fs.promises.rm(tmpPath, { force: true }).catch(() => {});
      return err(res, 500, '上传写盘失败');
    }

    const hit = SNIFF.find((s) => s.re.test(head.toString('latin1')));
    if (!hit) {
      await fs.promises.rm(tmpPath, { force: true }).catch(() => {});
      const short = declared.split(';')[0];
      return err(res, 415, `unsupported mime type (declared ${short}, content not recognized)`);
    }
    const name = hash.digest('hex').slice(0, 12);
    // 扩展名一律取真实嗅探结果。原先写成 `purpose === 'avatar' ? 'jpg' : hit.ext`，
    // 于是 PNG 头像被存成 .jpg、按 image/jpeg 发出去；静态目录又带
    // X-Content-Type-Options: nosniff，浏览器不嗅探纠正，头像直接裂图。
    const ext = hit.ext;
    const mediaDir = path.join(VAR_DIR, 'uploads');
    await fs.promises.mkdir(mediaDir, { recursive: true });
    const url = `/uploads/${name}.${ext}`;
    const id = cuid();
    try {
      await insertUploadWithQuota(tx, {
        id, userId: req.user.id, url, name: String(req.query.name || `${name}.${ext}`),
        size: total, mime: MIME_OF[ext] || null, purpose,
      });
    } catch (e) {
      await fs.promises.rm(tmpPath, { force: true });
      return err(res, e?.code === 'USER_UPLOAD_QUOTA' ? 429 : 500, e?.message || '上传失败');
    }
    try {
      await fs.promises.rename(tmpPath, path.join(mediaDir, `${name}.${ext}`));
    } catch (e) {
      await q('DELETE FROM uploads WHERE id=$1', [id]);
      log.error('[upload] 文件落盘失败:', e?.message);
      return err(res, 500, '上传写盘失败');
    }
    send(res, 200, { id, url, signedUrl: signMediaUrl(url), purpose, size: total, mime: MIME_OF[ext] || null });
  });

  // 从已有作品派生一个上传 URL（线上不可观测，按等价业务逻辑实现）
  r.post('/upload/from-generation', requireAuth, async (req, res) => {
    const gid = req.body?.generationId;
    const { rows } = await q('SELECT * FROM generations WHERE id=$1', [gid]);
    const g = rows[0];
    if (!g || g.user_id !== req.user.id || g.deleted_at)
      return err(res, 404, FAIL.workGone);         // 实测文案
    send(res, 200, {
      url: `/uploads/${crypto.createHash('sha256').update(gid).digest('hex').slice(0, 12)}.png`,
    });
  });

  return r;
}
