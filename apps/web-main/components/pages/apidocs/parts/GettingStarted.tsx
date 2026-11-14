// 入门五节：quickstart / access / billing / errors / troubleshoot
//
// 从 ApiDocsV1Content.tsx 里按 <section id="..."> 边界整段切出来的静态文档内容。
// 这里只有展示标记，没有状态与副作用；改文案直接改这里。
export function GettingStarted() {
  return (
    <>
              <section id="quickstart">
                <h2>
                  <span className="pr">$</span>
                  三步接入(5 分钟)
                  <span className="hash"># quickstart</span>
                </h2>
                <p>
                  拿到 Key 之后照抄这三条就能出片。图生视频直接把图片的公网直链填进
                  <code>inputs.image_url</code>
                  就行(我方抓取转存,见
                  <a className="inl" href="#ep-uploads">参考素材</a>
                  ),不想轮询可以配
                  <a className="inl" href="#ep-webhook">Webhook</a>
                  。
                </p>
                <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"flg\">KEY</span>=<span class=\"str\">\"wp_live_你的key\"</span>\n\n<span class=\"cmt\"># ① 看一眼有哪些模型、每个模型的参数怎么填(id 长期不变,参数以这里为准)</span>\n<span class=\"pmt\">curl</span> -s https://sanhe.example/api/v1/models -H <span class=\"str\">\"Authorization: Bearer $KEY\"</span>\n\n<span class=\"cmt\"># ② 提交一条(modelId 和 inputs 的键都照第 ① 步返回的填)</span>\n<span class=\"pmt\">curl</span> -s -X POST https://sanhe.example/api/v1/generations \\\n  -H <span class=\"str\">\"Authorization: Bearer $KEY\"</span> -H <span class=\"str\">\"Content-Type: application/json\"</span> \\\n  -d <span class=\"str\">'{\"modelId\":\"wp_3fa9c1d2b4e6\",\"inputs\":{\"prompt\":\"日落海面，电影感\",\"duration\":\"5\",\"aspect_ratio\":\"16:9\"}}'</span>\n<span class=\"cmt\">#   → 返回 {\"generation\":{\"id\":\"cmb…\",\"status\":\"processing\",…}}</span>\n\n<span class=\"cmt\"># ③ 每 5–10 秒查一次,status 变成 done 就拿 resultUrl(failed 停止轮询,退款到账另核对余额)</span>\n<span class=\"pmt\">curl</span> -s https://sanhe.example/api/v1/generations/cmb… -H <span class=\"str\">\"Authorization: Bearer $KEY\"</span></code>" }} />
                <p>
                  <strong>用 AI 写对接代码更快</strong>
                  :把
                  <a className="inl" href="/api/v1/docs.md">/api/v1/docs.md</a>
                  这个地址给它(带上 Key 抓,文末有你这把 Key 的实时模型清单和每个参数的可选值),它一次就能写对。完整的 Node / Python 即用代码在
                  <a className="inl" href="#snippets">代码片段</a>
                  。
                </p>
              </section>
              <section id="access">
                <h2>
                  <span className="pr">$</span>
                  接入方式
                  <span className="hash"># getting-started</span>
                </h2>
                <ul>
                  <li>
                    <strong>Base URL</strong>
                    ：
                    <code>https://sanhe.example/api/v1</code>
                  </li>
                  <li>
                    <strong>协议</strong>
                    ：HTTPS + JSON（UTF-8），所有请求与响应均为 JSON（上传接口为
                    <code>multipart/form-data</code>
                    ，见下）
                  </li>
                  <li>
                    <strong>鉴权</strong>
                    ：每个请求带请求头
                    <code>Authorization: Bearer &lt;你的API key&gt;</code>
                    <ul>
                      <li>
                        key 形如
                        <code>wp_live_xxxxxxxx</code>
                        ，由SanHe AI 发放
                      </li>
                      <li>
                        请妥善保管，
                        <strong>不要泄露或硬编码到前端</strong>
                        ；如怀疑泄露，请立即联系我方作废换新
                      </li>
                    </ul>
                  </li>
                  <li>
                    <strong>限频（按 key 计）</strong>
                    ：提交默认 100 次/分钟（可按双方约定对单个 key 调更高）、查询 120 次/分钟、上传默认 100 次/分钟（随 key 的提交速率覆盖一并生效）；另有
                    <strong>每日生成条数上限</strong>
                    （双方约定），超出当日拒绝。限频超限返回 429
                    <code>rate_limited</code>
                    ，按
                    <code>Retry-After</code>
                    退避；当日上限返回 429
                    <code>daily_cap_exceeded</code>
                    ，
                    <strong>不带该头</strong>
                    ，次日（北京时间 0 点）恢复
                  </li>
                  <li>
                    <strong>CORS</strong>
                    ：接口允许跨域调用，可在浏览器环境调试；正式集成建议走
                    <strong>服务器到服务器</strong>
                    调用，避免 key 暴露
                  </li>
                </ul>
              </section>
              <section id="billing">
                <h2>
                  <span className="pr">$</span>
                  计费与结算
                  <span className="hash"># billing</span>
                </h2>
                <ul>
                  <li>
                    按模型参数组合及实际
                    <code>generation.cost</code>
                    计价，月底核对用量；
                    <strong>失败不计费，已扣金额自动退回，异常可能待补退，到账以余额或账本为准</strong>
                  </li>
                  <li>
                    直接使用
                    <code>GET /models</code>
                    返回的
                    <code>priceTiers</code>
                    参数组合基础报价，按当前选择匹配该项
                    <code>inputs</code>
                    的全部参数。不同模型可以按时长、画质、分辨率组合定价，也可以按条定价；不能用统一的按秒公式自行推算。无匹配档位时不能用最低价代替本次报价。部分支持参考视频的模型会按服务端实测素材时长另加费，该附加费不在目录档位价中。
                    <code>priceCredits</code>
                    只表示最低档价；兼容字段
                    <code>proratesByDuration</code>
                    恒为
                    <code>false</code>
                    。
                  </li>
                  <li>
                    🟢
                    <strong>按秒计费的模型</strong>
                    （目录项带
                    <code>"perSecondBilling": true</code>
                    ，目前是视频超分 / 视频增强）：
                    <code>priceTiers</code>
                    里的价是
                    <strong>每秒价</strong>
                    ，实扣 = 每秒价 ×
                    <strong>源视频秒数向上取整</strong>
                    （5.04 秒按 6 秒收）；秒数由我方按你上传的视频读取，
                    <strong>
                      不用、也不要自己传
                      <code>duration</code>
                    </strong>
                  </li>
                  <li>
                    <strong>
                      实际扣费一律以提交后返回的
                      <code>cost</code>
                      字段为准
                    </strong>
                    ；提交响应里同时带
                    <strong>扣费后余额</strong>
                    （
                    <code>account.credits</code>
                    ）
                  </li>
                  <li>
                    用量对账以
                    <code>GET /usage</code>
                    为准；按时长、画质分组的条数只统计成功任务，失败条数不证明退款已到账
                  </li>
                </ul>
              </section>
              <section id="errors">
                <h2>
                  <span className="pr">$</span>
                  错误响应约定
                  <span className="hash"># errors</span>
                </h2>
                <p>所有非 2xx 响应统一为：</p>
                <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span> <span class=\"key\">\"error\"</span>: <span class=\"str\">\"human readable message\"</span>, <span class=\"key\">\"code\"</span>: <span class=\"str\">\"stable_machine_code\"</span> <span class=\"pmt\">}</span></code>" }} />
                <p>
                  <code>error</code>
                  是给人看的文字（可能为中文，文案会变）；
                  <strong>
                    程序请只依赖
                    <code>code</code>
                    字段做分支判断
                  </strong>
                  ：
                </p>
                <table>
                  <thead>
                    <tr>
                      <th>HTTP</th>
                      <th>code</th>
                      <th>含义</th>
                      <th>建议处理</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>401</td>
                      <td>
                        <code>unauthorized</code>
                      </td>
                      <td>key 缺失 / 无效 / 已作废 / 已停用</td>
                      <td>检查 Authorization 头</td>
                    </tr>
                    <tr>
                      <td>403</td>
                      <td>
                        <code>forbidden</code>
                      </td>
                      <td>key 有效，但没有被授予该接口需要的能力（目前只有「额度管理权限」，见 §6.5），或试图操作不属于这把 key 的账号</td>
                      <td>
                        <strong>不要换 key</strong>
                        —— 是权限没开，联系我方开通
                      </td>
                    </tr>
                    <tr>
                      <td>400</td>
                      <td>
                        <code>invalid_request</code>
                      </td>
                      <td>参数缺失或不合法（枚举越界、参考素材抓取或校验失败、缺必填项、month 格式错等）</td>
                      <td>
                        按提示改请求，
                        <strong>勿原样重试</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>413 / 415</td>
                      <td>
                        <code>invalid_request</code>
                      </td>
                      <td>上传文件过大 / 类型不支持（仅 /uploads）</td>
                      <td>文件 ≤ 50MB，且为支持的格式</td>
                    </tr>
                    <tr>
                      <td>400</td>
                      <td>
                        <code>model_unavailable</code>
                      </td>
                      <td>模型不存在 / 不在你 key 的可用范围 / 未定价</td>
                      <td>用 /models 拉取可用模型核对</td>
                    </tr>
                    <tr>
                      <td>400</td>
                      <td>
                        <code>org_restricted</code>
                      </td>
                      <td>你 key 所属团队被限定了可用模型清单，该模型不在清单内</td>
                      <td>换用 /models 列表里的模型，重试无意义</td>
                    </tr>
                    <tr>
                      <td>402</td>
                      <td>
                        <code>insufficient_credits</code>
                      </td>
                      <td>账户余额不足</td>
                      <td>联系我方充值；可先 /account 自查</td>
                    </tr>
                    <tr>
                      <td>404</td>
                      <td>
                        <code>not_found</code>
                      </td>
                      <td>任务不存在或不属于你的 key</td>
                      <td>检查任务 id</td>
                    </tr>
                    <tr>
                      <td>409</td>
                      <td>
                        <code>conflict</code>
                      </td>
                      <td>并发冲突</td>
                      <td>稍后重试</td>
                    </tr>
                    <tr>
                      <td>429</td>
                      <td>
                        <code>rate_limited</code>
                      </td>
                      <td>触发限频</td>
                      <td>
                        按
                        <code>Retry-After</code>
                        （秒）退避
                      </td>
                    </tr>
                    <tr>
                      <td>429</td>
                      <td>
                        <code>daily_cap_exceeded</code>
                      </td>
                      <td>当日条数上限已用完</td>
                      <td>次日（北京时间 0 点）自动恢复</td>
                    </tr>
                    <tr>
                      <td>507</td>
                      <td>
                        <code>storage_capacity_exceeded</code>
                      </td>
                      <td>本站上传存储已达全局上限；不是上游故障</td>
                      <td>联系我方运营处理，不要高频重试</td>
                    </tr>
                    <tr>
                      <td>503</td>
                      <td>
                        <code>provider_unavailable</code>
                      </td>
                      <td>
                        暂时不可用；
                        <strong>已扣费的才有退款</strong>
                        ，扣费前的 503（含
                        <code>GET /models</code>
                        ）本就没扣费
                      </td>
                      <td>
                        <strong>仅此项可原样重试</strong>
                        ；响应带
                        <code>Retry-After</code>
                        时至少等这么多秒，再按指数退避
                      </td>
                    </tr>
                    <tr>
                      <td>500</td>
                      <td>
                        <code>server_error</code>
                      </td>
                      <td>我方内部错误</td>
                      <td>重试或联系我方</td>
                    </tr>
                  </tbody>
                </table>
                <div className="note">
                  <strong>按状态决定是否重试。</strong>
                  <code>400</code>
                  /
                  <code>402</code>
                  先修正请求或账户；临时
                  <code>503</code>
                  按
                  <code>Retry-After</code>
                  或指数退避，
                  <code>429 rate_limited</code>
                  按
                  <code>Retry-After</code>
                  等待（每日额度用尽的
                  <code>daily_cap_exceeded</code>
                  要等额度恢复），
                  <code>409 conflict</code>
                  稍后用原幂等键重试。网络中断、无法确认是否受理时保留原
                  <code>Idempotency-Key</code>
                  ；已确认失败、决定重新生成时使用新键，旧键会回放原任务。
                </div>
              </section>
              <section id="troubleshoot">
                <h2>
                  <span className="pr">$</span>
                  常见报错排查
                  <span className="hash"># troubleshooting</span>
                </h2>
                <p>拿到非 2xx 先对照这里：</p>
                <table>
                  <thead>
                    <tr>
                      <th>现象</th>
                      <th>多半原因</th>
                      <th>怎么改</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>400 invalid_request</code>
                        ，
                        <code>error</code>
                        指出参考素材抓取或校验失败
                      </td>
                      <td>地址不可公开访问、触发 SSRF 防护，或素材不符合要求</td>
                      <td>
                        修正地址或素材，也可通过
                        <code>POST /uploads</code>
                        上传文件再复用站内 URL；符合要求的公网直链可以直接使用
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>400 invalid_request</code>
                        ，
                        <code>error</code>
                        含某字段「选项无效」（如
                        <code>aspect_ratio 选项无效</code>
                        ）
                      </td>
                      <td>
                        枚举值不在该模型
                        <code>options</code>
                        内（如画幅写成
                        <code>1920:1080</code>
                        ；大小写写错不算——服务端会自动按声明值归一）
                      </td>
                      <td>
                        用
                        <code>GET /models</code>
                        看该模型
                        <code>options</code>
                        ，传其中的值
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>400 invalid_request</code>
                        ，
                        <code>error</code>
                        含「缺少必填参数 …」
                      </td>
                      <td>
                        漏传必填项（通常是
                        <code>prompt</code>
                        ）
                      </td>
                      <td>
                        按模型 schema 把
                        <code>required:true</code>
                        的输入补齐
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>400 invalid_request</code>
                        ，
                        <code>error</code>
                        含「请求内容未通过上游校验」（失败任务
                        <code>error=invalid_input</code>
                        ）
                      </td>
                      <td>
                        提示词里引用了不存在的场景/节点（如
                        <code>场景-03</code>
                        、
                        <code>A03角色名</code>
                        ），或某参数非法——每次生成都是独立渲染，不带你自己工作流里的历史节点
                      </td>
                      <td>
                        去掉这类具名引用，改用文字描述；要用参考图就走
                        <code>@1</code>
                        /
                        <code>@2</code>
                        。
                        <strong>属请求问题，不要原样重试</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>400 invalid_request</code>
                        ，
                        <code>error</code>
                        含「请求参数不符合模型要求」（失败任务
                        <code>error=invalid_params</code>
                        ）
                      </td>
                      <td>
                        参数组合不合法：比例·时长·画质不在该模型支持范围 / 参考素材超总数上限 / 缺提示词或参考素材等（建单前拒绝不扣费；建单后拒绝可能返回 400 和
                        <code>generationId</code>
                        ，随后走失败退款流程）
                      </td>
                      <td>
                        按
                        <code>error</code>
                        提示改参数组合；用
                        <code>GET /api/v1/models</code>
                        核对支持的画质/比例/时长。
                        <strong>属请求问题，不要原样重试</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>参考图没生效 / 出片没用上参考图</td>
                      <td>
                        提示词里引用参考图的写法不对（如
                        <code>@ 1</code>
                        中间有空格）
                      </td>
                      <td>
                        用
                        <code>@1</code>
                        /
                        <code>@2</code>
                        （
                        <code>@</code>
                        紧跟数字）引用，见「提交生成 → 参考素材引用」
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>400 model_unavailable</code>
                      </td>
                      <td>模型不在你 key 的可用范围 / 未定价 / 拼写错</td>
                      <td>
                        用
                        <code>GET /models</code>
                        （只列你能用的）核对
                        <code>modelId</code>
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>400 org_restricted</code>
                      </td>
                      <td>该模型不在你团队的可用模型清单内</td>
                      <td>
                        同上，换用
                        <code>GET /models</code>
                        返回列表里的模型；清单外模型对你的 key 一律不开放
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>402 insufficient_credits</code>
                      </td>
                      <td>余额不足</td>
                      <td>
                        联系我方充值；可用
                        <code>GET /account</code>
                        先自查
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <code>429 daily_cap_exceeded</code>
                      </td>
                      <td>当日条数上限用满</td>
                      <td>次日（北京时间 0 点）自动恢复，或联系我方调额</td>
                    </tr>
                    <tr>
                      <td>
                        <code>507 storage_capacity_exceeded</code>
                      </td>
                      <td>本站上传存储已达全局上限</td>
                      <td>联系我方运营处理；不要当成上游波动高频重试</td>
                    </tr>
                    <tr>
                      <td>
                        <code>503 provider_unavailable</code>
                      </td>
                      <td>暂时不可用（多为上游波动，也可能是我方依赖抖动）；已扣费的才有退款</td>
                      <td>
                        临时故障按
                        <code>Retry-After</code>
                        或指数退避重试
                      </td>
                    </tr>
                    <tr>
                      <td>对不上／查不出原因，需要我方协查</td>
                      <td>
                        你看到的
                        <code>error</code>
                        是脱敏后的说法，真实上游原因只在我方后台
                      </td>
                      <td>
                        把那条任务的
                        <strong>
                          <code>generation.id</code>
                        </strong>
                        （提交时返回，
                        <code>GET</code>
                        ／列表／回调里都带，形如
                        <code>cmb…</code>
                        ）发给我方运营 —— 按这一串就能直接定位到那一条，不需要你再提供时间或模型
                      </td>
                    </tr>
                  </tbody>
                </table>
              </section>
    </>
  );
}
