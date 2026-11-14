'use client';

/**
 * 页面内对话框，替代 `window.prompt` / `window.alert`。
 *
 * 为什么必须替换：`window.prompt` 只在「用户激活 + 顶层文档 + 未被策略拦截」时才会
 * 弹框；被抑制时它**静默返回 null**，调用方以为是用户点了取消，表现为「点了没反应」。
 * 复刻站大量依赖它做关键操作（新建项目 / 重命名 / 删除确认），在自动化、嵌入
 * iframe、以及部分浏览器策略下全部失效。
 *
 * 这里用原生 `<dialog>` 实现，不依赖 React 树或任何 UI 库，返回 Promise。
 */

type Resolver = (value: unknown) => void;

const OVERLAY_STYLE = [
  // Tailwind preflight 会 `dialog { margin: 0 }`，得显式还原居中
  'position:fixed',
  'inset:0',
  'margin:auto',
  'height:fit-content',
  'border:0',
  'border-radius:16px',
  'padding:0',
  'width:min(440px,calc(100vw - 40px))',
  'background:var(--bg-elevated,#fff)',
  'color:var(--text-primary,#111)',
  'box-shadow:0 24px 72px rgba(0,0,0,.32)',
].join(';');

const INPUT_STYLE = [
  'height:40px',
  'width:100%',
  'border-radius:10px',
  'border:1px solid rgba(128,128,128,.35)',
  'padding:0 12px',
  'font-size:14px',
  'background:transparent',
  'color:inherit',
  'outline:none',
].join(';');

const BTN = 'height:36px;padding:0 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid rgba(128,128,128,.3);background:transparent;color:inherit';
const BTN_PRIMARY = 'height:36px;padding:0 18px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;border:0;background:#ec4899;color:#fff';

function mount(build: (dlg: HTMLDialogElement, done: (v: unknown) => void) => void): Promise<unknown> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.setAttribute('style', OVERLAY_STYLE);
    let settled = false;
    const done = (value: unknown) => {
      if (settled) return;
      settled = true;
      resolve(value);
      // 关闭动画结束后再移除，避免焦点跳回 body 时闪一下
      requestAnimationFrame(() => {
        try {
          dlg.close();
        } catch {
          /* already closed */
        }
        dlg.remove();
      });
    };
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      done(null);
    });
    build(dlg, done);
    document.body.appendChild(dlg);
    dlg.showModal();
  });
}

/** 文本输入框。返回用户输入（已 trim）或 null（取消/关闭）。 */
export function askText(title: string, defaultValue = ''): Promise<string | null> {
  return mount((dlg, done) => {
    const form = document.createElement('form');
    form.method = 'dialog';
    form.innerHTML = `
      <div style="padding:20px 22px;display:flex;flex-direction:column;gap:14px">
        <div style="font-size:15px;font-weight:600;line-height:1.4">${escapeHtml(title)}</div>
        <input style="${INPUT_STYLE}" />
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px">
          <button type="button" data-cancel style="${BTN}">取消</button>
          <button type="submit" data-ok style="${BTN_PRIMARY}">确定</button>
        </div>
      </div>`;
    const input = form.querySelector('input') as HTMLInputElement;
    input.value = defaultValue;
    (form.querySelector('[data-cancel]') as HTMLButtonElement).onclick = () => done(null);
    form.onsubmit = (e) => {
      e.preventDefault();
      done(input.value.trim());
    };
    dlg.appendChild(form);
    // 让输入框在 showModal 之后拿到焦点
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
  }) as Promise<string | null>;
}

export function askPassword(title: string): Promise<string | null> {
  return mount((dlg, done) => {
    const form = document.createElement('form');
    form.method = 'dialog';
    form.innerHTML = `
      <div style="padding:20px 22px;display:flex;flex-direction:column;gap:14px">
        <div style="font-size:15px;font-weight:600;line-height:1.4">${escapeHtml(title)}</div>
        <input type="password" autocomplete="current-password" style="${INPUT_STYLE}" />
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px">
          <button type="button" data-cancel style="${BTN}">取消</button>
          <button type="submit" data-ok style="${BTN_PRIMARY}">确定</button>
        </div>
      </div>`;
    const input = form.querySelector('input') as HTMLInputElement;
    (form.querySelector('[data-cancel]') as HTMLButtonElement).onclick = () => done(null);
    form.onsubmit = (event) => {
      event.preventDefault();
      done(input.value);
    };
    dlg.appendChild(form);
    requestAnimationFrame(() => input.focus());
  }) as Promise<string | null>;
}

/** 确认框。确定返回 true，取消返回 false。 */
export function askConfirm(message: string, okText = '确定'): Promise<boolean> {
  return mount((dlg, done) => {
    const form = document.createElement('form');
    form.method = 'dialog';
    form.innerHTML = `
      <div style="padding:20px 22px;display:flex;flex-direction:column;gap:16px">
        <div style="font-size:14px;line-height:1.6">${escapeHtml(message)}</div>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" data-cancel style="${BTN}">取消</button>
          <button type="submit" data-ok style="${BTN_PRIMARY}">${escapeHtml(okText)}</button>
        </div>
      </div>`;
    (form.querySelector('[data-cancel]') as HTMLButtonElement).onclick = () => done(false);
    form.onsubmit = (e) => {
      e.preventDefault();
      done(true);
    };
    dlg.appendChild(form);
  }).then((v) => v === true);
}

/** 单按钮提示。 */
export function notify(message: string): Promise<void> {
  return mount((dlg, done) => {
    const form = document.createElement('form');
    form.method = 'dialog';
    form.innerHTML = `
      <div style="padding:20px 22px;display:flex;flex-direction:column;gap:16px">
        <div style="font-size:14px;line-height:1.6;white-space:pre-wrap">${escapeHtml(message)}</div>
        <div style="display:flex;justify-content:flex-end">
          <button type="submit" data-ok style="${BTN_PRIMARY}">知道了</button>
        </div>
      </div>`;
    form.onsubmit = (e) => {
      e.preventDefault();
      done(null);
    };
    dlg.appendChild(form);
  }).then(() => undefined);
}

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

// 让未使用的 Resolver 类型不报错（保留给后续扩展）
export type { Resolver };
