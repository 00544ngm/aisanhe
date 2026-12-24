'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { askConfirm } from '@/lib/dialog';

/* ---------- 同段切 tab 的缓冲 ----------
   Next 的 loading.tsx 只在「跨路由段」时触发；在 /generate 内部切 video / image / audio
   只是改 ?type=，属于同段导航，什么都不会显示。这里自己补一个 150ms 延迟骨架：
   150ms 内切完就整个不显示，超过才淡入，避免每次切 tab 都闪一下。 */
let tabPendingEl: HTMLDivElement | null = null;
let tabPendingTimer = 0;
let tabPendingWatch = 0;

function hideTabPending() {
  window.clearTimeout(tabPendingTimer);
  window.clearInterval(tabPendingWatch);
  const el = tabPendingEl;
  tabPendingEl = null;
  if (!el) return;
  el.style.opacity = '0';
  window.setTimeout(() => el.remove(), 180);
}

function showTabPending() {
  if (tabPendingEl) return;
  const main = document.querySelector<HTMLElement>('main.app-shell-main');
  if (!main) return;
  const rect = main.getBoundingClientRect();
  const el = document.createElement('div');
  el.style.cssText = [
    'position:fixed',
    `left:${Math.round(rect.left)}px`,
    `top:${Math.round(rect.top)}px`,
    `width:${Math.round(rect.width)}px`,
    `height:${Math.round(rect.height)}px`,
    'z-index:60',
    'opacity:0',
    'transition:opacity .15s ease',
    'background:var(--bg-primary,#0b0e12)',
    'overflow:hidden',
    'pointer-events:none',
  ].join(';');
  el.innerHTML =
    '<div class="page-skeleton"><div class="page-skeleton-row page-skeleton-row--title"></div>'
    + '<div class="page-skeleton-grid">'
    + Array.from({ length: 6 }).map(() => '<div class="page-skeleton-cell"></div>').join('')
    + '</div></div>';
  document.body.appendChild(el);
  tabPendingEl = el;
  tabPendingTimer = window.setTimeout(() => {
    if (tabPendingEl) tabPendingEl.style.opacity = '1';
  }, 150);
  const startSearch = window.location.search;
  tabPendingWatch = window.setInterval(() => {
    if (window.location.search !== startSearch) hideTabPending();
  }, 60);
  window.setTimeout(hideTabPending, 3000);
}
import { createPortal } from 'react-dom';
import { UpscalePanel } from '@/components/pages/UpscalePanel';
import { errorText } from '@/lib/error-text';

/**
 * Makes the converted /generate composer actually work, against the local
 * `/api/v1` stand-in (`lib/api-v1*`).
 *
 * The captured markup already has the whole composer — a contenteditable prompt
 * (`div.generate-prompt-textarea.rich-prompt[aria-label=提示词]`) and
 * `button.generate-submit-button[type=submit]` — but its handler was the site's
 * own bundle code, so in the replica the button did nothing.
 *
 * This drives the documented flow end to end, locally:
 *   submit → POST /api/v1/generations → poll GET /api/v1/generations/{id} → render
 * and it reuses the captured class names for the result tile
 * (`generate-creation-tile` / `-card` / `-tile-meta` / `-prompt`), so the site's
 * own stylesheet lays the new tile out exactly like a native one.
 *
 * Nothing leaves the machine: the API key is a local literal, the "model" is a
 * synthetic catalogue entry and the media comes from `public/media`.
 */

declare global {
  interface Window {
    __referenceUrls?: string[];
    __referenceInputs?: Record<string, string>;
    __currentModelId?: string;
    __generateProjectId?: string;
  }
}

export type CatalogModel = {
  id: string; name?: string; capabilities?: string[]; outputTypes?: string[];
  /** 该模型实际走的路线（路线一/二/三…），由 /api/generate/models 附上，不含厂商名 */
  route?: string;
  /** 推荐标（热销 / 活动 / 精选），由 models.json 配置，只有运营指定过的模型才有 */
  badge?: string;
  badgeTone?: string;
  priceCredits?: number; perSecondBilling?: boolean; priceTiers?: Array<{ inputs?: Record<string, string>; priceCredits?: number }>;
  inputs?: Array<{ id: string; type?: string; required?: boolean; options?: string[]; min?: number; default?: unknown }>;
};

const kindOfModel = (m: CatalogModel): 'video' | 'image' | 'audio' => {
  const caps = (m.capabilities ?? []).join(' ').toLowerCase();
  if (/audio|music|voice|speech|tts/.test(caps)) return 'audio';
  if (/video/.test(caps)) return 'video';
  return 'image';
};

/**
 * 按当前媒体 tab 从真实目录里挑一个模型。
 * `want` 来自 URL（`?tool=upscale` → `video-upscaler`、`?intent=text-to-video` → 同名能力），
 * 有匹配就优先用匹配到的；否则优先不需要参考素材的（能直接跑通）。
 */
