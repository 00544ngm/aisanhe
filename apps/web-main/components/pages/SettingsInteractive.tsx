'use client';

import * as React from 'react';
import { showToast } from '@/components/app/Toast';
import { useLang } from '@/lib/lang';

/**
 * Settings interactions (`/settings`).
 *
 * Captured behaviour (`recon/tasks_settings.json`):
 *   - the 两步验证 switch answers with the app toast
 *     「双重验证 需要先配置服务才能启用。」 and stays off — the account has no
 *     login-verification flow configured;
 *   - the Google row's 配置 button answers with
 *     「Google 登录 需要先配置服务才能启用。」 (the row copy already says
 *     「Google OAuth 暂未配置」), while the row's 配置 button keeps its copy;
 *   - the 邮件订阅 switch is a real local preference, so it toggles.
 *
 * 另外补齐了线上观测不到的**修改密码**：点击「修改密码」在按钮旁展开内联表单，
 * 提交到复刻后端 `PUT /api/user/password`（需当前密码；改密后 token_version+1，
 * 当前会话即刻失效，因此成功后跳回登录页）。
 */
const TOAST_SUFFIX = ' 需要先配置服务才能启用。';

/** Switch-like controls: 40×20 pill buttons carrying an aria-label. */
function isSwitch(el: HTMLButtonElement): boolean {
  const style = el.getAttribute('style') ?? '';
  return !!el.getAttribute('aria-label') && /width:\s*40px/.test(style) && /height:\s*20px/.test(style);
}

const INPUT_STYLE =
  'height:36px;padding:0 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-primary);color:var(--text-primary)';

const BTN_STYLE =
  'height:34px;padding:0 16px;border:0;border-radius:8px;background:var(--accent-pink);color:#fff;cursor:pointer;font-size:13px;justify-self:start';

const BTN_STYLE_DANGER =
  'height:34px;padding:0 16px;border:1px solid #f3c2c2;border-radius:8px;background:#fff5f5;color:#c62828;cursor:pointer;font-size:13px;justify-self:start';

