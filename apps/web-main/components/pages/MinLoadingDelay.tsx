'use client';

import * as React from 'react';

/**
 * 进入画布时的 `space-preparing` 加载动画 —— **照抄官方 CSS 原值**
 *
 * 来源：`https://wangpaiai.com/_next/static/css/7fe8675ff924fd15.css`
 * （REA 拿不到 CDP，改用 `bsk network` 抓运行时资源列表 → 下载 CSS → dump CSSOM 定位）
 *
 * 官方规则（原值）：
 *
 *   .space-preparing {
 *     --sp-ace-at: 1450ms; --sp-fan-at: 1800ms;
 *     position: fixed; inset: 0; z-index: 1000; overflow: hidden;
 *     color-scheme: dark; background-color: rgb(15,16,18);
 *     transition: opacity .24s;
 *   }
 *   .space-preparing__card {
 *     border-radius: 10px; background-color: rgb(27,28,31);
 *     border: 1px solid rgb(52,54,60);
 *     transform-origin: 50% 100%; opacity: 0;
 *     animation: sp-fan-in .56s cubic-bezier(.2,.9,.25,1)
 *                calc(var(--sp-fan-at) + var(--sp-i,0) * 50ms + var(--sp-phase,0s)) both,
 *                sp-fade-in .26s ease
 *                calc(var(--sp-fan-at) + var(--sp-i,0) * 50ms + var(--sp-phase,0s)) both;
 *   }
 *   .space-preparing__card:not(--ace) .space-preparing__face::before {
 *     inset: 7px; border-radius: 6px; border: 1px solid rgba(255,255,255,.06);
 *     background: repeating-linear-gradient(45deg,  rgba(255,255,255,.035) 0 1px, transparent 1px 9px),
 *                 repeating-linear-gradient(-45deg, rgba(255,255,255,.035) 0 1px, transparent 1px 9px);
 *   }
 *   .space-preparing__mark { left:50%; top:50%; width:28%; transform: translate(-50%,-50%); }
 *   .space-preparing__card--ace {
 *     background-color: rgb(29,30,34); border-color: rgba(255,255,255,.18);
 *     transform-origin: 50% 50%;
 *     animation: sp-ace-in .52s cubic-bezier(.2,.8,.2,1) calc(var(--sp-ace-at) + var(--sp-phase,0s)) both,
 *                sp-fade-in .42s ease                     calc(var(--sp-ace-at) + var(--sp-phase,0s)) both,
 *                sp-ace-glow 2.6s ease-in-out infinite;
 *   }
 *   .space-preparing__corner {
 *     display: grid; justify-items: center; gap: 2px;
 *     color: rgb(236,236,239); font: 600 15px/1 Georgia, "Times New Roman", serif;
 *   }
 *   .space-preparing__corner small { font-size: 11px; }
 *   .space-preparing__corner--tl { left: 9px; top: 9px; }
 *   .space-preparing__corner--br { right: 9px; bottom: 9px; transform: rotate(180deg); }
 *   .space-preparing__caption {
 *     left: 50%; top: calc(50% + min(180px, 22vh)); transform: translate(-50%,-50%);
 *     font-size: 15px; color: rgb(150,153,161); letter-spacing: .01em; white-space: nowrap;
 *     text-shadow: rgb(15,16,18) 0 0 14px, rgb(15,16,18) 0 0 4px;
 *   }
 *
 *   @keyframes sp-fade-in  { 0%{opacity:0} to{opacity:1} }
 *   @keyframes sp-ace-in   { 0%{transform:scale(1.08)} to{transform:none} }
 *   @keyframes sp-fan-in   { 0%{transform:none}
 *                            to{transform:translate(calc(var(--sp-cw)*var(--fx)),calc(var(--sp-ch)*var(--fy))) rotate(var(--fr))} }
 *   @keyframes sp-ace-glow { 0%,to{box-shadow:0 0 30px rgba(var(--site-accent-rgb,255,87,174),.12)}
 *                            50%{box-shadow:0 0 46px rgba(var(--site-accent-rgb,255,87,174),.26)} }
 *
 * ⚠️ 三点关键差异（我第一版全做错了）：
 *   1. **A♠ 是深色的**（`rgb(29,30,34)`），不是白牌；角标是浅色 Georgia 15px，不是黑字 26px
 *   2. `--fr` 是**带单位的角度**（`-13deg`），`--fx/--fy` 是**比例**，配合 `--sp-cw/--sp-ch` 算位移
 *   3. 牌**不是一开始就散开**：`sp-fan-in` 从 `transform:none`（叠在一起）扇出到目标角度
 *
 * 唯一改动：把官方的 1800ms / 1450ms 提前到 620ms / 460ms ——
 * 官方在 Cloudflare 后面首字节要等 2 秒，本地后端 5ms 就回了，
 * 用原时序用户只会看到一片黑。
 */

