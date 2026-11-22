/**
 * 网页端补齐模块 —— 剩余 12 条
 *
 *   /api/media-cache/:name          媒体缓存兼容读取（需要短期签名）
 *   /api/landing-video/:slug        首页落地页视频配置
 *   /api/media/*                    媒体代理（站内素材 / 白名单公网素材，含 SSRF 校验）
 *   /api/media-ext                  依据路径推断媒体扩展名/类型
 *   /api/projects/:id/assets        项目素材列表
 *   /api/space-templates            模板列表（已有空实现，这里补详情与套用）
 *   /api/space-templates/:id        模板详情
 *   /api/space-templates/:id/use    套用模板（在当前账号下建 space）
 *   /api/upload/scene-video         场景视频上传
 *   /api/feedback                   我的反馈（GET 列表 / POST 提交）
 *   /api/feedback/:id               反馈详情 / 删除
 *   /api/feedback/upload            反馈附件上传
 *   /api/feedback/attachments/:id   反馈附件下载
 *
 * 多用户部署不再沿用匿名媒体读取：站内文件按属主或短期签名授权；
 * 观测不到的（模板数据结构、landing-video 载荷、feedback 字段）按合理业务逻辑等价实现。
 */
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
// SSRF 地址判定只留 v1-media.js 一份。这里原本自带一份（虽然当时
// 恰好也展开了 ::ffff:），但两份实现意味着以后只修一处就会出现
// 「这里拦得住、那里放得过去」。publicOrNo/fetchPublic 保留在本文件，
// 因为它们返回的是流（代理转发用），与 v1-media 的 buffer 契约不同。
import { isForbiddenIp } from './v1-media.js';
import { hasValidMediaSignature } from './lib/media-access.js';
import { insertUploadWithQuota } from './lib/upload-quota.js';
import crypto from 'node:crypto';
import net from 'node:net';
import dns from 'node:dns/promises';

const VAR = path.join(import.meta.dirname, '..', '..', 'var');
const MEDIA_DIR = path.join(VAR, 'media-cache');
const UPLOAD_DIR = path.join(VAR, 'uploads');
// 与 routes/storage.js 的同名上限保持一致：两个上传入口共用 UPLOAD_MAX_MB，
// 否则运维调小上限后，/upload 生效、/upload/image 仍收 50 MB，限制形同虚设。
const UPLOAD_MAX_MB = Math.max(1, Number(process.env.UPLOAD_MAX_MB || 50));
const MAX_UPLOAD = UPLOAD_MAX_MB * 1024 * 1024;
// 前端 replica 的静态目录（/api/image 回退用）
// 本地静态素材的回退根目录。
// 老实现把某台开发机的绝对路径（D:\wangpai\wangpaiai-replica\public）写死在这里，
// 换台机器就指向不存在的目录，而且把「另一个 checkout 的路径」泄进产品代码。
// 现在只按仓库相对位置推导，需要额外目录时用 FRONTEND_PUBLIC 覆盖。
const FRONTEND_PUBLIC =
  process.env.FRONTEND_PUBLIC || path.join(VAR, '..', '..', 'apps', 'web-main', 'public');

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', json: 'application/json',
};

