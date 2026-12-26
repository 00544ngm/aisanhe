'use client';
import { askText, askConfirm, askPassword } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * 平台管理台的操作接线（**等价构建**，线上 `/api/admin/*` 全 403）。
 *
 * 用事件委托按 `data-admin` 分派，覆盖：
 *   用户   改额度 / 改套餐 / 切换管理员
 *   待审   团队开通申请 通过·拒绝 ／ 邀请登机牌 签发·驳回
 *   兑换码 生成 / 作废
 *   客服   回复 / 关闭
 *   反馈   标记已处理 / 忽略
 *   密钥   撤销
 * 另含用户表的客户端搜索过滤。所有写操作后端都会落审计日志。
 */
function readExistingGroups(): Array<{ name: string; count: number }> {
  const el = document.getElementById('admin-users-filter-bar');
  if (!el) return [];
  try {
    const arr = JSON.parse(el.dataset.existingGroups || '[]');
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x.name === 'string' && x.name.trim()) : [];
  } catch {
    return [];
  }
}

function askGroupModal(
  title: string,
  currentGroup: string,
  existingGroups: Array<{ name: string; count: number }>,
): Promise<string | null> {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.64);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:20px;';

    const card = document.createElement('div');
    card.style.cssText =
      'width:min(460px,94vw);background:var(--bg-elevated,#18181b);color:var(--text-primary,#f4f4f5);border:1px solid var(--border,#2a3340);border-radius:14px;padding:18px 20px;box-shadow:0 20px 56px rgba(0,0,0,.55);display:grid;gap:14px;';

    const finish = (val: string | null) => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(val);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(null);
    };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('mousedown', (e) => {
      if (e.target === overlay) finish(null);
    });

    // Header
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;';
    const h = document.createElement('strong');
    h.style.cssText = 'font-size:15px;font-weight:600;line-height:1.4;';
    h.textContent = title;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText =
      'width:28px;height:28px;border-radius:8px;border:1px solid var(--border,#2a3340);background:transparent;color:var(--text-secondary,#a1a1aa);cursor:pointer;font-size:13px;';
    closeBtn.onclick = () => finish(null);
    head.append(h, closeBtn);
    card.appendChild(head);

    // Existing groups chips
    const sec = document.createElement('div');
    sec.style.cssText = 'display:grid;gap:8px;';
    const lbl = document.createElement('div');
    lbl.style.cssText = 'font-size:12px;color:var(--text-secondary,#9aa6b2);';
    lbl.textContent = existingGroups.length
      ? '已有分组（点击直接分配）：'
      : '当前暂无已建分组，可在下方直接输入创建：';
    sec.appendChild(lbl);

    if (existingGroups.length) {
      const grid = document.createElement('div');
      grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;';
      existingGroups.forEach((g) => {
        const active = g.name === currentGroup;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.style.cssText = [
          'display:inline-flex', 'align-items:center', 'gap:6px',
          'padding:6px 12px', 'border-radius:999px', 'font-size:12.5px', 'cursor:pointer',
          active
            ? 'border:1.5px solid var(--accent-pink,#ff2f92);background:color-mix(in srgb,var(--accent-pink,#ff2f92) 15%,transparent);color:var(--accent-pink,#ff2f92);font-weight:600'
            : 'border:1px solid var(--border,#2a3340);background:var(--bg-card,#161616);color:var(--text-primary,#f4f4f5)',
        ].join(';');
        chip.innerHTML = `<span>${g.name.replace(/</g, '&lt;')}</span><span style="font-size:11px;opacity:.68">${g.count}人</span>${active ? '<span style="font-size:11px">✓</span>' : ''}`;
        chip.onmouseenter = () => {
          if (!active) chip.style.borderColor = 'var(--accent-pink,#ff2f92)';
        };
        chip.onmouseleave = () => {
          if (!active) chip.style.borderColor = 'var(--border,#2a3340)';
        };
        chip.onclick = () => finish(g.name);
        grid.appendChild(chip);
      });
      sec.appendChild(grid);
    }
    card.appendChild(sec);

    // Create new group row
    const createWrap = document.createElement('div');
    createWrap.style.cssText = 'display:grid;gap:6px;';
    const createLbl = document.createElement('div');
    createLbl.style.cssText = 'font-size:12px;color:var(--text-secondary,#9aa6b2);';
    createLbl.textContent = '或新建分组：';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;';
    const input = document.createElement('input');
    input.type = 'text';
    input.value = currentGroup && !existingGroups.some((g) => g.name === currentGroup) ? currentGroup : '';
    input.placeholder = '输入新分组名称，如：三合 / 美工组 / 运营组';
    input.style.cssText =
      'flex:1;height:34px;padding:0 12px;border-radius:8px;border:1px solid var(--border,#2a3340);background:var(--bg-secondary,#111113);color:var(--text-primary,#f4f4f5);font-size:13px;outline:none;';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.textContent = '确认分配';
    saveBtn.style.cssText =
      'height:34px;padding:0 14px;border-radius:8px;border:1px solid var(--accent-pink,#ff2f92);background:color-mix(in srgb,var(--accent-pink,#ff2f92) 16%,transparent);color:var(--accent-pink,#ff2f92);font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;';
    const submitNew = () => {
      const v = input.value.trim();
      if (!v) return input.focus();
      finish(v);
    };
    saveBtn.onclick = submitNew;
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitNew();
      }
    });
    row.append(input, saveBtn);
    createWrap.append(createLbl, row);
    card.appendChild(createWrap);

    // Footer
    const foot = document.createElement('div');
    foot.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px;border-top:1px solid var(--border-subtle,#22272e);';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.textContent = '移出分组（设为未分组）';
    clearBtn.style.cssText =
      'height:30px;padding:0 12px;border-radius:8px;border:1px solid rgba(239,68,68,.35);background:transparent;color:#f87171;font-size:12px;cursor:pointer;';
    clearBtn.onclick = () => finish('');
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = '取消';
    cancelBtn.style.cssText =
      'height:30px;padding:0 14px;border-radius:8px;border:1px solid var(--border,#2a3340);background:transparent;color:var(--text-secondary,#a1a1aa);font-size:12px;cursor:pointer;';
    cancelBtn.onclick = () => finish(null);
    foot.append(clearBtn, cancelBtn);
    card.appendChild(foot);

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    setTimeout(() => input.focus(), 30);
  });
}

/**
 * 管理台内联（innerHTML 生成）的小下拉：原生 <select> 的系统弹层是蓝底白字，
 * 与站点主题无关。这里用按钮 + 自绘面板替换，保留隐藏 input 供原逻辑读取。
 */
function mountAdminMiniSelect(
  host: HTMLElement,
  id: string,
  options: Array<{ value: string; label: string }>,
  initial: string,
) {
  const wrap = document.createElement('span');
  wrap.style.cssText = 'display:inline-flex;align-items:center;gap:0;position:relative';
  const activeBg = 'color-mix(in srgb, var(--accent-pink) 12%, var(--bg-elevated))';
  const hidden = document.createElement('input');
  hidden.type = 'hidden';
  hidden.id = id;
  hidden.value = initial;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'admin-select';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  btn.style.cssText = [
    'display:inline-flex', 'align-items:center', 'gap:10px', 'justify-content:space-between',
    'height:28px', 'min-width:104px', 'padding:0 10px', 'border-radius:8px',
    'border:1px solid var(--border)', 'background:var(--bg-secondary)', 'color:var(--text-primary)',
    'font-size:12px', 'cursor:pointer',
  ].join(';');
  const label = () => options.find((o) => o.value === hidden.value)?.label ?? options[0].label;
  btn.innerHTML = `<span>${label()}</span><svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true" style="opacity:.5"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  let panel: HTMLDivElement | null = null;

  const close = () => {
    panel?.remove();
    panel = null;
    btn.setAttribute('aria-expanded', 'false');
  };

  const open = () => {
    if (panel) return close();
    const r = btn.getBoundingClientRect();
    panel = document.createElement('div');
    panel.setAttribute('role', 'listbox');
    panel.style.cssText = [
      'position:fixed', `left:${Math.max(12, r.left)}px`,
      `top:${Math.min(r.bottom + 6, window.innerHeight - 12 - options.length * 34 - 12)}px`,
      'min-width:132px', 'padding:6px', 'border-radius:12px',
      'border:1px solid var(--border-subtle)', 'background:var(--bg-elevated)',
      'box-shadow:var(--shadow-md)', 'z-index:6000',
    ].join(';');
    options.forEach((o) => {
      const item = document.createElement('button');
      const active = o.value === hidden.value;
      item.type = 'button';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(active));
      item.style.cssText = [
        'display:flex', 'align-items:center', 'justify-content:space-between', 'gap:10px',
        'width:100%', 'height:34px', 'padding:0 10px', 'border:0', 'border-radius:8px',
        `background:${active ? activeBg : 'transparent'}`,
        `color:${active ? 'var(--accent-pink)' : 'var(--text-primary)'}`, 'font-size:13px', 'text-align:left', 'cursor:pointer',
      ].join(';');
      item.innerHTML = `<span>${o.label}</span>${active ? '<span style="font-size:12px">✓</span>' : ''}`;
      item.onmouseenter = () => { if (!active) item.style.background = 'var(--bg-card-hover)'; };
      item.onmouseleave = () => { item.style.background = active ? activeBg : 'transparent'; };
      item.onclick = () => {
        hidden.value = o.value;
        btn.innerHTML = `<span>${label()}</span><svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true" style="opacity:.5"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        close();
      };
      panel!.appendChild(item);
    });
    document.body.appendChild(panel);
    btn.setAttribute('aria-expanded', 'true');
    const onDown = (event: MouseEvent) => {
      const t = event.target as Node;
      if (panel && (panel.contains(t) || btn.contains(t))) return;
      close();
      document.removeEventListener('mousedown', onDown, true);
    };
    document.addEventListener('mousedown', onDown, true);
  };

  btn.onclick = open;
  wrap.append(hidden, btn);
  host.appendChild(wrap);
  return wrap;
}