export function pickModel(models: CatalogModel[], tab: string, want?: string | null): CatalogModel | null {
  if (!models?.length) return null;
  if (want) {
    const hit = models
      .filter((m) => (m.capabilities ?? []).includes(want) && (m.priceTiers?.length ?? 0) > 0)
      .sort((a, b) => (a.priceCredits ?? 999) - (b.priceCredits ?? 999));
    if (hit.length) return hit[0];
  }
  const key = /\u97f3\u9891|audio/i.test(tab) ? 'audio' : /\u56fe\u7247|image/i.test(tab) ? 'image' : 'video';
  const usable = models.filter((m) => (m.priceTiers?.length ?? 0) > 0);
  const pool = usable.filter((m) => kindOfModel(m) === key);
  const candidates = pool.length ? pool : usable.length ? usable : models;
  const noRef = candidates.filter((m) => !(m.inputs ?? []).some((f) => f.required && /Url$/.test(f.type ?? '')));
  const basePool = noRef.length ? noRef : candidates;
  // 图像生成页优先默认选「同时支持文生与参考图」的主力模型，避免默认落到仅文生模型（带参考图必报 400）
  if (key === 'image') {
    const preferredIds = ['wp_cats_nanoBanana3', 'wp_cats_gptImage25', 'wp_cats_gptImage2', 'wp_cats_seedream5Pro'];
    for (const pid of preferredIds) {
      const hit = basePool.find((m) => m.id === pid);
      if (hit) return hit;
    }
    const refCapable = basePool.filter(
      (m) =>
        (m.capabilities ?? []).some((c) => /image-to-image|images-to-image/i.test(c)) ||
        /多图生|单图生|图生/.test(m.name || ''),
    );
    if (refCapable.length) {
      return refCapable.slice().sort((a, b) => (a.priceCredits ?? 999) - (b.priceCredits ?? 999))[0];
    }
  }
  const chosen = basePool
    .slice()
    .sort((a, b) => (a.priceCredits ?? 999) - (b.priceCredits ?? 999));
  return chosen[0] ?? null;
}

/** 按模型声明的必填字段拼最小合法 inputs（参考素材类必填留空，由后端给出明确错误） */
export function buildInputs(model: CatalogModel, prompt: string): Record<string, unknown> {
  const ins: Record<string, unknown> = { prompt };
  const tier = (model.priceTiers ?? [])[0] ?? { inputs: {} };
  for (const f of model.inputs ?? []) {
    if (ins[f.id] !== undefined) continue;
    if (!f.required) continue;
    if (f.type === 'enum' && f.options?.length) ins[f.id] = f.options[0];
    else if (f.type === 'number' || f.type === 'integer') ins[f.id] = f.min ?? 1;
  }
  Object.assign(ins, tier.inputs ?? {});
  return ins;
}

function priceCreditsOf(model: CatalogModel, inputs: Record<string, unknown>) {
  let base = model.priceCredits ?? 0;
  for (const tier of model.priceTiers ?? []) {
    const spec = tier.inputs ?? {};
    if (Object.keys(spec).length && Object.entries(spec).every(([key, value]) => String(inputs[key] ?? '') === String(value))) {
      base = tier.priceCredits ?? base;
      break;
    }
  }
  if (model.perSecondBilling && inputs.duration) base *= Number(inputs.duration) || 1;
  return Math.round(base * 100) / 100;
}


type Generation = {
  id: string;
  status: 'processing' | 'done' | 'failed';
  progress: number;
  cost: number;
  resultUrl: string | null;
  error?: string;
  errorMessage?: string;
};

const api = async (path: string, init: RequestInit = {}) => {
  // 走站内的 cookie 会话（wangpai_token），不再用假的 Bearer key
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => null);
  return { res, body } as { res: Response; body: Record<string, unknown> | null };
};

