// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_referral.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';
import type { CmsTextContent } from '@/lib/cms';

export function ReferralContent({
  pass = null,
  userName = '',
  content,
}: {
  pass?: {
    status?: string; code?: string | null; link?: string | null;
    shareIntent?: string | null; style?: string;
    invitedCount?: number; rebateRate?: number;
    pendingRebate?: number; paidRebate?: number;
    appliedAt?: string | null; reviewedAt?: string | null;
  } | null;
  userName?: string;
  content?: CmsTextContent;
} = {}) {
  const status = pass?.status ?? 'none';
  const rate = pass?.rebateRate ?? 2;
  const code = pass?.code ?? '';
  const approved = status === 'approved';
  const STATUS_TEXT: Record<string, string> = {
    none: '待签发', pending: '审核中', approved: '已签发', rejected: '已驳回',
  };
  const statusText = STATUS_TEXT[status] ?? '待签发';
  return (
    <>
      <div className="referral_root__0QFg7 __variable_161195">
        <div className="referral_frame__XQJmK">
          <div className="referral_scroller__hOfHL">
            <div className="referral_content__Z4A0b">
              <div className="referral_hero__qaFm4">
                <div className="referral_heroCopy__32EuQ">
                  <h1 className="referral_h1__1v2T1">
                    {content?.title || <><span className="referral_nw__uhB9x">申请一张邀请登机牌，</span><span className="referral_nw__uhB9x">带朋友来就能拿<em>2%</em></span></>}
                  </h1>
                  <p className="referral_sub__rSUIa">{content?.description || '审核通过后签发你的专属链接。好友用掉多少元宝，你按 2% 分批到账。'}</p>
                  <ol className="referral_legs__Ym8rn">
                    <li className="referral_legNow__u22QA">
                      <i>1</i>
                      <span>
                        <b>值机</b>
                        申请开通
                      </span>
                    </li>
                    <li>
                      <i>2</i>
                      <span>
                        <b>登机</b>
                        好友注册充值
                      </span>
                    </li>
                    <li>
                      <i>3</i>
                      <span>
                        <b>抵达</b>
                        按 2% 分批到账
                      </span>
                    </li>
                  </ol>
                </div>
                <div className="referral_map__y6J_m">
                  <div className="referral_mapHead__dgTCW">
                    我的航线图
                    <small className="referral_mono__CRWVE">ROUTE MAP</small>
                  </div>
                  <svg viewBox="0 0 460 240" role="img" aria-label="邀请航线图">
                    <path className="referral_gr__8d1os" d="M40 8V232"></path>
                    <path className="referral_gr__8d1os" d="M86 8V232"></path>
                    <path className="referral_gr__8d1os" d="M132 8V232"></path>
                    <path className="referral_gr__8d1os" d="M178 8V232"></path>
                    <path className="referral_gr__8d1os" d="M224 8V232"></path>
                    <path className="referral_gr__8d1os" d="M270 8V232"></path>
                    <path className="referral_gr__8d1os" d="M316 8V232"></path>
                    <path className="referral_gr__8d1os" d="M362 8V232"></path>
                    <path className="referral_gr__8d1os" d="M408 8V232"></path>
                    <path className="referral_gr__8d1os" d="M454 8V232"></path>
                    <path className="referral_gr__8d1os" d="M8 24H452"></path>
                    <path className="referral_gr__8d1os" d="M8 70H452"></path>
                    <path className="referral_gr__8d1os" d="M8 116H452"></path>
                    <path className="referral_gr__8d1os" d="M8 162H452"></path>
                    <path className="referral_gr__8d1os" d="M8 208H452"></path>
                    <g>
                      <path className="referral_arc__vHSyg referral_arcGhost__cxbJ_" d="M72 130Q197.8 20.1 360 60"></path>
                      <circle className="referral_dst__tf7nQ referral_dstGhost__LIqtw" cx="360" cy="60" r="9"></circle>
                      <text className="referral_lab__mb_Bd" x="360" y="64" textAnchor="middle">?</text>
                    </g>
                    <g>
                      <path className="referral_arc__vHSyg referral_arcGhost__cxbJ_" d="M72 130Q246.2 52.1 410 150"></path>
                      <circle className="referral_dst__tf7nQ referral_dstGhost__LIqtw" cx="410" cy="150" r="9"></circle>
                      <text className="referral_lab__mb_Bd" x="410" y="154" textAnchor="middle">?</text>
                    </g>
                    <g>
                      <path className="referral_arc__vHSyg referral_arcGhost__cxbJ_" d="M72 130Q199.2 108.3 290 200"></path>
                      <circle className="referral_dst__tf7nQ referral_dstGhost__LIqtw" cx="290" cy="200" r="9"></circle>
                      <text className="referral_lab__mb_Bd" x="290" y="204" textAnchor="middle">?</text>
                    </g>
                    <text className="referral_capT__cPdhb" x="252" y="134">开通后，每位好友都是一条航线</text>
                    <circle className="referral_hubGhost__GiSYe" cx="72" cy="130" r="18"></circle>
                    <text className="referral_hubT__vYPDL" x="72" y="131">♠</text>
                    <text className="referral_hubL__i6RZe" x="72" y="166">你</text>
                  </svg>
                  <div className="referral_mapCap__4OOMB">好友注册是一个点，充值后连成航线，飞机在飞就是在到账。</div>
                </div>
              </div>
              <section className="referral_pass__wpt8C referral_passVoid__GRes3" aria-label="SanHe AI 邀请登机牌">
                <div className="referral_passMain__Uuqes">
                  <div className="referral_passTop__7naXP">
                    <span className="referral_brand__ToDwx">
                      <span className="referral_brandMark__3bd0f" aria-hidden="true">♠</span>
                      SanHe AI 邀请登机牌
                      <small className="referral_brandTag__77_63 referral_mono__CRWVE">INVITE PASS</small>
                    </span>
                  </div>
                  <div className="referral_fields__vK_mY">
                    <div>
                      <span className="referral_fieldLabel__QSq8f">邀请人 · Passenger</span>
                      <b className="referral_fieldValue__1rHnb">{userName || '你'}</b>
                    </div>
                    <div>
                      <span className="referral_fieldLabel__QSq8f">航班号 · Flight</span>
                      <b className="referral_fieldValue__1rHnb referral_mono__CRWVE referral_fieldMuted__BqnJW">{code || '— — — —'}</b>
                    </div>
                    <div>
                      <span className="referral_fieldLabel__QSq8f">舱位 · Class</span>
                      <b className="referral_fieldValue__1rHnb">返利 {rate}%</b>
                    </div>
                    <div>
                      <span className="referral_fieldLabel__QSq8f">登机口 · Gate</span>
                      <b className="referral_fieldValue__1rHnb referral_fieldSm__0DFT1 referral_fieldMuted__BqnJW">{approved ? `G-{code.slice(0, 2).toUpperCase()}` : '待分配'}</b>
                    </div>
                    <div>
                      <span className="referral_fieldLabel__QSq8f">状态 · Status</span>
                      <b className="referral_fieldValue__1rHnb referral_fieldSm__0DFT1 referral_fieldMuted__BqnJW">{statusText}</b>
                    </div>
                    <div>
                      <span className="referral_fieldLabel__QSq8f">累计里程 · Miles</span>
                      <b className="referral_fieldValue__1rHnb referral_mono__CRWVE referral_fieldMuted__BqnJW">{pass?.invitedCount ?? 0}</b>
                    </div>
                  </div>
                  <div className="referral_route__BeJ22">
                    <span>你</span>
                    <span className="referral_routeLine__xOM5q">
                      <span className="referral_routePlane__TJEq6 ">
                        <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plane" aria-hidden="true">
                          <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"></path>
                        </svg>
                      </span>
                    </span>
                    <span>好友</span>
                  </div>
                  <div className="referral_strip__b1YIH">
                    <div>
                      <small>已邀请</small>
                      <span className="referral_stripValue__NrlYO">
                        {pass?.invitedCount ?? 0}
                        <span>人 · {pass?.invitedCount ?? 0} 人充值</span>
                      </span>
                    </div>
                    <div>
                      <small>待返</small>
                      <span className="referral_stripValue__NrlYO">
                        {pass?.pendingRebate ?? 0}
                        <span>元宝</span>
                      </span>
                    </div>
                    <div>
                      <small>已到账</small>
                      <span className="referral_stripValue__NrlYO">
                        {pass?.paidRebate ?? 0}
                        <span>元宝</span>
                      </span>
                    </div>
                  </div>
                </div>
                <div className="referral_stub__mJcXh">
                  {status !== 'none' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.7 }}>
                      <b style={{ fontSize: 15 }}>{statusText}</b>
                      {status === 'pending' && <span>申请已提交，管理员审核通过后登机牌上会出现你的专属链接和二维码。</span>}
                      {status === 'approved' && (
                        <>
                          <span>已签发，把下面的链接发给好友即可。</span>
                          <code id="referral-link" style={{ wordBreak: 'break-all', fontSize: 12 }}>{pass?.link}</code>
                          <button type="button" id="referral-copy" className="referral_btn__z98Qf referral_btnPrimary__r2klR">复制邀请链接</button>
                        </>
                      )}
                      {status === 'rejected' && <span>申请未通过，可以补充分享计划后重新提交。</span>}
                      {pass?.shareIntent && <span style={{ opacity: 0.7 }}>你的分享计划：{pass.shareIntent}</span>}
                    </div>
                  ) : (
                  <form style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    <textarea id="referral-apply-note" className="referral_textarea__ozFKq" rows={2} maxLength={500} placeholder="打算在哪分享（选填）" aria-label="打算在哪分享（选填）"></textarea>
                    <label className="referral_agree__BUaZd">
                      <input id="referral-apply-consent" type="checkbox" />
                      我已阅读并同意下方返利规则，知道返利按好友实际用掉的元宝计算，充值和申请通过都不会直接发放返利。
                    </label>
                    <button type="submit" id="referral-apply-submit" className="referral_btn__z98Qf referral_btnPrimary__r2klR" disabled>申请签发</button>
                    <div id="referral-apply-msg" style={{ fontSize: 12, minHeight: 16 }}></div>
                  </form>
                  )}
                </div>
              </section>
              <div className="referral_duo__gKGIT">
                <section className="referral_card__ja3A9 referral_calc__OfRk_" aria-label="算一算能拿多少">
                  <h2 className="referral_secTitle__PO4_X">算一算能拿多少</h2>
                  <label htmlFor="referral-calc-friends">
                    邀请几位好友
                    <b>10 位</b>
                  </label>
                  <input id="referral-calc-friends" min={1} max={50} type="range" defaultValue="10" />
                  <label htmlFor="referral-calc-spend">
                    每人每月用掉
                    <b>3,000 元宝</b>
                  </label>
                  <input id="referral-calc-spend" min={500} max={20000} step="500" type="range" defaultValue="3000" />
                  <div className="referral_calcOut__eQy7r" aria-live="polite">
                    <span>你每月约到账</span>
                    <span className="referral_mono__CRWVE">
                      <span className="sr-only">600</span>
                      <span className="referral_flaps__t6qOK" aria-hidden="true">
                        <span className="referral_fc__x2WXU  referral_flip__cGrH_">6</span>
                        <span className="referral_fc__x2WXU  referral_flip__cGrH_">0</span>
                        <span className="referral_fc__x2WXU  referral_flip__cGrH_">0</span>
                      </span>
                    </span>
                    <span>元宝</span>
                  </div>
                  <p className="referral_small__MGpUa">好友数 × 每人每月用掉 × 2%。只算用掉的部分，没用掉的继续待返。</p>
                </section>
                <section className="referral_card__ja3A9 referral_posterCard__w_J0E" aria-label="邀请海报">
                  <div className="referral_posterWrap__i9OQa">
                    <div className="referral_poster__b8Ez_ referral_posterPink__LcarL" aria-hidden="true">
                      <div className="referral_posterTop__ZHcBv">
                        <span>♠ SanHe AI</span>
                        <span>让想象，动起来</span>
                      </div>
                      <div className="referral_posterMid__gDMGs">
                        <b>
                          送你一张
                          <br />
                          登机牌
                        </b>
                        <span>用我的链接注册SanHe AI，一起用 AI 做视频</span>
                      </div>
                      <div className="referral_posterQr__tW0S8">
                        <svg viewBox="0 0 25 25" shapeRendering="crispEdges" role="img" aria-label="邀请链接二维码">
                          <path d="M0 0h1v1h-1zM1 0h1v1h-1zM2 0h1v1h-1zM3 0h1v1h-1zM4 0h1v1h-1zM5 0h1v1h-1zM6 0h1v1h-1zM9 0h1v1h-1zM10 0h1v1h-1zM12 0h1v1h-1zM13 0h1v1h-1zM18 0h1v1h-1zM19 0h1v1h-1zM20 0h1v1h-1zM21 0h1v1h-1zM22 0h1v1h-1zM23 0h1v1h-1zM24 0h1v1h-1zM0 1h1v1h-1zM6 1h1v1h-1zM10 1h1v1h-1zM13 1h1v1h-1zM14 1h1v1h-1zM15 1h1v1h-1zM16 1h1v1h-1zM18 1h1v1h-1zM24 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1zM3 2h1v1h-1zM4 2h1v1h-1zM6 2h1v1h-1zM8 2h1v1h-1zM10 2h1v1h-1zM12 2h1v1h-1zM15 2h1v1h-1zM18 2h1v1h-1zM20 2h1v1h-1zM21 2h1v1h-1zM22 2h1v1h-1zM24 2h1v1h-1zM0 3h1v1h-1zM2 3h1v1h-1zM3 3h1v1h-1zM4 3h1v1h-1zM6 3h1v1h-1zM8 3h1v1h-1zM10 3h1v1h-1zM12 3h1v1h-1zM13 3h1v1h-1zM14 3h1v1h-1zM18 3h1v1h-1zM20 3h1v1h-1zM21 3h1v1h-1zM22 3h1v1h-1zM24 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM3 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM8 4h1v1h-1zM9 4h1v1h-1zM12 4h1v1h-1zM16 4h1v1h-1zM18 4h1v1h-1zM20 4h1v1h-1zM21 4h1v1h-1zM22 4h1v1h-1zM24 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h1v1h-1zM10 5h1v1h-1zM12 5h1v1h-1zM13 5h1v1h-1zM15 5h1v1h-1zM16 5h1v1h-1zM18 5h1v1h-1zM24 5h1v1h-1zM0 6h1v1h-1zM1 6h1v1h-1zM2 6h1v1h-1zM3 6h1v1h-1zM4 6h1v1h-1zM5 6h1v1h-1zM6 6h1v1h-1zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM19 6h1v1h-1zM20 6h1v1h-1zM21 6h1v1h-1zM22 6h1v1h-1zM23 6h1v1h-1zM24 6h1v1h-1zM8 7h1v1h-1zM9 7h1v1h-1zM10 7h1v1h-1zM11 7h1v1h-1zM12 7h1v1h-1zM14 7h1v1h-1zM15 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM3 8h1v1h-1zM4 8h1v1h-1zM5 8h1v1h-1zM6 8h1v1h-1zM10 8h1v1h-1zM11 8h1v1h-1zM12 8h1v1h-1zM13 8h1v1h-1zM14 8h1v1h-1zM15 8h1v1h-1zM18 8h1v1h-1zM19 8h1v1h-1zM20 8h1v1h-1zM21 8h1v1h-1zM22 8h1v1h-1zM1 9h1v1h-1zM2 9h1v1h-1zM11 9h1v1h-1zM13 9h1v1h-1zM16 9h1v1h-1zM19 9h1v1h-1zM23 9h1v1h-1zM0 10h1v1h-1zM2 10h1v1h-1zM4 10h1v1h-1zM5 10h1v1h-1zM6 10h1v1h-1zM9 10h1v1h-1zM13 10h1v1h-1zM14 10h1v1h-1zM15 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM19 10h1v1h-1zM20 10h1v1h-1zM21 10h1v1h-1zM23 10h1v1h-1zM24 10h1v1h-1zM2 11h1v1h-1zM4 11h1v1h-1zM5 11h1v1h-1zM7 11h1v1h-1zM8 11h1v1h-1zM10 11h1v1h-1zM11 11h1v1h-1zM12 11h1v1h-1zM14 11h1v1h-1zM15 11h1v1h-1zM17 11h1v1h-1zM18 11h1v1h-1zM19 11h1v1h-1zM24 11h1v1h-1zM2 12h1v1h-1zM3 12h1v1h-1zM4 12h1v1h-1zM6 12h1v1h-1zM8 12h1v1h-1zM10 12h1v1h-1zM13 12h1v1h-1zM14 12h1v1h-1zM17 12h1v1h-1zM18 12h1v1h-1zM19 12h1v1h-1zM20 12h1v1h-1zM22 12h1v1h-1zM23 12h1v1h-1zM24 12h1v1h-1zM0 13h1v1h-1zM1 13h1v1h-1zM2 13h1v1h-1zM4 13h1v1h-1zM5 13h1v1h-1zM8 13h1v1h-1zM10 13h1v1h-1zM12 13h1v1h-1zM13 13h1v1h-1zM16 13h1v1h-1zM19 13h1v1h-1zM21 13h1v1h-1zM23 13h1v1h-1zM0 14h1v1h-1zM2 14h1v1h-1zM3 14h1v1h-1zM5 14h1v1h-1zM6 14h1v1h-1zM9 14h1v1h-1zM14 14h1v1h-1zM15 14h1v1h-1zM16 14h1v1h-1zM17 14h1v1h-1zM19 14h1v1h-1zM20 14h1v1h-1zM21 14h1v1h-1zM23 14h1v1h-1zM24 14h1v1h-1zM0 15h1v1h-1zM3 15h1v1h-1zM8 15h1v1h-1zM10 15h1v1h-1zM12 15h1v1h-1zM14 15h1v1h-1zM15 15h1v1h-1zM19 15h1v1h-1zM20 15h1v1h-1zM24 15h1v1h-1zM0 16h1v1h-1zM2 16h1v1h-1zM3 16h1v1h-1zM4 16h1v1h-1zM6 16h1v1h-1zM8 16h1v1h-1zM10 16h1v1h-1zM12 16h1v1h-1zM13 16h1v1h-1zM15 16h1v1h-1zM16 16h1v1h-1zM17 16h1v1h-1zM18 16h1v1h-1zM19 16h1v1h-1zM20 16h1v1h-1zM22 16h1v1h-1zM8 17h1v1h-1zM13 17h1v1h-1zM15 17h1v1h-1zM16 17h1v1h-1zM20 17h1v1h-1zM21 17h1v1h-1zM0 18h1v1h-1zM1 18h1v1h-1zM2 18h1v1h-1zM3 18h1v1h-1zM4 18h1v1h-1zM5 18h1v1h-1zM6 18h1v1h-1zM9 18h1v1h-1zM11 18h1v1h-1zM12 18h1v1h-1zM13 18h1v1h-1zM14 18h1v1h-1zM16 18h1v1h-1zM18 18h1v1h-1zM20 18h1v1h-1zM22 18h1v1h-1zM23 18h1v1h-1zM24 18h1v1h-1zM0 19h1v1h-1zM6 19h1v1h-1zM8 19h1v1h-1zM10 19h1v1h-1zM11 19h1v1h-1zM14 19h1v1h-1zM16 19h1v1h-1zM20 19h1v1h-1zM21 19h1v1h-1zM0 20h1v1h-1zM2 20h1v1h-1zM3 20h1v1h-1zM4 20h1v1h-1zM6 20h1v1h-1zM8 20h1v1h-1zM9 20h1v1h-1zM11 20h1v1h-1zM15 20h1v1h-1zM16 20h1v1h-1zM17 20h1v1h-1zM18 20h1v1h-1zM19 20h1v1h-1zM20 20h1v1h-1zM22 20h1v1h-1zM23 20h1v1h-1zM24 20h1v1h-1zM0 21h1v1h-1zM2 21h1v1h-1zM3 21h1v1h-1zM4 21h1v1h-1zM6 21h1v1h-1zM8 21h1v1h-1zM10 21h1v1h-1zM12 21h1v1h-1zM13 21h1v1h-1zM15 21h1v1h-1zM17 21h1v1h-1zM18 21h1v1h-1zM20 21h1v1h-1zM21 21h1v1h-1zM22 21h1v1h-1zM23 21h1v1h-1zM24 21h1v1h-1zM0 22h1v1h-1zM2 22h1v1h-1zM3 22h1v1h-1zM4 22h1v1h-1zM6 22h1v1h-1zM8 22h1v1h-1zM13 22h1v1h-1zM14 22h1v1h-1zM15 22h1v1h-1zM21 22h1v1h-1zM22 22h1v1h-1zM24 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM9 23h1v1h-1zM10 23h1v1h-1zM12 23h1v1h-1zM13 23h1v1h-1zM16 23h1v1h-1zM17 23h1v1h-1zM18 23h1v1h-1zM19 23h1v1h-1zM20 23h1v1h-1zM21 23h1v1h-1zM24 23h1v1h-1zM0 24h1v1h-1zM1 24h1v1h-1zM2 24h1v1h-1zM3 24h1v1h-1zM4 24h1v1h-1zM5 24h1v1h-1zM6 24h1v1h-1zM8 24h1v1h-1zM9 24h1v1h-1zM10 24h1v1h-1zM12 24h1v1h-1zM14 24h1v1h-1zM17 24h1v1h-1zM19 24h1v1h-1zM20 24h1v1h-1zM21 24h1v1h-1zM22 24h1v1h-1zM23 24h1v1h-1zM24 24h1v1h-1z" fill="currentColor"></path>
                        </svg>
                      </div>
                      <div className="referral_posterFoot__wsQAf">
                        <span>扫码登机</span>
                        <span className="referral_mono__CRWVE">{code || '————'}</span>
                      </div>
                    </div>
                    <div className="referral_posterLock__awBCP">{"{"}{approved ? `你的专属链接：${pass?.link}` : '开通后生成你的专属海报'}{"}"}</div>
                  </div>
                  <div className="referral_posterSide__o5_2r">
                    <h2 className="referral_secTitle__PO4_X">邀请海报</h2>
                    <p>发朋友圈、微信群更方便。朋友扫码直接进你的链接，不用手动复制。</p>
                    <div className="referral_row__ijRp7">
                      <button type="button" className="referral_btn__z98Qf referral_btnPrimary__r2klR " disabled={!approved}>
                        <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-download" aria-hidden="true">
                          <path d="M12 15V3"></path>
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                          <path d="m7 10 5 5 5-5"></path>
                        </svg>
                        保存海报
                      </button>
                      <button type="button" id="referral-style" className="referral_btn__z98Qf">换个样式</button>
                    </div>
                  </div>
                </section>
              </div>
              <section className="referral_faq__Fwcud" aria-label="常见问题">
                <h2 className="referral_secTitle__PO4_X">常见问题</h2>
                <div className="referral_faqGrid__HGCae">
                  <details open>
                    <summary>完整规则</summary>
                    <section aria-label="邀请返利规则" style={{ fontSize: "13px", lineHeight: 1.9, color: "var(--text-secondary)" }}>
                      <ul style={{ margin: "0px", paddingLeft: "20px", listStyle: "disc" }}>
                        <li>先申请，管理员审批通过后，才能获取并分享专属邀请链接。</li>
                        <li>当前返利比例为 2%，按被邀请人实际消耗的充值积分计算。充值只产生待返积分，不会直接入账。</li>
                        <li>每笔返利经审核通过后，随有效消耗分批入账；未消耗、已退款的部分不返，失败任务退回积分时会冲回对应返利。赠送积分不计返利。</li>
                        <li>通过邀请链接注册的账号不能创建或加入团队，也不能被拉入团队。</li>
                        <li>比例以每笔返利记录为准；已按旧规则入账的历史返利保留。</li>
                      </ul>
                    </section>
                  </details>
                  <details>
                    <summary>怎么开通？</summary>
                    <p>在上面的登机牌里提交申请，管理员审核通过后，登机牌上会出现你的专属链接和二维码。</p>
                  </details>
                  <details>
                    <summary>什么时候到账？</summary>
                    <p>好友每次充值都会记一笔待返。这笔审核通过后，他用掉多少元宝，你就按 2% 到账多少，系统定期自动结算。</p>
                  </details>
                  <details>
                    <summary>好友充了没用，我能拿到吗？</summary>
                    <p>没用掉的部分继续算待返，等他用掉再到账。</p>
                  </details>
                  <details>
                    <summary>退款和失败任务怎么算？</summary>
                    <p>退款的部分不计返利；任务失败退回的元宝会冲回对应返利。赠送的元宝也不计。</p>
                  </details>
                  <details>
                    <summary>为什么有一笔被驳回？</summary>
                    <p>审核没通过的那笔会写明原因，显示在航班动态那一行下面。</p>
                  </details>
                  <details>
                    <summary>邀请来的朋友有什么限制？</summary>
                    <p>通过邀请链接注册的账号不能创建或加入团队，也不能被拉入团队。</p>
                  </details>
                  <details>
                    <summary>比例以后会变吗？</summary>
                    <p>每笔返利按记录时的比例计算，已经到账的不受影响。</p>
                  </details>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