const CARD_W = 219.13;
const CARD_H = 302.4;

/** 4 张背面牌：--fx/--fy 是比例，--fr 是带单位角度（官方原值） */
const BACK_CARDS = [
  { fx: -0.42, fy: 0.05, fr: '-13deg' },
  { fx: 0.42, fy: 0.05, fr: '13deg' },
  { fx: -0.21, fy: 0.015, fr: '-6.5deg' },
  { fx: 0.21, fy: 0.015, fr: '6.5deg' },
];

/**
 * 时序（本地压缩版，结构照官方）：
 *   0     ~ 180ms        空场
 *   180   ~ 700ms        A♠ 淡入 + 开始呼吸发光
 *   300   ~ 860ms        4 张牌依次扇出（300 + i*50ms 起扇，每张 .56s）
 *   860   ~ 1120ms       完整展开停留
 *   1120  ~ 1380ms       淡出
 *
 * ⚠️ 之前 FADE_OUT_AT = 980 是错的：牌 620ms 才开始扇、.56s 才扇完（1180ms），
 * 980ms 就淡出等于牌刚散开一半就消失，用户只看到 300ms。
 */
const FAN_AT = 300;
const ACE_AT = 180;
const FADE_OUT_AT = 1120;

const CSS = `
.wp-preparing {
  --sp-ace-at: ${ACE_AT}ms;
  --sp-fan-at: ${FAN_AT}ms;
  --sp-cw: ${CARD_W}px;
  --sp-ch: ${CARD_H}px;
  --site-accent-rgb: 255, 87, 174;
  position: fixed;
  inset: 0;
  z-index: 1000;
  overflow: hidden;
  color-scheme: dark;
  background-color: rgb(15, 16, 18);
  transition: opacity .24s;
  display: grid;
  place-items: center;
}
.wp-preparing[data-exiting="1"] { opacity: 0; pointer-events: none; }

.wp-preparing__grid, .wp-preparing__logo {
  position: absolute; left: 0; top: 0; pointer-events: none;
  width: 100%; height: 100%;
}

.wp-preparing__stage {
  position: relative;
  width: var(--sp-cw);
  height: var(--sp-ch);
  transform: translateY(-6%);
}

.wp-preparing__card {
  position: absolute;
  inset: 0;
  width: var(--sp-cw);
  height: var(--sp-ch);
  box-sizing: border-box;
  overflow: hidden;
  border-radius: 10px;
  background-color: rgb(27, 28, 31);
  border: 1px solid rgb(52, 54, 60);
  transform-origin: 50% 100%;
  opacity: 0;
  animation:
    sp-fan-in .56s cubic-bezier(.2, .9, .25, 1) calc(var(--sp-fan-at) + var(--sp-i, 0) * 50ms) both,
    sp-fade-in .26s ease calc(var(--sp-fan-at) + var(--sp-i, 0) * 50ms) both;
}

.wp-preparing__face {
  position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
}

.wp-preparing__card:not(.wp-preparing__card--ace) .wp-preparing__face::before {
  content: "";
  position: absolute;
  inset: 7px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, .06);
  background:
    repeating-linear-gradient(45deg, rgba(255,255,255,.035) 0, rgba(255,255,255,.035) 1px, transparent 1px, transparent 9px),
    repeating-linear-gradient(-45deg, rgba(255,255,255,.035) 0, rgba(255,255,255,.035) 1px, transparent 1px, transparent 9px);
}

.wp-preparing__mark {
  position: absolute; left: 50%; top: 50%;
  width: 28%;
  transform: translate(-50%, -50%);
}

.wp-preparing__card--ace {
  background-color: rgb(29, 30, 34);
  border-color: rgba(255, 255, 255, .18);
  transform-origin: 50% 50%;
  animation:
    sp-ace-in .52s cubic-bezier(.2, .8, .2, 1) calc(var(--sp-ace-at)) both,
    sp-fade-in .42s ease calc(var(--sp-ace-at)) both,
    sp-ace-glow 2.6s ease-in-out infinite;
}

.wp-preparing__corner {
  position: absolute;
  display: grid;
  justify-items: center;
  gap: 2px;
  color: rgb(236, 236, 239);
  font: 600 15px / 1 Georgia, "Times New Roman", serif;
}
.wp-preparing__corner small { font-size: 11px; }
.wp-preparing__corner--tl { left: 9px; top: 9px; }
.wp-preparing__corner--br { right: 9px; bottom: 9px; transform: rotate(180deg); }

.wp-preparing__caption {
  position: absolute;
  left: 50%;
  /* 官方是 min(180px, 22vh)；但视口矮（<820px）时 22vh 会把文字压进牌面，
     所以改成"牌底之下至少 26px"，两种算法取大值 */
  top: calc(50% + max(min(180px, 22vh), 178px));
  transform: translate(-50%, -50%);
  font-size: 15px;
  color: rgb(150, 153, 161);
  letter-spacing: .01em;
  white-space: nowrap;
  text-shadow: rgb(15, 16, 18) 0 0 14px, rgb(15, 16, 18) 0 0 4px;
}

@keyframes sp-fade-in { 0% { opacity: 0 } to { opacity: 1 } }
@keyframes sp-ace-in { 0% { transform: scale(1.08) } to { transform: none } }
@keyframes sp-fan-in {
  0% { transform: none }
  to { transform: translate(calc(var(--sp-cw) * var(--fx)), calc(var(--sp-ch) * var(--fy))) rotate(var(--fr)) }
}
@keyframes sp-ace-glow {
  0%, to { box-shadow: 0 0 30px rgba(var(--site-accent-rgb), .12) }
  50%    { box-shadow: 0 0 46px rgba(var(--site-accent-rgb), .26) }
}

@media (prefers-reduced-motion: reduce) {
  .wp-preparing__card {
    animation: none;
    opacity: 1;
    transform: translate(calc(var(--sp-cw) * var(--fx)), calc(var(--sp-ch) * var(--fy))) rotate(var(--fr));
  }
  .wp-preparing__card--ace { animation: none; transform: none; }
}
`;