export function GenerateFlow({
  models = [],
  tool = null,
  intent = null,
  prompt = null,
}: {
  models?: CatalogModel[];
  tool?: string | null;
  intent?: string | null;
  prompt?: string | null;
} = {}) {
  const router = useRouter();
  // 超分/白膜是另一套布局：用 portal 把专用面板插到「模型」区块后面
  const [upscaleHost, setUpscaleHost] = React.useState<HTMLElement | null>(null);
  const isUpscaleTool = tool === 'upscale' || tool === 'depth';
  // 存一份给 useEffect 里的 DOM 事件用
  const routerRef = React.useRef(router);
  routerRef.current = router;

  // 来自提示词库的「去生成」：把模板内容灌进提示词框
  // 提示词框是 contenteditable 的 div（选择器与页面其它接线保持一致）
  React.useEffect(() => {
    if (!prompt) return;
    const el = document.querySelector<HTMLElement>('[aria-label="提示词"][contenteditable="true"]');
    if (!el) return;
    el.textContent = prompt;
    el.classList.remove('rich-empty');
    // 通知页面自身的「空/非空」状态机，让提交按钮与价格随之更新
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [prompt]);

  // URL 指定的能力：`?tool=upscale` 或 `?intent=text-to-video`
  const want = tool === 'upscale' ? 'video-upscaler'
    : tool === 'depth' ? 'video-depth'
    : intent || null;
  const [state, setState] = React.useState<{ phase: 'idle' | 'running' | 'done' | 'failed'; prompt?: string; error?: string }>({ phase: 'idle' });

  React.useEffect(() => {
    const main = document.querySelector('main.app-shell-main');
    if (!main) return;

    const promptEl = () => main.querySelector<HTMLElement>('[aria-label="提示词"][contenteditable="true"]');
    const grid = () => {
      const existing = main.querySelector<HTMLElement>('.generate-creations-tilegrid');
      if (existing) return existing;
      // 音频页没有图片/视频那套 tilegrid，补一个容器，避免提交后无法创建任务卡。
      const area = main.querySelector<HTMLElement>('.generate-preview-area');
      if (!area) return null;
      const empty = area.querySelector<HTMLElement>('.generate-tutorial-empty');
      if (empty) { empty.setAttribute('hidden', ''); empty.style.display = 'none'; }
      const host = document.createElement('div');
      host.className = 'generate-creations-tilegrid generate-audio-tilegrid';
      host.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:16px;padding:20px;width:100%;';
      area.appendChild(host);
      return host;
    };
    const submitButton = () => main.querySelector<HTMLButtonElement>('button.generate-submit-button');

    const activeTab = () => {
      const tab = [...main.querySelectorAll<HTMLElement>('.generate-media-tab')].find((t) => t.classList.contains('is-active'));
      return (tab?.textContent ?? '视频').trim();
    };

    const pollTimers = new Set<ReturnType<typeof setInterval>>();
    /* 按时间估算的进度推进器。
       为什么需要：火山等上游多数不回报中间进度（generations.progress 恒为 0），
       幕布只能一直"呼吸"，看不出到底跑到哪了。这里拿历史平均耗时按已过时间推算，
       220ms 推一次、最多到 95%，等真正完成时再补满 —— 观感上是一条匀速推进的扫描，
       而不是卡在原地。 */
    const estimateTimers = new Map<HTMLElement, number>();
    const stopEstimate = (el: HTMLElement) => {
      const t = estimateTimers.get(el);
      if (t) {
        window.clearInterval(t);
        estimateTimers.delete(el);
      }
    };
    const startEstimate = (el: HTMLElement, kind: 'video' | 'image' | 'audio') => {
      stopEstimate(el);
      const estMs = kind === 'video' ? 62_000 : kind === 'audio' ? 25_000 : 16_000;
      const startedAt = Date.now();
      const tick = () => {
        const pct = Math.min(95, ((Date.now() - startedAt) / estMs) * 100);
        setPhase(el, '生成中', pct);
      };
      tick();
      estimateTimers.set(el, window.setInterval(tick, 220) as unknown as number);
    };
    const _tile: HTMLElement | null = null;

    const makeTile = (prompt: string) => {
      const host = grid();
      if (!host) return null;
      const el = document.createElement('div');
      el.className = 'generate-creation-tile';
      el.dataset.localFlow = '1';
      /* 快照当前参考图：全局的 __referenceUrls 在提交后/组件卸载时会被清掉，
         等轮询回来再读就空了 —— 帘幕后面的马赛克底就没了。建卡时先记在卡片上。 */
      const refSnap = (window.__referenceUrls ?? [])[0]
        ?? Object.values(window.__referenceInputs ?? {})[0]
        ?? '';
      if (refSnap) el.dataset.ref = refSnap;
      el.innerHTML = `
        <div class="generate-creation-card is-pending" style="aspect-ratio: ${/音频/.test(activeTab()) ? '1/1' : '9/16'};">
          <div data-slot="media"></div>
        </div>
        <div class="generate-creation-tile-meta">
          <div class="generate-creation-prompt">${prompt.replace(/[<>&]/g, '')}</div>
        </div>`;
      host.prepend(el);
      return el;
    };

    const ensureFxStyle = () => {
      if (document.getElementById('wp-gen-fx-style')) return;
      const st = document.createElement('style');
      st.id = 'wp-gen-fx-style';
      st.textContent = `
        @keyframes wpGenAurora{
          0%{transform:translate3d(-8%,-6%,0) scale(1)}
          50%{transform:translate3d(8%,6%,0) scale(1.12)}
          100%{transform:translate3d(-8%,-6%,0) scale(1)}
        }
        @keyframes wpGenScan{
          0%{transform:translateY(-100%);opacity:0}
          15%{opacity:.85}
          85%{opacity:.85}
          100%{transform:translateY(420%);opacity:0}
        }
        @keyframes wpGenReveal{
          0%{opacity:.22;filter:blur(12px) saturate(1.08);transform:scale(1.045)}
          100%{opacity:1;filter:blur(0) saturate(1);transform:scale(1)}
        }
        .wp-gen-aurora{
          position:absolute;inset:-24%;pointer-events:none;z-index:0;
          background:
            radial-gradient(circle at 28% 28%, color-mix(in srgb, var(--accent-pink,#ff58ae) 22%, transparent), transparent 56%),
            radial-gradient(circle at 74% 72%, rgba(57,213,255,.16), transparent 58%);
          filter:blur(22px);
          animation:wpGenAurora 6.5s ease-in-out infinite;
        }
        .wp-gen-scanline{
          position:absolute;left:0;right:0;top:0;height:28%;pointer-events:none;z-index:1;
          background:linear-gradient(180deg, transparent, color-mix(in srgb, var(--accent-pink,#ff58ae) 14%, transparent) 55%, color-mix(in srgb, var(--accent-pink,#ff58ae) 36%, transparent) 96%, transparent);
          animation:wpGenScan 2.8s cubic-bezier(.4,0,.2,1) infinite;
        }
        .generate-active-badge.is-failed .wp-gen-aurora,
        .generate-active-badge.is-failed .wp-gen-scanline{display:none}
        .generate-active-badge > .generate-active-label,
        .generate-active-badge > .generate-active-track,
        .generate-active-badge > .generate-active-pct,
        .generate-active-badge > .generate-active-err{position:relative;z-index:2}
        .wp-gen-reveal{animation:wpGenReveal .65s cubic-bezier(.16,1,.3,1) both}
      `;
      document.head.appendChild(st);
    };

    const stageLabel = (base: string, pct?: number) => {
      if (base !== '生成中' || typeof pct !== 'number' || pct <= 0) return base;
      if (pct < 22) return '理解提示词';
      if (pct < 58) return '构图渲染中';
      if (pct < 86) return '细节精修中';
      return '即将呈现';
    };

    const setPhase = (el: HTMLElement, text: string, pct?: number) => {
      ensureFxStyle();
      const slot = el.querySelector<HTMLElement>('[data-slot="media"]');
      if (!slot) return;
      const existing = slot.querySelector<HTMLElement>('[data-slot="status"]');
      const badge = existing ?? document.createElement('div');
      badge.dataset.slot = 'status';
      badge.className = 'generate-active-badge';
      badge.style.cssText = 'position:absolute;inset:0;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--text-secondary,#9aa6b2);font-size:13px;';
      const indeterminate = typeof pct !== 'number' || pct <= 0;
      /* 已用时：第一次进 setPhase 就记下起点，之后每 220ms 更新时重算。
         用户要看到"跑了多久 + 到哪了"，而不是只有一个光秃秃的百分比。 */
      if (!el.dataset.startedAt) el.dataset.startedAt = String(Date.now());
      const elapsedSec = Math.max(0, Math.round((Date.now() - Number(el.dataset.startedAt)) / 1000));
      const pctText = indeterminate
        ? `${elapsedSec}s · 准备中`
        : `${elapsedSec}s · ${Math.round(pct)}%`;
      badge.innerHTML = `<span class="wp-gen-aurora" aria-hidden="true"></span>`
        + `<span class="wp-gen-scanline" aria-hidden="true"></span>`
        + `<span class="generate-active-label">${stageLabel(text, pct)}<i></i><i></i><i></i></span>`
        + `<span class="generate-active-track${indeterminate ? ' is-indeterminate' : ''}"><span class="generate-active-fill" style="width:${indeterminate ? 40 : Math.min(100, pct)}%"></span></span>`
        + `<span class="generate-active-pct" style="font-variant-numeric:tabular-nums">${pctText}</span>`;
      if (!existing) slot.appendChild(badge);
      /* 进度幕布：按百分比从卡片底部升起、一点点盖上来。
         原来只有一根 6px 的细条，视频动辄等十几秒，观感太弱。
         幕布是绝对定位的渐变块，高度 = 进度，顶部一条亮边，用 transition 平滑推进。 */
      let curtain = badge.querySelector<HTMLElement>('.generate-active-curtain');
      if (!curtain) {
        curtain = document.createElement('span');
        curtain.className = 'generate-active-curtain';
        badge.insertBefore(curtain, badge.firstChild);
      }
      curtain.classList.toggle('is-idle', indeterminate);
      if (!indeterminate) curtain.style.width = `${Math.max(3, Math.min(100, pct)).toFixed(2)}%`;
      // 记住当前进度：失败时把帘幕定在这个位置（而不是整块消失）
      badge.dataset.pct = String(indeterminate ? 0 : Math.round(pct));

      /* 未揭示区放一张「马赛克版」的参考图：
         让用户看得出帘幕后面在生成什么，比一块纯色底有信息量。
         用同一张图放大 + 模糊 + 降低饱和，纯 CSS，不额外请求。 */
      const refUrl = el.dataset.ref || (window.__referenceUrls ?? [])[0] || '';
      if (refUrl) {
        let mosaic = badge.querySelector<HTMLElement>('.generate-mosaic');
        if (!mosaic) {
          mosaic = document.createElement('span');
          mosaic.className = 'generate-mosaic';
          mosaic.setAttribute('aria-hidden', 'true');
          badge.insertBefore(mosaic, badge.firstChild);
        }
        if (mosaic.dataset.src !== refUrl) {
          mosaic.style.backgroundImage = `url("${refUrl.replace(/"/g, '%22')}")`;
          mosaic.dataset.src = refUrl;
        }
      }
    };

    /* 失败原因分类 → 下一步该干什么。
       所有失败都显示同一句话，用户不知道能做什么：
       欠费/auth 类换个模型可能就行；参数类要改提示词；限流/超时等一会儿再来。 */
    const failHint = (kind?: string | null) => {
      switch (String(kind || '')) {
        case 'account':
        case 'auth':
          return '换个模型试试，或联系客服';
        case 'bad_request':
        case 'content':
          return '调整提示词或参数后重试';
        case 'rate_limit':
        case 'no_capacity':
          return '当前排队较多，稍等片刻再试';
        case 'timeout':
        case 'upstream':
          return '上游响应超时，可稍后重试';
        default:
          return '可以重试，或换个模型';
      }
    };

    const setFailed = (el: HTMLElement, rawText: string, kind?: string | null) => {
      const slot = el.querySelector<HTMLElement>('[data-slot="media"]');
      if (!slot) return;
      /* 上游原始报错不能直接印给用户：
         例如 "{\"error\":{\"code\":\"AccountOverdueError\",\"message\":\"...balance...\"}}"
         既暴露服务商、又是用户看不懂的 JSON。统一过一遍 errorText。 */
      const text = errorText(rawText);
      const card = el.querySelector('.generate-creation-card');

      const restoreFromTile = (tileEl: HTMLElement) => {
        const origPrompt = tileEl.dataset.origPrompt || '';
        const ta = promptEl();
        if (origPrompt && ta) {
          ta.textContent = origPrompt;
          ta.classList.remove('rich-empty');
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
        try {
          const refs = JSON.parse(tileEl.dataset.origRefs || '{}') as Record<string, string>;
          const entries = Object.entries(refs).filter(([, u]) => Boolean(u));
          if (entries.length) {
            window.__referenceInputs = { ...(window.__referenceInputs || {}), ...refs };
            window.__referenceUrls = Array.from(new Set([...(window.__referenceUrls || []), ...entries.map(([, u]) => u)]));
            window.dispatchEvent(new CustomEvent('prompt-uploads:change', {
              detail: { count: entries.length, slots: entries.map(([k]) => k) },
            }));
          }
        } catch { /* ignore */ }
      };

      const appendRetryButton = (host: HTMLElement) => {
        if (host.querySelector('.wp-fail-retry-btn')) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wp-fail-retry-btn';
        btn.textContent = '恢复参数重试';
        btn.style.cssText = 'position:relative;z-index:3;margin-top:8px;height:28px;padding:0 12px;border-radius:8px;border:1px solid var(--border,rgba(255,255,255,.16));background:var(--bg-secondary,#1e2028);color:var(--text-primary,#f3f4f6);font-size:11.5px;font-weight:500;cursor:pointer;';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          restoreFromTile(el);
          promptEl()?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          promptEl()?.focus();
        });
        host.appendChild(btn);
      };

      // 失败兜底：如果输入框刚被提交清空，自动悄悄把原提示词放回去，不让用户重写
      const curPrompt = (promptEl()?.textContent ?? '').trim();
      if (!curPrompt && el.dataset.origPrompt) {
        restoreFromTile(el);
      }

      /* 跑到一半失败：把帘幕定在当时的位置（红色 + 斜纹），让人一眼看出
         "走到 62% 断了"，而不是整块清空只剩一行字。 */
      const badge = slot.querySelector<HTMLElement>('.generate-active-badge');
      const pct = Number(badge?.dataset.pct ?? 0);
      if (badge && pct > 0) {
        badge.classList.add('is-failed');
        const curtain = badge.querySelector<HTMLElement>('.generate-active-curtain');
        curtain?.classList.remove('is-idle');
        curtain?.classList.add('is-failed');
        if (curtain) curtain.style.width = `${Math.max(3, Math.min(100, pct)).toFixed(2)}%`;
        const label = badge.querySelector('.generate-active-label');
        if (label) label.textContent = '生成失败 · 已退还积分';
        const pctEl = badge.querySelector('.generate-active-pct');
        if (pctEl) {
          const secs = Math.max(0, Math.round((Date.now() - Number(el.dataset.startedAt ?? Date.now())) / 1000));
          pctEl.textContent = `${secs}s · ${Math.round(pct)}%`;
        }
        // 进度条保留，定在中断的位置（原来直接 remove，失败后就看不出走到哪了）
        const fill = badge.querySelector<HTMLElement>('.generate-active-fill');
        if (fill) {
          fill.style.width = `${Math.max(3, Math.min(100, pct))}%`;
          fill.style.background = 'linear-gradient(90deg, #e05a5a, #ff8f8f)';
        }
        badge.querySelector('.generate-active-track')?.classList.remove('is-indeterminate');
        if (!badge.querySelector('.generate-active-err')) {
          const err = document.createElement('p');
          err.className = 'generate-active-err';
          err.textContent = text;
          // 后面跟一句「下一步能做什么」，按 error_kind 区分
          const hint = document.createElement('span');
          hint.className = 'generate-active-hint';
          hint.textContent = ` · ${failHint(kind)}`;
          err.appendChild(hint);
          badge.appendChild(err);
        }
        appendRetryButton(badge);
        card?.classList.remove('is-pending');
        card?.classList.add('is-failed');
        return;
      }

      slot.innerHTML = '';
      slot.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:16px;text-align:center;color:var(--text-secondary,#9ca3af);background:var(--bg-card,#141414);font-size:12.5px;line-height:1.55;word-break:break-word;';
      const titleEl = document.createElement('div');
      titleEl.textContent = '生成失败 · 已退还积分';
      titleEl.style.cssText = 'font-weight:600;color:var(--text-primary,#f3f4f6);font-size:12.5px;';
      const box = document.createElement('div');
      box.textContent = text;
      slot.appendChild(titleEl);
      slot.appendChild(box);
      appendRetryButton(slot);
      card?.classList.remove('is-pending');
      card?.classList.add('is-failed');
    };

    const renderResult = (el: HTMLElement, gen: Generation) => {
      const slot = el.querySelector<HTMLElement>('[data-slot="media"]');
      if (!slot) return;
      const url = gen.resultUrl ?? '';
      const isVideo = /\.(mp4|webm|mov)$/i.test(url);
      const isAudio = /\.(mp3|wav|ogg|webm)$/i.test(url) && !isVideo;
      slot.innerHTML = '';
      slot.style.cssText = 'position:absolute;inset:0;';
      if (isVideo && !isAudio) {
        const v = document.createElement('video');
        v.src = url;
        v.muted = true;
        v.loop = true;
        v.autoplay = true;
        v.playsInline = true;
        v.className = 'wp-gen-reveal';
        v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
        slot.appendChild(v);
      } else if (isAudio) {
        const a = document.createElement('audio');
        a.src = url;
        a.controls = true;
        a.style.cssText = 'position:absolute;left:8px;right:8px;bottom:8px;width:calc(100% - 16px);';
        slot.appendChild(a);
      } else {
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        img.className = 'wp-gen-reveal';
        img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
        slot.appendChild(img);
      }
      const card = el.querySelector('.generate-creation-card');
      card?.classList.remove('is-pending');
      card?.classList.add('is-done');
    };

    const poll = (id: string, el: HTMLElement) => {
      /* 连续失败计数：以前这里是裸 await api()，请求一抛错
         （服务重启、网关 502、网络抖动），setInterval 的回调 reject 被吞掉，
         定时器却继续跑 —— 界面永远停在「生成中」，而后端其实早就 failed 并退款了。
         现在连续 3 次拿不到就停轮询并切失败态，让用户至少知道没在下蛋。 */
      let misses = 0;
      const timer = setInterval(async () => {
        let body: any = null;
        try {
          const res = await api(`/api/generate/${id}`);
          body = res?.body;
          misses = 0;
        } catch {
          misses += 1;
          if (misses >= 3) {
            stopEstimate(el);
            clearInterval(timer);
            pollTimers.delete(timer);
            setFailed(el, '查询生成状态失败，请刷新页面查看结果');
            setState((s) => ({ ...s, phase: 'failed', error: 'poll_failed' }));
          }
          return;
        }
        const gen = (body?.generation ?? null) as Generation | null;
        if (!gen) return;
        if (gen.status === 'processing') {
          // 上游多半不回报真实进度（恒为 0）：估算推进器在跑，别用 0 把它盖回"呼吸"态
          if (typeof gen.progress === 'number' && gen.progress > 0) setPhase(el, '生成中', gen.progress);
          return;
        }
        stopEstimate(el);
        clearInterval(timer);
        pollTimers.delete(timer);
        if (gen.status === 'done') {
          renderResult(el, gen);
          setState((s) => ({ ...s, phase: 'done' }));
        } else {
          /* 这里原来错用了 setPhase —— 那是「生成中」的渲染（保留幕布和"预计 10-20 秒"），
             于是轮询到失败后卡片看着还在跑，还印着上游 JSON 原文，
             必须刷新页面才变成失败态（刷新走的是作品列表那条正常渲染路径）。
             失败就走 setFailed：换成失败样式 + errorText 过滤后的用户文案。 */
          setFailed(el, gen.errorMessage ?? gen.error ?? '', (gen as any).errorKind);
          setState((s) => ({ ...s, phase: 'failed', error: gen.error }));
        }
      }, 1000);
      pollTimers.add(timer);
    };

    let submitting = false;
    const submit = async () => {
      if (submitting) return;
      const prompt = (promptEl()?.textContent ?? '').trim();
      if (!prompt) return;
      const controls = window.__generateControls;
      const model = controls?.modelId ? models.find((item) => item.id === controls.modelId) ?? null : pickModel(models, activeTab(), want);
      if (!model) {
        setState({ phase: 'failed', prompt, error: 'no-model' });
        return;
      }
      const count = controls?.modelId === model.id ? controls.count : 1;
      const infinite = main.querySelector('.rapid-seg-inf')?.getAttribute('aria-pressed') === 'true';

      // 视频单条消耗高，提交前拉取当前视频日/月额度并弹窗二次确认，防止误点刷爆余额
      if (kindOfModel(model) === 'video') {
        const unitPrice = Number((model as any).priceCredits ?? 0);
        const estCost = Math.round(unitPrice * count * 100) / 100;
        let quotaLine = '';
        try {
          const qr = await api('/api/video/quota');
          const q = qr.body?.quota as
            | { dailyUsed?: number; dailyLimit?: number | null; monthlyUsed?: number; monthlyLimit?: number | null }
            | undefined;
          if (q) {
            if (q.dailyLimit === 0 || q.monthlyLimit === 0) {
              setState({ phase: 'failed', prompt, error: '当前账号暂未开通视频生成额度，请联系管理员。' });
              return;
            }
            const dLim = q.dailyLimit === null || q.dailyLimit === undefined ? '不限' : `${q.dailyLimit} 币`;
            const mLim = q.monthlyLimit === null || q.monthlyLimit === undefined ? '不限' : `${q.monthlyLimit} 币`;
            quotaLine = `\n今日视频已用：${q.dailyUsed ?? 0} / ${dLim} · 本月：${q.monthlyUsed ?? 0} / ${mLim}`;
          }
        } catch { /* 额度展示拉取失败不阻塞，后端提交事务仍会强校验 */ }
        const ok = await askConfirm(
          `确认提交视频生成？\n模型：${model.name || model.id}（${count} 条${estCost > 0 ? `，预计约 ${estCost} 币` : ''}）${quotaLine}\n\n若生成失败，积分会自动全额退还且不计入视频额度。`,
        );
        if (!ok) return;
      }

      submitting = true;
      setState({ phase: 'running', prompt });
      try {
        for (let index = 0; index < count; index += 1) {
          const el = makeTile(prompt);
          if (!el) return;
          el.dataset.origPrompt = prompt;
          try { el.dataset.origRefs = JSON.stringify(window.__referenceInputs || {}); } catch { /* ignore */ }
          setPhase(el, '提交中', 0);
          const inputs = buildInputs(model, prompt);
          if (controls?.modelId === model.id) Object.assign(inputs, controls.inputs);
          for (const [key, value] of Object.entries(window.__referenceInputs || {})) {
            if ((model.inputs || []).some((field) => field.id === key)) inputs[key] = value;
          }
          const activeReferences = Object.entries(window.__referenceInputs || {})
            .filter(([key]) => (model.inputs || []).some((field) => field.id === key))
            .map(([, value]) => value);
          let projectId = window.__generateProjectId;
          if (!projectId) {
            try { projectId = localStorage.getItem('wangpai.generate.project') || undefined; } catch { /* ignore */ }
          }
          const { res, body } = await api('/api/generate', {
            method: 'POST',
            headers: { 'idempotency-key': `ui-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}` },
            body: JSON.stringify({
              modelId: model.id,
              inputs,
              outputType: (model.outputTypes ?? [])[0],
              ...(projectId ? { projectId } : {}),
              ...(activeReferences.length ? { referenceNames: activeReferences } : {}),
            }),
          });
          if (!res.ok || !body?.generation) {
            const code = (body?.code as string) ?? `HTTP ${res.status}`;
            const message = (body?.error as string) ?? `生成失败（${code}）`;
            setFailed(el, message);
            setState({ phase: 'failed', prompt, error: code });
            continue;
          }
          const gen = body.generation as Generation;
          setPhase(el, '生成中', gen.progress ?? 0);
          // 交给估算推进器接管（火山等上游的 progress 恒为 0）
          startEstimate(el, kindOfModel(model));
          poll(gen.id, el);
          /* 提交成功 → 通知提示词区清空附件和输入。
             用户反馈「提交出去了对话框还有内容」，之前没有任何清理时机。 */
          try {
            window.dispatchEvent(new CustomEvent('generate-submitted', { detail: { modelId: model.id, prompt } }));
          } catch { /* ignore */ }
        }
      } finally {
        window.setTimeout(() => { submitting = false; }, infinite ? 0 : 1200);
      }
    };

    const onSubmit = (event: Event) => {
      event.preventDefault();
      void submit();
    };
    // syncPrice 定义在后面，这里先留一个可调用引用，供「切换 tab」时触发
    let syncPriceSafe: () => void = () => {};

    const onClick = (event: Event) => {
      const el = event.target as HTMLElement | null;

      // 切换 视频 / 图像 / 音频 tab：模型与价格都要跟着换
      // （静态快照里的模型名是硬编码的，不重算就会一直显示视频模型）
      const tabBtn = el?.closest?.('.generate-media-tab') as HTMLElement | null;
      if (tabBtn) {
        // `/generate` 是按 ?type= 渲染不同快照的三个变体（video / image / audio），
        // 所以切 tab 不是改 class，是改成路由参数。
        const media = tabBtn.dataset.media || '';
        if (!media) return;
        const cur = new URLSearchParams(window.location.search).get('type') || 'video';
        if (media === cur) return;
        showTabPending();
        event.preventDefault();
        // tool/intent 只对视频有意义，切走时清掉
        syncPriceSafe();
        // 「空间」不是生成页的一个变体，它是无限画布 —— 线上一路跳到 /canvas
        if (media === 'spaces') {
          routerRef.current.push('/canvas');
          return;
        }
        routerRef.current.push(`/generate?type=${encodeURIComponent(media)}`);
        return;
      }

      const target = el?.closest?.('button.generate-submit-button');
      if (!target) return;
      event.preventDefault();
      void submit();
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        void submit();
      }
    };

    const form = submitButton()?.closest('form') ?? null;
    form?.addEventListener('submit', onSubmit);
    const mainEl = main as HTMLElement;
    mainEl.addEventListener('click', onClick, true);
    mainEl.addEventListener('keydown', onKey as EventListener);

    // The captured composer ships the submit button `disabled` (that is the
    // empty-prompt state), and a disabled button swallows clicks entirely — which
    // is also why the captured page cannot be submitted as-is. The live site
    // enables it once there is a prompt, so track the prompt box and mirror that.
    const syncSubmitState = () => {
      const button = submitButton();
      const prompt = promptEl();
      if (!button || !prompt) return;
      const hasText = (prompt.textContent ?? '').trim().length > 0;
      if (button.disabled !== !hasText) button.disabled = !hasText;
    };
    const onInput = () => syncSubmitState();
    const promptHost = promptEl();
    promptHost?.addEventListener('input', onInput);
    const observer = promptHost ? new MutationObserver(onInput) : null;
    observer?.observe(promptHost as Node, { childList: true, characterData: true, subtree: true });
    syncSubmitState();


    // 把侧栏里的价格显示同步成所选模型的真实价（币 = 目录 priceCredits）
    const syncPrice = () => {
      const el = document.querySelector<HTMLElement>('.generate-submit-cost');
      if (!el) return;
      const controls = window.__generateControls;
      const m = controls?.modelId ? models.find((item) => item.id === controls.modelId) : pickModel(models, activeTab(), want);
      if (!m) return;
      // 暴露当前模型 id，供「AI 提示词」扩写等工具读取（它们在 DOM 层，拿不到 React 状态）
      (window as unknown as { __currentModelId?: string }).__currentModelId = m.id;

      // 模型下拉框的文案在静态快照里是硬编码的，且**视频/图像/音频三个 tab 各有一份**
      // （「新Seedance 2.5 满血」/「GPT Image 2」/「ElevenLabs 音效」）。
      // 只改第一个会同步到隐藏的节点，所以按可见性挑出当前 tab 的那一个。
      if (m.name) {
        const labels = document.querySelectorAll<HTMLElement>('.mp-trigger-label');
        let synced = 0;
        for (const el of labels) {
          // offsetParent 为 null 表示被 display:none 的祖先隐藏（非活跃 tab）
          if (el.offsetParent === null) continue;
          if (el.textContent !== m.name) {
            el.textContent = m.name;
            el.setAttribute('title', m.name);
          }
          synced += 1;
        }
        // 兜底：都没有可见的（比如 SSR 首帧布局未完成）就改第一个
        if (!synced && labels[0] && labels[0].textContent !== m.name) {
          labels[0].textContent = m.name;
          labels[0].setAttribute('title', m.name);
        }
      }
      // 顺带把「生成」按钮旁的单价也按档位刷新
      const hint = document.querySelector<HTMLElement>('.mp-trigger-meta, .mp-trigger-price');
      if (hint && m.priceCredits != null) {
        hint.textContent = String(m.priceCredits);
      }
      const currentInputs = buildInputs(m, '');
      if (controls?.modelId === m.id) Object.assign(currentInputs, controls.inputs);
      const coin = priceCreditsOf(m, currentInputs) * (controls?.modelId === m.id ? controls.count : 1);
      const text = /\u98de\u884c\u5e01/.test(el.textContent ?? '') ? `${coin} 币` : String(coin);
      if (el.textContent !== text) el.textContent = text;
    };
    // ---- 超分 / 白膜：隐藏普通视频生成才有的区块，插入专用面板 ----
    if (isUpscaleTool) {
      for (const blk of ['refs', 'media-refs', 'prompt', 'params']) {
        document.querySelectorAll<HTMLElement>(`.generate-control-section[data-block="${blk}"]`).forEach((e) => {
          e.style.display = 'none';
        });
      }
      const modelSec = document.querySelector<HTMLElement>('.generate-control-section[data-block="model"]');
      if (modelSec) {
        let host = document.getElementById('upscale-panel-host');
        if (!host) {
          host = document.createElement('div');
          host.id = 'upscale-panel-host';
          host.style.display = 'grid';
          host.style.gap = '14px';
          modelSec.after(host);
        }
        setUpscaleHost(host);
      }
      // 提交按钮：没有源视频时官方文案是「请先上传源视频」
      const sub = document.querySelector<HTMLButtonElement>('button.generate-submit-button');
      if (sub) {
        sub.dataset.upscaleMode = tool || 'upscale';
      }
    } else {
      // 普通视频生成：确保被隐藏的区块恢复（客户端路由来回切时）
      for (const blk of ['refs', 'media-refs', 'prompt', 'params']) {
        document.querySelectorAll<HTMLElement>(`.generate-control-section[data-block="${blk}"]`).forEach((e) => {
          e.style.display = '';
        });
      }
      const stale = document.getElementById('upscale-panel-host');
      if (stale) stale.remove();
    }

    // 项目选择器：把当前项目 id 带到提交里（ProjectSelector 写在 localStorage）
    try {
      const pid = localStorage.getItem('wangpai.generate.project');
      if (pid) (window as unknown as { __generateProjectId?: string }).__generateProjectId = pid;
    } catch { /* ignore */ }

    syncPriceSafe = syncPrice;  // 让 tab 切换事件能调用
    document.addEventListener('generate:controls-change', syncPriceSafe);

    // 三个变体是各自独立的静态快照：只有 video 的那份带 `is-active`，
    // image / audio 的 tab 都没高亮。按 URL 的 ?type= 补上。
    const curType = new URLSearchParams(window.location.search).get('type') || 'video';
    for (const b of document.querySelectorAll<HTMLElement>('.generate-media-tab')) {
      const media = b.dataset.media || '';
      const on = media === curType;
      if (b.classList.contains('is-active') !== on) b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    syncPrice();

    // observable readiness marker: the verify script asserts this before driving
    mainEl.dataset.generateFlow = 'ready';

    return () => {
      pollTimers.forEach((timer) => clearInterval(timer));
      pollTimers.clear();
      document.removeEventListener('generate:controls-change', syncPriceSafe);
      form?.removeEventListener('submit', onSubmit);
      mainEl.removeEventListener('click', onClick, true);
      mainEl.removeEventListener('keydown', onKey as EventListener);
      promptHost?.removeEventListener('input', onInput);
      observer?.disconnect();
      mainEl.querySelectorAll('[data-local-flow]').forEach((n) => n.remove());
      delete mainEl.dataset.generateFlow;
    };
  }, [models, want]);

  // 超分/白膜的专用面板通过 portal 挂到「模型」区块后面
  const upscalePortal =
    isUpscaleTool && upscaleHost && typeof document !== 'undefined'
      ? createPortal(<UpscalePanel mode={tool === 'depth' ? 'depth' : 'upscale'} />, upscaleHost)
      : null;

  if (state.phase === 'idle') return <>{upscalePortal}</>;

  return <>{upscalePortal}</>;
}