async function publicOrNo(raw) {
  let u; try { u = new URL(String(raw)); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return null;
  if (net.isIP(host)) return isForbiddenIp(host) ? null : u;
  try {
    const addrs = await dns.lookup(host, { all: true });
    if (!addrs.length || addrs.some((x) => isForbiddenIp(x.address))) return null;
    return u;
  } catch { return null; }
}

/**
 * 带内网校验的抓取：**每一跳重定向都重新判定**。
 *
 * 原实现用 `redirect: 'follow'`，一个公网地址 302 到 `http://127.0.0.1:5432`
 * 就绕过了 `publicOrNo` 的预检，响应体还会原样回给调用方（未鉴权读穿）。
 */
async function fetchPublic(raw, init = {}) {
  let current = String(raw);
  for (let hop = 0; hop < 4; hop++) {
    const u = await publicOrNo(current);
    if (!u) throw new Error('目标地址不在允许范围内');
    const r = await fetch(u, { ...init, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get('location');
      if (!loc) throw new Error('上游重定向缺少 Location');
      current = new URL(loc, u).toString();
      continue;
    }
    return { res: r, url: u };
  }
  throw new Error('重定向次数过多');
}

const SNIFF = [
  { ext: 'png', re: /^\x89PNG\r\n\x1a\n/ },
  { ext: 'jpg', re: /^\xff\xd8\xff/ },
  // gif 不能漏：/upload/image 的白名单里明明写着 GIF，没有这条规则就永远
  // 嗅探失败、永远 415，等于对外支持 GIF 而实际收不了。
  { ext: 'gif', re: /^GIF8[79]a/ },
  { ext: 'webp', re: /^RIFF....WEBP/s },
  // mov 必须排在 mp4 之前：MOV 的文件头同样是「4 字节长度 + ftyp」，
  // 先命中 mp4 规则会把 .mov 存成 .mp4。
  { ext: 'mov', re: /^.{4}(ftypqt|moov|mdat)/ },
  // 排除 HEIC/AVIF：iPhone 拍的照片同样是「长度 + ftyp」开头，不排除就会
  // 被当成合法 mp4 收下（/upload/scene-video 尤其危险，它的白名单含 mp4）。
  { ext: 'mp4', re: /^.{4}ftyp(?!qt|heic|heix|hevc|mif1|avif|avis)/ },
  { ext: 'webm', re: /^\x1a\x45\xdf\xa3/ },
  { ext: 'mp3', re: /^(ID3|\xff\xfb|\xff\xf3)/ },
  { ext: 'wav', re: /^RIFF....WAVE/s },
];
const sniff = (buf) => SNIFF.find((s) => s.re.test(buf.toString('latin1'))) || null;

/** 读取原始 body（不依赖额外中间件） */
async function rawBody(req) {
  const chunks = [];
  let total = 0;
  for await (const c of req) {
    total += c.length;
    if (total > MAX_UPLOAD) { const e = new Error('file too large'); e.status = 413; throw e; }
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

export function createExtraRouter({ requireAuth, q, tx, cuid, send, err }) {
  const r = express.Router();

  // 兼容地址只接受签名；正常网页媒体走 /media-cache 的属主或签名校验。
  r.get('/media-cache/:name', (req, res) => {
    const name = path.basename(String(req.params.name));
    if (name !== req.params.name || !hasValidMediaSignature(req, `/media-cache/${name}`)) {
      return err(res, 401, '媒体需要有效签名');
    }
    const file = path.join(MEDIA_DIR, name);
    if (!fs.existsSync(file)) return send(res, 404, { error: '未找到' });
    const ext = name.split('.').pop().toLowerCase();
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=60');
    fs.createReadStream(file).pipe(res);
  });

  // ================================================================ 公开：落地页视频
  //
  // 同一个 URL 有两种用法，必须都支持：
  //   1) 无 query       → 返回 JSON 配置（{video:{slug,title,videoUrl,...}}）
  //   2) ?inline=1      → 直接返回视频字节流
  // 前端 Hero.tsx / ConsoleContent.tsx 写的是 <video src="/api/landing-video/hero-1?inline=1">，
  // 浏览器把它当视频资源请求。若这里只回 JSON，<video> 永远加载失败（早前首页 video 一直 404 就是这个）。
  const VIDEO_MIME = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/x-m4v' };

  /** 把 video_url 解析成本地可读文件；远端 URL 或解析不出去返回 null */
  const resolveLocalMedia = (url) => {
    const raw = String(url || '').split('?')[0].split('#')[0];
    if (!/^\//.test(raw)) return null;                       // 只处理站内绝对路径
    const rel = path.normalize(raw).replace(/^(\.\.[/\\])+/, '').replace(/^\//, '');
    for (const root of [VAR, FRONTEND_PUBLIC]) {
      if (!root) continue;
      const file = path.join(root, rel);
      if (!file.startsWith(root)) continue;                  // 防穿越
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
    }
    return null;
  };

  r.get('/landing-video/:slug', async (req, res) => {
    const slug = String(req.params.slug);
    const row = (await q('SELECT * FROM landing_videos WHERE slug = $1', [slug])).rows[0];

    // 没配记录时回落到约定路径 public/media/hero/<slug>.mp4，避免首页开箱即 404
    const videoUrl = row?.video_url || `/media/hero/${slug}.mp4`;
    const posterUrl = row?.poster_url || `/media/hero/${slug}-poster.webp`;

    if (String(req.query.inline || '') === '1') {
      const file = resolveLocalMedia(videoUrl);
      if (!file) return err(res, 404, '未找到视频文件（若 videoUrl 是远端地址，请让前端改用 <video src="远端地址">）');
      const ext = (file.split('.').pop() || '').toLowerCase();
      const stat = fs.statSync(file);
      res.setHeader('Content-Type', VIDEO_MIME[ext] || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      // 支持 Range：<video> 拖动进度条会发 Range 请求，不支持会退化成一次性全量下载
      const range = String(req.headers.range || '');
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
        if (!(start <= end) || start >= stat.size) {
          res.setHeader('Content-Range', `bytes */${stat.size}`);
          return res.status(416).end();
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.setHeader('Content-Length', String(end - start + 1));
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.setHeader('Content-Length', String(stat.size));
      return fs.createReadStream(file).pipe(res);
    }

    // JSON 分支同样回落，保证「库里没配」时前端拿到的仍是可用的视频/封面地址，
    // 而不是 404 让整个 Hero 区块空白。
    send(res, 200, {
      video: {
        slug, title: row?.title ?? null, videoUrl, posterUrl,
        durationSec: row?.duration_sec ?? null, updatedAt: row?.updated_at ?? null,
        configured: Boolean(row),
      },
    });
  });

  // ================================================================ 需登录
  // 这个 router 挂在 /api 上，必须放行 /api/v1/*（那是开放 API，用 Bearer key 鉴权）
  // ================================================================ 公开：图片代理（前端 /api/image，长缓存）
  // 查找顺序：后端 var/ → 前端 replica 的 public/（前端本来就用它服务自己的静态资源）
  r.get('/image/*', async (req, res) => {
    let rel = String(req.path || '').replace(/^\/image/, '');
    const extOf = (s) => (String(s).split('?')[0].split('.').pop() || '').toLowerCase();
    const EXT_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml',
                       webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon', avif: 'image/avif' };
    const finish = (buf, ext) => {
      if (buf.length > MAX_UPLOAD) return err(res, 413, '图片过大');
      res.setHeader('Content-Type', EXT_MIME[ext] || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.end(buf);
    };

    const q = req.query.url ? String(req.query.url) : null;
    if (q && /^https?:\/\//i.test(q)) {
      try {
        const { res: up, url: u } = await fetchPublic(q);
        if (!up.ok) return err(res, 502, `上游返回 ${up.status}`);
        return finish(Buffer.from(await up.arrayBuffer()), extOf(u.pathname));
      } catch (e) { return err(res, 502, `图片抓取失败：${e.message}`); }
    }

    const safe = path.normalize(rel).replace(/^(\.\.[/\\])+/, '').replace(/^\//, '');
    for (const root of [VAR, FRONTEND_PUBLIC]) {
      if (!root) continue;
      const file = path.join(root, safe);
      if (!file.startsWith(root)) continue;
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return finish(fs.readFileSync(file), extOf(file));
    }
    return err(res, 404, '未找到');
  });

  // ================================================================ 公开：站点公告
  r.get('/site/announcement', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const row = (await q(
      `SELECT * FROM announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 1`
    )).rows[0];
    if (!row) return send(res, 200, { announcement: null });
    send(res, 200, {
      announcement: { id: row.id, title: row.title, body: row.body, image: row.image ?? null,
                      createdAt: row.created_at },
    });
  });


  // 公开：公告列表（首页「最新动态」用，只给启用中的）
  r.get('/site/announcements', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 6));
    const rows = (await q(
      `SELECT id,title,body,image,created_at FROM announcements
       WHERE active = 1 ORDER BY created_at DESC LIMIT $1`, [limit]
    )).rows;
    send(res, 200, {
      announcements: rows.map((x) => ({
        id: x.id, title: x.title, body: x.body, image: x.image ?? null, createdAt: x.created_at,
      })),
    });
  });

  // 公开：首页演示卡文案（后台「前端内容 → 首页演示卡」维护）
  r.get('/site/hero', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const keys = ['hero_prompt', 'hero_model', 'hero_price', 'hero_cta'];
    const rows = (await q(
      `SELECT key, value FROM site_settings WHERE key = ANY($1::text[])`, [keys]
    )).rows;
    const map = Object.fromEntries(rows.map((x) => [x.key, x.value]));
    const text = (v) => {
      if (v == null) return '';
      const s = String(v);
      if (s.startsWith('"') && s.endsWith('"')) {
        try { return String(JSON.parse(s)); } catch { return s.slice(1, -1); }
      }
      return s;
    };
    send(res, 200, {
      hero: {
        prompt: text(map.hero_prompt),
        model: text(map.hero_model),
        price: text(map.hero_price),
        cta: text(map.hero_cta),
      },
    });
  });

  /**
   * 公开：空间页入场动画配置。
   * 由管理台「空间动画」写入 site_settings.space_intro（{enabled, config}）。
   * 读不到就返回 null，前端用内置默认值。
   */
  r.get('/site/space-intro', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const row = (await q("SELECT value FROM site_settings WHERE key = 'space_intro'")).rows[0];
      const raw = row?.value;
      let parsed = null;
      if (raw != null) parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (typeof parsed === 'string') parsed = JSON.parse(parsed);
      send(res, 200, {
        enabled: parsed?.enabled !== false,
        config: parsed?.config ?? null,
      });
    } catch {
      send(res, 200, { enabled: false, config: null });
    }
  });

  /** 公开：节点连线端口效果参数（管理台「空间动画」里的「节点连线端口」） */
  r.get('/site/node-wire', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const row = (await q("SELECT value FROM site_settings WHERE key = 'node_wire'")).rows[0];
      const raw = row?.value;
      let parsed = null;
      if (raw != null) parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (typeof parsed === 'string') parsed = JSON.parse(parsed);
      send(res, 200, { config: parsed ?? null });
    } catch {
      send(res, 200, { config: null });
    }
  });

  r.use((req, res, next) => (req.path.startsWith('/v1') ? next('router') : next()));

  /**
   * 只在「本 router 真的注册了这个路径」时才进鉴权。
   *
   * 原先这里是无条件 `r.use(requireAuth)`，因为 server.js 把整个 /api 前缀都交给这个
   * router，后果是**任何不存在的 /api/xxx 都先撞上 requireAuth → 401**，而不是 404。
   * 对客户端来说 401 意味着"你没登录，去登录后再试"，实际却是"这个接口根本不存在"，
   * 于是排障方向被引到鉴权上。先把未知路径交回上层（next('router')），
   * 由 server.js 末尾的兜底 404 处理。
   */
  const AUTH_SCOPED = [
    '/media-cache', '/landing-video', '/image', '/site', '/media', '/media-ext',
    '/projects', '/space-templates', '/upload', '/uploads', '/feedback',
    '/keys', '/support',
  ];
  r.use((req, res, next) => {
    const p = req.path || '/';
    const known = AUTH_SCOPED.some((prefix) => p === prefix || p.startsWith(prefix + '/'));
    if (!known) return next('router');
    return next();
  });
  r.use(requireAuth);

  /** 媒体代理：站内素材直接读本地；带 ?url= 时校验公网后转发 */
  r.get('/media/*', async (req, res) => {
    const target = req.query.url ? String(req.query.url) : null;
    if (target) {
      try {
        const { res: up } = await fetchPublic(target);
        if (!up.ok) return err(res, 502, `上游返回 ${up.status}`);
        res.setHeader('Content-Type', up.headers.get('content-type') || 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=600');
        const buf = Buffer.from(await up.arrayBuffer());
        if (buf.length > MAX_UPLOAD) return err(res, 413, '素材过大');
        return send(res, 200, buf);
      } catch (e) {
        return err(res, 502, `素材抓取失败：${e.message}`);
      }
    }
    // 站内路径：/uploads/x.png · /media-cache/x.mp4 · https://wangpaiai.com/uploads/...
    let rel = String(req.path || '').replace(/^\/media/, '');
    if (rel.startsWith('http')) { try { rel = new URL(rel).pathname; } catch { /* keep */ } }
    const safe = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
    const file = path.join(VAR, safe.replace(/^\//, ''));
    if (!file.startsWith(VAR) || !fs.existsSync(file) || !fs.statSync(file).isFile())
      return err(res, 404, '未找到');
    const ext = file.split('.').pop().toLowerCase();
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    fs.createReadStream(file).pipe(res);
  });

  /** 依据路径/URL 推断媒体类型 */
  r.get('/media-ext', (req, res) => {
    const p = String(req.query.path || req.query.url || '');
    const ext = (p.split('?')[0].split('.').pop() || '').toLowerCase();
    const kind = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) ? 'image'
      : ['mp4', 'mov', 'webm'].includes(ext) ? 'video'
        : ['mp3', 'wav', 'ogg'].includes(ext) ? 'audio' : 'unknown';
    send(res, 200, { path: p, ext: ext || null, kind, mime: MIME[ext] || null });
  });

  // ================================================================ 项目素材
  r.get('/projects/:id/assets', async (req, res) => {
    const p = (await q('SELECT * FROM projects WHERE id = $1', [req.params.id])).rows[0];
    if (!p || p.user_id !== req.user.id) return err(res, 404, '未找到');
    const gens = (await q(
      `SELECT id,type,model,status,result_url,thumb_url,output_type,created_at
       FROM generations WHERE project_id = $1 AND user_id = $2 AND deleted_at IS NULL
       ORDER BY created_at DESC LIMIT 200`, [p.id, req.user.id]
    )).rows;
    const upl = (await q(
      `SELECT id,url,name,size,mime,created_at FROM uploads WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [req.user.id]
    )).rows;
    send(res, 200, {
      project: { id: p.id, name: p.name },
      assets: [
        ...gens.map((g) => ({
          id: g.id, kind: 'generation', type: g.type, model: g.model, status: g.status,
          url: g.result_url, thumbUrl: g.thumb_url, outputType: g.output_type, createdAt: g.created_at,
        })),
        ...upl.map((u) => ({
          id: u.id, kind: 'upload', url: u.url, name: u.name, size: u.size, mime: u.mime, createdAt: u.created_at,
        })),
      ],
      total: gens.length + upl.length,
    });
  });

  // ================================================================ 空间模板
  r.get('/space-templates', async (req, res) => {
    /* 注意：space_templates.published 是 **integer**（不是 boolean），
       所以这里必须用 `= 1`。曾误改成 `= true` 会抛 integer = boolean。 */
    const rows = (await q(
      `SELECT id,slug,title,description,thumbnail,tags,node_count,favorite_count,created_at
       FROM space_templates WHERE published = 1 ORDER BY created_at DESC LIMIT 100`
    )).rows;
    send(res, 200, {
      templates: rows.map((t) => ({
        id: t.id, slug: t.slug, title: t.title, description: t.description, thumbnail: t.thumbnail,
        tags: t.tags ? JSON.parse(t.tags) : [], nodeCount: t.node_count ?? null,
        favoriteCount: Number(t.favorite_count || 0), createdAt: t.created_at,
      })),
    });
  });

  r.get('/space-templates/:id', async (req, res) => {
    const t = (await q('SELECT * FROM space_templates WHERE id = $1 OR slug = $1', [req.params.id])).rows[0];
    if (!t) return err(res, 404, '未找到');
    send(res, 200, {
      template: {
        id: t.id, slug: t.slug, title: t.title, description: t.description, thumbnail: t.thumbnail,
        tags: t.tags ? JSON.parse(t.tags) : [], nodeCount: t.node_count ?? null,
        favoriteCount: Number(t.favorite_count || 0), createdAt: t.created_at,
        snapshot: t.snapshot ? JSON.parse(t.snapshot) : null,
      },
    });
  });

  r.post('/space-templates/:id/use', async (req, res) => {
    const t = (await q('SELECT * FROM space_templates WHERE id = $1 OR slug = $1', [req.params.id])).rows[0];
    if (!t) return err(res, 404, '未找到');
    const id = cuid();
    await q(
      `INSERT INTO spaces(id,user_id,title,thumbnail,tags,snapshot) VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, req.user.id, String(req.body?.title || t.title), t.thumbnail,
       t.tags ? String(t.tags) : '[]', t.snapshot ? String(t.snapshot) : null]
    );
    send(res, 201, { space: { id, title: req.body?.title || t.title, thumbnail: t.thumbnail, revision: 1 } });
  });

  // ================================================================ 上传（场景视频 / 反馈附件共用）
  async function storeUpload(req, res, { purpose, mimeFallback }) {
    let buf;
    try { buf = await rawBody(req); } catch (e) { return err(res, e.status || 400, e.message === 'file too large' ? `文件超过 ${UPLOAD_MAX_MB} MB` : '读取失败'); }
    if (!buf.length) return err(res, 400, '文件为空');
    const kind = sniff(buf);
    if (!kind) return err(res, 415, '上传文件真实内容不是支持的格式');
    const name = crypto.randomBytes(6).toString('hex');
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const filename = `${name}.${kind.ext}`;
    const url = `/uploads/${filename}`;
    const id = cuid();
    try {
      await insertUploadWithQuota(tx, {
        id, userId: req.user.id, url, name: String(req.query.name || filename),
        size: buf.length, mime: MIME[kind.ext] || mimeFallback || null, purpose,
      });
    } catch (e) {
      return err(res, e?.code === 'USER_UPLOAD_QUOTA' ? 429 : 500, e?.message || '上传失败');
    }
    try {
      fs.writeFileSync(path.join(UPLOAD_DIR, filename), buf);
    } catch (e) {
      await q('DELETE FROM uploads WHERE id=$1', [id]);
      return err(res, 500, '上传写盘失败');
    }
    return { id, url, size: buf.length, mime: MIME[kind.ext] || null, ext: kind.ext };
  }

  r.post('/upload/scene-video', async (req, res) => {
    const out = await storeUpload(req, res, { purpose: 'scene-video' });
    if (!out || res.headersSent) return;
    if (!['mp4', 'mov', 'webm'].includes(out.ext)) return err(res, 415, '场景视频仅支持 MP4 / MOV / WebM');
    send(res, 200, { url: out.url, size: out.size, mime: out.mime });
  });

  // 参考图上传（图生视频 / 多模态视频 / 图生图需要）—— 裸二进制 POST，字段名走 ?name=
  r.post('/upload/image', async (req, res) => {
    const out = await storeUpload(req, res, { purpose: 'reference' });
    if (!out || res.headersSent) return;
    if (!['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(out.ext))
      return err(res, 415, '参考图仅支持 PNG / JPG / WebP / GIF');
    send(res, 200, { id: out.id, url: out.url, size: out.size, mime: out.mime });
  });

  r.post('/feedback/upload', async (req, res) => {
    const out = await storeUpload(req, res, { purpose: 'feedback' });
    if (!out || res.headersSent) return;
    const fid = cuid();
    await q(
      `INSERT INTO feedback_attachments(id,user_id,url,name,size,mime) VALUES ($1,$2,$3,$4,$5,$6)`,
      [fid, req.user.id, out.url, String(req.query.name || 'attachment'), out.size, out.mime]
    );
    send(res, 201, { id: fid, url: out.url, size: out.size, mime: out.mime });
  });

  r.get('/feedback/attachments/:id', async (req, res) => {
    const a = (await q('SELECT * FROM feedback_attachments WHERE id = $1', [req.params.id])).rows[0];
    if (!a || a.user_id !== req.user.id) return err(res, 404, '未找到');
    const file = path.join(VAR, String(a.url).replace(/^\//, '').replace(/^uploads\//, 'uploads/'));
    if (!fs.existsSync(file)) return err(res, 404, '未找到');
    res.setHeader('Content-Type', a.mime || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    fs.createReadStream(file).pipe(res);
  });

  // ================================================================ 意见反馈（用户侧）
  r.get('/feedback', async (req, res) => {
    const rows = (await q(
      `SELECT * FROM feedbacks WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`, [req.user.id]
    )).rows;
    send(res, 200, {
      feedbacks: rows.map((f) => ({
        id: f.id, subject: f.subject, body: f.body, status: f.status, contact: f.contact,
        attachments: f.attachments ? JSON.parse(f.attachments) : [],
        createdAt: f.created_at, updatedAt: f.updated_at,
      })),
    });
  });

  r.post('/feedback', async (req, res) => {
    const body = String(req.body?.body || req.body?.content || '').trim();
    if (!body) return err(res, 400, '反馈内容不能为空');
    if (body.length > 5000) return err(res, 400, '反馈内容过长');
    const ids = Array.isArray(req.body?.attachments) ? req.body.attachments.slice(0, 9) : [];
    const atts = ids.length
      ? (await q(
        `SELECT id,url,name,size,mime FROM feedback_attachments WHERE user_id = $1 AND id IN (SELECT id FROM feedback_attachments WHERE user_id = $1)`,
        [req.user.id]
      )).rows.filter((a) => ids.includes(a.id))
      : [];
    const id = cuid();
    await q(
      `INSERT INTO feedbacks(id,user_id,subject,body,contact,attachments,status)
       VALUES ($1,$2,$3,$4,$5,$6,'open')`,
      [id, req.user.id, req.body?.subject ? String(req.body.subject).slice(0, 200) : null, body,
       req.body?.contact ? String(req.body.contact).slice(0, 200) : null,
       atts.length ? JSON.stringify(atts) : null]
    );
    send(res, 201, { feedback: { id, status: 'open', attachments: atts.length } });
  });

  r.get('/feedback/:id', async (req, res) => {
    const f = (await q('SELECT * FROM feedbacks WHERE id = $1', [req.params.id])).rows[0];
    if (!f || f.user_id !== req.user.id) return err(res, 404, '未找到');
    send(res, 200, {
      feedback: {
        id: f.id, subject: f.subject, body: f.body, status: f.status, contact: f.contact,
        attachments: f.attachments ? JSON.parse(f.attachments) : [],
        createdAt: f.created_at, updatedAt: f.updated_at,
      },
    });
  });

  r.delete('/feedback/:id', async (req, res) => {
    const f = (await q('SELECT * FROM feedbacks WHERE id = $1', [req.params.id])).rows[0];
    if (!f || f.user_id !== req.user.id) return err(res, 404, '未找到');
    if (f.status !== 'open') return err(res, 400, '已受理的反馈不能撤回');
    await q('DELETE FROM feedbacks WHERE id = $1', [f.id]);
    send(res, 200, { ok: true });
  });

  // ================================================================ 支持：列出/删除自己的上传（便于前端素材管理）
  r.get('/uploads', async (req, res) => {
    const rows = (await q(
      `SELECT id,url,name,size,mime,purpose,is_favorite,created_at FROM uploads WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 200`, [req.user.id]
    )).rows;
    send(res, 200, {
      uploads: rows.map((u) => ({
        id: u.id, url: u.url, name: u.name, size: u.size, mime: u.mime, purpose: u.purpose, isFavorite: !!Number(u.is_favorite), createdAt: u.created_at,
      })),
    });
  });

  r.delete('/uploads/:id', async (req, res) => {
    const u = (await q('SELECT * FROM uploads WHERE id = $1', [req.params.id])).rows[0];
    if (!u || u.user_id !== req.user.id) return err(res, 404, '未找到');
    await q('DELETE FROM uploads WHERE id = $1', [u.id]);
    try { fs.unlinkSync(path.join(VAR, String(u.url).replace(/^\//, ''))); } catch { /* 文件可能已不存在 */ }
    send(res, 200, { ok: true });
  });

  // ================================================================ 用户自助 API Key（前端「API 访问」页）
  const maskKey = (prefix) => `wp_live_${String(prefix || '').replace(/^wp_live_/, '').slice(0, 4)}…`;

  r.get('/keys', async (req, res) => {
    // 已撤销的 Key 不再出现在列表里：撤销即"消失"，否则用户会看到一条无法再用的
    // 「已撤销」记录并反复点撤销（DELETE 是幂等的，但界面上等于没反应）。
    const rows = (await q(
      `SELECT * FROM api_keys WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 100`,
      [req.user.id]
    )).rows;
    const today = new Date().toISOString().slice(0, 10);
    const keys = [];
    for (const k of rows) {
      const usage = (await q(
        `SELECT count(*) AS today_uses, max(created_at) AS last_used FROM generations WHERE api_key_id = $1`,
        [k.id]
      )).rows[0];
      const todayUses = Number((await q(
        `SELECT count(*) AS n FROM generations WHERE api_key_id = $1 AND substr(CAST(created_at AS TEXT),1,10) = $2`,
        [k.id, today]
      )).rows[0].n || 0);
      keys.push({
        id: k.id, name: k.name, masked: maskKey(k.prefix),
        scopes: JSON.parse(k.scopes || '[]'),
        status: k.revoked_at ? 'revoked' : 'active',
        dailyCap: k.daily_cap, minuteCap: k.minute_cap,
        createdAt: k.created_at, lastUsed: usage.last_used ?? '',
        todayUses: todayUses || Number(usage.today_uses || 0),
      });
    }
    send(res, 200, { keys });
  });

  r.post('/keys', async (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) return err(res, 400, '请填写密钥名称');
    if (name.length > 60) return err(res, 400, '名称过长');
    const count = Number((await q(
      `SELECT count(*) AS n FROM api_keys WHERE user_id = $1 AND revoked_at IS NULL`, [req.user.id]
    )).rows[0].n || 0);
    if (count >= 10) return err(res, 400, '最多同时拥有 10 个有效密钥');
    const secret = crypto.randomBytes(32).toString('base64url').slice(0, 43);
    const key = `wp_live_${secret}`;
    const id = cuid();
    const scopes = ['models', 'generations', 'uploads', 'account', 'usage'];
    await q(
      `INSERT INTO api_keys(id,user_id,name,key_hash,prefix,scopes,site_id) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, req.user.id, name, crypto.createHash('sha256').update(key).digest('hex'), key.slice(0, 12), JSON.stringify(scopes),
       req.site?.id ?? req.user.site_id ?? null]
    );
    send(res, 200, {
      key: { id, name, masked: maskKey(key.slice(0, 12)), scopes, status: 'active',
             createdAt: new Date().toISOString(), lastUsed: '', todayUses: 0, secret: key },
    });
  });

  r.patch('/keys/:id', async (req, res) => {
    const k = (await q('SELECT * FROM api_keys WHERE id = $1', [req.params.id])).rows[0];
    if (!k || k.user_id !== req.user.id) return err(res, 404, '未找到');
    const parseCap = (value, max) => {
      if (value === null || value === '') return null;
      const n = Number(value);
      return Number.isInteger(n) && n >= 1 && n <= max ? n : undefined;
    };
    const minuteCap = parseCap(req.body?.minuteCap, 100);
    const dailyCap = parseCap(req.body?.dailyCap, 2147483647);
    if (minuteCap === undefined || dailyCap === undefined) return err(res, 400, '使用限制不合法');
    await q('UPDATE api_keys SET minute_cap = $2, daily_cap = $3 WHERE id = $1', [k.id, minuteCap, dailyCap]);
    send(res, 200, { key: { id: k.id, minuteCap, dailyCap } });
  });

  r.delete('/keys/:id', async (req, res) => {
    const k = (await q('SELECT * FROM api_keys WHERE id = $1', [req.params.id])).rows[0];
    if (!k || k.user_id !== req.user.id) return err(res, 404, '未找到');
    await q('UPDATE api_keys SET revoked_at = $2 WHERE id = $1', [k.id, new Date().toISOString()]);
    send(res, 200, { ok: true });
  });

  // ================================================================ 客服未读 / 已读
  r.get('/support/unread', async (req, res) => {
    const row = (await q(
      `SELECT COALESCE(SUM(user_unread_count), 0) AS n FROM conversations WHERE user_id = $1`, [req.user.id]
    )).rows[0];
    send(res, 200, { unreadCount: Number(row?.n || 0) });
  });

  r.post('/support/read', async (req, res) => {
    await q('UPDATE conversations SET user_unread_count = 0 WHERE user_id = $1', [req.user.id]);
    send(res, 200, { unreadCount: 0 });
  });


  return r;
}