export function SettingsInteractive() {
  const { lang, setLang } = useLang();

  React.useEffect(() => {
    const root = document.querySelector('main');
    if (!root) return;
    const menuRoutes: Record<string, string> = {
      个人资料: '/settings', 素材下载: '/assets', 素材收藏: '/history', 关注: '/team', 元宝: '/pricing', 数据与隐私: '/settings#privacy',
    };
    const menuHandlers = [...root.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')].map((button) => {
      const handler = () => {
        const label = button.textContent?.trim() || '';
        if (menuRoutes[label]) window.location.href = menuRoutes[label];
      };
      button.addEventListener('click', handler);
      return { button, handler };
    });

    const listButtons = [...root.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="listbox"]')];
    const languageButton = listButtons[0];
    const themeButton = listButtons[1];
    const languageLabel = languageButton?.querySelector('span');
    if (languageLabel) languageLabel.textContent = lang;

    // 语言/主题：点按钮弹出真正的下拉卡片，点选项才生效。
    // （早前是「点一下直接把值循环切到下一个」，所以既看不到选项也没法直达目标项。）
    let openPanel: HTMLElement | null = null;
    let openButton: HTMLButtonElement | null = null;
    const closeList = () => {
      if (openPanel) openPanel.remove();
      openPanel = null;
      if (openButton) {
        openButton.setAttribute('aria-expanded', 'false');
        openButton = null;
      }
    };
    const onDocDown = (e: Event) => {
      const t = e.target as HTMLElement;
      if (openPanel && !openPanel.contains(t) && !openButton?.contains(t)) closeList();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeList();
    };
    document.addEventListener('mousedown', onDocDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', closeList);

    const openList = (
      button: HTMLButtonElement,
      options: Array<{ label: string; value: string }>,
      current: string,
      onPick: (value: string) => void,
    ) => {
      if (openButton === button) {
        closeList();
        return;
      }
      closeList();
      const rect = button.getBoundingClientRect();
      const panel = document.createElement('div');
      panel.setAttribute('role', 'listbox');
      panel.setAttribute('data-settings-list', '1');
      Object.assign(panel.style, {
        position: 'fixed', top: `${rect.bottom + 6}px`, left: `${rect.left}px`,
        width: `${rect.width}px`, zIndex: '4000', padding: '6px',
        background: 'var(--bg-primary, #fff)', border: '1px solid var(--border, #e3e4e8)',
        borderRadius: '10px', boxShadow: '0 14px 34px rgba(15,15,16,.16)',
        display: 'grid', gap: '2px',
      } as CSSStyleDeclaration);
      for (const option of options) {
        const row = document.createElement('button');
        row.type = 'button';
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', String(option.value === current));
        row.textContent = option.label;
        Object.assign(row.style, {
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
          height: '34px', padding: '0 10px', border: '0', borderRadius: '8px',
          background: option.value === current ? 'var(--bg-card-hover, #f2f3f5)' : 'transparent',
          color: 'var(--text-primary, #17181c)', fontSize: '13px', cursor: 'pointer',
          textAlign: 'left', fontFamily: 'inherit',
        } as CSSStyleDeclaration);
        if (option.value === current) {
          const tick = document.createElement('span');
          tick.textContent = '✓';
          tick.setAttribute('aria-hidden', 'true');
          row.appendChild(tick);
        }
        row.addEventListener('mouseenter', () => { row.style.background = 'var(--bg-card-hover, #f2f3f5)'; });
        row.addEventListener('mouseleave', () => {
          row.style.background = option.value === current ? 'var(--bg-card-hover, #f2f3f5)' : 'transparent';
        });
        row.addEventListener('click', () => {
          onPick(option.value);
          closeList();
        });
        panel.appendChild(row);
      }
      document.body.appendChild(panel);
      openPanel = panel;
      openButton = button;
      button.setAttribute('aria-expanded', 'true');
      const below = panel.getBoundingClientRect();
      if (below.bottom > window.innerHeight - 8) {
        panel.style.top = `${Math.max(8, rect.top - below.height - 6)}px`;
      }
    };

    const applyTheme = (next: string) => {
      if (next === 'system') localStorage.removeItem('wangpai.theme');
      else localStorage.setItem('wangpai.theme', next);
      const resolved = next === 'system'
        ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
        : next;
      document.documentElement.dataset.theme = resolved;
      const label = document.querySelector<HTMLElement>('[data-theme-label]');
      if (label) label.textContent = next === 'dark' ? '深色' : next === 'light' ? '浅色' : '系统';
    };

    const onLanguage = () => {
      if (!languageButton) return;
      openList(
        languageButton,
        [{ label: '中文', value: '中文' }, { label: 'English', value: 'English' }],
        lang,
        (value) => {
          setLang(value as '中文' | 'English');
          if (languageLabel) languageLabel.textContent = value;
        },
      );
    };
    const currentTheme = localStorage.getItem('wangpai.theme') || 'system';
    const onTheme = () => {
      if (!themeButton) return;
      openList(
        themeButton,
        [{ label: '系统', value: 'system' }, { label: '浅色', value: 'light' }, { label: '深色', value: 'dark' }],
        currentTheme,
        (value) => applyTheme(value),
      );
    };
    languageButton?.addEventListener('click', onLanguage);
    themeButton?.addEventListener('click', onTheme);
    return () => {
      menuHandlers.forEach(({ button, handler }) => button.removeEventListener('click', handler));
      languageButton?.removeEventListener('click', onLanguage);
      themeButton?.removeEventListener('click', onTheme);
      document.removeEventListener('mousedown', onDocDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', closeList);
      closeList();
    };
  }, [lang, setLang]);

  React.useEffect(() => {
    // 「主题」下拉当前值：读 localStorage('wangpai.theme')，没有值就是「系统」
    const apply = () => {
      const el = document.querySelector<HTMLElement>('[data-theme-label]');
      if (!el) return;
      const v = localStorage.getItem('wangpai.theme');
      el.textContent = v === 'dark' ? '深色' : v === 'light' ? '浅色' : '系统';
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

React.useEffect(() => {
    const root = document.querySelector('main');
    if (!root || root.dataset.settingsWired === '1') return;
    root.dataset.settingsWired = '1';

    const switches = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).filter(isSwitch);
    const configuredSwitches = new Set(['新闻通讯']);

    // 「还没配置」类按钮点击后除了 toast，再留一条常驻提示，避免一闪而过像没反应。
    const showHint = (anchor: HTMLElement, text: string) => {
      const row = anchor.parentElement;
      if (!row) return;
      let hint = row.querySelector<HTMLElement>('[data-settings-hint]');
      if (!hint) {
        hint = document.createElement('span');
        hint.setAttribute('data-settings-hint', '1');
        hint.style.cssText = 'margin-left:10px;font-size:12px;line-height:1.6;color:#d1006e;white-space:nowrap';
        anchor.insertAdjacentElement('beforebegin', hint);
      }
      hint.textContent = text;
    };

    // ---- 通用弹窗：两步验证 / Google 登录配置共用 ----
    const openDialog = (title: string, build: (body: HTMLElement, close: () => void) => void) => {
      const overlay = document.createElement('div');
      overlay.setAttribute('data-settings-dialog', '1');
      overlay.style.cssText =
        'position:fixed;inset:0;z-index:5000;background:rgba(8,8,10,.5);display:grid;place-items:center;padding:20px';
      const card = document.createElement('div');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');
      card.setAttribute('aria-label', title);
      card.style.cssText =
        'width:min(420px,100%);background:var(--bg-primary,#fff);border-radius:14px;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,.28);display:grid;gap:12px;position:relative';
      const h = document.createElement('h3');
      h.textContent = title;
      h.style.cssText = 'margin:0;font-size:16px';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', '关闭');
      closeBtn.textContent = '✕';
      closeBtn.style.cssText =
        'position:absolute;top:12px;right:12px;width:28px;height:28px;border:0;border-radius:50%;background:transparent;cursor:pointer;font-size:14px;color:var(--text-secondary)';
      const body = document.createElement('div');
      body.style.cssText = 'display:grid;gap:10px;font-size:13px;line-height:1.7';
      const close = () => overlay.remove();
      closeBtn.addEventListener('click', close);
      overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
      const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onEsc); } };
      document.addEventListener('keydown', onEsc);
      card.append(h, closeBtn, body);
      overlay.appendChild(card);
      document.body.appendChild(overlay);
      build(body, close);
    };

    const api = async (path: string, init?: RequestInit) => {
      const res = await fetch(path, {
        headers: { 'content-type': 'application/json' },
        ...init,
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      return data;
    };

    const field = (labelText: string, input: HTMLInputElement) => {
      const wrap = document.createElement('label');
      wrap.style.cssText = 'display:grid;gap:6px;font-size:13px';
      const span = document.createElement('span');
      span.textContent = labelText;
      wrap.append(span, input);
      return wrap;
    };

    const setSwitch = (button: HTMLButtonElement, on: boolean) => {
      button.dataset.on = String(on);
      button.setAttribute('aria-checked', String(on));
      button.style.background = on ? 'var(--accent-pink)' : 'var(--bg-card-hover)';
      const knob = button.querySelector<HTMLElement>('span');
      if (knob) knob.style.left = on ? '22px' : '2px';
    };


    const openTwoFactor = (switchButton: HTMLButtonElement) => {
      openDialog('两步验证', (body, close) => {
        const status = document.createElement('p');
        status.style.cssText = 'margin:0;color:var(--text-secondary)';
        body.appendChild(status);
        const box = document.createElement('div');
        box.style.cssText = 'display:grid;gap:10px';
        body.appendChild(box);
        const msg = document.createElement('div');
        msg.style.cssText = 'font-size:12px;min-height:18px';
        body.appendChild(msg);
        const say = (text: string, ok = false) => {
          msg.textContent = text;
          msg.style.color = ok ? 'var(--text-secondary)' : '#f85149';
        };

        const codeInput = () => {
          const input = document.createElement('input');
          input.inputMode = 'numeric';
          input.autocomplete = 'one-time-code';
          input.placeholder = '6 位验证码';
          input.style.cssText = INPUT_STYLE;
          input.addEventListener('input', () => {
            input.value = input.value.replace(/\D/g, '').slice(0, 6);
          });
          return input;
        };

        const renderEnabled = () => {
          box.innerHTML = '';
          status.textContent = '两步验证已开启：每次登录都需要输入验证器 App 里的 6 位验证码。';
          const input = codeInput();
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = '关闭两步验证';
          btn.style.cssText = BTN_STYLE_DANGER;
          box.append(field('当前验证码', input), btn);
          btn.addEventListener('click', async () => {
            say('');
            try {
              await api('/api/user/security/2fa/disable', { method: 'POST', body: JSON.stringify({ code: input.value }) });
              setSwitch(switchButton, false);
              document.querySelector('[data-settings-hint="1"]')?.remove();
              showToast('已关闭两步验证');
              close();
            } catch (e: any) {
              say(`关闭失败：${e?.message || e}`);
            }
          });
        };

        const renderDisabled = () => {
          box.innerHTML = '';
          status.textContent = '开启后，登录时除了密码还要输入验证器 App（Google Authenticator、1Password 等）生成的 6 位验证码。';
          const start = document.createElement('button');
          start.type = 'button';
          start.textContent = '生成密钥';
          start.style.cssText = BTN_STYLE;
          box.appendChild(start);
          start.addEventListener('click', async () => {
            say('');
            start.disabled = true;
            try {
              const d = await api('/api/user/security/2fa/start', { method: 'POST' });
              box.innerHTML = '';
              const tip = document.createElement('div');
              tip.textContent = '用验证器 App 添加账户：手动输入下面这串密钥（或点“复制”），算法选 TOTP、6 位、30 秒。';
              tip.style.cssText = 'font-size:12.5px;color:var(--text-secondary)';
              const secretRow = document.createElement('div');
              secretRow.style.cssText = 'display:flex;gap:8px;align-items:center';
              const code = document.createElement('code');
              code.textContent = d.secret;
              code.style.cssText =
                'flex:1;padding:8px 10px;border:1px dashed var(--border);border-radius:8px;font-size:12.5px;word-break:break-all;background:var(--bg-card-hover)';
              const copy = document.createElement('button');
              copy.type = 'button';
              copy.textContent = '复制';
              copy.style.cssText = BTN_STYLE;
              copy.addEventListener('click', async () => {
                try {
                  await navigator.clipboard.writeText(d.secret);
                  showToast('密钥已复制');
                } catch {
                  showToast('复制失败，请手动选中');
                }
              });
              secretRow.append(code, copy);
              const link = document.createElement('a');
              link.href = d.otpauth;
              link.textContent = '或在验证器里直接打开此链接';
              link.style.cssText = 'font-size:12px;color:var(--accent-pink)';
              const input = codeInput();
              const enable = document.createElement('button');
              enable.type = 'button';
              enable.textContent = '验证并开启';
              enable.style.cssText = BTN_STYLE;
              box.append(tip, secretRow, link, field('输入 App 里显示的 6 位验证码', input), enable);
              enable.addEventListener('click', async () => {
                say('');
                try {
                  await api('/api/user/security/2fa/enable', { method: 'POST', body: JSON.stringify({ code: input.value }) });
                  setSwitch(switchButton, true);
                  showHint(switchButton, '已开启');
                  showToast('两步验证已开启');
                  close();
                } catch (e: any) {
                  say(`开启失败：${e?.message || e}`);
                }
              });
            } catch (e: any) {
              start.disabled = false;
              say(`生成失败：${e?.message || e}`);
            }
          });
        };

        api('/api/user/security')
          .then((d) => (d?.twoFactor?.enabled ? renderEnabled() : renderDisabled()))
          .catch((e) => say(`读取状态失败：${e?.message || e}`));
      });
    };

    const openGoogle = (anchor: HTMLButtonElement) => {
      openDialog('Google 登录', (body, close) => {
        const tip = document.createElement('p');
        tip.textContent = '在 Google Cloud Console 创建 OAuth 2.0 客户端，把 Client ID 与 Client Secret 填到这里。密钥只存服务端，不会再回显。';
        tip.style.cssText = 'margin:0;font-size:12.5px;color:var(--text-secondary)';
        const idInput = document.createElement('input');
        idInput.placeholder = 'xxxx.apps.googleusercontent.com';
        idInput.style.cssText = INPUT_STYLE;
        const secretInput = document.createElement('input');
        secretInput.type = 'password';
        secretInput.placeholder = 'GOCSPX-...';
        secretInput.style.cssText = INPUT_STYLE;
        const msg = document.createElement('div');
        msg.style.cssText = 'font-size:12px;min-height:18px;color:var(--text-secondary)';
        const save = document.createElement('button');
        save.type = 'button';
        save.textContent = '保存配置';
        save.style.cssText = BTN_STYLE;
        const row = anchor.parentElement;
        const copy = row?.querySelector<HTMLElement>('span[style*="flex"]');
        const redirect = document.createElement('input');
        redirect.readOnly = true;
        redirect.style.cssText = INPUT_STYLE + ';font-size:12px;color:var(--text-secondary)';
        const redirectRow = document.createElement('div');
        redirectRow.style.cssText = 'display:flex;gap:8px;align-items:center';
        const copyRedirect = document.createElement('button');
        copyRedirect.type = 'button';
        copyRedirect.textContent = '复制';
        copyRedirect.style.cssText = BTN_STYLE;
        copyRedirect.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(redirect.value);
            showToast('回调地址已复制');
          } catch {
            showToast('复制失败，请手动选中');
          }
        });
        redirectRow.append(redirect, copyRedirect);
        const redirectField = document.createElement('label');
        redirectField.style.cssText = 'display:grid;gap:6px;font-size:13px';
        const redirectLabel = document.createElement('span');
        redirectLabel.textContent = '授权回调地址（填到 Google Console）';
        redirectField.append(redirectLabel, redirectRow);
        body.append(tip, redirectField, field('Client ID', idInput), field('Client Secret', secretInput), save, msg);
        api('/api/user/security')
          .then((d) => {
            if (d?.google?.clientId) idInput.value = d.google.clientId;
            if (d?.google?.redirectUri) redirect.value = d.google.redirectUri;
            if (d?.google?.configured) msg.textContent = '当前已配置；重新保存会覆盖原值。';
          })
          .catch(() => {});
        save.addEventListener('click', async () => {
          msg.textContent = '保存中…';
          msg.style.color = 'var(--text-secondary)';
          try {
            const d = await api('/api/user/security/google', {
              method: 'POST',
              body: JSON.stringify({ clientId: idInput.value.trim(), clientSecret: secretInput.value.trim() }),
            });
            if (copy) copy.textContent = `Google OAuth 已配置（${d.clientId}）`;
            showHint(anchor, '已配置');
            showToast('Google 登录配置已保存');
            close();
          } catch (e: any) {
            msg.textContent = `保存失败：${e?.message || e}`;
            msg.style.color = '#f85149';
          }
        });
      });
    };

    const switchHandlers = switches.map((button) => {
      const label = button.getAttribute('aria-label') ?? '';
      if (label === '双重验证') {
        const handler = () => openTwoFactor(button);
        button.setAttribute('role', 'switch');
        button.addEventListener('click', handler);
        return { button, handler };
      }
      const handler = () => {
        if (!configuredSwitches.has(label)) {
          showToast(label + TOAST_SUFFIX);
          showHint(button, '暂不可用');
          return;
        }
        // a real local toggle: move the knob and swap the track colour
        const on = button.dataset.on === 'true';
        setSwitch(button, !on);
        localStorage.setItem(`wangpai.preference.${label}`, !on ? '1' : '0');
      };
      if (configuredSwitches.has(label)) {
        const saved = localStorage.getItem(`wangpai.preference.${label}`);
        if (saved !== null) button.dataset.on = saved === '1' ? 'true' : 'false';
        setSwitch(button, button.dataset.on === 'true');
      }
      button.setAttribute('role', 'switch');
      button.setAttribute('aria-checked', String(button.dataset.on === 'true'));
      button.addEventListener('click', handler);
      return { button, handler };
    });

    // 配置 buttons on services that are not configured yet
    const configButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).filter(
      (b) => b.textContent?.trim() === '配置',
    );
    const configHandlers = configButtons.map((button) => {
      const row = button.parentElement;
      const rowText = row?.textContent ?? '';
      const provider = rowText.includes('Google') ? 'Google 登录' : (row?.querySelector('span')?.textContent?.trim() ?? '该功能');
      const handler = () => {
        if (rowText.includes('Google')) {
          openGoogle(button);
          return;
        }
        showToast(provider + TOAST_SUFFIX);
        const copy = row?.querySelector<HTMLElement>('span[style*="flex"]');
        if (copy) copy.style.color = '#d1006e';
        showHint(button, '暂未配置');
      };
      button.addEventListener('click', handler);
      return { button, handler };
    });

    // 回填真实状态：两步验证开关 + Google 行文案（都以服务端为准，不用 localStorage）
    api('/api/user/security')
      .then((d) => {
        const tf = switches.find((b) => b.getAttribute('aria-label') === '双重验证');
        if (tf) {
          const on = Boolean(d?.twoFactor?.enabled);
          setSwitch(tf, on);
          if (on) showHint(tf, '已开启');
        }
        if (d?.google?.configured) {
          const gb = configButtons.find((b) => (b.parentElement?.textContent ?? '').includes('Google'));
          const copy = gb?.parentElement?.querySelector<HTMLElement>('span[style*="flex"]');
          if (copy) copy.textContent = `Google OAuth 已配置（${d.google.clientId}）`;
        }
      })
      .catch(() => {});

    // ---------------------------------------------------------------- 修改密码
    const pwBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      /设置新密码|修改密码/.test(b.textContent ?? ''),
    );

    let panel: HTMLDivElement | null = null;
    const closePanel = () => {
      panel?.remove();
      panel = null;
    };

    const openPanel = () => {
      if (!pwBtn) return;
      if (panel) {
        closePanel();
        return;
      }
      panel = document.createElement('div');
      panel.id = 'settings-password-panel';
      panel.style.cssText =
        'margin-top:14px;padding:16px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card-hover);max-width:420px;display:grid;gap:10px';
      panel.innerHTML = `
        <label style="display:grid;gap:6px;font-size:13px">当前密码
          <input type="password" data-k="current" autocomplete="current-password" style="${INPUT_STYLE}" />
        </label>
        <label style="display:grid;gap:6px;font-size:13px">新密码（至少 8 位）
          <input type="password" data-k="next" autocomplete="new-password" style="${INPUT_STYLE}" />
        </label>
        <label style="display:grid;gap:6px;font-size:13px">确认新密码
          <input type="password" data-k="confirm" autocomplete="new-password" style="${INPUT_STYLE}" />
        </label>
        <div style="display:flex;gap:10px;align-items:center">
          <button type="button" data-act="submit" style="height:32px;padding:0 16px;border:0;border-radius:8px;background:var(--accent-pink);color:#fff;cursor:pointer">确认修改</button>
          <button type="button" data-act="cancel" style="height:32px;padding:0 16px;border:1px solid var(--border);border-radius:8px;background:transparent;color:inherit;cursor:pointer">取消</button>
          <span data-msg style="font-size:12px;color:var(--text-secondary)"></span>
        </div>`;

      const msg = panel.querySelector<HTMLElement>('[data-msg]');
      const say = (text: string, ok = true) => {
        if (!msg) return;
        msg.textContent = text;
        msg.style.color = ok ? 'var(--text-secondary)' : '#f85149';
      };
      const val = (k: string) =>
        (panel?.querySelector<HTMLInputElement>(`input[data-k="${k}"]`)?.value ?? '').trim();

      panel.querySelector('[data-act="cancel"]')?.addEventListener('click', closePanel);
      panel.querySelector('[data-act="submit"]')?.addEventListener('click', async () => {
        const currentPassword = val('current');
        const newPassword = val('next');
        const confirm = val('confirm');
        if (!currentPassword) return say('请填写当前密码', false);
        if (newPassword.length < 8) return say('新密码至少 8 位', false);
        if (newPassword !== confirm) return say('两次输入的新密码不一致', false);
        say('提交中…');
        try {
          const res = await fetch('/api/user/password', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ currentPassword, newPassword }),
          });
          const data = (await res.json().catch(() => ({}))) as any;
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
          showToast('密码已修改，即将重新登录');
          say('成功，正在跳转登录页…');
          setTimeout(() => {
            window.location.href = '/login';
          }, 1500);
        } catch (e: any) {
          say(`修改失败：${e?.message || e}`, false);
        }
      });

      const row = pwBtn.parentElement;
      if (row?.parentElement) row.insertAdjacentElement('afterend', panel);
      else row?.appendChild(panel);
    };

    pwBtn?.addEventListener('click', openPanel);

    return () => {
      switchHandlers.forEach(({ button, handler }) => button.removeEventListener('click', handler));
      configHandlers.forEach(({ button, handler }) => button.removeEventListener('click', handler));
      pwBtn?.removeEventListener('click', openPanel);
      closePanel();
      document.querySelectorAll('[data-settings-dialog]').forEach((n) => n.remove());
      root.removeAttribute('data-settingsWired');
    };
  }, []);

  return null;
}
