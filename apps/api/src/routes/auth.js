import { Router } from 'express';
import crypto from 'node:crypto';
import { passwordPolicyError } from '../lib/password.js';
import { verifyTotp } from '../lib/totp.js';
import { upstreamFetchFor } from '../lib/upstream-fetch.js';
import { sendMail as sendMailSmtp } from '../lib/mailer.js';
import {
  recordLogin, recentFailures, seenDevice, hasAnyLogin, isDisposableEmail,
} from '../lib/login-events.js';

/**
 * 认证域：会话 / 登录 / 注册 / 登出 / 验证码 / 魔法链接（7 条）+ 本地开发辅助（2 条）。
 *
 * 需要两个前缀（`/api/auth` 与 `/api/dev`），所以返回两个 Router，由 server.js 各自挂载。
 * `verifyCaptcha` / `sendMail` 只在本域使用，一并留在这里，不外泄到 ctx。
 */
export function createAuthRouter(ctx) {
  const {
    jwt, JWT_SECRET, q, send, err, resolveSite, sessionUser, FAIL,
    rateLimit, LOGIN_WINDOW_MS, REGISTER_WINDOW_MS, REDEEM_WINDOW_MS, bcrypt, log,
    setSessionCookie, issueToken, COOKIE, clientIp, cuid, requireAuth,
    DEV_ENDPOINTS_ENABLED, isLoopbackRequest,
  } = ctx;

  const auth = Router();
  const dev = Router();

  /**
   * Turnstile 校验：接真实 Cloudflare siteverify。
   *
   * `SKIP_CAPTCHA=1` 是**本地开发专用**短路，必须与 DEV_LOGIN 同构的三重门：
   * 变量为 1 **且** 非 production **且** 请求来自回环地址，三者同时成立才跳过。
   * 早期实现只判变量值，于是一份本地配置被容器/CI 继承到线上就是全站验证码失效
   * ——批量注册、撞库的第一道闸直接没有，而服务端没有任何迹象。
   */
  async function verifyCaptcha(req, token) {
    if (process.env.SKIP_CAPTCHA === '1' && process.env.NODE_ENV !== 'production'
        && isLoopbackRequest(req)) {
      return true;
    }
    if (!token) return false;
    const secret = process.env.TURNSTILE_SECRET || '';
    const body = new URLSearchParams({ secret, response: String(token) });
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body,
    });
    const j = await r.json().catch(() => ({}));
    return !!j.success;
  }

  // 发信通道：本项目**没有**接入真实邮件服务（P1 才做）。
  // 所以这两个端点的语义必须诚实 —— 默认返回 501 而不是假 ok:true，
  // 否则调用方（前端 / 自动化脚本）会以为信已发出，等一个永远不会到的验证码。
  //
  // 需要在本地联调时：设 MAIL_DEV_LOG=1，服务端把验证码打到日志并按 ok:true 应答；
  // 或者设 MAIL_PROVIDER_URL 指向一个真实发信服务（POST { to, subject, text }）。
  const MAIL_PROVIDER_URL = process.env.MAIL_PROVIDER_URL || '';
  const MAIL_DEV_LOG = process.env.MAIL_DEV_LOG === '1';

  /* ============================================================
   * 邮箱验证码
   * ------------------------------------------------------------
   * 早期实现：`send-code` 生成 6 位码塞进邮件正文后**直接丢弃**，
   * 库里没有任何地方存它，也没有任何端点能校验 —— 用户收到一串数字却没处填，
   * 而 `register` 完全不看邮箱归属，随便填个地址就能建号。
   *
   * 现在：码的**哈希**落库（不存明文，库被读走也不能直接冒用），
   * `register` 消费一次即置 `used_at`，配 `attempts` 上限挡暴力猜码。
   * 哈希里带 lower(email)，所以同一个码不能换邮箱用。
   * ============================================================ */
  function emailCodeHash(email, code) {
    return crypto.createHash('sha256')
      .update(`${String(code)}:${String(email).toLowerCase()}`)
      .digest('hex');
  }

  /** 校验并消费一次验证码。返回 { ok, reason }，reason 用于给前端精确提示 */
  async function consumeEmailCode(email, purpose, code) {
    const key = String(email || '').toLowerCase();
    const raw = String(code || '').trim();
    if (!key || !raw) return { ok: false, reason: 'missing' };

    const row = (await q(
      `SELECT * FROM email_codes
       WHERE lower(email) = $1 AND purpose = $2 AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [key, purpose],
    )).rows[0];
    if (!row) return { ok: false, reason: 'no-code' };
    if (new Date(row.expires_at).getTime() <= Date.now()) return { ok: false, reason: 'expired' };
    if (Number(row.attempts) >= 5) return { ok: false, reason: 'too-many' };

    if (emailCodeHash(key, raw) !== row.code_hash) {
      // 只累加 attempt，不删记录 —— 否则攻击者猜错一次就能把码清掉，逼用户重发
      await q(`UPDATE email_codes SET attempts = attempts + 1 WHERE id = $1`, [row.id]);
      return { ok: false, reason: 'mismatch' };
    }

    await q(`UPDATE email_codes SET used_at = now() WHERE id = $1`, [row.id]);
    return { ok: true };
  }

  /** 把 reason 翻成用户能看懂的话 */
  function emailCodeMessage(reason) {
    switch (reason) {
      case 'expired': return '验证码已过期，请重新获取';
      case 'too-many': return '验证码错误次数过多，请重新获取';
      case 'mismatch': return '验证码不正确';
      case 'no-code': return '请先获取邮箱验证码';
      default: return '请填写邮箱验证码';
    }
  }

  /** 真实发信：优先 SMTP，其次 MAIL_PROVIDER_URL，最后 MAIL_DEV_LOG；都不可用返回 false */
  async function sendMail(to, subject, text) {
    const smtp = await sendMailSmtp({ to, subject, text });
    if (smtp.ok) return true;
    if (smtp.reason && smtp.reason !== 'not-configured') {
      log.warn('mail.smtp.fallback', { to, reason: smtp.reason, message: smtp.message });
    }
    if (MAIL_PROVIDER_URL) {
      try {
        const r = await fetch(MAIL_PROVIDER_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ to, subject, text }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!r.ok) {
          log.warn('mail.provider.failed', { status: r.status, to });
          return false;
        }
        log.info('mail.sent', { to, subject });
        return true;
      } catch (e) {
        log.warn('mail.provider.error', { to, message: e?.message });
        return false;
      }
    }
    if (MAIL_DEV_LOG) {
      // 本地联调：验证码只进日志，不进网络
      log.info('mail.dev', { to, subject, text });
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- 会话
  auth.get('/session', async (req, res) => {
    const ip = clientIp(req);
    const token = req.cookies?.[COOKIE];
    if (!token) return send(res, 200, { user: null, clientIp: ip });
    try {
      const claims = jwt.verify(token, JWT_SECRET, { issuer: 'wangpai-ai', audience: 'wangpai-ai' });
      const { rows } = await q('SELECT * FROM users WHERE id = $1', [claims.userId]);
      const u = rows[0];
      if (!u || (claims.tokenVersion ?? 0) !== u.token_version)
        return send(res, 200, { user: null, clientIp: ip });
      const site = await resolveSite(req);
      if (site && !u.site_id) {                                                    // 仅未归属的用户做惰性归属
        await q('UPDATE users SET site_id = $2 WHERE id = $1', [u.id, site.id]);
        u.site_id = site.id;
      }
      send(res, 200, { user: sessionUser(u, site), clientIp: ip });
    } catch {
      send(res, 200, { user: null, clientIp: ip });
    }
  });

  // ---------------------------------------------------------------- Google 登录（OAuth 2.0 授权码）
  // 配置存在 site_settings.google_oauth（管理员在设置页填），这里只做：
  //   读取配置 → 跳 Google → 校验 state → 换 token → 读 id_token → 绑定/建号 → 下发本站会话。
  const GOOGLE_STATE_COOKIE = 'wangpai_oauth_state';

  const publicBase = (req) => {
    const configured = String(process.env.PUBLIC_BASE_URL || '').trim()
      || String(process.env.PUBLIC_ORIGINS || '').split(',')[0].trim();
    return (configured || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  };

  const readGoogleConfig = async () => {
    const row = (await q("SELECT value FROM site_settings WHERE key = 'google_oauth'")).rows[0];
    try {
      const cfg = row ? JSON.parse(row.value) : null;
      return cfg && cfg.clientId && cfg.clientSecret ? cfg : null;
    } catch {
      return null;
    }
  };

  const googleRedirectUri = (req) => `${publicBase(req)}/api/auth/google/callback`;

  auth.get('/google/status', async (req, res) => {
    const cfg = await readGoogleConfig();
    send(res, 200, { configured: Boolean(cfg), redirectUri: googleRedirectUri(req) });
  });

  auth.get('/google/start', async (req, res) => {
    const cfg = await readGoogleConfig();
    const back = publicBase(req);
    if (!cfg) return res.redirect(`${back}/login?google_error=${encodeURIComponent('Google 登录尚未配置')}`);
    const next = typeof req.query.next === 'string' && req.query.next.startsWith('/') ? req.query.next : '/workspace';
    const state = crypto.randomBytes(24).toString('hex');
    res.cookie(GOOGLE_STATE_COOKIE, JSON.stringify({ state, next }), {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.protocol === 'https',
      path: '/api/auth/google',
      maxAge: 10 * 60 * 1000,
    });
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', cfg.clientId);
    url.searchParams.set('redirect_uri', googleRedirectUri(req));
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    res.redirect(url.toString());
  });

  auth.get('/google/callback', async (req, res) => {
    const back = publicBase(req);
    const fail = (msg) => res.redirect(`${back}/login?google_error=${encodeURIComponent(msg)}`);
    try {
      const cfg = await readGoogleConfig();
      if (!cfg) return fail('Google 登录尚未配置');

      let saved = null;
      try {
        saved = JSON.parse(req.cookies?.[GOOGLE_STATE_COOKIE] || 'null');
      } catch {
        saved = null;
      }
      res.clearCookie(GOOGLE_STATE_COOKIE, { path: '/api/auth/google' });
      const state = String(req.query.state || '');
      if (!saved?.state || state.length !== saved.state.length
          || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(saved.state))) {
        return fail('登录状态已失效，请重试');
      }
      res.clearCookie(GOOGLE_STATE_COOKIE, { path: '/api/auth/google' });

      const code = String(req.query.code || '');
      if (!code) return fail('Google 未返回授权码');

      const body = new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: googleRedirectUri(req),
        grant_type: 'authorization_code',
      });
      const tr = await upstreamFetchFor('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(20_000),
      }, 'oauth2.googleapis.com');
      const tok = await tr.json().catch(() => ({}));
      if (!tr.ok || !tok.id_token) {
        log.warn('auth.google.token_failed', { status: tr.status, error: tok?.error });
        return fail('Google 凭证校验失败，请重试');
      }

      let claims = null;
      try {
        claims = JSON.parse(Buffer.from(String(tok.id_token).split('.')[1], 'base64url').toString('utf8'));
      } catch {
        claims = null;
      }
      const iss = String(claims?.iss || '');
      if (!claims?.sub || !claims?.email || (iss !== 'accounts.google.com' && iss !== 'https://accounts.google.com')
          || (claims.aud && claims.aud !== cfg.clientId)) {
        return fail('Google 返回的账号信息不完整');
      }
      if (claims.email_verified === false) return fail('该 Google 邮箱尚未验证');

      const sub = String(claims.sub);
      const email = String(claims.email);
      let user = (await q('SELECT * FROM users WHERE google_sub = $1', [sub])).rows[0];
      if (!user) {
        user = (await q('SELECT * FROM users WHERE lower(email) = lower($1)', [email])).rows[0];
        if (user && !user.google_sub) {
          await q('UPDATE users SET google_sub = $2 WHERE id = $1', [user.id, sub]);
          user.google_sub = sub;
        }
      }
      if (!user) {
        // 没设密码：以后只能走 Google 登录（或管理员重置）。credits 默认 0，与注册走同一口径。
        const id = cuid();
        await q(
          `INSERT INTO users (id, email, name, password_hash, avatar, google_sub)
           VALUES ($1, $2, $3, NULL, $4, $5)`,
          [id, email, String(claims.name || email.split('@')[0]), String(claims.picture || '/avatars/defaults/1.png'), sub],
        );
        user = (await q('SELECT * FROM users WHERE id = $1', [id])).rows[0];
        log.info('auth.google.register', { userId: id, email });
      }

      await q('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
      const site = await resolveSite(req);
      if (site && !user.site_id) {
        await q('UPDATE users SET site_id = $2 WHERE id = $1', [user.id, site.id]);
        user.site_id = site.id;
      }
      setSessionCookie(res, user, site);
      log.info('auth.google.ok', { userId: user.id });
      res.redirect(`${back}${saved.next || '/workspace'}`);
    } catch (e) {
      log.warn('auth.google.error', { message: e?.message });
      fail('Google 登录失败，请稍后再试');
    }
  });

  // ---------------------------------------------------------------- 登录
  auth.post('/login', async (req, res) => {
    // 登录默认不要求 Turnstile（人机组件在国内加载常需 10s+，且密码登录已有
    // 邮箱/IP 双维度限速）；需要更强防护时设 LOGIN_CAPTCHA=1 重新开启。
    if (process.env.LOGIN_CAPTCHA === '1' && !(await verifyCaptcha(req, req.body?.captchaToken))) {
      return err(res, 400, FAIL.captcha);
    }
    const { email, password } = req.body || {};

    // 登录限速：按「邮箱 + 客户端 IP」双维度计数，防密码爆破。
    // 只限 send-code 不限 login 是原实现的漏洞 —— 爆破者可以直接怼登录接口。
    const emailKey = String(email || '').toLowerCase();
    const ipKey = req.ip || 'unknown';
    if (!(await rateLimit('login:email', emailKey, 10, LOGIN_WINDOW_MS)))
      return err(res, 429, FAIL.rateLimited);
    if (!(await rateLimit('login:ip', ipKey, 30, LOGIN_WINDOW_MS)))
      return err(res, 429, FAIL.rateLimited);

    const { rows } = await q('SELECT * FROM users WHERE lower(email) = lower($1)', [String(email || '')]);
    const u = rows[0];
    const ua = String(req.get('user-agent') || '');

    // 账号级锁定：同一邮箱 15 分钟内连续失败 5 次，直接拒绝，避免慢速爆破绕过限流桶
    const failed = await recentFailures(emailKey, 15);
    if (failed >= 5) {
      log.warn('auth.login.locked', { email: emailKey, ip: ipKey, failed });
      return send(res, 429, { error: '密码连续错误次数过多，请 15 分钟后再试', locked: true, retryAfter: 900 });
    }

    if (!u || !u.password_hash || !(await bcrypt.compare(String(password || ''), u.password_hash))) {
      await recordLogin({ userId: u?.id ?? null, email: emailKey, ip: ipKey, ua, ok: false, reason: 'bad_password' });
      log.warn('auth.login.failed', { email: emailKey, ip: ipKey });
      const left = Math.max(0, 4 - failed);
      return err(res, 401, left > 0 ? `邮箱或密码不正确，还可尝试 ${left} 次` : '邮箱或密码不正确');
    }
    // 两步验证：密码对了但缺验证码时，明确告诉前端"还要一步"，而不是当成密码错误。
    if (u.totp_enabled_at) {
      const code = String(req.body?.totp || '');
      if (!code) return send(res, 401, { error: '请输入两步验证码', twoFactorRequired: true });
      if (!verifyTotp(u.totp_secret, code)) {
        log.warn('auth.login.totp_failed', { email: emailKey, ip: ipKey });
        return send(res, 401, { error: '两步验证码不正确', twoFactorRequired: true });
      }
    }
    await q('UPDATE users SET last_login_at = now() WHERE id = $1', [u.id]);
    const site = await resolveSite(req);
    if (site && !u.site_id) {                                                       // 仅未归属时归属
      await q('UPDATE users SET site_id = $2 WHERE id = $1', [u.id, site.id]);
      u.site_id = site.id;
    }
    setSessionCookie(res, u, site);
    // 登录记录 + 新设备提醒（同一 IP+UA 视为同一设备）
    try {
      const known = await seenDevice(u.id, ipKey, ua);
      const previous = await hasAnyLogin(u.id);
      await recordLogin({ userId: u.id, email: emailKey, ip: ipKey, ua, ok: true });
      if (!known && previous) {
        const at = new Date().toLocaleString('zh-CN', { hour12: false });
        void sendMailSmtp({
          to: u.email,
          subject: 'SanHe AI 新设备登录提醒',
          text: `你的账号刚刚在新设备登录。\n时间：${at}\nIP：${ipKey}\n设备：${ua.slice(0, 120)}\n如果这不是你本人操作，请立刻修改密码并退出所有设备。`,
        }).catch(() => {});
      }
    } catch { /* 记录失败不影响登录 */ }
    log.info('auth.login.ok', { userId: u.id, ip: ipKey });
    send(res, 200, { user: sessionUser(u, site), token: issueToken(u, site) });
  });

  // ---------------------------------------------------------------- 注册
  auth.post('/register', async (req, res) => {
    const { username, name, email, password, captchaToken, emailCode } = req.body || {};
    const display = username || name;
    if (!display || !email || !password) return err(res, 400, FAIL.required);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) return err(res, 400, FAIL.badEmail);
    if (isDisposableEmail(email)) return err(res, 400, '请使用常用邮箱注册，临时邮箱已被禁用');

    const emailKey = String(email).toLowerCase();
    const ipKey = String(req.ip || req.socket?.remoteAddress || 'unknown');

    // 口令策略与改密路径共用 lib/password.js，避免两处规则再次分叉
    const pwError = passwordPolicyError(password);
    if (pwError) return err(res, 400, pwError);

    /* 邮箱验证码是注册的主闸：它同时证明「这个邮箱真实可达」和「操作者能收信」。
       这比 Turnstile 更强 —— Turnstile 只能证明「不是脚本」，证明不了邮箱归属。
       所以这里不再要求 captchaToken（否则用户要为同一件事过两次人机验证），
       Turnstile 保留在 send-code 上，用来保护「发信」这个真正有成本的动作。 */
    const codeCheck = await consumeEmailCode(emailKey, 'register', emailCode);
    if (!codeCheck.ok) return err(res, 400, emailCodeMessage(codeCheck.reason));

    const dup = await q('SELECT 1 FROM users WHERE lower(email) = lower($1)', [email]);
    if (dup.rowCount) return err(res, 400, '该邮箱已被注册');

    /* 注册限速放在**验证码校验之后**。
       原来的顺序是「先进桶再验码」，而 rateLimit 是「调一次就 +1」——
       用户把验证码打错三次、甚至密码不合规一次，都会白烧掉一小时配额，
       然后被关在门外一小时（实测就这样把一个真实用户挡了）。
       挪到此处后：只有「码对了、邮箱没被占用」这种真正要建号的请求才计数，
       猜码暴力则由 email_codes.attempts 单独限（每码 5 次），两者互不干扰。 */
    if (!(await rateLimit('register:email', emailKey, 3, REGISTER_WINDOW_MS)))
      return err(res, 429, FAIL.rateLimited, { retryAfter: 60 });
    if (!(await rateLimit('register:ip', ipKey, 10, REGISTER_WINDOW_MS)))
      return err(res, 429, FAIL.rateLimited, { retryAfter: 60 });

    const id = cuid();
    const hash = await bcrypt.hash(String(password), 10);
    const initial = Number(process.env.INITIAL_CREDITS || 0);
    const site = await resolveSite(req);
    const { rows } = await q(
      `INSERT INTO users(id, email, name, password_hash, credits, avatar, site_id)
       VALUES ($1,$2,$3,$4,$5,'/avatars/defaults/2.png',$6) RETURNING *`,
      [id, String(email).toLowerCase(), display, hash, initial, site?.id ?? null]
    );
    await q(
      `INSERT INTO projects(id,user_id,name,kind,site_id) VALUES ($1,$2,'Personal','personal',$3)`,
      [cuid(), id, site?.id ?? null]
    );
    setSessionCookie(res, rows[0], site);
    send(res, 200, { user: sessionUser(rows[0], site) });
  });

  // ---------------------------------------------------------------- 登出
  auth.post('/logout', requireAuth, async (req, res) => {
    // 默认吊销会话（递增 tokenVersion，使已签发的 JWT 立刻失效）。
    // 原先是 STRICT_LOGOUT=1 才吊销，而 services.json 从不设它 —— 等于登出只清了浏览器 cookie，
    // 拿到过旧 cookie/JWT 的人仍然能用满 7 天。登出不吊销是线上实测到的缺陷，这里按正确行为实现；
    // 需要复现线上缺陷时设 STRICT_LOGOUT=0。
    const uid = req.user?.id;
    if (uid && process.env.STRICT_LOGOUT !== '0')
      await q('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [uid]);
    res.clearCookie(COOKIE, { path: '/' });
    send(res, 200, { ok: true });
  });

  // ---------------------------------------------------------------- 验证码 / 魔法链接
  auth.post('/send-code', async (req, res) => {
    const { email, captchaToken, purpose: rawPurpose } = req.body || {};
    const purpose = rawPurpose === 'reset' ? 'reset' : 'register';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) return err(res, 400, FAIL.badEmail);
    if (purpose === 'register' && isDisposableEmail(email)) return err(res, 400, '请使用常用邮箱，临时邮箱已被禁用');
    if (!(await verifyCaptcha(req, captchaToken))) return err(res, 400, FAIL.captcha);
    if (!(await rateLimit(`send-code:${purpose}`, email, 3, REDEEM_WINDOW_MS))) return err(res, 429, FAIL.rateLimited);
    const ipKey = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (!(await rateLimit('send-code:ip', ipKey, 10, REDEEM_WINDOW_MS))) return err(res, 429, FAIL.rateLimited);

    const emailKey = String(email).toLowerCase();
    // 找回密码时校验账号存在性：未注册邮箱不落库、不发信，仍返回 200 防止邮箱枚举
    if (purpose === 'reset') {
      const target = (await q('SELECT id FROM users WHERE lower(email) = $1', [emailKey])).rows[0];
      if (!target) return send(res, 200, { ok: true, expiresIn: 600 });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const hash = emailCodeHash(emailKey, code);
    const codeId = cuid();

    /* 先落库再发信。
       顺序不能反：如果先发信、后落库，中间崩一次，用户就拿到一串库里没有的码，
       填进去永远是「验证码不正确」，而他完全没有办法自查。 */
    await q(
      `INSERT INTO email_codes (id, email, code_hash, purpose, attempts, expires_at)
       VALUES ($1, $2, $3, $4, 0, $5)`,
      [codeId, emailKey, hash, purpose, new Date(Date.now() + 10 * 60_000).toISOString()],
    );

    const subject = purpose === 'reset' ? 'SanHe AI 重置密码验证码' : 'SanHe AI 邮箱验证码';
    const bodyText = purpose === 'reset'
      ? `你正在重置 SanHe AI 登录密码，验证码是 ${code}，10 分钟内有效。如非本人操作请忽略。`
      : `你的验证码是 ${code}，10 分钟内有效。`;
    const delivered = await sendMail(emailKey, subject, bodyText);
    if (!delivered) {
      /* 发不出去就把刚写的记录清掉 —— 留一条用户永远拿不到的码，
         只会让他在 10 分钟内反复收到「验证码不正确」。 */
      await q(`DELETE FROM email_codes WHERE id = $1`, [codeId]).catch(() => {});
      // 未配置发信通道：明确告知未发出，而不是假装成功
      return err(res, 501,
        '邮件服务未配置。本地联调请设 MAIL_DEV_LOG=1（验证码打到服务端日志），或设 MAIL_PROVIDER_URL 指向真实发信服务。');
    }
    send(res, 200, { ok: true, expiresIn: 600 });
  });

  // ---------------------------------------------------------------- 忘记密码 · 邮箱验证码重置
  auth.post('/reset-password', async (req, res) => {
    const { email, emailCode, newPassword } = req.body || {};
    const emailKey = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailKey)) return err(res, 400, FAIL.badEmail);
    if (!(await rateLimit('reset-password', emailKey, 5, LOGIN_WINDOW_MS))) return err(res, 429, FAIL.rateLimited);

    const pwError = passwordPolicyError(newPassword);
    if (pwError) return err(res, 400, pwError);

    const check = await consumeEmailCode(emailKey, 'reset', emailCode);
    if (!check.ok) return err(res, 400, emailCodeMessage(check.reason));

    const user = (await q('SELECT id, is_managed_member FROM users WHERE lower(email) = $1', [emailKey])).rows[0];
    if (!user) return err(res, 400, '该邮箱尚未注册');
    if (user.is_managed_member) return err(res, 403, '受管账号请联系团队管理员重置密码');

    const hash = await bcrypt.hash(String(newPassword), 10);
    await q(
      'UPDATE users SET password_hash = $2, token_version = token_version + 1, updated_at = $3 WHERE id = $1',
      [user.id, hash, new Date().toISOString()],
    );
    log.info('auth.reset_password.ok', { userId: user.id, email: emailKey });
    send(res, 200, { ok: true });
  });

  auth.post('/magic-link/send', async (req, res) => {
    const { email, captchaToken } = req.body || {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) return err(res, 400, FAIL.badEmail);
    if (!(await verifyCaptcha(req, captchaToken))) return err(res, 400, FAIL.captcha);
    if (!(await rateLimit('magic-send', email, 3, REDEEM_WINDOW_MS))) return err(res, 429, FAIL.rateLimited);

    const token = crypto.randomBytes(24).toString('base64url');
    const link = `${process.env.PUBLIC_BASE_URL || 'http://127.0.0.1:3201'}/login?magic=${token}`;

    // 防邮箱枚举：未注册邮箱也走 200，但不落库、不发信。
    // （线上实测就是这个行为 —— 对未注册邮箱同样返回 {"ok":true} 且永不投递）
    const target = (await q('SELECT id FROM users WHERE lower(email) = lower($1)', [String(email)])).rows[0];
    if (!target) return send(res, 200, { ok: true });

    // 落库是必须的：consume 端靠 magic_links 校验 token。
    // 之前这里只生成不落库，等于发出去的链接 100% 登录失败（"链接无效"），
    // 是一条从注册到使用的完整断路。
    await q(
      `INSERT INTO magic_links(token, user_id, expires_at) VALUES ($1, $2, $3)`,
      [token, target.id, new Date(Date.now() + 15 * 60_000).toISOString()],
    );

    const delivered = await sendMail(email, 'SanHe AI 登录链接', `点击登录（15 分钟内有效）：${link}`);
    if (!delivered) {
      // 没发出去就把刚写的记录清掉，否则用户 15 分钟内拿不到链接却占着一条有效 token
      await q('DELETE FROM magic_links WHERE token = $1', [token]).catch(() => {});
      return err(res, 501,
        '邮件服务未配置。本地联调请设 MAIL_DEV_LOG=1（链接打到服务端日志），或设 MAIL_PROVIDER_URL 指向真实发信服务。');
    }
    send(res, 200, { ok: true });
  });

  auth.post('/magic-link/consume', async (req, res) => {
    const { token } = req.body || {};
    if (!token) return err(res, 400, '链接无效');
    // 原子消费：一条 UPDATE 同时完成「校验未使用 / 未过期」与「标记已使用」。
    // 早先是先 SELECT 校验、再 UPDATE 标记，两条语句之间存在窗口 —— 同一个一次性
    // 登录链接被并发请求 double-spend，能换出两个独立会话。rowCount 为 0 既覆盖
    // 「token 不存在」也覆盖「已被别人消费」，两种都只能是"链接无效"。
    const consumed = await q(
      `UPDATE magic_links SET used_at = now() WHERE token = $1 AND used_at IS NULL AND expires_at > now()`,
      [String(token)]
    );
    if (!consumed.rowCount) return err(res, 400, '链接无效');
    const u = (await q(
      'SELECT u.* FROM users u JOIN magic_links m ON m.user_id = u.id WHERE m.token = $1',
      [String(token)]
    )).rows[0];
    if (!u) return err(res, 400, '链接无效');
    setSessionCookie(res, u);
    send(res, 200, { user: sessionUser(u) });
  });

  // ---------------------------------------------------------------- 本地开发辅助
  // 用途：本地验收 / 自动化测试时一键获得真实会话，免去走登录表单。
  //
  // 这三道门必须同时满足才注册路由，缺一不可：
  //   1. DEV_LOGIN=1               —— 显式开启（services.json 默认不开）
  //   2. NODE_ENV !== 'production' —— 生产环境无论如何都不开
  //   3. 请求来自本机回环          —— 即使误开，外部也打不进来
  // 历史上这里是「只看 DEV_LOGIN」的裸路由，配合 0.0.0.0 监听等于
  // 谁都能 curl 一下拿到任意账号（含 admin）的 JWT，属越权接管级别的洞。
  if (DEV_ENDPOINTS_ENABLED) {
    const devOnly = (handler) => async (req, res, next) => {
      if (!isLoopbackRequest(req)) {
        log.warn('dev.endpoint.rejected', { path: req.path, ip: req.ip });
        return err(res, 403, '开发接口仅限本机访问');
      }
      try {
        return await handler(req, res, next);
      } catch (e) {
        next(e);
      }
    };

    dev.get('/login', devOnly(async (req, res) => {
      const email = String(req.query.email || 'demo@local.test').toLowerCase();
      const u = (await q('SELECT * FROM users WHERE lower(email) = $1', [email])).rows[0];
      if (!u) return err(res, 404, '未找到该账号');
      // 本地 http 也能用的 cookie（正常登录发的是按协议推导的 secure）
      const site = await resolveSite(req);
      log.warn('dev.login.used', { email, ip: req.ip });
      res.cookie(COOKIE, issueToken(u, site), {
        httpOnly: true, sameSite: 'lax', secure: false, path: '/', maxAge: 3 * 24 * 3600 * 1000,
      });
      const to = String(req.query.to || '/history');
      res.redirect(to);
    }));

    dev.get('/users', devOnly(async (req, res) => {
      const rows = (await q(
        'SELECT email, name, credits, is_admin, org_role, is_managed_member FROM users ORDER BY created_at'
      )).rows;
      send(res, 200, { users: rows });
    }));
  }

  return { auth, dev };
}