export function AdminActions({ tab }: { tab: string }) {
  const router = useRouter();

  React.useEffect(() => {
    const say = (text: string, ok = true) => {
      let el = document.getElementById('admin-msg');
      if (!el) {
        // 有些分区（模型管理 / 前端内容 / 密钥 …）没有页内状态位，
        // 统一用底部浮层提示，避免「点了没反应」。
        document.getElementById('admin-toast')?.remove();
        const toast = document.createElement('div');
        toast.id = 'admin-toast';
        toast.style.cssText = [
          'position:fixed', 'left:50%', 'bottom:28px', 'transform:translateX(-50%)',
          'z-index:9000', 'padding:10px 18px', 'border-radius:999px',
          'font-size:13px', 'line-height:1', 'color:#fff',
          'box-shadow:0 10px 26px rgba(15,15,16,.18)', 'transition:opacity .2s',
          `background:${ok ? '#1f2024' : '#c62828'}`,
        ].join(';');
        toast.textContent = text;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3600);
        return;
      }
      el.textContent = text;
      el.style.color = ok ? 'var(--text-secondary, #9aa6b2)' : '#f85149';
      // 页内状态位不随路由销毁：给个寿命，避免上一次的报错一直挂在底部
      const prev = Number(el.dataset.clearTimer || 0);
      if (prev) window.clearTimeout(prev);
      el.dataset.clearTimer = String(window.setTimeout(() => {
        el.textContent = '';
        el.dataset.clearTimer = '';
      }, 6000));
    };

    // 切分区时清掉上一页残留的状态文字（否则报错会跟着走）
    const stale = document.getElementById('admin-msg');
    if (stale) {
      const timer = Number(stale.dataset.clearTimer || 0);
      if (timer) window.clearTimeout(timer);
      stale.textContent = '';
      stale.dataset.clearTimer = '';
    }

    const call = async (path: string, method: string, body?: unknown, _opts?: { quiet?: boolean }) => {
      const res = await fetch(path, {
        method,
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      return data;
    };

    const onClick = async (e: Event) => {
      const el = (e.target as HTMLElement).closest('[data-admin]') as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const op = el.getAttribute('data-admin') ?? '';
      const id = el.dataset.id ?? el.dataset.user ?? '';
      let refresh = true;

      try {
        switch (op) {
          // ---------------- 模型管理
          case 'model-price': {
            const cur = el.dataset.price ?? '';
            const raw = await askText(`设置价格（积分，当前 ${cur}）`, cur);
            if (raw === null) return;
            const p = Number(raw);
            if (!Number.isFinite(p) || p < 0) return say('价格需为非负数字', false);
            await call(`/api/admin/models/${id}`, 'PATCH', { priceCredits: p });
            break;
          }
          case 'model-cost': {
            const unit = el.dataset.unit === 'second' ? 'second' : 'image';
            const cur = el.dataset.cost ?? '';
            const label = unit === 'second' ? '每秒上游成本（币）' : '每张上游成本（币）';
            const raw = await askText(`${label}，留空=清除。当前 ${cur || '未设置'}`, cur);
            if (raw === null) return;
            const text = raw.trim();
            const costPrice = text === '' ? null : Number(text);
            if (costPrice !== null && (!Number.isFinite(costPrice) || costPrice < 0)) {
              return say('成本需为非负数字', false);
            }
            await call(`/api/admin/model-cost/${encodeURIComponent(id)}`, 'PATCH', { unit, costPrice });
            break;
          }
          case 'model-name': {
            const cur = el.dataset.name ?? '';
            const name = await askText('前端显示名称（留空=恢复目录原名）', cur);
            if (name === null) return;
            await call(`/api/admin/models/${id}`, 'PATCH', { displayName: name.trim() });
            break;
          }
          case 'model-category': {
            // 手动决定这个模型出现在哪个前端模型下拉里；留空 = 按能力自动
            const cur = el.dataset.category ?? '';
            const raw = await askText(
              '展示位置：image / video / audio / assistant / hidden（留空=按能力自动）',
              cur
            );
            if (raw === null) return;
            const next = raw.trim();
            if (next && !['image', 'video', 'audio', 'assistant', 'hidden'].includes(next)) {
              return say('只能是 image / video / audio / assistant / hidden，或留空', false);
            }
            await call(`/api/admin/models/${id}`, 'PATCH', { category: next || null });
            break;
          }
          case 'model-toggle': {
            const on = el.dataset.enabled === '1';
            await call(`/api/admin/models/${id}`, 'PATCH', { enabled: !on });
            break;
          }
          case 'model-reset': {
            if (!await askConfirm('清除该模型的覆盖项（回到目录原值）？')) return;
            await call(`/api/admin/models/${id}/override`, 'DELETE');
            break;
          }

          // ---------------- 前端内容：落地页视频
          case 'landing-edit': {
            const slug = el.dataset.slug ?? '';
            const url = await askText('视频地址', el.dataset.url ?? '');
            if (url === null) return;
            const title = await askText('标题', el.dataset.title ?? '');
            if (title === null) return;
            await call(`/api/admin/content/landing-videos/${slug}`, 'PATCH', { videoUrl: url.trim(), title: title.trim() });
            break;
          }
          case 'landing-create': {
            const slug = (document.getElementById('landing-new-slug') as HTMLInputElement | null)?.value.trim() ?? '';
            const title = (document.getElementById('landing-new-title') as HTMLInputElement | null)?.value.trim() ?? '';
            const url = (document.getElementById('landing-new-url') as HTMLInputElement | null)?.value.trim() ?? '';
            if (!slug || !url) return say('slug 和视频地址必填', false);
            await call('/api/admin/content/landing-videos', 'POST', { slug, title, videoUrl: url });
            break;
          }

          // ---------------- 前端内容：公告
          case 'ann-create': {
            const title = (document.getElementById('ann-new-title') as HTMLInputElement | null)?.value.trim() ?? '';
            const body = (document.getElementById('ann-new-body') as HTMLInputElement | null)?.value.trim() ?? '';
            const image = (document.getElementById('ann-new-image') as HTMLInputElement | null)?.value.trim() ?? '';
            if (!title) return say('公告标题必填', false);
            await call('/api/admin/content/announcements', 'POST', { title, body, image: image || null, active: true });
            break;
          }
          case 'ann-toggle': {
            const on = el.dataset.active === '1';
            await call(`/api/admin/content/announcements/${id}`, 'PATCH', { active: !on });
            break;
          }
          case 'ann-delete': {
            if (!await askConfirm('删除这条公告？')) return;
            await call(`/api/admin/content/announcements/${id}`, 'DELETE');
            break;
          }

          // ---------------- 前端内容：内容块 / banner
          case 'block-create': {
            const slot = (document.getElementById('block-new-slot') as HTMLInputElement | null)?.value.trim() ?? '';
            const title = (document.getElementById('block-new-title') as HTMLInputElement | null)?.value.trim() ?? '';
            const media = (document.getElementById('block-new-media') as HTMLInputElement | null)?.value.trim() ?? '';
            if (!slot) return say('slot 必填', false);
            await call('/api/admin/content/blocks', 'POST', { slot, title, mediaUrl: media });
            break;
          }
          case 'block-delete': {
            if (!await askConfirm('删除这个内容块？')) return;
            await call(`/api/admin/content/blocks/${id}`, 'DELETE');
            break;
          }

          // ---------------- 前端内容：站点设置
          case 'setting-save': {
            const key = (document.getElementById('setting-new-key') as HTMLInputElement | null)?.value.trim() ?? '';
            const value = (document.getElementById('setting-new-value') as HTMLInputElement | null)?.value ?? '';
            if (!key) return say('key 必填', false);
            await call('/api/admin/content/site-settings', 'PUT', { settings: { [key]: value } });
            break;
          }
          case 'hero-save': {
            const val = (id: string) =>
              (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? '';
            await call('/api/admin/content/site-settings', 'PUT', {
              settings: {
                hero_prompt: val('hero-prompt'),
                hero_model: val('hero-model'),
                hero_price: val('hero-price'),
                hero_cta: val('hero-cta'),
              },
            });
            break;
          }

          case 'contact-save': {
            const val = (id: string) =>
              (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? '';
            const online =
              (document.getElementById('contact-online') as HTMLInputElement | null)?.checked ?? true;
            await call('/api/admin/content/site-settings', 'PUT', {
              settings: {
                contact: {
                  wechat: {
                    id: val('contact-wechat-id'),
                    qrUrl: val('contact-wechat-qr'),
                    note: val('contact-wechat-note'),
                  },
                  telegram: {
                    username: val('contact-tg-name'),
                    url: val('contact-tg-url'),
                  },
                  chat: {
                    online,
                    offlineMessage: val('contact-offline'),
                  },
                },
              },
            });
            break;
          }

          /* 改额度不再要求输入管理员密码：后端 /users/:id/credits 已去掉该校验，
             这里同步删掉弹框，否则会白问一次然后请求其实不用密码。
             仍然写 credit_logs + audit，改动可追溯。 */
          case 'grant': {
            const raw = await askText('调整积分（正数增加 / 负数扣减）', '1000');
            if (raw === null) return;
            const delta = Number(raw);
            if (!Number.isFinite(delta) || delta === 0) return say('请输入非零数字', false);
            await call(`/api/admin/users/${id}/credits`, 'POST', { delta });
            break;
          }
          case 'video-quota': {
            const email = el.dataset.email ?? id;
            const curD = el.dataset.daily ?? '';
            const curM = el.dataset.monthly ?? '';
            const rawD = await askText(
              `设置「${email}」每日视频额度（积分）：正数=日上限，0=禁止生视频，-1=不限，留空=跟随默认`,
              curD,
            );
            if (rawD === null) return;
            const rawM = await askText(
              `设置「${email}」每月视频额度（积分）：正数=月上限，0=禁止生视频，-1=不限，留空=跟随默认`,
              curM,
            );
            if (rawM === null) return;
            const parseVal = (s: string) => {
              const t = s.trim();
              if (t === '') return null;
              const n = Number(t);
              if (!Number.isFinite(n)) throw new Error('额度必须为数字或留空');
              return n;
            };
            const dailyLimit = parseVal(rawD);
            const monthlyLimit = parseVal(rawM);
            await call(`/api/admin/users/${id}/video-quota`, 'PATCH', { dailyLimit, monthlyLimit });
            say('已更新该用户的视频额度');
            break;
          }
          case 'image-quota': {
            const email = el.dataset.email ?? id;
            const curD = el.dataset.daily ?? '';
            const curM = el.dataset.monthly ?? '';
            const rawD = await askText(
              `设置「${email}」每日生图额度（积分）：正数=日上限，0=禁止生图，-1=不限，留空=跟随默认`,
              curD,
            );
            if (rawD === null) return;
            const rawM = await askText(
              `设置「${email}」每月生图额度（积分）：正数=月上限，0=禁止生图，-1=不限，留空=跟随默认`,
              curM,
            );
            if (rawM === null) return;
            const parseVal = (s: string) => {
              const t = s.trim();
              if (t === '') return null;
              const n = Number(t);
              if (!Number.isFinite(n)) throw new Error('额度必须为数字或留空');
              return n;
            };
            const dailyLimit = parseVal(rawD);
            const monthlyLimit = parseVal(rawM);
            await call(`/api/admin/users/${id}/image-quota`, 'PATCH', { dailyLimit, monthlyLimit });
            say('已更新该用户的生图额度');
            break;
          }
          case 'quota-defaults': {
            const parseDef = (s: string) => {
              const t = s.trim();
              if (t === '' || t === '-1') return -1;
              const n = Number(t);
              if (!Number.isFinite(n)) throw new Error('请输入有效数字（-1=不限，0=禁止）');
              return n;
            };
            const vd = await askText('全员默认【每日视频额度】（币，-1=不限，0=全员禁止）', el.dataset.vd ?? '100');
            if (vd === null) return;
            const vm = await askText('全员默认【每月视频额度】（币，-1=不限，0=全员禁止）', el.dataset.vm ?? '1000');
            if (vm === null) return;
            const idv = await askText('全员默认【每日生图额度】（币，-1=不限，0=全员禁止）', el.dataset.id ?? '-1');
            if (idv === null) return;
            const imv = await askText('全员默认【每月生图额度】（币，-1=不限，0=全员禁止）', el.dataset.im ?? '-1');
            if (imv === null) return;
            await call('/api/admin/quota-defaults', 'PATCH', {
              videoDaily: parseDef(vd),
              videoMonthly: parseDef(vm),
              imageDaily: parseDef(idv),
              imageMonthly: parseDef(imv),
            });
            say('已更新全员默认视频/生图日/月额度');
            break;
          }
          case 'user-group': {
            const email = el.dataset.email ?? id;
            const cur = el.dataset.group ?? '';
            const raw = await askGroupModal(`为「${email}」选择或新建分组`, cur, readExistingGroups());
            if (raw === null) return;
            await call(`/api/admin/users/${id}/group`, 'PATCH', { groupName: raw.trim() || null });
            say(raw.trim() ? `已将用户分配到「${raw.trim()}」` : '已清除该用户分组');
            break;
          }
          case 'batch-group': {
            const picked = [...document.querySelectorAll<HTMLInputElement>('input[data-admin-user-pick]:checked')];
            if (!picked.length) return say('请先勾选要分组的用户', false);
            const raw = await askGroupModal(`将已勾选的 ${picked.length} 人批量分配到分组`, '', readExistingGroups());
            if (raw === null) return;
            const userIds = picked.map((box) => box.dataset.adminUserPick || '').filter(Boolean);
            await call('/api/admin/users/batch-group', 'POST', { userIds, groupName: raw.trim() || null });
            say(raw.trim() ? `已将 ${userIds.length} 人批量分入「${raw.trim()}」` : `已清除 ${userIds.length} 人的分组`);
            break;
          }
          case 'user-filter-preset': {
            refresh = false;
            const preset = el.dataset.preset || 'month';
            const pad = (n: number) => String(n).padStart(2, '0');
            const now = new Date();
            const fmtD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            const url = new URL(window.location.href);
            url.searchParams.set('tab', 'users');
            if (preset === 'all') {
              url.searchParams.set('from', 'all');
              url.searchParams.delete('to');
            } else if (preset === 'today') {
              const t = fmtD(now);
              url.searchParams.set('from', t);
              url.searchParams.set('to', t);
            } else if (preset === '7d') {
              const s = new Date(now.getTime() - 6 * 86400_000);
              url.searchParams.set('from', fmtD(s));
              url.searchParams.set('to', fmtD(now));
            } else {
              url.searchParams.set('from', `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`);
              url.searchParams.set('to', fmtD(now));
            }
            window.location.href = url.toString();
            return;
          }
          case 'user-filter-group': {
            refresh = false;
            const grp = el.dataset.group ?? '';
            const url = new URL(window.location.href);
            url.searchParams.set('tab', 'users');
            if (grp) url.searchParams.set('group', grp);
            else url.searchParams.delete('group');
            window.location.href = url.toString();
            return;
          }
          case 'user-filter-apply': {
            refresh = false;
            const fromV = (document.getElementById('admin-u-from') as HTMLInputElement | null)?.value.trim() || '';
            const toV = (document.getElementById('admin-u-to') as HTMLInputElement | null)?.value.trim() || '';
            const grpV = (document.getElementById('admin-u-group') as HTMLSelectElement | null)?.value || '';
            const sortV = (document.getElementById('admin-u-sort') as HTMLSelectElement | null)?.value || 'spent_desc';
            const url = new URL(window.location.href);
            url.searchParams.set('tab', 'users');
            if (fromV) url.searchParams.set('from', fromV); else url.searchParams.delete('from');
            if (toV) url.searchParams.set('to', toV); else url.searchParams.delete('to');
            if (grpV) url.searchParams.set('group', grpV); else url.searchParams.delete('group');
            if (sortV) url.searchParams.set('sort', sortV); else url.searchParams.delete('sort');
            window.location.href = url.toString();
            return;
          }
          case 'export-users-csv': {
            refresh = false;
            const nodes = [...document.querySelectorAll<HTMLElement>('[data-csv-row]')];
            const rows = nodes
              .map((n) => {
                try { return JSON.parse(n.dataset.csvRow || '{}'); } catch { return null; }
              })
              .filter(Boolean);
            const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
            const header = ['邮箱', '名称', '分组', '期间净消耗(币)', '期间总次数', '生图次数', '视频次数', '当前剩余积分', '最近登录'];
            const lines = [
              header.map(esc).join(','),
              ...rows.map((r: any) =>
                [r.email, r.name, r.group, r.netCredits, r.totalCount, r.imageCount, r.videoCount, r.credits, r.lastLoginAt].map(esc).join(','),
              ),
            ];
            const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            const fromV = (document.getElementById('admin-u-from') as HTMLInputElement | null)?.value || 'all';
            const toV = (document.getElementById('admin-u-to') as HTMLInputElement | null)?.value || '';
            a.download = `sanhe-users-usage-${fromV}${toV ? '_' + toV : ''}.csv`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            say(`已导出 ${rows.length} 条用户消耗统计 CSV`);
            return;
          }
          case 'user-usage-detail': {
            refresh = false;
            const fromV = (document.getElementById('admin-u-from') as HTMLInputElement | null)?.value || '';
            const toV = (document.getElementById('admin-u-to') as HTMLInputElement | null)?.value || '';
            const openModal = async (f: string, t: string) => {
              const qs = new URLSearchParams();
              if (f) qs.set('from', f);
              if (t) qs.set('to', t);
              const r = await fetch(`/api/admin/users/${encodeURIComponent(id)}/usage-detail?${qs.toString()}`, { credentials: 'include' });
              const d = await r.json();
              if (!r.ok) throw new Error(d?.error || `HTTP ${r.status}`);

              document.getElementById('admin-usage-modal')?.remove();
              const wrap = document.createElement('div');
              wrap.id = 'admin-usage-modal';
              wrap.style.cssText = 'position:fixed;inset:0;z-index:7000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:18px;';
              const escHtml = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
              const fmtTime = (iso: string) => {
                if (!iso) return '—';
                const dt = new Date(iso);
                return Number.isNaN(dt.getTime()) ? iso : dt.toLocaleString('zh-CN', { hour12: false });
              };
              const u = d.user || {};
              const s = d.summary || {};
              const rng = d.range || {};
              const modelsHtml = (d.byModel || []).length
                ? (d.byModel || []).map((m: any) => `<tr><td style="padding:6px 8px"><code>${escHtml(m.model)}</code></td><td style="padding:6px 8px">${m.type === 'video' ? '视频' : '生图'}</td><td style="padding:6px 8px">${m.totalCount}</td><td style="padding:6px 8px">${m.doneCount} / ${m.failCount}</td><td style="padding:6px 8px"><b>${m.netCredits} 币</b></td></tr>`).join('')
                : '<tr><td colspan="5" style="padding:12px;text-align:center;opacity:.6">该时间段暂无模型消耗</td></tr>';
              const gensHtml = (d.generations || []).length
                ? (d.generations || []).map((g: any) => `<tr><td style="padding:6px 8px;white-space:nowrap">${escHtml(fmtTime(g.createdAt))}</td><td style="padding:6px 8px">${g.type === 'video' ? '视频' : '生图'}</td><td style="padding:6px 8px"><code>${escHtml(g.model)}</code></td><td style="padding:6px 8px;color:${g.status === 'done' ? '#10b981' : g.status === 'failed' ? '#ef4444' : '#f59e0b'}">${escHtml(g.status)}</td><td style="padding:6px 8px"><b>${g.status === 'failed' ? '0(已退)' : g.costCredits + ' 币'}</b></td><td style="padding:6px 8px;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escHtml(g.prompt)}">${escHtml(g.prompt || '—')}</td></tr>`).join('')
                : '<tr><td colspan="6" style="padding:14px;text-align:center;opacity:.6">该时间段暂无使用记录</td></tr>';
              const logsHtml = (d.creditLogs || []).length
                ? (d.creditLogs || []).map((l: any) => `<tr><td style="padding:6px 8px;white-space:nowrap">${escHtml(fmtTime(l.createdAt))}</td><td style="padding:6px 8px">${escHtml(l.kind)}</td><td style="padding:6px 8px;font-weight:600;color:${Number(l.delta) >= 0 ? '#10b981' : '#ef4444'}">${Number(l.delta) >= 0 ? '+' : ''}${l.delta}</td><td style="padding:6px 8px">${l.balance}</td><td style="padding:6px 8px;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(typeof l.meta === 'string' ? l.meta : JSON.stringify(l.meta || ''))}</td></tr>`).join('')
                : '<tr><td colspan="5" style="padding:14px;text-align:center;opacity:.6">该时间段暂无积分流水</td></tr>';

              wrap.innerHTML = `
                <div style="width:min(980px,96vw);max-height:88vh;display:flex;flex-direction:column;border-radius:14px;background:var(--bg-card,#18181b);color:var(--text-primary,#fff);border:1px solid var(--border,rgba(255,255,255,.14));box-shadow:0 24px 60px rgba(0,0,0,.45);overflow:hidden;">
                  <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid var(--border,rgba(255,255,255,.12));gap:10px;flex-wrap:wrap;">
                    <div>
                      <strong style="font-size:15px">${escHtml(u.name || u.email)}</strong>
                      <span style="font-size:12px;opacity:.7;margin-left:8px">${escHtml(u.email)} · 分组：${escHtml(u.groupName || '未分组')} · 当前余币：${escHtml(u.credits)}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <input id="um-from" type="date" value="${escHtml(rng.fromDate || '')}" style="height:28px;padding:0 8px;border-radius:7px;border:1px solid var(--border);background:var(--bg-secondary);color:var(--text-primary);font-size:12px" />
                      <span style="font-size:12px;opacity:.6">至</span>
                      <input id="um-to" type="date" value="${escHtml(rng.toDate || '')}" style="height:28px;padding:0 8px;border-radius:7px;border:1px solid var(--border);background:var(--bg-secondary);color:var(--text-primary);font-size:12px" />
                      <button id="um-apply" type="button" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid var(--accent-pink,#ff2f92);background:transparent;color:var(--accent-pink,#ff2f92);font-size:12px;cursor:pointer">筛选</button>
                      <button id="um-all" type="button" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid var(--border);background:var(--bg-secondary);color:var(--text-primary);font-size:12px;cursor:pointer">全部时间</button>
                      <button id="um-export" type="button" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid var(--border);background:var(--bg-secondary);color:var(--text-primary);font-size:12px;cursor:pointer">导出明细CSV</button>
                      <button id="um-close" type="button" style="height:28px;padding:0 10px;border-radius:7px;border:1px solid var(--border);background:transparent;color:var(--text-primary);font-size:13px;cursor:pointer">✕</button>
                    </div>
                  </div>
                  <div style="padding:14px 18px;overflow:auto;display:flex;flex-direction:column;gap:14px;">
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;">
                      <div style="padding:10px 12px;border-radius:10px;background:var(--bg-secondary);border:1px solid var(--border)"><div style="font-size:11.5px;opacity:.7">期间净消耗</div><div style="font-size:18px;font-weight:700;color:var(--accent-pink,#ff2f92)">${s.netCredits ?? 0} 币</div></div>
                      <div style="padding:10px 12px;border-radius:10px;background:var(--bg-secondary);border:1px solid var(--border)"><div style="font-size:11.5px;opacity:.7">总生成次数</div><div style="font-size:18px;font-weight:700">${s.totalCount ?? 0}</div></div>
                      <div style="padding:10px 12px;border-radius:10px;background:var(--bg-secondary);border:1px solid var(--border)"><div style="font-size:11.5px;opacity:.7">生图 / 视频</div><div style="font-size:18px;font-weight:700">${s.imageCount ?? 0} / ${s.videoCount ?? 0}</div></div>
                      <div style="padding:10px 12px;border-radius:10px;background:var(--bg-secondary);border:1px solid var(--border)"><div style="font-size:11.5px;opacity:.7">成功 / 失败</div><div style="font-size:18px;font-weight:700">${s.doneCount ?? 0} / ${s.failCount ?? 0}</div></div>
                    </div>
                    <div>
                      <div style="font-size:12.5px;font-weight:600;margin-bottom:6px">按模型消耗拆分</div>
                      <table style="width:100%;border-collapse:collapse;font-size:12px">
                        <thead><tr style="border-bottom:1px solid var(--border);text-align:left;opacity:.75"><th style="padding:6px 8px">模型</th><th style="padding:6px 8px">类型</th><th style="padding:6px 8px">总次</th><th style="padding:6px 8px">成功/失败</th><th style="padding:6px 8px">净消耗</th></tr></thead>
                        <tbody>${modelsHtml}</tbody>
                      </table>
                    </div>
                    <div>
                      <div style="display:flex;gap:8px;margin-bottom:8px">
                        <button id="um-tab-gens" type="button" style="height:28px;padding:0 12px;border-radius:8px;border:1px solid var(--accent-pink,#ff2f92);background:color-mix(in srgb,var(--accent-pink,#ff2f92) 14%,transparent);color:var(--accent-pink,#ff2f92);font-size:12px;font-weight:600;cursor:pointer">使用记录（${(d.generations || []).length}）</button>
                        <button id="um-tab-logs" type="button" style="height:28px;padding:0 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-secondary);color:var(--text-primary);font-size:12px;cursor:pointer">积分流水（${(d.creditLogs || []).length}）</button>
                      </div>
                      <div id="um-panel-gens" style="overflow-x:auto">
                        <table style="width:100%;border-collapse:collapse;font-size:12px">
                          <thead><tr style="border-bottom:1px solid var(--border);text-align:left;opacity:.75"><th style="padding:6px 8px">时间</th><th style="padding:6px 8px">类型</th><th style="padding:6px 8px">模型</th><th style="padding:6px 8px">状态</th><th style="padding:6px 8px">消耗</th><th style="padding:6px 8px">提示词摘要</th></tr></thead>
                          <tbody>${gensHtml}</tbody>
                        </table>
                      </div>
                      <div id="um-panel-logs" style="display:none;overflow-x:auto">
                        <table style="width:100%;border-collapse:collapse;font-size:12px">
                          <thead><tr style="border-bottom:1px solid var(--border);text-align:left;opacity:.75"><th style="padding:6px 8px">时间</th><th style="padding:6px 8px">类型</th><th style="padding:6px 8px">变动</th><th style="padding:6px 8px">结余</th><th style="padding:6px 8px">备注/元数据</th></tr></thead>
                          <tbody>${logsHtml}</tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              `;
              document.body.appendChild(wrap);
              wrap.addEventListener('mousedown', (ev) => { if (ev.target === wrap) wrap.remove(); });
              wrap.querySelector('#um-close')?.addEventListener('click', () => wrap.remove());
              wrap.querySelector('#um-apply')?.addEventListener('click', () => {
                const nf = (wrap.querySelector('#um-from') as HTMLInputElement | null)?.value || '';
                const nt = (wrap.querySelector('#um-to') as HTMLInputElement | null)?.value || '';
                void openModal(nf, nt);
              });
              wrap.querySelector('#um-all')?.addEventListener('click', () => void openModal('all', ''));
              wrap.querySelector('#um-tab-gens')?.addEventListener('click', () => {
                (wrap.querySelector('#um-panel-gens') as HTMLElement).style.display = 'block';
                (wrap.querySelector('#um-panel-logs') as HTMLElement).style.display = 'none';
              });
              wrap.querySelector('#um-tab-logs')?.addEventListener('click', () => {
                (wrap.querySelector('#um-panel-gens') as HTMLElement).style.display = 'none';
                (wrap.querySelector('#um-panel-logs') as HTMLElement).style.display = 'block';
              });
              wrap.querySelector('#um-export')?.addEventListener('click', () => {
                const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
                const lines = [
                  ['时间', '类型', '模型', '状态', '消耗(币)', '提示词摘要'].map(esc).join(','),
                  ...(d.generations || []).map((g: any) =>
                    [fmtTime(g.createdAt), g.type === 'video' ? '视频' : '生图', g.model, g.status, g.status === 'failed' ? 0 : g.costCredits, g.prompt].map(esc).join(','),
                  ),
                ];
                const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = `sanhe-user-${u.email || id}-${rng.fromDate || 'all'}.csv`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
              });
            };
            await openModal(fromV, toV);
            return;
          }
          /* 批量改额度：勾选若干用户 → 填增量 → 逐个调接口。
             同样不再要密码；逐条 try/catch，一个失败不影响其余，最后汇总数量。 */
          case 'batch-grant': {
            const picked = [...document.querySelectorAll<HTMLInputElement>('input[data-admin-user-pick]:checked')];
            if (!picked.length) return say('请先勾选要调整的用户', false);
            const amountEl = document.querySelector<HTMLInputElement>('#admin-batch-amount');
            const raw = amountEl?.value ?? '';
            const delta = Number(raw);
            if (!Number.isFinite(delta) || delta === 0) return say('请输入非零数字作为增量', false);
            if (!await askConfirm(`将给选中的 ${picked.length} 个账号每人调整 ${delta > 0 ? '+' : ''}${delta} 积分，确认？`)) return;
            let ok = 0; const failed: string[] = [];
            for (const box of picked) {
              const uid = box.getAttribute('data-admin-user-pick') || '';
              if (!uid) continue;
              try {
                await call(`/api/admin/users/${uid}/credits`, 'POST', { delta }, { quiet: true });
                ok += 1;
              } catch (err) {
                failed.push(`${uid.slice(0, 8)}…`);
                void err;
              }
            }
            say(
              failed.length
                ? `成功 ${ok} 个，失败 ${failed.length} 个（${failed.slice(0, 5).join('、')}）`
                : `已为 ${ok} 个账号各调整 ${delta > 0 ? '+' : ''}${delta} 积分`,
              failed.length === 0,
            );
            break;
          }
          case 'batch-clear': {
            document.querySelectorAll<HTMLInputElement>('input[data-admin-user-pick]').forEach((b) => { b.checked = false; });
            const all = document.querySelector<HTMLInputElement>('input[data-admin-pick-all]');
            if (all) all.checked = false;
            const cnt = document.querySelector<HTMLElement>('[data-admin-pick-count]');
            if (cnt) cnt.textContent = '0';
            say('已清空选择');
            break;
          }
          case 'plan': {
            const raw = await askText('套餐（free / pro / enterprise）', el.dataset.plan ?? 'free');
            if (raw === null) return;
            await call(`/api/admin/users/${id}`, 'PATCH', { plan: raw.trim() });
            break;
          }
          case 'reset-password': {
            const targetEmail = el.dataset.email ?? id;
            const newPwd = await askText(`为 ${targetEmail} 设置新密码（至少 8 位）`, '');
            if (newPwd === null) return;
            if (newPwd.trim().length < 8) return say('新密码长度至少 8 位', false);
            const pwd = await askPassword('输入当前管理员密码以确认重置该用户密码');
            if (pwd === null) return;
            await call(`/api/admin/users/${id}`, 'PATCH', { password: newPwd.trim(), currentPassword: pwd });
            say(`已重置 ${targetEmail} 的密码，旧会话已强制下线`);
            break;
          }
          case 'toggle-admin': {
            const turningOn = el.dataset.on !== '1';
            if (!await askConfirm(`确认${turningOn ? '授予' : '取消'}该用户的管理员身份？`)) return;
            const pwd = await askPassword('输入当前管理员密码以变更管理员身份');
            if (pwd === null) return;
            await call(`/api/admin/users/${id}`, 'PATCH', { isAdmin: turningOn, currentPassword: pwd });
            break;
          }
          case 'role': {
            const role = await askText('角色（superadmin / content / support / finance / auditor）', el.dataset.role ?? 'content');
            if (role === null) return;
            if (!['superadmin', 'content', 'support', 'finance', 'auditor'].includes(role.trim())) return say('角色不合法', false);
            const pwd = await askPassword('输入当前管理员密码以变更管理员角色');
            if (pwd === null) return;
            await call(`/api/admin/users/${id}`, 'PATCH', { adminRole: role.trim(), currentPassword: pwd });
            break;
          }
          case 'team-approve':
            await call(`/api/admin/team-applications/${id}`, 'POST', { action: 'approve' });
            break;
          case 'team-reject':
            await call(`/api/admin/team-applications/${id}`, 'POST', { action: 'reject' });
            break;
          case 'ref-approve':
            await call(`/api/admin/referral-passes/${id}`, 'POST', { action: 'approve' });
            break;
          case 'ref-reject':
            await call(`/api/admin/referral-passes/${id}`, 'POST', { action: 'reject' });
            break;
          case 'gen-codes': {
            const amount = Number((document.getElementById('admin-code-credits') as HTMLInputElement | null)?.value || 100);
            const count = Number((document.getElementById('admin-code-count') as HTMLInputElement | null)?.value || 1);
            const out = await call('/api/admin/codes', 'POST', { amount, count });
            const made = out?.codes?.length ?? out?.created ?? count;
            say(`已生成 ${made} 个兑换码（每个 ${amount} 积分）`);
            router.refresh();
            return;
          }
          case 'del-code': {
            const code = el.dataset.code ?? '';
            if (!await askConfirm(`作废兑换码 ${code}？`)) return;
            await call(`/api/admin/codes/${encodeURIComponent(code)}`, 'DELETE');
            break;
          }
          case 'support-reply': {
            const m = await askText('回复内容');
            if (!m || !m.trim()) return;
            await call(`/api/admin/support/${id}/reply`, 'POST', { message: m.trim() });
            break;
          }
          case 'support-close':
            await call(`/api/admin/support/${id}/close`, 'POST', {});
            break;
          case 'fb-status':
            await call(`/api/admin/feedback/${id}`, 'PATCH', { status: el.dataset.status ?? 'resolved' });
            break;
          case 'gfb-status':
            await call(`/api/admin/gen-feedbacks/${id}`, 'PATCH', { status: el.dataset.status ?? 'resolved' });
            break;
          case 'org-credits': {
            const next = await askText('团队额度（币）', el.dataset.credits ?? '0');
            if (next === null) return;
            const v = Number(next);
            if (!Number.isFinite(v) || v < 0) return say('额度不合法', false);
            await call(`/api/admin/orgs/${id}`, 'PATCH', { credits: v });
            break;
          }
          case 'org-status':
            await call(`/api/admin/orgs/${id}`, 'PATCH', {
              status: el.dataset.status === 'suspended' ? 'active' : 'suspended',
            });
            break;
          case 'create-provider': {
            const name = (document.getElementById('admin-provider-name') as HTMLInputElement | null)?.value.trim();
            const style = (document.getElementById('admin-provider-style') as HTMLSelectElement | null)?.value;
            const baseUrl = (document.getElementById('admin-provider-base') as HTMLInputElement | null)?.value.trim();
            const credentialRef = (document.getElementById('admin-provider-ref') as HTMLInputElement | null)?.value.trim();
            if (!name || !baseUrl) return say('名称与 baseUrl 必填', false);
            await call('/api/admin/providers', 'POST', { name, style, baseUrl, credentialRef: credentialRef || null });
            break;
          }
          case 'test-provider': {
            const row = el.closest('tr');
            const cell = row?.lastElementChild as HTMLElement | null;
            const tip = cell?.querySelector<HTMLElement>('[data-test-tip]');
            const startedAt = performance.now();
            if (tip) { tip.textContent = '测试中…'; tip.style.color = '#8a8a94'; }
            el.setAttribute('data-busy', '1');
            const r = await call(`/api/admin/providers/${id}/test`, 'POST', {}, { quiet: true });
            const ms = Math.round(performance.now() - startedAt);
            const parts = [
              r?.ok ? '✓' : '✗',
              r?.httpStatus ? String(r.httpStatus) : '无响应',
              `${ms}ms`,
              typeof r?.modelCount === 'number' ? `${r.modelCount} 个模型` : null,
              r?.note || null,
            ].filter(Boolean);
            if (tip) {
              tip.textContent = parts.join(' · ');
              tip.style.color = r?.ok ? '#1a8f4c' : '#c62828';
            }
            say(r?.ok ? `连通性正常：${parts.slice(1).join(' · ')}` : `连通性失败：${parts.slice(1).join(' · ')}`, Boolean(r?.ok));
            el.removeAttribute('data-busy');
            refresh = false;
            break;
          }
          case 'toggle-provider':
            await call(`/api/admin/providers/${id}`, 'PATCH', {
              status: el.dataset.status === 'active' ? 'disabled' : 'active',
            });
            break;
          case 'create-site': {
            const slug = (document.getElementById('admin-site-slug') as HTMLInputElement | null)?.value.trim();
            const name = (document.getElementById('admin-site-name') as HTMLInputElement | null)?.value.trim();
            const domain = (document.getElementById('admin-site-domain') as HTMLInputElement | null)?.value.trim();
            if (!slug || !name) return say('slug 与名称为必填', false);
            await call('/api/admin/sites', 'POST', { slug, name, domain: domain || undefined });
            break;
          }
          case 'toggle-site':
            await call(`/api/admin/sites/${id}`, 'PATCH', { status: el.dataset.status === 'disabled' ? 'active' : 'disabled' });
            break;
          case 'rename-site': {
            const next = await askText('站点名称', el.dataset.name ?? '');
            if (next === null || !next.trim()) return;
            await call(`/api/admin/sites/${id}`, 'PATCH', { name: next.trim() });
            break;
          }
          // ---------------- 自有 API：模型定价
          case 'pricing-price': {
            const costRaw = await askText(`成本价（币 / 1K tokens，当前 ${el.dataset.cost ?? '0'}）`, el.dataset.cost ?? '0');
            if (costRaw === null) return;
            const cost = Number(costRaw);
            if (!Number.isFinite(cost) || cost < 0) return say('价格需为非负数', false);
            const sellRaw = await askText(`售价（元 / 1K tokens，当前 ${el.dataset.sell ?? '0'}）`, el.dataset.sell ?? '0');
            if (sellRaw === null) return;
            const sell = Number(sellRaw);
            if (!Number.isFinite(sell) || sell < 0) return say('价格需为非负数', false);
            await call(`/api/admin/model-pricing/${id}`, 'PATCH', { costPrice: cost, sellPrice: sell });
            break;
          }
          case 'pricing-toggle':
            await call(`/api/admin/model-pricing/${id}`, 'PATCH', {
              status: el.dataset.status === 'active' ? 'disabled' : 'active',
            });
            break;
          case 'catalog-load': {
            const host = document.getElementById('admin-catalog-body');
            const providerId = (document.getElementById('admin-catalog-provider') as HTMLInputElement | null)?.value || '';
            if (!host) return;
            if (!providerId) { host.textContent = '先选择一个上游渠道'; return; }
            host.textContent = '拉取中…';
            const payload = (await call(`/api/admin/model-catalog?providerId=${encodeURIComponent(providerId)}`, 'GET', undefined, { quiet: true })) as {
              provider?: { name?: string }; reachable?: boolean; note?: string;
              models?: Array<{ upstreamModel: string; name?: string; outputTypes?: string[]; pricing?: { id: string; alias: string; costPrice: number; sellPrice: number; status: string } | null }>;
            };
            const rows = payload?.models || [];
            host.innerHTML = '';
            const hint = document.createElement('div');
            hint.style.cssText = 'margin:2px 0 10px;font-size:12px;color:#8a8a94';
            hint.textContent = `${payload?.provider?.name || ''} · ${rows.length} 个模型${payload?.note ? ` · ${payload.note}` : ''}`;
            host.appendChild(hint);
            const wrap = document.createElement('div');
            wrap.style.cssText = 'max-height:560px;overflow:auto;border:1px solid var(--border-subtle);border-radius:10px';
            host.appendChild(wrap);
            const bar = document.createElement('div');
            bar.style.cssText = 'display:flex;gap:8px;align-items:center;padding:0 2px 10px;font-size:12px';
            bar.innerHTML = `<label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" id="catalog-all"> 全选</label>` +
              `<span id="catalog-cat-slot"></span>` +
              `<input id="catalog-bulk-price" type="number" step="0.1" min="0" value="0.8" style="width:80px;height:28px;border:1px solid var(--border);border-radius:6px;padding:0 6px;background:var(--bg-secondary);color:var(--text-primary)" title="网页端价格（币/次）">` +
              `<input id="catalog-bulk-prefix" type="text" placeholder="名称前缀（可空）" style="width:130px;height:28px;border:1px solid var(--border);border-radius:6px;padding:0 6px;background:var(--bg-secondary);color:var(--text-primary)" title="导入后的名称：前缀 + 上游 id；留空则用可读化的 id">` +
              `<label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" id="catalog-bulk-pretty" checked> 可读名称</label>` +
              `<button data-admin="catalog-import-bulk" style="padding:5px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-secondary);color:var(--text-primary);cursor:pointer">批量加入前端</button>` +
              `<span style="color:var(--text-secondary)">勾选未上架的模型，按统一位置和价格导入</span>`;
            const table = document.createElement('table');
            table.style.cssText = 'width:100%;border-collapse:collapse;font-size:12.5px';
            table.innerHTML = '<thead><tr>' + ['上游模型', '类型', '对外别名', '成本', '售价', '状态', '操作']
              .map((h) => `<th style="position:sticky;top:0;z-index:1;text-align:left;padding:8px 10px;background:var(--bg-secondary);border-bottom:1px solid var(--border-subtle);font-weight:600;color:var(--text-secondary)">${h}</th>`).join('') + '</tr></thead>';
            const tbody = document.createElement('tbody');
            const slug = (value: string) => ('sanhe-' + value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')).slice(0, 64).replace(/-+$/g, '');
            const kindOf = (m: any) => {
              const s = `${m.upstreamModel} ${(m.outputTypes || []).join(' ')}`.toLowerCase();
              if (/video|veo|kling|sora|seedance|pika|luma|\bwan\d|\bh3\b/.test(s)) return 'video';
              if (/image|flux|stable-diffusion|\bsd[-_]|dall|banana|imagen|midjourney|\bmj[-_]|gpt-image/.test(s)) return 'image';
              if (/audio|\btts\b|music|voice|eleven/.test(s)) return 'audio';
              return 'text';
            };
            const unitOf = (m: any) => (kindOf(m) === 'video' ? 'second' : kindOf(m) === 'image' ? 'image' : '1k_tokens');
            const kindLabel = (k: string) => (k === 'video' ? '视频' : k === 'image' ? '图片' : k === 'audio' ? '音频' : '文本');
            for (const m of rows) {
              const tr = document.createElement('tr');
              tr.style.borderBottom = '1px solid #f1f1f4';
              const td = (html: string) => {
                const c = document.createElement('td');
                c.style.cssText = 'padding:6px 10px;vertical-align:middle';
                c.innerHTML = html;
                tr.appendChild(c);
                return c;
              };
              td(`${m.pricing ? '' : `<input type="checkbox" data-pick="${m.upstreamModel}" style="margin-right:6px">`}<span title="${m.upstreamModel}">${m.name && m.name !== m.upstreamModel ? m.name : m.upstreamModel}</span>${m.name && m.name !== m.upstreamModel ? `<div style="font-size:11px;color:#9a9aa4">${m.upstreamModel}</div>` : ''}`);
              td(kindLabel(kindOf(m)));
              if (m.pricing) {
                td(`<code>${m.pricing.alias}</code>`);
                td(String(m.pricing.costPrice));
                td(`<strong style="color:var(--accent-pink)">${m.pricing.sellPrice}</strong>`);
                td(m.pricing.status === 'active' ? '启用' : '停用');
                td(`<span style="display:inline-flex;gap:6px"><button data-admin="pricing-price" data-id="${m.pricing.id}" data-cost="${m.pricing.costPrice}" data-sell="${m.pricing.sellPrice}">改价</button><button data-admin="pricing-toggle" data-id="${m.pricing.id}" data-status="${m.pricing.status}">${m.pricing.status === 'active' ? '停用' : '启用'}</button></span>`);
              } else {
                td(`<input data-k="alias" value="${slug(m.upstreamModel)}" style="width:190px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-secondary);color:var(--text-primary)" />`);
                td(`<input data-k="cost" value="0" style="width:64px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-secondary);color:var(--text-primary)" />`);
                td(`<input data-k="sell" value="0" style="width:64px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--bg-secondary);color:var(--text-primary)" />`);
                td('未上架');
                td(`<span style="display:inline-flex;gap:6px"><button data-admin="catalog-publish" data-provider="${providerId}" data-upstream="${m.upstreamModel}" data-unit="${unitOf(m)}">上架</button><button data-admin="catalog-import" data-upstream="${m.upstreamModel}" data-name="${(m.name || m.upstreamModel).replace(/"/g, '&quot;')}">加入前端</button></span>`);
              }
              for (const b of Array.from(tr.querySelectorAll('button'))) {
                b.style.cssText = 'padding:4px 10px;border:1px solid var(--border);border-radius:6px;background:var(--bg-secondary);color:var(--text-primary);font-size:12px;cursor:pointer';
              }
              tbody.appendChild(tr);
            }
            table.appendChild(tbody);
            wrap.appendChild(bar);
            {
              const slot = bar.querySelector('#catalog-cat-slot');
              if (slot) {
                mountAdminMiniSelect(slot as HTMLElement, 'catalog-bulk-cat', [
                  { value: 'image', label: '图像生成' },
                  { value: 'video', label: '视频生成' },
                  { value: 'audio', label: '语音生成' },
                  { value: 'assistant', label: 'AI 助手' },
                  { value: 'hidden', label: '不展示' },
                ], 'image');
              }
            }
            wrap.appendChild(table);
            (bar.querySelector('#catalog-all') as HTMLInputElement | null)?.addEventListener('change', (e) => {
              const on = (e.target as HTMLInputElement).checked;
              wrap.querySelectorAll<HTMLInputElement>('input[data-pick]').forEach((box) => { box.checked = on; });
            });
            refresh = false;
            break;
          }
          case 'catalog-import-bulk': {
            const barEl = el.closest('div');
            const cat = (document.getElementById('catalog-bulk-cat') as HTMLSelectElement | null)?.value || 'image';
            const price = Number((document.getElementById('catalog-bulk-price') as HTMLInputElement | null)?.value || '0.8');
            if (!Number.isFinite(price) || price < 0) return say('价格需为非负数字', false);
            const picks = Array.from(document.querySelectorAll<HTMLInputElement>('#admin-catalog-body input[data-pick]'))
              .filter((box) => box.checked)
              .map((box) => box.dataset.pick || '')
              .filter(Boolean);
            if (!picks.length) return say('先勾选要导入的模型', false);
            if (!await askConfirm(`把选中的 ${picks.length} 个模型加入前端（位置 ${cat}，价格 ${price} 币）？`)) return;
            await call('/api/admin/model-catalog/import-batch', 'POST', {
              category: cat, priceCredits: price, models: picks,
              namePrefix: (document.getElementById('catalog-bulk-prefix') as HTMLInputElement | null)?.value || '',
              prettyNames: Boolean((document.getElementById('catalog-bulk-pretty') as HTMLInputElement | null)?.checked),
            });
            (document.querySelector('[data-admin="catalog-load"]') as HTMLElement | null)?.click();
            refresh = false;
            break;
          }
          case 'catalog-import': {
            // 把上游模型放进站内目录，并选择它出现在前端的哪个下拉
            const upstream = el.dataset.upstream || '';
            const rawName = el.dataset.name || upstream;
            const name = await askText('前端显示名称', rawName);
            if (name === null) return;
            const cat = await askText('展示位置：image / video / audio / assistant / hidden', 'image');
            if (cat === null) return;
            if (!['image', 'video', 'audio', 'assistant', 'hidden'].includes(cat.trim())) {
              return say('展示位置只能是 image / video / audio / assistant / hidden', false);
            }
            const price = await askText('网页端价格（币，按次）', '0.8');
            if (price === null) return;
            const p = Number(price);
            if (!Number.isFinite(p) || p < 0) return say('价格需为非负数字', false);
            await call('/api/admin/model-catalog/import', 'POST', {
              upstreamModel: upstream,
              name: name.trim() || upstream,
              category: cat.trim(),
              priceCredits: p,
            });
            (document.querySelector('[data-admin="catalog-load"]') as HTMLElement | null)?.click();
            refresh = false;
            break;
          }
          case 'catalog-publish': {
            const tr = el.closest('tr');
            const alias = (tr?.querySelector('[data-k="alias"]') as HTMLInputElement | null)?.value.trim() || '';
            const cost = (tr?.querySelector('[data-k="cost"]') as HTMLInputElement | null)?.value.trim() || '0';
            const sell = (tr?.querySelector('[data-k="sell"]') as HTMLInputElement | null)?.value.trim() || '0';
            if (!alias) return say('对外别名必填', false);
            if (!/^\d+(\.\d+)?$/.test(cost) || !/^\d+(\.\d+)?$/.test(sell)) return say('成本与售价需要是数字', false);
            await call('/api/admin/model-catalog/publish', 'POST', {
              providerId: el.dataset.provider,
              upstreamModel: el.dataset.upstream,
              alias,
              unit: el.dataset.unit,
              costPrice: Number(cost),
              sellPrice: Number(sell),
            });
            (document.querySelector('[data-admin="catalog-load"]') as HTMLElement | null)?.click();
            refresh = false;
            break;
          }
          // ---------------- 自有 API：Key 配额
          case 'key-cap': {
            const current = el.dataset.cap && el.dataset.cap !== 'null' ? el.dataset.cap : '';
            const next = await askText('每日调用上限（留空 = 不限）', current);
            if (next === null) return;
            const trimmed = next.trim();
            if (trimmed && !/^\d+$/.test(trimmed)) return say('上限需要是正整数，或留空表示不限', false);
            await call(`/api/admin/api-keys/${id}`, 'PATCH', { dailyCap: trimmed ? Number(trimmed) : null });
            break;
          }
          case 'revoke-key': {
            if (!await askConfirm('撤销这把 API 密钥？')) return;
            await call(`/api/admin/api-keys/${id}/revoke`, 'POST', {});
            break;
          }
          case 'delete-key': {
            if (!await askConfirm('彻底删除这条已撤销的密钥记录？删除后不可恢复。')) return;
            await call(`/api/admin/api-keys/${id}`, 'DELETE');
            break;
          }
          case 'purge-keys': {
            if (!await askConfirm('清理所有已撤销的密钥记录？删除后不可恢复，仍有效的密钥不受影响。')) return;
            const out = await call('/api/admin/api-keys/purge-revoked', 'POST', {});
            say(`已清理 ${out?.deleted ?? 0} 条已撤销密钥`);
            router.refresh();
            return;
          }
          // ---------------- 扫码充值
          case 'payment-qr-save': {
            const val = (sel: string) => (document.querySelector<HTMLInputElement>(sel)?.value ?? '').trim();
            await call('/api/admin/payment-qr', 'POST', {
              pay_wechat_qr: val('#pay_wechat_qr'),
              pay_wechat_name: val('#pay_wechat_name'),
              pay_alipay_qr: val('#pay_alipay_qr'),
              pay_alipay_name: val('#pay_alipay_name'),
              pay_note: val('#pay_note'),
            });
            break;
          }
          case 'payment-confirm': {
            if (!await askConfirm('确认这笔订单已到账？确认后会立即给用户加币。')) return;
            const out = await call(`/api/admin/payment-orders/${id}/confirm`, 'POST', {});
            say(`已确认到账，用户余额 ${out?.balance ?? '—'}`);
            router.refresh();
            return;
          }
          case 'payment-reject': {
            if (!await askConfirm('驳回这笔订单？订单会被标记为已取消，不会加币。')) return;
            await call(`/api/admin/payment-orders/${id}/reject`, 'POST', {});
            break;
          }
          case 'mail-test': {
            const to = await askText('测试邮件发到哪个邮箱？', '');
            if (!to) return;
            const r = await call('/api/admin/mail-test', 'POST', { to });
            const tip = document.getElementById('admin-mail-tip');
            if (tip) tip.textContent = `✓ ${r.to} · ${r.host}:${r.port} · TLS ${r.secure ? '开' : '关'}`;
            break;
          }
          default:
            refresh = false;
        }
        if (refresh) {
          say('操作成功');
          router.refresh();
        }
      } catch (err: any) {
        say(`失败：${err?.message || err}`, false);
      }
    };

    // 用户表搜索（客户端过滤当前页）
    const search = document.getElementById('admin-user-search') as HTMLInputElement | null;
    const onSearch = () => {
      const q = (search?.value ?? '').toLowerCase().trim();
      document.querySelectorAll<HTMLElement>('tbody tr').forEach((tr) => {
        tr.hidden = !!q && !(tr.textContent ?? '').toLowerCase().includes(q);
      });
    };
    search?.addEventListener('input', onSearch);

    // 审计日志筛选（操作者 / 动作 / 目标 / 详情，客户端过滤当前页）
    const audit = document.getElementById('admin-audit-filter') as HTMLInputElement | null;
    const onAudit = () => {
      const q = (audit?.value ?? '').toLowerCase().trim();
      document.querySelectorAll<HTMLElement>('tbody tr').forEach((tr) => {
        tr.hidden = !!q && !(tr.textContent ?? '').toLowerCase().includes(q);
      });
    };
    audit?.addEventListener('input', onAudit);

    // 收款码上传：文件 → /api/upload → 回填地址与预览
    const onFile = async (e: Event) => {
      const input = e.target as HTMLInputElement;
      const method = input?.dataset?.adminFile;
      if (!method || !input.files?.length) return;
      const file = input.files[0];
      if (!file.type.startsWith('image/')) return say('请选择图片文件', false);
      if (file.size > 4 * 1024 * 1024) return say('图片请小于 4MB', false);
      try {
        say('上传中…');
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        const data = (await res.json().catch(() => ({}))) as any;
        if (!res.ok || !data?.url) throw new Error(data?.error || `HTTP ${res.status}`);
        const urlInput = document.getElementById(`pay_${method}_qr`) as HTMLInputElement | null;
        if (urlInput) urlInput.value = data.url;
        const preview = document.querySelector<HTMLImageElement>(`[data-admin-qr-preview="${method}"]`);
        if (preview) {
          preview.src = data.url;
          preview.style.display = 'block';
        }
        document.querySelector(`[data-admin-qr-empty="${method}"]`)?.remove();
        say('上传成功，记得点「保存收款设置」');
      } catch (err: any) {
        say(`上传失败：${err?.message || err}`, false);
      }
    };
    document.addEventListener('change', onFile, true);

    /* 用户页批量改额度：维护「全选」与「已选 N 人」的联动。
       这个页面是服务端组件 + DOM 委托，所以计数只能手动写回 DOM。 */
    const onPickChange = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (!t) return;
      const boxes = [...document.querySelectorAll<HTMLInputElement>('input[data-admin-user-pick]')];
      if (t.matches('input[data-admin-pick-all]')) {
        const on = t.checked;
        boxes.forEach((b) => { b.checked = on; });
      } else if (!t.matches('input[data-admin-user-pick]')) {
        return;
      }
      const checked = boxes.filter((b) => b.checked).length;
      const cnt = document.querySelector<HTMLElement>('[data-admin-pick-count]');
      if (cnt) cnt.textContent = String(checked);
      const all = document.querySelector<HTMLInputElement>('input[data-admin-pick-all]');
      if (all) all.checked = boxes.length > 0 && checked === boxes.length;
    };
    document.addEventListener('change', onPickChange, true);

    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('change', onFile, true);
      document.removeEventListener('change', onPickChange, true);
      search?.removeEventListener('input', onSearch);
      audit?.removeEventListener('input', onAudit);
    };
  }, [router, tab]);

  return null;
}