export function MinLoadingDelay() {
  const [exiting, setExiting] = React.useState(false);
  const [gone, setGone] = React.useState(false);

  React.useEffect(() => {
    const t1 = window.setTimeout(() => setExiting(true), FADE_OUT_AT);
    const t2 = window.setTimeout(() => setGone(true), FADE_OUT_AT + 260);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (gone) return null;

  return (
    <>
      <style>{CSS}</style>
      <div
        className="wp-preparing"
        data-canvas-loading="1"
        data-exiting={exiting ? '1' : '0'}
        role="status"
        aria-live="polite"
      >
        {/* 网格（官方是 canvas 绘制，这里用 CSS 渐变还原同一观感） */}
        <div
          className="wp-preparing__grid"
          aria-hidden="true"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.042) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.042) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            maskImage: 'radial-gradient(circle at 50% 46%, #000 0%, transparent 72%)',
            WebkitMaskImage: 'radial-gradient(circle at 50% 46%, #000 0%, transparent 72%)',
          }}
        />

        <div className="wp-preparing__stage">
          {BACK_CARDS.map((c, i) => (
            <div
              key={i}
              className="wp-preparing__card"
              style={{ '--fx': c.fx, '--fy': c.fy, '--fr': c.fr, '--sp-i': i } as React.CSSProperties}
            >
              <div className="wp-preparing__face">
                <svg className="wp-preparing__mark" viewBox="0 0 100 116" aria-hidden="true">
                  <path
                    d="M50 0C50 0 0 40 0 66C0 84 14 94 28 94C38 94 45 89 48 83C47 96 42 106 34 116L66 116C58 106 53 96 52 83C55 89 62 94 72 94C86 94 100 84 100 66C100 40 50 0 50 0Z"
                    fill="#34363c"
                  />
                </svg>
              </div>
            </div>
          ))}

          {/* A♠ —— 深色牌面 + 浅色 Georgia 角标 */}
          <div className="wp-preparing__card wp-preparing__card--ace" style={{ '--sp-i': 4 } as React.CSSProperties}>
            <div className="wp-preparing__face">
              <span className="wp-preparing__corner wp-preparing__corner--tl">
                A<small>♠</small>
              </span>
              <span className="wp-preparing__corner wp-preparing__corner--br">
                A<small>♠</small>
              </span>
            </div>
          </div>
        </div>

        <div className="wp-preparing__caption">正在准备你的空间…</div>
      </div>
    </>
  );
}
