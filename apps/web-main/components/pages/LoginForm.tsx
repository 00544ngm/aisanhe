'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/** Cloudflare Turnstile 公开站点密钥（构建时内联；本地未配置则不渲染组件） */
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';

let turnstilePromise: Promise<void> | null = null;

/** 按需加载 Turnstile（注册页/悬停注册按钮时预取，登录完全不需要） */
function ensureTurnstile(): Promise<void> {
  if (typeof window === 'undefined' || !TURNSTILE_SITE_KEY) return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (turnstilePromise) return turnstilePromise;
  turnstilePromise = new Promise<void>((resolve) => {
    const id = 'cf-turnstile-script';
    let script = document.getElementById(id) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = id;
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => resolve(), { once: true });
  });
  return turnstilePromise;
}

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id: string) => void;
    };
  }
}

/**
 * 登录 / 注册表单（等价构建）。
 *
 * 现状：全站的「登录」入口都是 `<a href="/login">`，而 `/login` 渲染的是营销落地页
 * （hero + 生成演示），**没有邮箱/密码输入** —— 也就是复刻出来的站内根本没法登录。
 *
 * 这里补一个浮动卡片，直接调复刻后端的 `/api/auth/login` 与 `/api/auth/register`
 * （后端会按线上形状返回 `{user}` 并下发 `wangpai_token` cookie）：
 *   - 入口链接带的 `?tab=register` 会自动切到注册
 *   - 登录成功后跳 `/workspace`
 *   - 所有错误（人机验证失败 / 邮箱密码不正确 / 邮箱已注册…）原样回显在后端给的中文文案里
 */
const CARD: React.CSSProperties = {
  position: 'fixed',
  right: 20,
  bottom: 96,
  zIndex: 70,
  width: 320,
  padding: '16px 16px 14px',
  borderRadius: 12,
  background: 'var(--bg-card, #161616)',
  border: '1px solid var(--border, #2a3340)',
  boxShadow: '0 12px 40px rgba(0,0,0,.45)',
  color: 'var(--text-primary, #e6e6e6)',
  fontSize: 13,
};
const FIELD: React.CSSProperties = {
  width: '100%',
  height: 36,
  padding: '0 10px',
  borderRadius: 8,
  border: '1px solid var(--border, #2a3340)',
  background: 'var(--bg-primary, #0d0d0d)',
  /* 不能只写 color:'inherit'。
     登录页的卡片在浅色主题下是白底，而全局 `.theme-dark .login-input:-webkit-autofill`
     会把自动填充的文字钉成 -webkit-text-fill-color:#fff ——
     于是 Chrome 一旦自动填充（或某些输入法回填），就是白底白字，完全看不见。
     这里把文字色、填充色、光标色统一绑到主题的 --text-primary：
     浅色主题 #0f0f10（深字）、深色主题 #f9fbfc（浅字），跟 --bg-primary 永远成对。 */
  color: 'var(--text-primary, #f9fbfc)',
  WebkitTextFillColor: 'var(--text-primary, #f9fbfc)',
  caretColor: 'var(--text-primary, #f9fbfc)',
  fontSize: 13,
};
const BTN: React.CSSProperties = {
  width: '100%',
  height: 36,
  border: 0,
  borderRadius: 8,
  background: 'var(--accent-pink, #ff58ae)',
  color: '#fff',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
};

/**
 * variant="page"     —— 独立登录页里的居中卡片（/login，无应用壳）
 * variant="modal"    —— 营销页上的弹层卡片（首页点「登录」就地弹出，遮罩与关闭由宿主负责）
 * variant="floating" —— 旧行为：右下角浮动卡片
 */
