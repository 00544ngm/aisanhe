'use client';

import { showToast } from '@/components/app/Toast';
import { consumeMediaHandoff } from '@/lib/media-handoff';
import * as React from 'react';
import { buildInputs, pickModel, type CatalogModel } from './GenerateFlow';

type ControlState = { modelId: string; inputs: Record<string, unknown>; count: number };

declare global {
  interface Window {
    __generateControls?: ControlState;
  }
}

export function GenerateControls({ models, tool = null, intent = null }: { models: CatalogModel[]; tool?: string | null; intent?: string | null }) {
  React.useEffect(() => {
    const main = document.querySelector('main.app-shell-main');
    if (!main || !models.length) return;
    const want = tool === 'upscale' ? 'video-upscaler' : tool === 'depth' ? 'video-depth' : intent;
    const activeTab = () => [...main.querySelectorAll<HTMLElement>('.generate-media-tab')].find((tab) => tab.classList.contains('is-active'))?.textContent?.trim() || '视频';
    const initial = pickModel(models, activeTab(), want);
    if (!initial) return;

    const tabKind = () => {
      const tab = activeTab();
      return /音频|audio/i.test(tab) ? 'audio' : /图片|图像|image/i.test(tab) ? 'image' : 'video';
    };
    const prefsKey = () => `wangpai.generate.prefs.${tabKind()}`;

    const state: ControlState = { modelId: initial.id, inputs: {}, count: 1 };
    const resetInputs = (model: CatalogModel) => {
      const { prompt: _prompt, ...inputs } = buildInputs(model, '');
      state.inputs = inputs;
    };
    resetInputs(initial);

    // 恢复上次记住的模型 / 比例 / 画质 / 数量（仅在未指定 tool/intent 且模型仍在当前 tab 下时生效）
    if (!want) {
      try {
        const raw = localStorage.getItem(prefsKey());
        if (raw) {
          const saved = JSON.parse(raw) as Partial<ControlState>;
          const tabModels = models.filter((model) => {
            const manual = (model as { category?: string | null }).category;
            if (manual === 'hidden') return false;
            if (manual) return manual === tabKind();
            const caps = (model.capabilities || []).join(' ').toLowerCase();
            const mk = /audio|music|voice|speech|tts/.test(caps) ? 'audio' : /video/.test(caps) ? 'video' : 'image';
            return mk === tabKind();
          });
          const hit = saved.modelId ? tabModels.find((m) => m.id === saved.modelId) : null;
          if (hit) {
            state.modelId = hit.id;
            resetInputs(hit);
          }
          if (saved.inputs && typeof saved.inputs === 'object') {
            for (const [k, v] of Object.entries(saved.inputs)) {
              if (k in state.inputs && v !== undefined && v !== null && v !== '') {
                state.inputs[k] = v;
              }
            }
          }
          if (typeof saved.count === 'number' && saved.count >= 1 && saved.count <= 8) {
            state.count = Math.round(saved.count);
          }
        }
      } catch {
        /* 隐私模式或旧格式忽略 */
      }
    }
    window.__generateControls = state;

    const emit = () => {
      try {
        localStorage.setItem(prefsKey(), JSON.stringify({
          modelId: state.modelId,
          inputs: state.inputs,
          count: state.count,
        }));
      } catch { /* ignore */ }
      document.dispatchEvent(new Event('generate:controls-change'));
    };

    // 接收跨模块流转素材（例如从图像生成页点「图生视频」跳过来的参考图）
    const handoffKind = tabKind();
    if (handoffKind === 'video' || handoffKind === 'image') {
      const handoff = consumeMediaHandoff(handoffKind);
      if (handoff?.url) {
        window.setTimeout(() => {
          const w = window as unknown as { __referenceInputs?: Record<string, string>; __referenceUrls?: string[] };
          w.__referenceInputs = w.__referenceInputs || {};
          w.__referenceInputs.image_url = handoff.url;
          w.__referenceUrls = w.__referenceUrls || [];
          if (!w.__referenceUrls.includes(handoff.url)) w.__referenceUrls.push(handoff.url);

          const tile = document.querySelector<HTMLElement>('[data-ref-slot-kind^="image_url"]');
          const host = tile?.querySelector<HTMLElement>('label');
          if (host) {
            host.querySelectorAll('[data-ref-thumb]').forEach((n) => n.remove());
            const icon = host.querySelector('svg');
            if (icon) (icon as SVGElement).style.display = 'none';
            host.style.position = 'relative';
            const wrap = document.createElement('div');
            wrap.dataset.refThumb = handoff.url;
            wrap.style.cssText = 'position:absolute;inset:0;border-radius:8px;overflow:hidden;background:#f3f4f6';
            const img = document.createElement('img');
            img.src = handoff.url;
            img.alt = '参考图';
            img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
            wrap.appendChild(img);
            const x = document.createElement('button');
            x.type = 'button';
            x.textContent = '×';
            x.style.cssText = 'position:absolute!important;top:3px!important;right:3px!important;width:16px!important;height:16px!important;min-height:0!important;border:none!important;border-radius:50%!important;background:rgba(17,17,17,.6)!important;color:#fff!important;font-size:11px!important;line-height:16px!important;padding:0!important;cursor:pointer!important;display:flex!important;align-items:center!important;justify-content:center!important';
            x.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              wrap.remove();
              if (icon) (icon as SVGElement).style.display = '';
              if (w.__referenceInputs) delete w.__referenceInputs.image_url;
              window.dispatchEvent(new CustomEvent('prompt-uploads:change', { detail: { count: 0, slots: [] } }));
            });
            wrap.appendChild(x);
            host.appendChild(wrap);
          }
          if (handoff.prompt) {
            const ta = document.querySelector<HTMLElement>('.generate-prompt-textarea');
            if (ta) {
              ta.textContent = handoff.prompt;
              ta.classList.remove('rich-empty');
              ta.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }
          window.dispatchEvent(new CustomEvent('prompt-uploads:change', { detail: { count: 1, slots: ['image_url'] } }));
          showToast(handoffKind === 'video' ? '已自动带入参考图，可直接生成视频' : '已自动带入参考图');
        }, 180);
      }
    }
    const currentModel = () => models.find((model) => model.id === state.modelId) || initial;
    const modelsForTab = () => {
      const tab = activeTab();
      const kind = /音频|audio/i.test(tab) ? 'audio' : /图片|图像|image/i.test(tab) ? 'image' : 'video';
      return models.filter((model) => {
        // 运营手动指定的展示位置优先：hidden 表示四个下拉都不出现
        const manual = (model as { category?: string | null }).category;
        if (manual === 'hidden') return false;
        if (manual) return manual === kind;
        // 没指定位置时按能力推断（与旧行为一致）
        const caps = (model.capabilities || []).join(' ').toLowerCase();
        const modelKind = /audio|music|voice|speech|tts/.test(caps) ? 'audio' : /video/.test(caps) ? 'video' : 'image';
        return modelKind === kind;
      });
    };
    /* 生成页的时长 / 画幅 / 清晰度下拉。
       同样不能用原生 <select>：Chrome on Windows 会忽略 option 样式，
       展开一律是系统浅色列表。这里用 button + 绝对定位面板，和模型弹窗的筛选同一套做法。 */
    type CustomSelect = {
      el: HTMLButtonElement;
      setOptions: (options: Array<{ label: string; value: string }>, value: string) => void;
      getValue: () => string;
    };
    const makeSelect = (host: HTMLElement, label: string, onChange: (value: string) => void): CustomSelect => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mp-trigger mp-trigger-custom';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-haspopup', 'listbox');
      btn.setAttribute('aria-expanded', 'false');
      const valueEl = document.createElement('span');
      valueEl.className = 'mp-trigger-value';
      const caret = document.createElement('span');
      caret.className = 'mp-filter-caret';
      caret.setAttribute('aria-hidden', 'true');
      btn.append(valueEl, caret);
      host.replaceChildren(btn);

      let value = '';
      let items: Array<{ label: string; value: string }> = [];
      let panelEl: HTMLDivElement | null = null;

      const renderValue = () => {
        const hit = items.find((i) => i.value === value);
        valueEl.textContent = hit ? hit.label : (items[0]?.label ?? '');
      };
      const onDocDown = (event: MouseEvent) => {
        const t = event.target as Node | null;
        if (panelEl && t && !panelEl.contains(t) && !btn.contains(t)) closeMenu();
      };
      const onEsc = (event: KeyboardEvent) => {
        if (event.key === 'Escape') { event.stopPropagation(); closeMenu(); }
      };
      function closeMenu() {
        panelEl?.remove();
        panelEl = null;
        btn.setAttribute('aria-expanded', 'false');
        document.removeEventListener('mousedown', onDocDown, true);
        document.removeEventListener('keydown', onEsc, true);
      }
      const openMenu = () => {
        if (panelEl) { closeMenu(); return; }
        panelEl = document.createElement('div');
        panelEl.className = 'mp-filter-panel';
        panelEl.setAttribute('role', 'listbox');
        for (const it of items) {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'mp-filter-row' + (it.value === value ? ' is-active' : '');
          row.setAttribute('role', 'option');
          row.setAttribute('aria-selected', it.value === value ? 'true' : 'false');
          row.textContent = it.label;
          row.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            value = it.value;
            renderValue();
            closeMenu();
            onChange(value);
          });
          panelEl.appendChild(row);
        }
        document.body.appendChild(panelEl);
        const r = btn.getBoundingClientRect();
        const w = panelEl.getBoundingClientRect().width;
        // 空间不够就往上翻，别被视口底部裁掉
        const below = window.innerHeight - r.bottom;
        const h = panelEl.getBoundingClientRect().height;
        panelEl.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
        panelEl.style.top = below < h + 12 ? `${Math.round(Math.max(8, r.top - h - 6))}px` : `${Math.round(r.bottom + 6)}px`;
        btn.setAttribute('aria-expanded', 'true');
        document.addEventListener('mousedown', onDocDown, true);
        document.addEventListener('keydown', onEsc, true);
      };
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        openMenu();
      });

      return {
        el: btn,
        setOptions: (options, nextValue) => {
          const signature = JSON.stringify(options);
          if (signature !== btn.dataset.signature) {
            items = options.slice();
            btn.dataset.signature = signature;
          }
          value = nextValue;
          renderValue();
        },
        getValue: () => value,
      };
    };
    const makePicker = (host: HTMLElement, label: string, onChange: (value: string) => void) => {
      if (!document.getElementById('mp-picker-style')) {
        const style = document.createElement('style');
        style.id = 'mp-picker-style';
        style.textContent = [
          '.mp-picker{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:36px;padding:0 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-secondary);color:var(--text-primary);font-size:13px;cursor:pointer;text-align:left;transition:border-color .15s,box-shadow .15s,background .15s}',
          '.mp-picker:hover{border-color:var(--accent-pink-line);background:var(--bg-card-hover)}',
          '.mp-picker[aria-expanded="true"]{border-color:var(--accent-pink);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent-pink) 15%,transparent)}',
          '.mp-picker-value{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
          '.mp-picker-caret{flex:0 0 auto;color:var(--text-muted);font-size:10px}',
          '.mp-picker-panel{position:fixed;z-index:9999;background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:12px;box-shadow:var(--shadow-md);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:6px}',
          '.mp-picker-panel::-webkit-scrollbar{width:6px}',
          '.mp-picker-panel::-webkit-scrollbar-thumb{background:var(--overlay-20);border-radius:3px}',
          '.mp-picker-panel::-webkit-scrollbar-track{background:transparent}',
          '.mp-picker-row{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:8px;cursor:pointer;font-size:13px;color:var(--text-primary)}',
          '.mp-picker-row:hover{background:var(--bg-card-hover)}',
          '.mp-picker-row[aria-selected="true"]{background:color-mix(in srgb,var(--accent-pink) 12%,var(--bg-elevated))}',
          '.mp-picker-price{flex:0 0 auto;min-width:86px;font-weight:700;color:var(--accent-pink);font-variant-numeric:tabular-nums}',
          '.mp-picker-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
          '.mp-badge{display:inline-block;margin-left:6px;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:600;line-height:1.4;letter-spacing:.2px;vertical-align:1px;white-space:nowrap}',
          '.mp-badge[data-tone="hot"]{color:#fff;background:var(--accent-pink,#ff58ae)}',
          '.mp-badge[data-tone="promo"]{color:#ff9f43;background:color-mix(in srgb,#ff9f43 16%,transparent);border:1px solid color-mix(in srgb,#ff9f43 45%,transparent)}',
          '.mp-badge[data-tone="pick"]{color:#e8b923;background:color-mix(in srgb,#e8b923 14%,transparent);border:1px solid color-mix(in srgb,#e8b923 40%,transparent)}',
          '.mp-picker-check{flex:0 0 auto;color:var(--accent-pink);font-weight:700}',
          '.mp-picker-tip{position:fixed;z-index:10000;max-width:360px;padding:6px 9px;border-radius:8px;background:var(--text-primary);color:var(--bg-primary);font-size:12px;line-height:1.5;box-shadow:var(--shadow-md);pointer-events:none}',
        ].join('\n');
        document.head.appendChild(style);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mp-picker';
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-haspopup', 'listbox');
      button.setAttribute('aria-expanded', 'false');
      const valueEl = document.createElement('span');
      valueEl.className = 'mp-picker-value';
      const caret = document.createElement('span');
      caret.className = 'mp-picker-caret';
      caret.textContent = '▼';
      button.append(valueEl, caret);
      host.replaceChildren(button);

      let options: Array<{ label: string; value: string; price?: string; tags?: string[]; kind?: string; route?: string; badge?: string; badgeTone?: string }> = [];
      let current = '';
      let panel: HTMLDivElement | null = null;
      let backdrop: HTMLDivElement | null = null;
      let query = '';
      let filterProvider = '';
      let filterFeat = '';
      let filterKind = '';
      let sortMode = '';

      /* 弹窗跟着「滚动 / 窗口尺寸变化」关闭，避免它跟页面内容脱节。
         但有两种情况不能关：
           1) 滚动发生在弹窗内部（用户在翻列表）
           2) 刚点过筛选下拉 —— 筛完列表会从几十行变几行，页面高度骤降会触发一次
              window 级 scroll，以前就被这个误判成"页面滚了"，于是选中一个筛选项
              整个模型弹窗直接消失。
         用一个短时间窗忽略这种"由我们自己的 DOM 变化引起的滚动"。 */
      let ignoreScrollUntil = 0;
      const onViewportChange = (event: Event) => {
        if (event.type === 'scroll') {
          if (Date.now() < ignoreScrollUntil) return;
          if (document.querySelector('.mp-filter-panel')) return;   // 筛选面板开着时别关
          if (panel && panel.contains(event.target as Node)) return;
        }
        close();
      };
      let tip: HTMLDivElement | null = null;
      const hideTip = () => {
        if (tip) tip.remove();
        tip = null;
      };
      const showTip = (row: HTMLElement, text: string) => {
        hideTip();
        tip = document.createElement('div');
        tip.className = 'mp-picker-tip';
        tip.textContent = text;
        document.body.appendChild(tip);
        const rowRect = row.getBoundingClientRect();
        const tipRect = tip.getBoundingClientRect();
        const belowTop = rowRect.bottom + 6;
        const top = belowTop + tipRect.height > window.innerHeight - 8 ? rowRect.top - tipRect.height - 6 : belowTop;
        tip.style.top = `${Math.max(8, top)}px`;
        tip.style.left = `${Math.max(8, Math.min(rowRect.left, window.innerWidth - tipRect.width - 8))}px`;
      };
      /* 自定义筛选下拉的关闭器：弹窗关闭时要一并收掉，否则会残留在 body 上 */
      const filterClosers: Array<() => void> = [];
      /* 选完筛选项的一小段时间内，拒绝任何来源的 close()。
         原因：选中筛选项会重建列表（几十行 → 几行），页面高度骤降会触发 scroll、
         间接触发过几次"点外部就关"。调用栈在压缩后不可靠，与其逐个堵，
         不如在这里加一道时间窗守卫 —— 300ms 足够让这一轮事件走完。 */
      let suppressCloseUntil = 0;
      const close = (restoreFocus = false) => {
        if (Date.now() < suppressCloseUntil) return;
        hideTip();
        filterClosers.forEach((fn) => fn());
        const hadFocus = Boolean(panel && panel.contains(document.activeElement));
        if (panel) panel.remove();
        if (backdrop) backdrop.remove();
        panel = null;
        backdrop = null;
        query = '';
        filterFeat = '';
        filterKind = '';
        button.setAttribute('aria-expanded', 'false');
        window.removeEventListener('scroll', onViewportChange, true);
        window.removeEventListener('resize', onViewportChange);
        if (restoreFocus || hadFocus) button.focus({ preventScroll: true });
      };
      const renderRows = () => {
        // 重建列表会改变页面高度、触发一次 window scroll，先屏蔽掉，避免误关弹窗
        ignoreScrollUntil = Date.now() + 400;
        if (!panel) return;
        // 目录里的 capabilities 是 text-to-image / images-to-image / mixed-to-video 这类技术标签，
        // 悬停时翻成中文看一眼就懂
        const tagLabel = (raw: string) => {
          const s = String(raw).toLowerCase();
          if (/images?-to-image|image-to-image/.test(s)) return '图生图';
          if (/text-to-image/.test(s)) return '文生图';
          if (/to-video|video/.test(s)) return '视频';
          if (/audio|tts|music|voice/.test(s)) return '音频';
          return String(raw);
        };
        const list = panel.querySelector('.mp-modal-list') || panel;
        // 特性筛选：目录里 capabilities 是 text-to-image / images-to-image / mixed-to-video 这类技术标签，
        // 名称里还带着 Fast / Turbo / Pro 之类的版本词，两边一起匹配才对得上用户看到的「参考图 / 快速 / 高清」
        const featMatch = (tags?: string[], label = '') => {
          if (!filterFeat) return true;
          const text = `${(tags ?? []).join(' ')} ${label}`.toLowerCase();
          if (filterFeat === '参考图') return /to-image|image-to|images-to|reference|refer|参考|图生/.test(text);
          if (filterFeat === '快速') return /fast|turbo|lite|flash|快速/.test(text);
          if (filterFeat === '高清') return /4k|2k|\bhd\b|pro|upscale|超分|高清/.test(text);
          return text.includes(filterFeat.toLowerCase());
        };
        let visible = options.slice();
        if (query) visible = visible.filter((o) => o.label.toLowerCase().includes(query));
        if (filterProvider) visible = visible.filter((o) => (o.route || '') === filterProvider);
        if (filterFeat) visible = visible.filter((o) => featMatch(o.tags, o.label));
        if (filterKind) visible = visible.filter((o) => (o.kind || '') === filterKind);
        const priceNum = (p?: string) => {
          const m = p ? /([\d.]+)/.exec(p) : null;
          return m ? Number(m[1]) : 0;
        };
        if (sortMode === 'name') visible.sort((a, b) => a.label.localeCompare(b.label));
        if (sortMode === 'nameDesc') visible.sort((a, b) => b.label.localeCompare(a.label));
        if (sortMode === 'price') visible.sort((a, b) => priceNum(a.price) - priceNum(b.price));
        list.replaceChildren(...visible.map((option) => {
          const row = document.createElement('div');
          row.className = 'mp-picker-row';
          row.setAttribute('role', 'option');
          row.tabIndex = -1;
          row.setAttribute('aria-selected', String(option.value === current));
          row.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              row.click();
            }
          });
          const price = document.createElement('span');
          price.className = 'mp-picker-price';
          price.textContent = option.price || '';
          const name = document.createElement('span');
          name.className = 'mp-picker-name';
          name.textContent = option.label;
          name.title = option.label;
          /* 推荐标：热销 / 活动 / 精选，跟在模型名后面 */
          if (option.badge) {
            const badge = document.createElement('span');
            badge.className = 'mp-badge';
            badge.dataset.tone = option.badgeTone || 'hot';
            badge.textContent = option.badge;
            name.append(badge);
          }
          const check = document.createElement('span');
          check.className = 'mp-picker-check';
          check.textContent = option.value === current ? '✓' : '';
          row.append(price, name, check);
          row.addEventListener('mouseenter', () => {
            const extra = (option.tags ?? []).slice(0, 3).map(tagLabel).filter(Boolean).join(' / ');
            if (extra) showTip(row, `${option.label} · ${extra}`);
            else if (name.scrollWidth > name.clientWidth) showTip(row, option.label);
          });
          row.addEventListener('mouseleave', hideTip);
          row.addEventListener('click', () => {
            current = option.value;
            valueEl.textContent = option.price ? `${option.price} · ${option.label}` : option.label;
            valueEl.title = valueEl.textContent || '';
            close();
            onChange(option.value);
          });
          return row;
        }));
      };
      const open = () => {
        if (panel) { close(); return; }
        backdrop = document.createElement('div');
        backdrop.className = 'mp-backdrop';
        /* 点遮罩关闭弹窗 —— 但筛选下拉面板是浮在 body 上的独立层，
           点它里面的选项时不能算"点了遮罩"，否则选一个筛选项整个弹窗就没了。 */
        backdrop.addEventListener('click', (event) => {
          const t = event.target as Element | null;
          if (t && typeof t.closest === 'function' && t.closest('.mp-filter-panel')) return;
          close();
        });
        document.body.appendChild(backdrop);

        panel = document.createElement('div');
        panel.className = 'mp-picker-panel mp-picker-modal';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-label', '模型');

        const head = document.createElement('div');
        head.className = 'mp-modal-head';
        const title = document.createElement('span');
        title.className = 'mp-modal-title';
        title.textContent = '模型';
        const search = document.createElement('input');
        search.className = 'mp-modal-search';
        search.type = 'search';
        search.placeholder = '搜索模型';
        search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); renderRows(); });
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'mp-modal-close';
        closeBtn.setAttribute('aria-label', '关闭');
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => close());
        head.append(title);

        /* 自定义筛选下拉。
           不用原生 <select>：Chrome 在 Windows 上会忽略 option 的 background/color，
           color-scheme 也只能让展开列表变灰，做不出和界面一致的深色。
           这里用 button + 绝对定位面板，跟模型列表同一套深色风格。 */
        const makeFilter = (
          opts: {
            all: string;
            items: () => Array<{ label: string; value: string }>;
            onChange: (value: string) => void;
          },
        ) => {
          let value = '';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mp-filter-btn';
          btn.setAttribute('aria-haspopup', 'listbox');
          btn.setAttribute('aria-expanded', 'false');
          const labelEl = document.createElement('span');
          const caret = document.createElement('span');
          caret.className = 'mp-filter-caret';
          caret.setAttribute('aria-hidden', 'true');
          btn.append(labelEl, caret);
          head.appendChild(btn);

          let panelEl: HTMLDivElement | null = null;
          const renderLabel = () => {
            const hit = opts.items().find((i) => i.value === value);
            labelEl.textContent = hit ? hit.label : opts.all;
          };
          const closeMenu = () => {
            panelEl?.remove();
            panelEl = null;
            btn.setAttribute('aria-expanded', 'false');
            document.removeEventListener('mousedown', onDocDown, true);
            document.removeEventListener('keydown', onEsc, true);
          };
          const onDocDown = (event: MouseEvent) => {
            const t = event.target as Node | null;
            if (panelEl && t && !panelEl.contains(t) && !btn.contains(t)) closeMenu();
          };
          const onEsc = (event: KeyboardEvent) => {
            if (event.key === 'Escape') { event.stopPropagation(); closeMenu(); }
          };
          const openMenu = () => {
            if (panelEl) { closeMenu(); return; }
            const items = opts.items();
            panelEl = document.createElement('div');
            panelEl.className = 'mp-filter-panel';
            panelEl.setAttribute('role', 'listbox');
            for (const it of items) {
              const row = document.createElement('button');
              row.type = 'button';
              row.className = 'mp-filter-row' + (it.value === value ? ' is-active' : '');
              row.setAttribute('role', 'option');
              row.setAttribute('aria-selected', it.value === value ? 'true' : 'false');
              row.textContent = it.label;
              row.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                suppressCloseUntil = Date.now() + 300;   // 见 close() 里的守卫说明
                value = it.value;
                renderLabel();
                closeMenu();
                opts.onChange(value);
              });
              panelEl.appendChild(row);
            }
            /* 关键：面板挂进模型弹窗内部，而不是 document.body。
               挂 body 时它是独立的一层，点击选项的后续事件容易和遮罩/滚动监听打架
               （现象就是"选一个筛选项，整个模型弹窗消失"）。
               放进弹窗内部后，事件天然被弹窗吞掉，层级也简单了。 */
            const host = panel;
            if (!host) return;
            host.appendChild(panelEl);
            const r = btn.getBoundingClientRect();
            const pr = host.getBoundingClientRect();
            const w = panelEl.getBoundingClientRect().width;
            const h = panelEl.getBoundingClientRect().height;
            panelEl.style.position = 'absolute';
            panelEl.style.left = `${Math.max(8, Math.min(r.left - pr.left, pr.width - w - 8))}px`;
            /* 弹窗容器是 overflow:hidden，向下展开超出就会被裁掉。
               下方空间不够时改成向上翻，盖住按钮上方。 */
            const spaceBelow = pr.bottom - r.bottom;
            panelEl.style.top = spaceBelow < h + 12
              ? `${Math.round(Math.max(8, r.top - pr.top - h - 6))}px`
              : `${Math.round(r.bottom - pr.top + 6)}px`;
            btn.setAttribute('aria-expanded', 'true');
            document.addEventListener('mousedown', onDocDown, true);
            document.addEventListener('keydown', onEsc, true);
          };
          btn.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            openMenu();
          });
          renderLabel();
          filterClosers.push(closeMenu);
          return {
            refresh: renderLabel,
            reset: () => { value = ''; renderLabel(); opts.onChange(''); },
            isOpen: () => Boolean(panelEl),
            close: closeMenu,
          };
        };

        /* 路线筛选：只显示「路线一/二/三…」，绝不出现厂商名。
           选项从模型目录里实际带回来的 route 动态生成（原来写死 GPT/Grok/Seedream
           再按名字前缀猜，是假筛选，跟真实渠道完全无关）。 */
        const routeFilter = makeFilter({
          all: '全部路线',
          items: () => {
            const routes = Array.from(new Set(options.map((o) => o.route).filter(Boolean) as string[]))
              .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
            return [{ label: '全部路线', value: '' }, ...routes.map((r) => ({ label: r, value: r }))];
          },
          onChange: (v) => { filterProvider = v; renderRows(); },
        });
        // 模型目录是异步到位的：每次打开都把选项重刷一遍
        const refreshRoutes = () => routeFilter.refresh();
        panel.addEventListener('click', refreshRoutes, true);

        const featFilter = makeFilter({
          all: '全部特性',
          items: () => [
            { label: '全部特性', value: '' },
            { label: '参考图', value: '参考图' },
            { label: '快速', value: '快速' },
            { label: '高清', value: '高清' },
          ],
          onChange: (v) => { filterFeat = v; renderRows(); },
        });

        const typeFilter = makeFilter({
          all: '全部类型',
          items: () => [
            { label: '全部类型', value: '' },
            { label: '图片', value: '图片' },
            { label: '视频', value: '视频' },
            { label: '音频', value: '音频' },
          ],
          onChange: (v) => {
            filterKind = v === '图片' ? 'image' : v === '视频' ? 'video' : v === '音频' ? 'audio' : '';
            renderRows();
          },
        });

        const sortFilter = makeFilter({
          all: '默认',
          items: () => [
            { label: '默认', value: '' },
            { label: '名称 A→Z', value: 'name' },
            { label: '名称 Z→A', value: 'nameDesc' },
            { label: '价格（最低）', value: 'price' },
          ],
          onChange: (v) => { sortMode = v; renderRows(); },
        });

        head.append(search);
        head.appendChild(closeBtn);

        const list = document.createElement('div');
        list.className = 'mp-modal-list';
        panel.append(head, list);

        renderRows();
        document.body.appendChild(panel);
        button.setAttribute('aria-expanded', 'true');
        window.addEventListener('resize', onViewportChange);
        // 打开时把当前选中项滚进可视区：模型多的时候不至于看不见自己选的是哪个
        const selectedRow = list.querySelector<HTMLElement>('.mp-picker-row[aria-selected="true"]');
        if (selectedRow) selectedRow.scrollIntoView({ block: 'nearest' });
        // ↑↓ / Home / End 在面板内移动焦点，Enter 交给行自己的处理
        panel.addEventListener('keydown', (event) => {
          // 打开后按 / 直接回到搜索框
          if (event.key === '/' && document.activeElement !== search) {
            event.preventDefault();
            search.focus();
            return;
          }
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
          const rows = [...list.querySelectorAll<HTMLElement>('.mp-picker-row')];
          if (!rows.length) return;
          event.preventDefault();
          const at = rows.indexOf(document.activeElement as HTMLElement);
          const next = event.key === 'Home' ? 0
            : event.key === 'End' ? rows.length - 1
              : at < 0 ? (event.key === 'ArrowDown' ? 0 : rows.length - 1)
                : Math.min(rows.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)));
          rows[next]?.focus();
        });
        search.focus();
      };
      button.addEventListener('click', (event) => { event.preventDefault(); open(); });
      const onDocDown = (event: MouseEvent) => {
        if (!panel) return;
        const target = event.target as Node;
        if (panel.contains(target) || button.contains(target)) return;
        close();
      };
      const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(true); };
      document.addEventListener('mousedown', onDocDown, true);
      document.addEventListener('keydown', onKey);
      return {
        element: button,
        setOptions: (next: Array<{ label: string; value: string; price?: string; tags?: string[]; kind?: string; badge?: string; badgeTone?: string }>, value: string) => {
          const signature = JSON.stringify(next);
          if (button.dataset.signature !== signature) {
            options = next;
            button.dataset.signature = signature;
            renderRows();
          }
          current = value;
          const match = options.find((option) => option.value === value);
          valueEl.textContent = match ? (match.price ? `${match.price} · ${match.label}` : match.label) : '';
          valueEl.title = valueEl.textContent || '';
        },
        close,
      };
    };

    const setButtonText = (button: HTMLElement, text: string) => {
      const textNode = [...button.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && (node.textContent || '').trim());
      if (textNode) textNode.textContent = ` ${text}`;
      else button.appendChild(document.createTextNode(` ${text}`));
    };

    const modelPicker = makePicker(main.querySelector<HTMLElement>('.mp-root')!, '选择模型', (value) => {
      state.modelId = value;
      resetInputs(currentModel());
      syncLabels();
    });
    const countWrap = main.querySelector<HTMLElement>('.generate-count-menu-wrap');
    const countSelect = countWrap ? makeSelect(countWrap, '生成数量', (value) => {
      const next = Math.max(1, Math.min(8, Number(value) || 1));
      state.count = next;
      syncLabels();
    }) : null;
    const aspectWrap = main.querySelector<HTMLElement>('.generate-aspect-menu-wrap');
    const aspectSelect = aspectWrap ? makeSelect(aspectWrap, '画幅', (value) => {
      const field = (currentModel().inputs || []).find((item) => item.id === 'aspect_ratio' || item.id === 'ratio');
      if (field) {
        state.inputs[field.id] = value;
        syncLabels();
      }
    }) : null;
    const qualitySelects = [...main.querySelectorAll<HTMLElement>('.generate-resquality-wrap')].map((host, index) => ({
      host,
      select: makeSelect(host, `生成参数 ${index + 1}`, (value) => {
        const fields = parameterFields();
        const field = fields[index];
        if (field) {
          state.inputs[field.id] = value;
          syncLabels();
        }
      }),
    }));
    const parameterFields = () => ['duration', 'quality', 'resolution', 'fps']
      .map((id) => (currentModel().inputs || []).find((field) => field.id === id))
      .filter((field): field is NonNullable<typeof field> => Boolean(field));

    const syncLabels = () => {
      const model = currentModel();
      modelPicker.setOptions(modelsForTab()
        .map((item) => {
          const caps = (item.capabilities ?? []).join(' ');
          const kind = /audio|music|voice|speech|tts/i.test(caps)
            ? 'audio'
            : /video/i.test(caps)
              ? 'video'
              : 'image';
          return {
            // 去掉目录里的内部 id（wp_xxx / image-3 之类），界面上只留可读名称
            label: String(item.name || item.id).replace(/\s*[（(]\s*[a-z0-9][a-z0-9._-]{1,40}\s*[)）]\s*$/i, ''),
            // 按秒计费的模型必须标出单位，否则"2.7 币"会被当成一次性的价格
            price: `${item.priceCredits ?? 0} 币${item.perSecondBilling ? '/秒' : ''}`,
            value: item.id,
            tags: item.capabilities ?? [],
            kind,
            route: (item as { route?: string }).route || '',
            /* 运营在 models.json 里配的推荐标（热销/活动/精选），只有指定过的模型才有 */
            badge: (item as { badge?: string }).badge || '',
            badgeTone: (item as { badgeTone?: string }).badgeTone || '',
            credits: Number(item.priceCredits ?? 0),
          };
        })
        .sort((a, b) => a.credits - b.credits)
        .map(({ credits: _credits, ...option }) => option), model.id);
      window.__currentModelId = model.id;

      const aspectField = (model.inputs || []).find((field) => field.id === 'aspect_ratio' || field.id === 'ratio');
      if (aspectWrap && aspectSelect) {
        aspectWrap.style.display = aspectField ? '' : 'none';
        if (aspectField?.options?.length) aspectSelect.setOptions(aspectField.options.map((value) => ({ label: value, value })), String(state.inputs[aspectField.id] || aspectField.default || 'auto'));
      }

      const fields = parameterFields();
      qualitySelects.forEach(({ host, select }, index) => {
        const field = fields[index];
        host.style.display = field ? '' : 'none';
        if (field?.options?.length) select.setOptions(field.options.map((value) => ({ label: `${value}${field.id === 'duration' ? 's' : ''}`, value })), String(state.inputs[field.id] || field.default || ''));
      });

      if (countSelect) {
        countSelect.setOptions(
          [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ label: `${n} 张`, value: String(n) })),
          String(state.count),
        );
      }
      const strong = main.querySelector('.generate-count-stepper strong');
      if (strong) strong.textContent = String(state.count);
      const decrease = main.querySelector<HTMLButtonElement>('button[aria-label="减少数量"]');
      const increase = main.querySelector<HTMLButtonElement>('button[aria-label="增加数量"]');
      if (decrease) decrease.disabled = state.count <= 1;
      if (increase) increase.disabled = state.count >= 8;
      const pill = main.querySelector<HTMLElement>('.generate-count-pill');
      if (pill) {
        setButtonText(pill, String(state.count));
        pill.setAttribute('aria-label', `生成数量：${state.count}`);
      }
      emit();
    };

    // 吸底布局：把提示词框与生成条**搬到 body 下的 dock**（脱离带 transform 的祖先），
    // 只用 inline 定位，避免 CSS 缓存/层叠导致输入区被侧栏或右侧卡片压住。
    const dockState: {
      el: HTMLElement | null;
      prompt: HTMLElement | null;
      submit: HTMLElement | null;
      promptParent: HTMLElement | null;
      submitParent: HTMLElement | null;
      promptNext: ChildNode | null;
      submitNext: ChildNode | null;
      promptIndex: number;
      submitIndex: number;
    } = {
      el: null, prompt: null, submit: null, promptParent: null, submitParent: null,
      promptNext: null, submitNext: null, promptIndex: -1, submitIndex: -1,
    };

    const ensureDock = () => {
      if (dockState.el?.isConnected) return dockState.el;
      const dock = document.createElement('div');
      dock.id = 'wp-bottom-dock';
      dock.style.cssText = [
        'position:fixed', 'left:0', 'right:0', 'bottom:0', 'z-index:9000',
        'display:flex', 'flex-direction:column', 'align-items:center', 'gap:8px',
        'padding:0 20px 16px', 'pointer-events:none',
      ].join(';');
      document.body.appendChild(dock);
      dockState.el = dock;
      return dock;
    };

    const enterBottom = () => {
      const prompt = main.querySelector<HTMLElement>('.generate-prompt-box');
      const submit = main.querySelector<HTMLElement>('.generate-submit-row');
      if (!prompt || !submit) return;
      if (!dockState.prompt) {
        dockState.prompt = prompt;
        dockState.submit = submit;
        dockState.promptParent = prompt.parentElement;
        dockState.submitParent = submit.parentElement;
        dockState.promptNext = prompt.nextSibling;
        dockState.submitNext = submit.nextSibling;
        /* 除了 nextSibling，再记一份「在父元素里的索引」。
           切回来时如果兄弟节点已经变了（React 重渲染过），
           拿 nextSibling 插会插错位甚至插不进去，React 随后协调时报
             NotFoundError: insertBefore / removeChild。
           索引法更稳：插到 children[index] 之前，越界就 append。 */
        if (dockState.promptParent) {
          dockState.promptIndex = Array.prototype.indexOf.call(dockState.promptParent.children, prompt);
        }
        if (dockState.submitParent) {
          dockState.submitIndex = Array.prototype.indexOf.call(dockState.submitParent.children, submit);
        }
      }
      const dock = ensureDock();
      const width = 'min(760px, calc(100vw - 40px))';
      for (const node of [prompt, submit]) {
        node.style.setProperty('position', 'static', 'important');
        node.style.setProperty('margin', '0', 'important');
        node.style.setProperty('left', 'auto', 'important');
        node.style.setProperty('bottom', 'auto', 'important');
        node.style.setProperty('transform', 'none', 'important');
        node.style.setProperty('width', width, 'important');
        node.style.setProperty('max-width', '100%', 'important');
        node.style.pointerEvents = 'auto';
      }
      dock.appendChild(prompt);
      dock.appendChild(submit);
      document.body.classList.add('generate-dock-mode');
      document.body.classList.remove('generate-bottom-mode');
    };

    const exitBottom = () => {
      const { prompt, submit, promptParent, submitParent, promptNext, submitNext, promptIndex, submitIndex } = dockState;
      const putBack = (node: HTMLElement | null, parent: HTMLElement | null, next: ChildNode | null, index: number) => {
        if (!node || !parent) return;
        // 首选：原位索引（children[index]）；
        // 次选：原来的 nextSibling；
        // 兜底：append 到末尾。
        let before: ChildNode | null = null;
        const byIndex = parent.children[index];
        if (byIndex && byIndex !== node) before = byIndex;
        else if (next && next.parentNode === parent) before = next;
        try { parent.insertBefore(node, before); } catch { try { parent.appendChild(node); } catch { /* ignore */ } }
      };
      putBack(prompt, promptParent, promptNext, promptIndex);
      putBack(submit, submitParent, submitNext, submitIndex);
      for (const node of [prompt, submit]) {
        if (!node) continue;
        for (const p of ['position', 'margin', 'left', 'bottom', 'transform', 'width', 'max-width']) node.style.removeProperty(p);
        node.style.pointerEvents = '';
      }
      dockState.el?.remove();
      dockState.el = null;
      dockState.prompt = null;
      dockState.submit = null;
      document.body.classList.remove('generate-dock-mode');
    };

    const setBottomLayout = (on: boolean) => {
      if (on) enterBottom();
      else exitBottom();
      try {
        localStorage.setItem('wangpai.generateLayout', on ? 'bottom' : 'side');
      } catch {
        /* 隐私模式下 localStorage 不可用，布局仍即时生效 */
      }
    };

    const onClick = (event: Event) => {
      /* 语音生成没有可用模型（音频上游未接入），点这个 tab 只会在空目录里打转。
         拦下来给一句明确提示，不跳走。 */
      const mediaTab = (event.target as HTMLElement | null)?.closest?.('.generate-media-tab') as HTMLElement | null;
      if (mediaTab && mediaTab.getAttribute('data-media') === 'audio') {
        event.preventDefault();
        event.stopPropagation();
        showToast('语音生成模型尚未开放，敬请期待');
        return;
      }
      const el = event.target as HTMLElement;

      // 「底部」：把提示词框与生成条改成吸底布局（生成页三种类型共用）
      const layoutButton = el.closest('.glt-btn');
      if (layoutButton) {
        event.preventDefault();
        const next = layoutButton.getAttribute('aria-pressed') !== 'true';
        layoutButton.setAttribute('aria-pressed', String(next));
        setBottomLayout(next);
        return;
      }

      const decrease = el.closest('button[aria-label="减少数量"]');
      const increase = el.closest('button[aria-label="增加数量"]');
      if (decrease || increase) {
        event.preventDefault();
        state.count = Math.max(1, Math.min(8, state.count + (increase ? 1 : -1)));
        syncLabels();
        return;
      }

      const once = el.closest('.rapid-seg-once');
      const infinite = el.closest('.rapid-seg-inf');
      if (once || infinite) {
        event.preventDefault();
        main.querySelector('.rapid-seg-once')?.setAttribute('aria-pressed', String(Boolean(once)));
        main.querySelector('.rapid-seg-inf')?.setAttribute('aria-pressed', String(Boolean(infinite)));
        return;
      }

      const nav = el.closest('.generate-reference-nav') as HTMLElement | null;
      if (nav) {
        event.preventDefault();
        const group = nav.closest('.generate-reference-media-group');
        const section = nav.closest('.generate-control-section');
        const scroller = group?.querySelector<HTMLElement>('.generate-reference-media-scroll')
          ?? section?.querySelector<HTMLElement>('.generate-reference-media-scroll, .generate-reference-list, .generate-reference-grid, [class*="reference-track"]');
        scroller?.scrollBy({ left: /上一组/.test(nav.getAttribute('aria-label') || '') ? -320 : 320, behavior: 'smooth' });
      }
    };

    syncLabels();
    const layoutButton = main.querySelector<HTMLElement>('.glt-btn');
    let savedLayout: string | null = null;
    try {
      savedLayout = localStorage.getItem('wangpai.generateLayout');
    } catch {
      savedLayout = null;
    }
    if (layoutButton && savedLayout === 'bottom') {
      layoutButton.setAttribute('aria-pressed', 'true');
      enterBottom();
    }
    main.addEventListener('click', onClick, true);
    return () => {
      main.removeEventListener('click', onClick, true);
      exitBottom();
      if (window.__generateControls === state) delete window.__generateControls;
    };
  }, [models, tool, intent]);

  return null;
}
