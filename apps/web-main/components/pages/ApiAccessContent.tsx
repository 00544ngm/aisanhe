// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_api-access.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
/* eslint-disable */
import * as React from 'react';

export function ApiAccessContent({
  keys = [],
  applications = [],
  userName = '',
  userEmail = '',
  balance = 0,
}: {
  keys?: Array<{ id: string; name?: string | null; masked: string; status?: string; createdAt?: string; lastUsed?: string; todayUses?: number; scopes?: string[]; dailyCap?: number | null; minuteCap?: number | null }>;
  applications?: Array<{ id: string; status?: string; createdAt?: string; reason?: string | null }>;
  userName?: string;
  userEmail?: string;
  balance?: number;
}) {
  const fmtDate = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}年${pad(d.getMonth() + 1)}月${pad(d.getDate())}日 ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  // 已撤销的 Key 视为不存在：列表、计数、空态都只看有效 Key。
  const visibleKeys = keys.filter((k) => k.status !== 'revoked');
  return (
    <>
      <div className="page_viewport__OaSVZ">
        <div className="page_page__YOFBm">
          <section className="page_hero__QyqoT" aria-labelledby="api-hero-title">
            <div className="page_heroArt__gB3Cr" aria-hidden="true">
              <video className="ApiHeroVideo_video__xO19z" src="/images/api-access/ribbon-motion.mp4" poster="/images/api-access/ribbon-motion-poster.jpg" width={1920} height={1080} preload="metadata" muted playsInline tabIndex={-1}></video>
            </div>
            <div className="page_heroContent__75DfD">
              <h1 id="api-hero-title">
                让你的灵感，
                <br />
                通过 API 实现。
              </h1>
              <p>把图像与视频生成能力，接入你的应用。</p>
              <div className="page_heroActions__HEG0n">
                <a className="page_heroButton__cMZpH" href="/api/v1/docs">
                  API 开发文档
                  <svg xmlns="http://www.w3.org/2000/svg" width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-up-right" aria-hidden="true">
                    <path d="M7 7h10v10"></path>
                    <path d="M7 17 17 7"></path>
                  </svg>
                </a>
                <a className="page_heroButton__cMZpH" href="/help">联系支持</a>
              </div>
            </div>
          </section>
          <section className="page_console__TlADR" aria-label="API 控制台">
            <div className="page_accountBar__rjhZw">
              <div className="page_identity____WUg">
                <span className="page_avatar__lL2Wf" aria-hidden="true">{(userName || userEmail || 'A').slice(0, 1).toUpperCase()}</span>
                <span className="page_email__zKTVk">{userEmail}</span>
              </div>
              <div className="page_balance___Pq0O">
                <span>个人积分</span>
                <svg xmlns="http://www.w3.org/2000/svg" width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-coins" aria-hidden="true">
                  <path d="M13.744 17.736a6 6 0 1 1-7.48-7.48"></path>
                  <path d="M15 6h1v4"></path>
                  <path d="m6.134 14.768.866-.5 2 3.464"></path>
                  <circle cx="16" cy="8" r="6"></circle>
                </svg>
                <strong>{balance.toFixed(1)}</strong>
              </div>
            </div>
            <section aria-label="我的 API Keys">
              <div className="page_keysHeading__36_wv">
                <div className="page_keysIntro__wF_kp">
                  <div className="page_titleLine__sqFaM">
                    <h2>API keys</h2>
                    <span className="page_count__sOfnH">{visibleKeys.length}</span>
                  </div>
                  <p className="page_muted__vHqMo">连接你的应用，管理每一把密钥。</p>
                </div>
                <div className="page_toolbar__HKE0o">
                  <button className="page_iconButton__Ur3vT" aria-label="刷新 Key" title="刷新 Key" data-key-action="refresh">
                    <svg xmlns="http://www.w3.org/2000/svg" width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-refresh-cw" aria-hidden="true">
                      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path>
                      <path d="M21 3v5h-5"></path>
                      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path>
                      <path d="M8 16H3v5"></path>
                    </svg>
                  </button>
                </div>
                <div className="page_createKey__0nYtE">
                  <button type="button" className="page_button__vgE4O page_primary__FWZy7" aria-expanded="false" aria-controls="create-api-key-form">
                    <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-plus" aria-hidden="true">
                      <path d="M5 12h14"></path>
                      <path d="M12 5v14"></path>
                    </svg>
                    创建 API Key
                  </button>
                  {/*
                    Inline create form, hidden until the button above is pressed.
                    Markup taken from the clicked state captured on the live page
                    (`recon/captures/d_apiaccess_newkey.html`): the button flips
                    aria-expanded and this form appears under it.
                  */}
                  <form id="create-api-key-form" className="page_createKeyForm__Z00mX" hidden>
                    <label className="page_label__F2AjY">
                      Key 名称
                      <input className="page_input__cnOsN" required maxLength={80} placeholder="例如：我的应用、开发测试" defaultValue="" />
                    </label>
                    <p className="page_muted__vHqMo">使用站内模型和价格，费用从个人余额扣除。创建后可单独设置限流和限额。</p>
                    <div className="page_toolbar__HKE0o">
                      <button className="page_button__vgE4O page_primary__FWZy7" disabled>
                        确认创建
                      </button>
                      <button type="button" className="page_button__vgE4O">
                        取消
                      </button>
                    </div>
                  </form>
                </div>
              </div>
              <div className="page_tableScroll__FunXU">
                <table className="page_keyTable__amlrE">
                  <caption className="page_srOnly__9e7gB">我的 API Keys 与使用限制</caption>
                  <thead>
                    <tr>
                      <th scope="col">名称</th>
                      <th scope="col">密钥</th>
                      <th scope="col">状态</th>
                      <th scope="col">创建时间</th>
                      <th scope="col">最近使用</th>
                          <th scope="col">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleKeys.map((k) => (
                      <React.Fragment key={k.id}>
                      <tr className="page_keyRow__5HF_t">
                        <th scope="row">
                          <div className="page_keyName__9a9Sq">
                            <svg xmlns="http://www.w3.org/2000/svg" width={28} height={28} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-key-round" aria-hidden="true">
                              <path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"></path>
                              <circle cx="16.5" cy="7.5" r=".5" fill="currentColor"></circle>
                            </svg>
                            <strong>{k.name || '未命名 Key'}</strong>
                          </div>
                        </th>
                        <td data-label="密钥">
                          <div className="page_keyValue__QxAoi">
                            <div className="page_secretControls___2UHN">
                              <input className="page_secretInput__E37WV" aria-label="Key 值" readOnly defaultValue={k.masked} />
                              <button type="button" className="page_iconButton__Ur3vT" aria-label="查看 Key" title="查看 Key" data-key-action="view" data-key-id={k.id}>
                                <svg xmlns="http://www.w3.org/2000/svg" width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-eye" aria-hidden="true">
                                  <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path>
                                  <circle cx="12" cy="12" r="3"></circle>
                                </svg>
                              </button>
                              <button type="button" className="page_iconButton__Ur3vT" aria-label="复制 Key" data-key-action="copy" data-key-id={k.id}>
                                <svg xmlns="http://www.w3.org/2000/svg" width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-copy" aria-hidden="true">
                                  <rect width={14} height={14} x="8" y="8" rx="2" ry="2"></rect>
                                  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>
                                </svg>
                              </button>
                            </div>
                          </div>
                        </td>
                        <td data-label="状态">
                          <span
                            className={'page_status__HqjOX ' + (k.status === 'revoked' ? '' : 'page_active__RaZTp')}
                            style={k.status === 'revoked' ? { color: '#ff8787' } : undefined}
                          >
                            <span aria-hidden="true"></span>
                            {k.status === 'revoked' ? '已撤销' : '使用中'}
                          </span>
                        </td>
                        <td data-label="创建时间" className="page_date__ShUas">{fmtDate(k.createdAt)}</td>
                        <td data-label="最近使用" className="page_date__ShUas">{fmtDate(k.lastUsed)}</td>
                        <td data-label="操作">
                          <button
                            type="button"
                            data-key-action="revoke"
                            data-key-id={k.id}
                            data-key-name={k.name || ''}
                            style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid #7a2e2e', background: 'transparent', color: '#ff8787', fontSize: 11.5, cursor: 'pointer' }}
                          >
                            撤销
                          </button>
                        </td>
                      </tr>
                      <tr className="page_settingsRow__9d_Ic">
                        <td colSpan={5}>
                          <details className="page_keyDetails__8UIH2">
                            <summary>
                              <span>
                                <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-settings2 lucide-settings-2" aria-hidden="true">
                                  <path d="M14 17H5"></path>
                                  <path d="M19 7h-9"></path>
                                  <circle cx="17" cy="17" r="3"></circle>
                                  <circle cx="7" cy="7" r="3"></circle>
                                </svg>
                                使用限制
                              </span>
                              <span className="page_usageSummary__BjQmg">今日已用 {k.todayUses ?? 0} 次</span>
                            </summary>
                            <div className="page_limitContent__C0CeO">
                              <p className="page_muted__vHqMo">当前生效：每分钟 {k.minuteCap ?? 100} 次；每天 {k.dailyCap ?? '不限'}。</p>
                              <form data-key-limits={k.id}>
                                <fieldset className="page_limitFields__yXir7">
                                  <legend>我的使用限制</legend>
                                  <label className="page_label__F2AjY">
                                    每分钟提交次数
                                    <input className="page_input__cnOsN" name="minuteCap" min={1} max={100} step={1} placeholder="留空跟随管理员" type="number" defaultValue={k.minuteCap ?? ''} />
                                  </label>
                                  <label className="page_label__F2AjY">
                                    每天生成次数
                                    <input className="page_input__cnOsN" name="dailyCap" min={1} max={2147483647} step={1} placeholder="留空跟随管理员" type="number" defaultValue={k.dailyCap ?? ''} />
                                  </label>
                                  <p className="page_muted__vHqMo">管理员上限：每分钟 100 次；每天 不限。</p>
                                  <button className="page_button__vgE4O page_primary__FWZy7" type="submit">保存限制</button>
                                </fieldset>
                              </form>
                            </div>
                          </details>
                        </td>
                      </tr>
                      </React.Fragment>
                    ))}
                    {visibleKeys.length === 0 && (
                      <tr className="page_keyRow__5HF_t">
                        <td colSpan={5} className="page_muted__vHqMo" style={{ padding: "20px" }}>还没有 API Key，点上方「创建 API Key」新建一个。</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <details className="page_limitHelp__1yhRq">
                <summary>
                  <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-info" aria-hidden="true">
                    <circle cx="12" cy="12" r="10"></circle>
                    <path d="M12 16v-4"></path>
                    <path d="M12 8h.01"></path>
                  </svg>
                  使用限制说明
                </summary>
                <p className="page_limitHint__j6MkA">每把 Key 可单独设置限制，不能超过管理员上限；留空则跟随管理员。每日次数按北京时间零点重置，计入处理中和已完成的生成。</p>
              </details>
            </section>
            <div className="page_consoleFooter__oWjEH">
              <span>
                <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-info" aria-hidden="true">
                  <circle cx="12" cy="12" r="10"></circle>
                  <path d="M12 16v-4"></path>
                  <path d="M12 8h.01"></path>
                </svg>
                所有 Key 共享你的个人账户余额。
              </span>
              <a href="/pricing">充值积分</a>
            </div>
          </section>
          <section id="api-application" className="page_card__4LVG_" aria-labelledby="api-application-title">
            <div className="page_sectionHeading__NeLYe">
              <h2 id="api-application-title">API 接入申请</h2>
              <span className="page_badge__i6Y4V">已通过</span>
            </div>
            <p className="page_muted__vHqMo">先提交申请，管理员会查看账号邮箱、余额和用途，审核通过后即可自行创建 Key。</p>
            <p className="page_notice__M78Lo">是否开通由管理员人工审核。余额不足或较少时可能不予开通；提交申请或充值不代表自动通过。</p>
            <p role="status" className="page_applicationStatus__gbG01">申请已通过。现在可以在上方自行创建多把 Key，查看、复制，并设置自己的使用限制。</p>
          </section>
          <section className="page_card__4LVG_" aria-label="我的申请">
            <div className="page_sectionHeading__NeLYe">
              <h2>申请记录</h2>
              <button className="page_button__vgE4O" data-key-action="refresh">
                <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-refresh-cw" aria-hidden="true">
                  <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path>
                  <path d="M21 3v5h-5"></path>
                  <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path>
                  <path d="M8 16H3v5"></path>
                </svg>
                刷新
              </button>
            </div>
            <div className="page_historyRow__yivU8">
              <div className="page_toolbar__HKE0o">
                <strong>已通过</strong>
                <span className="page_muted__vHqMo">2026年09月21日 22:37:04</span>
              </div>
              <p>api调用</p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