export function LoginForm({
  variant = 'floating',
  initialTab = 'login',
  onClose,
}: {
  variant?: 'floating' | 'page' | 'modal';
  initialTab?: 'login' | 'register';
  onClose?: () => void;
}) {
  const router = useRouter();
  const inline = variant !== 'floating';
  const card: React.CSSProperties = inline
    ? { ...CARD, position: 'static', right: 'auto', bottom: 'auto', width: '100%', maxWidth: 380, padding: '20px 20px 16px' }
    : CARD;
  const [open, setOpen] = React.useState(true);
  const [tab, setTab] = React.useState<'login' | 'register' | 'reset'>(initialTab);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ text: string; ok: boolean } | null>(null);
  const [totp, setTotp] = React.useState('');
  const [needTotp, setNeedTotp] = React.useState(false);
  const [googleReady, setGoogleReady] = React.useState(false);
  const [googleErr, setGoogleErr] = React.useState('');
  const [captchaToken, setCaptchaToken] = React.useState('');
  const captchaRef = React.useRef<HTMLDivElement | null>(null);
  const captchaWidget = React.useRef<string>('');
  /* 邮箱验证码：注册必须凭它（证明邮箱真实可达），见后端 auth.js 的 consumeEmailCode */
  const [emailCode, setEmailCode] = React.useState('');
  const [codeSending, setCodeSending] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);

  React.useEffect(() => {
    const sp = new URL(window.location.href).searchParams;
    const ge = sp.get('google_error');
    if (ge) setGoogleErr(ge);
    fetch('/api/auth/google/status')
      .then((r) => r.json())
      .then((d) => setGoogleReady(Boolean(d?.configured)))
      .catch(() => setGoogleReady(false));
  }, []);

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  React.useEffect(() => {
    if (variant === 'modal') return; // 弹层用 initialTab，忽略地址栏里的 ?tab=
    const q = new URL(window.location.href).searchParams;
    if (q.get('tab') === 'register') setTab('register');
  }, [variant]);

  React.useEffect(() => {
    if (!TURNSTILE_SITE_KEY || (tab !== 'register' && tab !== 'reset')) return;
    let disposed = false;

    const render = () => {
      if (disposed || !captchaRef.current || !window.turnstile) return;
      captchaRef.current.innerHTML = '';
      captchaWidget.current = window.turnstile.render(captchaRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'light',
        language: 'zh-cn',
        retry: 'auto',
        'refresh-expired': 'auto',
        callback: (token: string) => setCaptchaToken(token),
        'expired-callback': () => setCaptchaToken(''),
        'error-callback': () => setCaptchaToken(''),
      });
    };

    if (window.turnstile) {
      render();
      return () => {
        disposed = true;
        if (captchaWidget.current && window.turnstile) window.turnstile.remove(captchaWidget.current);
      };
    }

    void ensureTurnstile().then(() => {
      if (!disposed) render();
    });
    return () => {
      disposed = true;
      if (captchaWidget.current && window.turnstile) window.turnstile.remove(captchaWidget.current);
    };
  }, [tab]);

  /* 倒计时：发码成功后 60 秒内不让再点，既是 UX 提示，也和后端 3 次/邮箱 的限速对齐 */
  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  /**
   * 发邮箱验证码。
   *
   * 顺序很重要：Turnstile token **只能用一次**（siteverify 兑换即失效）。
   * 发码用掉一次之后，注册那一步如果还要 token 就必须让用户重新解一次，
   * 所以这里发完立刻 reset 控件 —— 用户只需解一次（发码时），
   * 注册那一步凭邮箱码通过，不再要求 captchaToken。
   */
  const sendCode = async () => {
    if (codeSending || cooldown > 0) return;
    const addr = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
      setMsg({ text: '请先填写正确的邮箱', ok: false });
      return;
    }
    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setMsg({ text: '请先完成人机验证', ok: false });
      return;
    }
    setCodeSending(true);
    setMsg(null);
    try {
      /* 发码本来就要发一封真邮件，服务端实测 ~1.8s；
         加上 Cloudflare 隧道与本地代理，给 30 秒上限，超时明确告知而不是无限等 */
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 30_000);
      let res: Response;
      try {
        res = await fetch('/api/auth/send-code', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: addr, captchaToken, purpose: tab === 'reset' ? 'reset' : 'register' }),
          signal: ctrl.signal,
        });
      } finally {
        window.clearTimeout(timer);
      }
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setMsg({ text: '验证码已发送，请查收邮箱（10 分钟内有效）', ok: true });
      setCooldown(60);
      setCaptchaToken('');
    } catch (err: any) {
      setMsg({
        text: err?.name === 'AbortError'
          ? '发送超时，网络太慢。请稍后重试；若邮箱已收到验证码可直接填写'
          : String(err?.message || err),
        ok: false,
      });
    } finally {
      setCodeSending(false);
      // 无论成功失败都 reset：失败时 token 可能已被消耗，成功时更需要新 token
      if (window.turnstile && captchaWidget.current) {
        try { window.turnstile.reset(captchaWidget.current); } catch { /* ignore */ }
        setCaptchaToken('');
      }
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if ((tab === 'register' || tab === 'reset') && !emailCode.trim()) {
      setMsg({ text: '请先获取并填写邮箱验证码', ok: false });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const path =
        tab === 'login'
          ? '/api/auth/login'
          : tab === 'register'
          ? '/api/auth/register'
          : '/api/auth/reset-password';
      const body =
        tab === 'login'
          ? { email: email.trim(), password, ...(needTotp ? { totp: totp.trim() } : {}) }
          : tab === 'register'
          ? { username: username.trim(), email: email.trim(), password, captchaToken, emailCode: emailCode.trim() }
          : { email: email.trim(), emailCode: emailCode.trim(), newPassword: password };
      /* 必须带超时。
         实测：服务端建号只要 134ms，但经 Cloudflare 隧道 + 本地代理回程能拖到 40 秒以上，
         而这里是裸 await —— 网络一慢就一直「提交中…」，用户既不知道成没成、也没法重试。
         25 秒后主动断开并给出可操作的提示（服务端大概率已经建好了，让他直接去登录）。 */
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 25_000);
      let res: Response;
      try {
        res = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });
      } finally {
        window.clearTimeout(timer);
      }
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        if (data?.twoFactorRequired) setNeedTotp(true);
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (tab === 'reset') {
        setPassword('');
        setEmailCode('');
        setTab('login');
        setMsg({ text: '密码已重置，请使用新密码登录', ok: true });
        return;
      }
      setMsg({ text: tab === 'login' ? '登录成功，正在进入工作台…' : '注册成功，正在进入工作台…', ok: true });
      router.push('/workspace');
      router.refresh();
    } catch (err: any) {
      const aborted = err?.name === 'AbortError';
      setMsg({
        text: aborted
          ? '请求超时，网络太慢。你的操作可能已经成功——请刷新页面，或直接尝试登录'
          : String(err?.message || err),
        ok: false,
      });
      // Turnstile token 一次性有效：请求过后必须重置，否则再点一次必然「人机验证失败」
      setCaptchaToken('');
      try {
        if (captchaWidget.current && window.turnstile) window.turnstile.reset(captchaWidget.current);
      } catch {}
    } finally {
      setBusy(false);
    }
  };

  if (!open && !inline) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{ ...CARD, width: 'auto', padding: '8px 14px', cursor: 'pointer', bottom: 96 }}
        aria-label="打开登录面板"
      >
        登录 / 注册
      </button>
    );
  }

  return (
    <form onSubmit={submit} style={card} aria-label={tab === 'login' ? '登录' : tab === 'register' ? '注册' : '重置密码'}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        {tab === 'reset' ? (
          <>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>重置密码</span>
            <button
              type="button"
              onClick={() => { setTab('login'); setMsg(null); setEmailCode(''); }}
              style={{
                height: 28, padding: '0 10px', border: 0, borderRadius: 8, cursor: 'pointer',
                fontSize: 12, background: 'var(--bg-card-hover, #1e1e1e)', color: 'inherit',
              }}
            >
              返回登录
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => { setTab('login'); setMsg(null); }}
              style={{
                flex: 1, height: 30, border: 0, borderRadius: 8, cursor: 'pointer', fontSize: 13,
                background: tab === 'login' ? 'var(--bg-card-hover, #1e1e1e)' : 'transparent',
                color: 'inherit', fontWeight: tab === 'login' ? 600 : 400,
              }}
            >
              登录
            </button>
            <button
              type="button"
              onClick={() => { setTab('register'); setMsg(null); }}
              onMouseEnter={() => { void ensureTurnstile(); }}
              onFocus={() => { void ensureTurnstile(); }}
              style={{
                flex: 1, height: 30, border: 0, borderRadius: 8, cursor: 'pointer', fontSize: 13,
                background: tab === 'register' ? 'var(--bg-card-hover, #1e1e1e)' : 'transparent',
                color: 'inherit', fontWeight: tab === 'register' ? 600 : 400,
              }}
            >
              注册
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            // 弹层：交给宿主关；独立页：回首页；浮层：收起成小按钮
            if (onClose) onClose();
            else if (inline) router.push('/');
            else setOpen(false);
          }}
          aria-label={inline ? '关闭并返回首页' : '收起'}
          style={{ width: 26, height: 26, border: 0, borderRadius: 6, background: 'transparent', color: 'inherit', cursor: 'pointer', opacity: 0.6 }}
        >
          ✕
        </button>
      </div>

      <div style={{ display: 'grid', gap: 9 }}>
        {tab === 'register' && (
          <label style={{ display: 'grid', gap: 5 }}>
            <span style={{ opacity: 0.75, fontSize: 12 }}>用户名</span>
            <input style={FIELD} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="怎么称呼你" autoComplete="nickname" />
          </label>
        )}
        <label style={{ display: 'grid', gap: 5 }}>
          <span style={{ opacity: 0.75, fontSize: 12 }}>邮箱</span>
          <input style={FIELD} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
        </label>
        <label style={{ display: 'grid', gap: 5 }}>
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ opacity: 0.75, fontSize: 12 }}>{tab === 'reset' ? '新密码' : '密码'}</span>
            {tab === 'login' && (
              <button
                type="button"
                onClick={() => { setTab('reset'); setMsg(null); setPassword(''); setEmailCode(''); }}
                onMouseEnter={() => { void ensureTurnstile(); }}
                style={{
                  border: 0, background: 'transparent', padding: 0, cursor: 'pointer',
                  fontSize: 12, color: 'var(--accent-pink, #ff58ae)', opacity: 0.9,
                }}
              >
                忘记密码？
              </button>
            )}
          </span>
          <input
            style={FIELD}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={tab === 'login' ? '••••••••' : '至少 10 位，含字母和数字'}
            autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        {(tab === 'register' || tab === 'reset') && (
          <label style={{ display: 'grid', gap: 5 }}>
            <span style={{ opacity: 0.75, fontSize: 12 }}>邮箱验证码</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                style={{ ...FIELD, flex: 1, minWidth: 0 }}
                inputMode="numeric"
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="邮件里的 6 位数字"
                autoComplete="one-time-code"
              />
              <button
                type="button"
                onClick={sendCode}
                disabled={codeSending || cooldown > 0}
                style={{
                  ...FIELD,
                  width: 116,
                  flex: '0 0 auto',
                  cursor: codeSending || cooldown > 0 ? 'default' : 'pointer',
                  opacity: codeSending || cooldown > 0 ? 0.55 : 1,
                  fontSize: 12.5,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                }}
              >
                {codeSending ? '发送中…' : cooldown > 0 ? `${cooldown}s 后重发` : '发送验证码'}
              </button>
            </div>
          </label>
        )}
        {tab === 'login' && needTotp && (
          <label style={{ display: 'grid', gap: 5 }}>
            <span style={{ opacity: 0.75, fontSize: 12 }}>两步验证码</span>
            <input
              style={FIELD}
              inputMode="numeric"
              value={totp}
              onChange={(e) => setTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="验证器 App 里的 6 位数字"
              autoComplete="one-time-code"
            />
          </label>
        )}
      </div>

      {tab === 'register' || tab === 'reset' ? <div ref={captchaRef} style={{ marginTop: 10 }} /> : null}

      <button type="submit" style={{ ...BTN, marginTop: 12, opacity: busy ? 0.6 : 1 }} disabled={busy}>
        {busy ? '提交中…' : tab === 'login' ? '登录' : tab === 'register' ? '创建账号' : '确认重置密码'}
      </button>

      {tab === 'login' && googleReady && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0 2px', opacity: 0.5, fontSize: 11.5 }}>
            <span style={{ flex: 1, height: 1, background: 'currentColor' }} />
            或
            <span style={{ flex: 1, height: 1, background: 'currentColor' }} />
          </div>
          <a
            href="/api/auth/google/start?next=/workspace"
            style={{
              ...BTN,
              marginTop: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: '#fff',
              color: '#1f1f1f',
              border: '1px solid #dadce0',
              textDecoration: 'none',
              fontWeight: 500,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.2 17.6 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-2.8-.4-4.1H24v8.3h12.5c-.3 2.1-1.6 5.2-4.7 7.3l7.6 5.9c4.5-4.2 6.7-10.3 6.7-17.4z" />
              <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-2.9-.8-4.7s.3-3.3.7-4.7l-7.8-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.8-6.1z" />
              <path fill="#34A853" d="M24 48c6.2 0 11.5-2 15.4-5.6l-7.6-5.9c-2.1 1.4-4.8 2.4-7.8 2.4-6.4 0-11.7-3.7-13.6-9.1l-7.8 6.1C6.5 42.6 14.6 48 24 48z" />
            </svg>
            使用 Google 登录
          </a>
        </>
      )}

      {googleErr && (
        <div style={{ marginTop: 9, fontSize: 12, lineHeight: 1.5, color: '#f85149' }}>{googleErr}</div>
      )}

      {msg && (
        <div style={{ marginTop: 9, fontSize: 12, lineHeight: 1.5, color: msg.ok ? 'rgb(159,220,178)' : '#f85149' }}>
          {msg.text}
        </div>
      )}
      <div style={{ marginTop: 9, fontSize: 11.5, opacity: 0.55, lineHeight: 1.5 }}>
        登录即表示同意《用户协议》与《隐私政策》。
      </div>
    </form>
  );
}
