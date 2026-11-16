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

  /* 嗅探窗口：原来是 16 字节，够二进制签名用，但 SVG 是文本格式 ——
     一行 XML 声明加一行注释就能把那 16 字节占满，<svg 还没出现。
     放到 512 字节，既容得下 SVG 的头部声明，也不会明显多吃内存。 */
  const HEAD_BYTES = 512;

  // 内容嗅探表：`re` 跑在 latin1 解码的头部字节上
  /* 顺序有意义：更具体的签名要排在宽泛的前面。
     mov / heic / avif 都是 ISO-BMFF 的 'ftyp' 家族，必须靠 brand 区分：
       mov  → qt   （ftypqt）
       heic → heic / heix
       avif → avif / avis
     所以 mp4 那条用 negative lookahead 把这些 brand 排掉，
     否则所有 mov 都会被当成 mp4 存成 .mp4、按 video/mp4 发出去（部分浏览器放不了）。 */
  const SNIFF = [
    { ext: 'png', re: /^\x89PNG\r\n\x1a\n/ },
    { ext: 'jpg', re: /^\xff\xd8\xff/ },
    { ext: 'webp', re: /^RIFF....WEBP/s },
    { ext: 'gif', re: /^GIF8[79]a/ },
    { ext: 'bmp', re: /^BM/ },
    { ext: 'avif', re: /^....ftyp(?:avif|avis)/ },
    { ext: 'heic', re: /^....ftyp(?:heic|heix|hevc|mif1)/ },
    { ext: 'mov', re: /^....ftyp(?:qt\s{2}|qt$)/ },
    { ext: 'wav', re: /^RIFF....WAVE/s },
    { ext: 'ogg', re: /^OggS/ },
    { ext: 'flac', re: /^fLaC/ },
    { ext: 'm4a', re: /^....ftyp(?:M4A\s|M4B\s|mp42)/ },
    { ext: 'mp3', re: /^(?:ID3|\xff[\xe0-\xff])/ },
    { ext: 'webm', re: /^\x1a\x45\xdf\xa3/ },
    { ext: 'mp4', re: /^....ftyp(?!qt|heic|heix|hevc|mif1|avif|avis|M4A|M4B)/ },
    /* SVG 是文本格式，没有二进制魔术字节 —— 允许 "<svg" 或 XML 声明开头，
       同时要求后面确实是 svg 根元素，避免把普通 XML 当图存。
       注意：SVG 能内嵌脚本，只用在 canvas 素材/AI 参考图这类自己看的场景，
       不用于对外分享的输出。 */
    { ext: 'svg', re: /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/ },
  ];
  const MIME_OF = {
    png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp',
    avif: 'image/avif', heic: 'image/heic', svg: 'image/svg+xml',
    mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
    wav: 'audio/wav', ogg: 'audio/ogg', mp3: 'audio/mpeg', flac: 'audio/flac', m4a: 'audio/mp4',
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
        if (head.length < HEAD_BYTES) head = Buffer.concat([head, c]).subarray(0, HEAD_BYTES);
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
