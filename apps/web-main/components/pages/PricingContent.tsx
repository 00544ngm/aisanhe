// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: main_pricing.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';
import type { CmsPricingTier, CmsTextContent } from '@/lib/cms';

export function PricingContent({ balance = 0, userName = '', content, tiers = [] }: { balance?: number; userName?: string; content?: CmsTextContent; tiers?: CmsPricingTier[] } = {}) {
  const title = content?.title || '把下一段灵感，送上航线。';
  const description = content?.description || '选择补给额度，预览充值后的余额。';
  return (
    <>
      <div className="pricing_page__aR2vI">
        <div className="pricing_recharge__4ILk1" lang="zh-CN">
          <section className="pricing_hero__NbRif" aria-labelledby="recharge-title">
            <header className="pricing_heading__DTPTV">
              <h1 id="recharge-title">
                <span style={{ display: "block", fontFamily: "inherit", fontWeight: "inherit", fontSize: "inherit", letterSpacing: "inherit", lineHeight: "inherit", textAlign: "inherit", color: "inherit", whiteSpace: "pre-wrap" }}>
                  <span aria-hidden="true" style={{ color: "inherit" }}>
                    {title}
                    <span style={{ display: "inline-block", boxSizing: "border-box", width: "8px", height: "0.95em", marginLeft: "0.08em", verticalAlign: "-0.08em", backgroundColor: "var(--route-pink)", border: "1.5px solid transparent", borderRadius: "2px", opacity: 1, willChange: "opacity" }}></span>
                  </span>
                  <span style={{ position: "absolute", width: "1px", height: "1px", padding: 0, margin: "-1px", overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0 }}>{title}</span>
                </span>
              </h1>
              <p>
                <span style={{ display: "block", fontFamily: "inherit", fontWeight: "inherit", fontSize: "inherit", letterSpacing: "inherit", lineHeight: "inherit", textAlign: "inherit", color: "inherit", whiteSpace: "pre-wrap" }}>
                  <span aria-hidden="true" style={{ color: "inherit" }}>
                    {description}
                    <span style={{ display: "inline-block", boxSizing: "border-box", width: "6px", height: "0.9em", marginLeft: "0.08em", verticalAlign: "-0.08em", backgroundColor: "var(--route-pink)", border: "1.5px solid transparent", borderRadius: "2px", opacity: 0, willChange: "opacity" }}></span>
                  </span>
                  <span style={{ position: "absolute", width: "1px", height: "1px", padding: 0, margin: "-1px", overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0 }}>{description}</span>
                </span>
              </p>
            </header>
            <div className="pricing_journey__AyjV9">
              <div className="pricing_balanceCard__1j8OQ pricing_currentBalance__l3lMo">
                <div className="pricing_balanceHeading__NUArh">
                  <span className="pricing_balanceCoin__Z8VDI" aria-hidden="true"></span>
                  <span className="pricing_balanceLabel__1gBYT">当前余额</span>
                </div>
                <div className="pricing_balanceValue__PqoJe">
                  <strong>{balance.toFixed(1)}</strong>
                  <span className="pricing_coinUnit__fT2uk">元宝</span>
                </div>
              </div>
              <div className="pricing_route__Fk_Io">
                <div className="pricing_routeLine__aHCuU" aria-hidden="true">
                  <canvas style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}></canvas>
                </div>
                <span className="pricing_terminal__hW1ws pricing_departure__gGau0" aria-hidden="true"></span>
                <span className="pricing_activeMarker__4W_SI" data-visible="true" aria-hidden="true" style={{ left: "58.333333333333336%", top: "86px", "--marker-rx": "700" } as React.CSSProperties}>
                  <img className="pricing_markerLogo__HANhp" src="/logo.png" width={40} height={40} alt="" draggable="false" />
                </span>
                {tiers.length ? <fieldset className="pricing_amounts__CMbuA">
                  <legend className="pricing_srOnly__orJcu">选择充值金额</legend>
                  {tiers.map((tier, index) => <button key={tier.price} type="button" className="pricing_amountStop__giTj1" aria-pressed={index === 0} aria-label={`¥${tier.price} · ${tier.coins.toLocaleString('en-US')} 元宝`} data-selected={index === 0} data-reached="true" style={{ "--stop-x": `${19 + index * 13.1}%`, "--stop-y": "74px", "--stop-rx": String(228 + index * 156) } as React.CSSProperties}>
                    <strong className="pricing_stopPrice__hT6vh">{`¥${tier.price}`}</strong>
                    <span className="pricing_stopDot__SzCuc" aria-hidden="true"></span>
                    <span className="pricing_stopCoins__Yg_lT">{tier.coins.toLocaleString('en-US')} 元宝</span>
                  </button>)}
                  <div className="pricing_customStop__dV3Ek" data-selected="false">
                    <button type="button" className="pricing_customButton__6yDkW" aria-pressed="false">
                      <span className="pricing_customDot__ylLzg"><svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg></span>
                      <span>自定义</span>
                    </button>
                    <div className="pricing_customEntry__wOare">
                      <div className="pricing_customField__lBRlL">
                        <input id="custom-recharge" className="pricing_customFieldInput__GCZGO" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="输入金额" aria-invalid="false" aria-describedby="custom-recharge-hint" defaultValue="" />
                        <label className="pricing_customFieldLabel__GMFz7" htmlFor="custom-recharge">输入金额</label>
                        <div className="pricing_customFieldTopline__YkRMv" aria-hidden="true"></div>
                        <div className="pricing_customFieldUnderline__c4z5D" aria-hidden="true"></div>
                      </div>
                      <p id="custom-recharge-hint">¥10–¥5,000，仅限整数</p>
                    </div>
                  </div>
                </fieldset> : null}
                <fieldset className="pricing_amounts__CMbuA" style={{ display: tiers.length ? "none" : undefined }}>
                  <legend className="pricing_srOnly__orJcu">选择充值金额</legend>
                  <button type="button" className="pricing_amountStop__giTj1" aria-pressed="false" aria-label="¥10 · 100 元宝" data-selected="false" data-reached="true" style={{ "--stop-x": "19%", "--stop-y": "74px", "--stop-rx": "228" } as React.CSSProperties}>
                    <strong className="pricing_stopPrice__hT6vh">
                      {"¥10"}
                    </strong>
                    <span className="pricing_stopDot__SzCuc" aria-hidden="true"></span>
                    <span className="pricing_stopCoins__Yg_lT">
                      100
                      元宝
                    </span>
                  </button>
                  <button type="button" className="pricing_amountStop__giTj1" aria-pressed="false" aria-label="¥30 · 300 元宝" data-selected="false" data-reached="true" style={{ "--stop-x": "32%", "--stop-y": "87px", "--stop-rx": "384" } as React.CSSProperties}>
                    <strong className="pricing_stopPrice__hT6vh">
                      {"¥30"}
                    </strong>
                    <span className="pricing_stopDot__SzCuc" aria-hidden="true"></span>
                    <span className="pricing_stopCoins__Yg_lT">
                      300
                      元宝
                    </span>
                  </button>
                  <button type="button" className="pricing_amountStop__giTj1" aria-pressed="false" aria-label="¥50 · 500 元宝" data-selected="false" data-reached="true" style={{ "--stop-x": "45.166666666666664%", "--stop-y": "93px", "--stop-rx": "542" } as React.CSSProperties}>
                    <strong className="pricing_stopPrice__hT6vh">
                      {"¥50"}
                    </strong>
                    <span className="pricing_stopDot__SzCuc" aria-hidden="true"></span>
                    <span className="pricing_stopCoins__Yg_lT">
                      500
                      元宝
                    </span>
                  </button>
                  <button type="button" className="pricing_amountStop__giTj1" aria-pressed="true" aria-label="¥100 · 1,000 元宝" data-selected="true" data-reached="true" style={{ "--stop-x": "58.333333333333336%", "--stop-y": "86px", "--stop-rx": "700" } as React.CSSProperties}>
                    <strong className="pricing_stopPrice__hT6vh">
                      {"¥100"}
                    </strong>
                    <span className="pricing_stopDot__SzCuc" aria-hidden="true"></span>
                    <span className="pricing_stopCoins__Yg_lT">
                      1,000
                      元宝
                    </span>
                  </button>
                  <button type="button" className="pricing_amountStop__giTj1" aria-pressed="false" aria-label="¥200 · 2,000 元宝" data-selected="false" data-reached="false" style={{ "--stop-x": "71.41666666666667%", "--stop-y": "84px", "--stop-rx": "857" } as React.CSSProperties}>
                    <strong className="pricing_stopPrice__hT6vh">
                      {"¥200"}
                    </strong>
                    <span className="pricing_stopDot__SzCuc" aria-hidden="true"></span>
                    <span className="pricing_stopCoins__Yg_lT">
                      2,000
                      元宝
                    </span>
                  </button>
                  <div className="pricing_customStop__dV3Ek" data-selected="false">
                    <button type="button" className="pricing_customButton__6yDkW" aria-pressed="false">
                      <span className="pricing_customDot__ylLzg">
                        <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                          <path d="M5 12h14"></path>
                          <path d="M12 5v14"></path>
                        </svg>
                      </span>
                      <span>自定义</span>
                    </button>
                    <div className="pricing_customEntry__wOare">
                      <div className="pricing_customField__lBRlL">
                        <input id="custom-recharge" className="pricing_customFieldInput__GCZGO" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="输入金额" aria-invalid="false" aria-describedby="custom-recharge-hint" defaultValue="" />
                        <label className="pricing_customFieldLabel__GMFz7" htmlFor="custom-recharge">输入金额</label>
                        <div className="pricing_customFieldTopline__YkRMv" aria-hidden="true"></div>
                        <div className="pricing_customFieldUnderline__c4z5D" aria-hidden="true"></div>
                      </div>
                      <p id="custom-recharge-hint">¥10–¥5,000，仅限整数</p>
                    </div>
                  </div>
                </fieldset>
              </div>
            </div>
            <nav className="pricing_secondaryLinks__BKVmD" aria-label="充值记录">
              <button type="button" className="pricing_actionButton__wvP7K" aria-label="兑换码" aria-haspopup="dialog" data-redeem-open="1">
                <span className="pricing_btnOutline__rqnN1" aria-hidden="true"></span>
                <span className="pricing_btnState__CWBlS">
                  <span className="pricing_btnIcon__BrQoc" aria-hidden="true">
                    <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-gift" aria-hidden="true">
                      <path d="M12 7v14"></path>
                      <path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"></path>
                      <path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"></path>
                      <rect x="3" y="7" width={18} height={4} rx="1"></rect>
                    </svg>
                  </span>
                  <span className="pricing_btnLabel__YsXBE" aria-hidden="true">
                    <span style={{ "--i": "0" } as React.CSSProperties}>兑</span>
                    <span style={{ "--i": "1" } as React.CSSProperties}>换</span>
                    <span style={{ "--i": "2" } as React.CSSProperties}>码</span>
                  </span>
                </span>
              </button>
              <button type="button" className="pricing_actionButton__wvP7K" aria-label="充值记录" data-orders-open="1">
                <span className="pricing_btnOutline__rqnN1" aria-hidden="true"></span>
                <span className="pricing_btnState__CWBlS">
                  <span className="pricing_btnIcon__BrQoc" aria-hidden="true">
                    <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-file-text" aria-hidden="true">
                      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"></path>
                      <path d="M14 2v5a1 1 0 0 0 1 1h5"></path>
                      <path d="M10 9H8"></path>
                      <path d="M16 13H8"></path>
                      <path d="M16 17H8"></path>
                    </svg>
                  </span>
                  <span className="pricing_btnLabel__YsXBE" aria-hidden="true">
                    <span style={{ "--i": "0" } as React.CSSProperties}>充</span>
                    <span style={{ "--i": "1" } as React.CSSProperties}>值</span>
                    <span style={{ "--i": "2" } as React.CSSProperties}>记</span>
                    <span style={{ "--i": "3" } as React.CSSProperties}>录</span>
                  </span>
                </span>
              </button>
            </nav>
          </section>
          <section className="pricing_checkoutCard__lUFVD" aria-label="订单确认">
            <div className="pricing_checkout__r_4t8">
              <fieldset className="pricing_paymentMethods__siPdC">
                <legend>支付方式</legend>
                <div className="pricing_methodOptions__JBTfE">
                  <label className="pricing_methodOption__LeZGl" data-selected="false">
                    <input type="radio" name="recharge-pay-method" value="wechat" readOnly />
                    <span className="pricing_methodLogo__fH5Cf" data-method="wechat" aria-hidden="true">
                      <img src="/pricing/wechat.svg" width={34} height={34} alt="" />
                    </span>
                    <span>微信支付</span>
                  </label>
                  <label className="pricing_methodOption__LeZGl" data-selected="false">
                    <input type="radio" name="recharge-pay-method" value="alipay" readOnly />
                    <span className="pricing_methodLogo__fH5Cf" data-method="alipay" aria-hidden="true">
                      <img src="/pricing/alipay.svg" width={34} height={34} alt="" />
                    </span>
                    <span>支付宝</span>
                  </label>
                </div>
              </fieldset>
              <div className="pricing_orderSummary__ePZbq">
                <h2>订单确认</h2>
                <dl aria-live="polite" aria-atomic="true">
                  <div>
                    <dt>本次补给</dt>
                    <dd>
                      <strong>+1,000</strong>
                      <span>元宝</span>
                    </dd>
                  </div>
                  <div>
                    <dt>充值后余额</dt>
                    <dd>
                      <strong>{(balance + 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}</strong>
                      <span>元宝</span>
                    </dd>
                  </div>
                  <div>
                    <dt>支付方式</dt>
                    <dd className="pricing_summaryMethod__KOSuA" data-selected="false">请选择支付方式</dd>
                  </div>
                </dl>
              </div>
            </div>
            <section className="pricing_payConfirm__BW386" aria-label="确认支付">
              <div className="pricing_destination__ZfaRh">
                <span className="pricing_destinationIcon__0oHyi" aria-hidden="true">
                  <svg xmlns="http://www.w3.org/2000/svg" width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-user-round" aria-hidden="true">
                    <circle cx="12" cy="8" r="5"></circle>
                    <path d="M20 21a8 8 0 0 0-16 0"></path>
                  </svg>
                </span>
                <div className="pricing_destinationInfo__N2evl">
                  <span className="pricing_destinationLabel__MXwPF">个人余额</span>
                  <div className="pricing_destinationNameRow__q9P0Y">
                    <strong className="pricing_destinationName__5XVLE">{userName || '—'}</strong>
                  </div>
                </div>
              </div>
              <div className="pricing_amountDue__rdA6s">
                <span className="pricing_totalLabel__qfRmF">实付金额</span>
                <strong className="pricing_total__oXafN" aria-live="polite">¥100.00</strong>
              </div>
              <div className="pricing_paymentAction__x8s4L">
                <button type="button" className="pricing_payButton__Uc5p_" disabled>
                  <span className="pricing_crystalLabel__ffEaj">
                    <span className="pricing_crystalShadow__Mfu8d" aria-hidden="true">确认支付</span>
                    <span className="pricing_crystalFace__KxJ3c">确认支付</span>
                    <svg className="pricing_crystalSparkle__ub_Pv" viewBox="0 0 96 96" fill="none" aria-hidden="true">
                      <path d="M93.781 51.578C95 50.969 96 49.359 96 48c0-1.375-1-2.969-2.219-3.578 0 0-22.868-1.514-31.781-10.422-8.915-8.91-10.438-31.781-10.438-31.781C50.969 1 49.375 0 48 0s-2.969 1-3.594 2.219c0 0-1.5 22.87-10.406 31.781-8.908 8.913-31.781 10.422-31.781 10.422C1 45.031 0 46.625 0 48c0 1.359 1 2.969 2.219 3.578 0 0 22.873 1.51 31.781 10.422 8.906 8.911 10.406 31.781 10.406 31.781C45.031 95 46.625 96 48 96s2.969-1 3.562-2.219c0 0 1.523-22.871 10.438-31.781 8.913-8.908 31.781-10.422 31.781-10.422Z"></path>
                    </svg>
                    <svg className="pricing_crystalSparkle__ub_Pv" viewBox="0 0 96 96" fill="none" aria-hidden="true">
                      <path d="M93.781 51.578C95 50.969 96 49.359 96 48c0-1.375-1-2.969-2.219-3.578 0 0-22.868-1.514-31.781-10.422-8.915-8.91-10.438-31.781-10.438-31.781C50.969 1 49.375 0 48 0s-2.969 1-3.594 2.219c0 0-1.5 22.87-10.406 31.781-8.908 8.913-31.781 10.422-31.781 10.422C1 45.031 0 46.625 0 48c0 1.359 1 2.969 2.219 3.578 0 0 22.873 1.51 31.781 10.422 8.906 8.911 10.406 31.781 10.406 31.781C45.031 95 46.625 96 48 96s2.969-1 3.562-2.219c0 0 1.523-22.871 10.438-31.781 8.913-8.908 31.781-10.422 31.781-10.422Z"></path>
                    </svg>
                    <svg className="pricing_crystalSparkle__ub_Pv" viewBox="0 0 96 96" fill="none" aria-hidden="true">
                      <path d="M93.781 51.578C95 50.969 96 49.359 96 48c0-1.375-1-2.969-2.219-3.578 0 0-22.868-1.514-31.781-10.422-8.915-8.91-10.438-31.781-10.438-31.781C50.969 1 49.375 0 48 0s-2.969 1-3.594 2.219c0 0-1.5 22.87-10.406 31.781-8.908 8.913-31.781 10.422-31.781 10.422C1 45.031 0 46.625 0 48c0 1.359 1 2.969 2.219 3.578 0 0 22.873 1.51 31.781 10.422 8.906 8.911 10.406 31.781 10.406 31.781C45.031 95 46.625 96 48 96s2.969-1 3.562-2.219c0 0 1.523-22.871 10.438-31.781 8.913-8.908 31.781-10.422 31.781-10.422Z"></path>
                    </svg>
                    <svg className="pricing_crystalSparkle__ub_Pv" viewBox="0 0 96 96" fill="none" aria-hidden="true">
                      <path d="M93.781 51.578C95 50.969 96 49.359 96 48c0-1.375-1-2.969-2.219-3.578 0 0-22.868-1.514-31.781-10.422-8.915-8.91-10.438-31.781-10.438-31.781C50.969 1 49.375 0 48 0s-2.969 1-3.594 2.219c0 0-1.5 22.87-10.406 31.781-8.908 8.913-31.781 10.422-31.781 10.422C1 45.031 0 46.625 0 48c0 1.359 1 2.969 2.219 3.578 0 0 22.873 1.51 31.781 10.422 8.906 8.911 10.406 31.781 10.406 31.781C45.031 95 46.625 96 48 96s2.969-1 3.562-2.219c0 0 1.523-22.871 10.438-31.781 8.913-8.908 31.781-10.422 31.781-10.422Z"></path>
                    </svg>
                    <svg className="pricing_crystalSparkle__ub_Pv" viewBox="0 0 96 96" fill="none" aria-hidden="true">
                      <path d="M93.781 51.578C95 50.969 96 49.359 96 48c0-1.375-1-2.969-2.219-3.578 0 0-22.868-1.514-31.781-10.422-8.915-8.91-10.438-31.781-10.438-31.781C50.969 1 49.375 0 48 0s-2.969 1-3.594 2.219c0 0-1.5 22.87-10.406 31.781-8.908 8.913-31.781 10.422-31.781 10.422C1 45.031 0 46.625 0 48c0 1.359 1 2.969 2.219 3.578 0 0 22.873 1.51 31.781 10.422 8.906 8.911 10.406 31.781 10.406 31.781C45.031 95 46.625 96 48 96s2.969-1 3.562-2.219c0 0 1.523-22.871 10.438-31.781 8.913-8.908 31.781-10.422 31.781-10.422Z"></path>
                    </svg>
                  </span>
                  <svg xmlns="http://www.w3.org/2000/svg" width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-right" aria-hidden="true">
                    <path d="M5 12h14"></path>
                    <path d="m12 5 7 7-7 7"></path>
                  </svg>
                </button>
                <p className="pricing_payHint__foAOK">请选择支付方式</p>
              </div>
            </section>
          </section>
          <footer className="pricing_footer__tPmpt">
            支付遇到问题？
            <a href="/help">联系客服</a>
          </footer>
        </div>
      </div>
    </>
  );
}
