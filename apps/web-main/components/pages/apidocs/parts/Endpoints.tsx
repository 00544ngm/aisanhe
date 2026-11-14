// 九个接口章节：models / uploads / submit / poll / list / account / credits / usage / webhook
//
// 从 ApiDocsV1Content.tsx 里按 <section id="..."> 边界整段切出来的静态文档内容。
// 这里只有展示标记，没有状态与副作用；改文案直接改这里。
export function Endpoints() {
  return (
    <>
              <h2>
                <span className="pr">$</span>
                接口
                <span className="hash"># endpoints</span>
              </h2>
              <section id="ep-models">
                <div className="card">
                  <h3>1 · 查询可用模型</h3>
                  <div className="ep">
                    <span className="method get">GET</span>
                    <span className="url">/api/v1/models</span>
                  </div>
                  <p>
                    <strong>请求示例：</strong>
                    把
                    <code>wp_live_xxx</code>
                    换成你自己的 Key。
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code>curl -sS https://sanhe.example/api/v1/models \\\n  -H \"Authorization: Bearer wp_live_xxx\"</code>" }} />
                  <p>
                    返回你的 key 可用的模型、参数 schema 和
                    <strong>每个可提交档位的最终价格</strong>
                    。视频时长、画质，图片 1K/2K/4K 等分辨率的可选值都在每个模型
                    <code>inputs</code>
                    各项的
                    <code>options</code>
                    里。
                  </p>
                  <p>响应示例：</p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"models\"</span>: [\n    <span class=\"pmt\">{</span>\n      <span class=\"key\">\"id\"</span>: <span class=\"str\">\"wp_3fa9c1d2b4e6\"</span>,\n      <span class=\"key\">\"name\"</span>: <span class=\"str\">\"SanHe 2.0 极速 (wp_3fa9c1d2b4e6)\"</span>,\n      <span class=\"key\">\"outputTypes\"</span>: [<span class=\"str\">\"videoUrl\"</span>],\n      <span class=\"key\">\"capabilities\"</span>: [<span class=\"str\">\"text-to-video\"</span>],\n      <span class=\"key\">\"priceCredits\"</span>: 2.7,\n      <span class=\"key\">\"priceByTier\"</span>: <span class=\"pmt\">{</span><span class=\"key\">\"5/480P\"</span>:2.7, <span class=\"key\">\"15/480P\"</span>:8, <span class=\"key\">\"5/720P\"</span>:4, <span class=\"key\">\"15/720P\"</span>:12<span class=\"pmt\">}</span>,\n      <span class=\"key\">\"proratesByDuration\"</span>: false,\n      <span class=\"key\">\"priceTiers\"</span>: [\n        <span class=\"pmt\">{</span> <span class=\"key\">\"inputs\"</span>: <span class=\"pmt\">{</span><span class=\"key\">\"duration\"</span>:<span class=\"str\">\"5\"</span>, <span class=\"key\">\"quality\"</span>:<span class=\"str\">\"480P\"</span><span class=\"pmt\">}</span>, <span class=\"key\">\"priceCredits\"</span>: 2.7 <span class=\"pmt\">}</span>,\n        <span class=\"pmt\">{</span> <span class=\"key\">\"inputs\"</span>: <span class=\"pmt\">{</span><span class=\"key\">\"duration\"</span>:<span class=\"str\">\"15\"</span>, <span class=\"key\">\"quality\"</span>:<span class=\"str\">\"480P\"</span><span class=\"pmt\">}</span>, <span class=\"key\">\"priceCredits\"</span>: 8 <span class=\"pmt\">}</span>,\n        <span class=\"pmt\">{</span> <span class=\"key\">\"inputs\"</span>: <span class=\"pmt\">{</span><span class=\"key\">\"duration\"</span>:<span class=\"str\">\"5\"</span>, <span class=\"key\">\"quality\"</span>:<span class=\"str\">\"720P\"</span><span class=\"pmt\">}</span>, <span class=\"key\">\"priceCredits\"</span>: 4 <span class=\"pmt\">}</span>,\n        <span class=\"pmt\">{</span> <span class=\"key\">\"inputs\"</span>: <span class=\"pmt\">{</span><span class=\"key\">\"duration\"</span>:<span class=\"str\">\"15\"</span>, <span class=\"key\">\"quality\"</span>:<span class=\"str\">\"720P\"</span><span class=\"pmt\">}</span>, <span class=\"key\">\"priceCredits\"</span>: 12 <span class=\"pmt\">}</span>\n      ],\n      <span class=\"key\">\"inputs\"</span>: [\n        <span class=\"pmt\">{</span> <span class=\"key\">\"id\"</span>:<span class=\"str\">\"prompt\"</span>, <span class=\"key\">\"type\"</span>:<span class=\"str\">\"text\"</span>, <span class=\"key\">\"required\"</span>:true, <span class=\"key\">\"max\"</span>:5000 <span class=\"pmt\">}</span>,\n        <span class=\"pmt\">{</span> <span class=\"key\">\"id\"</span>:<span class=\"str\">\"duration\"</span>, <span class=\"key\">\"type\"</span>:<span class=\"str\">\"enum\"</span>, <span class=\"key\">\"options\"</span>:[<span class=\"str\">\"5\"</span>,<span class=\"str\">\"15\"</span>], <span class=\"key\">\"default\"</span>:<span class=\"str\">\"5\"</span> <span class=\"pmt\">}</span>,\n        <span class=\"pmt\">{</span> <span class=\"key\">\"id\"</span>:<span class=\"str\">\"quality\"</span>, <span class=\"key\">\"type\"</span>:<span class=\"str\">\"enum\"</span>, <span class=\"key\">\"options\"</span>:[<span class=\"str\">\"480P\"</span>,<span class=\"str\">\"720P\"</span>] <span class=\"pmt\">}</span>,\n        <span class=\"pmt\">{</span> <span class=\"key\">\"id\"</span>:<span class=\"str\">\"aspect_ratio\"</span>, <span class=\"key\">\"type\"</span>:<span class=\"str\">\"enum\"</span>, <span class=\"key\">\"options\"</span>:[<span class=\"str\">\"16:9\"</span>,<span class=\"str\">\"9:16\"</span>] <span class=\"pmt\">}</span>\n      ]\n    <span class=\"pmt\">}</span>\n  ]\n<span class=\"pmt\">}</span></code>" }} />
                  <ul>
                    <li>
                      <code>priceTiers</code>
                      ：
                      <strong>参数组合基础报价表</strong>
                      。按秒数、清晰度或图片分辨率等全部参数匹配
                      <code>inputs</code>
                      后取
                      <code>priceCredits</code>
                      ，不要自行按秒推算。部分参考视频模型按实测素材时长另加费，整单金额以提交返回的
                      <code>generation.cost</code>
                      为准。
                    </li>
                    <li>
                      <code>priceCredits</code>
                      、
                      <code>priceByTier</code>
                      、
                      <code>proratesByDuration</code>
                      是兼容旧客户端保留的基础计价信息；新接入以
                      <code>priceTiers</code>
                      为准。其中
                      <code>priceCredits</code>
                      取
                      <code>priceTiers</code>
                      最低档；
                      <code>proratesByDuration</code>
                      是保留字段，恒为
                      <code>false</code>
                    </li>
                    <li>
                      <code>perSecondBilling</code>
                      ：为
                      <code>true</code>
                      的模型（视频超分 / 视频增强）
                      <code>priceTiers</code>
                      里的价是
                      <strong>每秒价</strong>
                      ，按
                      <code>quality</code>
                      （和
                      <code>fps</code>
                      ，如有）匹配，实扣 = 每秒价 × 源视频秒数向上取整；这类模型的
                      <code>inputs</code>
                      里没有
                      <code>duration</code>
                      ，不要传
                    </li>
                    <li>
                      画质字段在不同模型里可能叫
                      <code>quality</code>
                      （如
                      <code>480P/720P</code>
                      ）或
                      <code>resolution</code>
                      （如
                      <code>480p/720p/1080p/4k</code>
                      ）——
                      <strong>
                        以该模型
                        <code>inputs</code>
                        里的
                        <code>id</code>
                        为准
                      </strong>
                      ，照抄
                      <code>options</code>
                      里的值（大小写不敏感，写错大小写会自动归一）
                    </li>
                    <li>
                      📌 本文档示例里的
                      <code>modelId</code>
                      使用不透明的
                      <code>wp_…</code>
                      形式；只接受
                      <code>GET /api/v1/models</code>
                      实时返回的
                      <code>id</code>
                      （
                      <code>wp_…</code>
                      自动别名，或我方配置的长期不变的短 id 如
                      <code>video-std-1</code>
                      ），真实内部模型 id 一律返回
                      <code>400 model_unavailable</code>
                    </li>
                    <li>
                      参考素材键超出该模型声明的槽位（如 9 槽模型传
                      <code>image_url_10</code>
                      ）返回
                      <code>400 invalid_request</code>
                      ，不会静默忽略——槽位数以该模型
                      <code>inputs</code>
                      为准
                    </li>
                  </ul>
                </div>
              </section>
              <section id="ep-uploads">
                <div className="card">
                  <h3>2 · 参考素材怎么给（图生视频 / 参考视频 / 参考音频）</h3>
                  <div className="ep">
                    <span className="method post">POST</span>
                    <span className="url">/api/v1/uploads</span>
                    <span style={{ color: "var(--faint)", fontSize: "12px", marginLeft: "10px" }}>（可选：直接在 inputs 里填公网直链就不需要它）</span>
                  </div>
                  <div className="note">
                    <strong>
                      最省事：把公网直链直接填进
                      <code>inputs</code>
                    </strong>
                    （
                    <code>image_url</code>
                    /
                    <code>video_url</code>
                    /
                    <code>audio_url</code>
                    ，键名以模型 schema 为准），我方在提交时抓取并转存，
                    <strong>不用先上传</strong>
                    。要求：
                    <code>http(s)</code>
                    、不带鉴权就能 GET、30 秒内能下完；内网 / 本机 / 私有地址一律拒绝。抓取失败返回
                    <code>400 invalid_request</code>
                    （消息里说明是哪个字段、什么原因），超过 50 MB 返回 413，
                    <strong>都不计费</strong>
                    。
                  </div>
                  <p>
                    另外两种方式返回站内 URL，同一素材多次提交时复用更快：
                    <strong>JSON</strong>
                    <code>&#123;"url":"https://…","model":"&lt;可选&gt;"&#125;</code>
                    （我方抓一次），或
                    <strong>
                      <code>multipart/form-data</code>
                    </strong>
                    （字段
                    <code>file</code>
                    ，自己传文件）。上传参考视频时建议同时传
                    <code>model</code>
                    （值为
                    <code>GET /api/v1/models</code>
                    返回的模型 id），以便按模型规则校验。三种方式经过同一套校验。
                  </p>
                  <p>
                    <strong>用自己的生成结果接着做</strong>
                    ：本账号生成结果里的
                    <code>resultUrl</code>
                    （
                    <code>/media-cache/…</code>
                    地址）可以直接填进下一次提交的参考字段，我方在提交时复制成站内素材，不用先下载再上传。只限这把 Key 所属账号自己的、仍在保存期内的作品；别人的作品或已过期 / 已删除的作品返回
                    <code>400 invalid_request</code>
                    ，
                    <strong>不计费</strong>
                    。
                  </p>
                  <p>
                    视频参考的可选
                    <code>model</code>
                    字段接受当前可解析的公开 ID（
                    <code>wp_…</code>
                    自动别名或已配置的稳定短 ID），建议从
                    <code>GET /api/v1/models</code>
                    清单中选择；真实内部模型 ID 一律返回
                    <code>400 model_unavailable</code>
                    。该字段只用于参考视频规则校验，不代表该 Key 拥有模型生成权限；提交生成时仍会校验权限。
                  </p>
                  <table>
                    <thead>
                      <tr>
                        <th>类型</th>
                        <th>支持格式</th>
                        <th>单文件大小上限</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>图片</td>
                        <td>PNG / JPEG / WebP</td>
                        <td>50 MB</td>
                      </tr>
                      <tr>
                        <td>视频</td>
                        <td>MP4 / MOV</td>
                        <td>50 MB</td>
                      </tr>
                      <tr>
                        <td>音频</td>
                        <td>MP3 / WAV / OGG</td>
                        <td>50 MB</td>
                      </tr>
                    </tbody>
                  </table>
                  <p>响应：</p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span> <span class=\"key\">\"url\"</span>: <span class=\"str\">\"https://sanhe.example/uploads/ab12cd34ef56.mp4\"</span> <span class=\"pmt\">}</span></code>" }} />
                  <ul>
                    <li>
                      把返回的
                      <code>url</code>
                      原样填进
                      <code>inputs</code>
                      对应的参考字段
                    </li>
                    <li>限频：100 次/分钟（按 key 计，随 key 的提交速率覆盖一并生效）</li>
                    <li>
                      每把 key 另有
                      <strong>512 MiB/小时</strong>
                      的上传字节预算；触发后返回 429
                      <code>rate_limited</code>
                      ，必须按
                      <code>Retry-After</code>
                      （秒）等待后再试
                    </li>
                    <li>
                      全站上传存储达到容量上限时返回 507
                      <code>storage_capacity_exceeded</code>
                      ；这不是 provider outage，请联系我方运营处理，不要高频重试。临时 503
                      <code>provider_unavailable</code>
                      可退避重试；429 另按
                      <code>Retry-After</code>
                      等待
                    </li>
                    <li>
                      格式
                      <strong>以文件真实内容为准</strong>
                      ，
                      <code>Content-Type</code>
                      只作参考：分段不带
                      <code>Content-Type</code>
                      、带
                      <code>application/octet-stream</code>
                      、或声明与实际不一致（如声明
                      <code>image/png</code>
                      实际是 JPEG）都能正常上传，落盘后缀按真实内容决定。字节不匹配任何支持格式时返回 415，错误信息会带上我们收到的声明类型；超大返回 413；不支持 SVG / GIF / BMP / HEIC / AVIF / TIFF
                    </li>
                    <li>
                      同容器族的冷门变体我们不猜（未注册 brand 的 MP4、极老 moov-first MOV、带 ID3 标签的 MP3）：这类文件不带
                      <code>Content-Type</code>
                      时会 415，显式声明正确类型即可
                    </li>
                    <li>
                      ⚠️ 参考
                      <strong>视频</strong>
                      另有独立的文件名规则：
                      <code>filename</code>
                      后缀不是
                      <code>.mp4</code>
                      /
                      <code>.mov</code>
                      （如
                      <code>.bin</code>
                      ）或与声明 MIME 冲突时，仍返回 415
                      <code>VIDEO_REFERENCE_FORMAT_UNSUPPORTED</code>
                      ；无后缀的文件名不受影响
                    </li>
                    <li>
                      参考视频按模型校验时长：一般为单个
                      <strong>2–15 秒</strong>
                      ；支持 30 秒长视频的模型放宽到单个/合计
                      <strong>30 秒</strong>
                      。同一次提交中，本站上传且可读取的参考视频总时长不能超过该模型的上限。平台不会自动裁剪或转码，不合规时请自行处理后重新上传
                    </li>
                    <li>
                      参考视频错误码：
                      <code>VIDEO_REFERENCE_FORMAT_UNSUPPORTED</code>
                      、
                      <code>VIDEO_REFERENCE_TOO_SHORT</code>
                      、
                      <code>VIDEO_REFERENCE_TOO_LONG</code>
                      、
                      <code>VIDEO_REFERENCE_TOTAL_TOO_LONG</code>
                      、
                      <code>VIDEO_REFERENCE_METADATA_UNREADABLE</code>
                    </li>
                  </ul>
                </div>
              </section>
              <section id="ep-submit">
                <div className="card">
                  <h3>3 · 提交生成任务</h3>
                  <div className="ep">
                    <span className="method post">POST</span>
                    <span className="url">/api/v1/generations</span>
                  </div>
                  <p>请求体（纯文生示例）：</p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"modelId\"</span>: <span class=\"str\">\"wp_3fa9c1d2b4e6\"</span>,\n  <span class=\"key\">\"inputs\"</span>: <span class=\"pmt\">{</span>\n    <span class=\"key\">\"prompt\"</span>: <span class=\"str\">\"一只猫在雨中奔跑，电影感镜头，慢动作\"</span>,\n    <span class=\"key\">\"duration\"</span>: <span class=\"str\">\"5\"</span>,\n    <span class=\"key\">\"resolution\"</span>: <span class=\"str\">\"480p\"</span>,\n    <span class=\"key\">\"aspect_ratio\"</span>: <span class=\"str\">\"16:9\"</span>\n  <span class=\"pmt\">}</span>\n<span class=\"pmt\">}</span></code>" }} />
                  <p>
                    视频超分 / 视频增强（
                    <code>perSecondBilling: true</code>
                    ，没有提示词）示例：
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"modelId\"</span>: <span class=\"str\">\"wp_7cfb2a386862\"</span>,\n  <span class=\"key\">\"inputs\"</span>: <span class=\"pmt\">{</span>\n    <span class=\"key\">\"video_url\"</span>: <span class=\"str\">\"https://sanhe.example/uploads/ab12cd34ef56.mp4\"</span>,\n    <span class=\"key\">\"quality\"</span>: <span class=\"str\">\"1080P\"</span>,\n    <span class=\"key\">\"fps\"</span>: <span class=\"str\">\"24\"</span>\n  <span class=\"pmt\">}</span>\n<span class=\"pmt\">}</span></code>" }} />
                  <ul>
                    <li>
                      🟢
                      <strong>视频超分 / 视频增强</strong>
                      ：
                      <code>video_url</code>
                      填要处理的那一段视频（站内上传地址或公网直链，单个文件 ≤ 50 MB）。素材约束：
                      <strong>视频超清</strong>
                      只收 MP4、5–600 秒；
                      <strong>视频增强 / 视频增强专业版</strong>
                      收 MP4 / MOV、2–600 秒、分辨率 ≤ 2560×1440、宽高比不超过 2.2:1（更宽/更高的会被拒），
                      <code>quality</code>
                      选目标画质；
                      <code>fps</code>
                      （只有视频增强有）
                      <code>60</code>
                      = 补帧、按
                      <code>priceTiers</code>
                      里 60fps 那档的每秒价收。
                      <strong>
                        不要传
                        <code>duration</code>
                      </strong>
                      ，计费秒数由我方按视频读取并向上取整
                    </li>
                    <li>
                      <code>inputs</code>
                      的键 = 模型 schema 里各 input 的
                      <code>id</code>
                      ；
                      <strong>
                        枚举值必须在该模型
                        <code>options</code>
                        内
                      </strong>
                      （画幅传
                      <code>16:9</code>
                      不能传
                      <code>1920:1080</code>
                      /
                      <code>16x9</code>
                      ；
                      <strong>大小写不敏感</strong>
                      ，写错大小写服务端会自动按声明值归一），否则 400
                      <code>invalid_request</code>
                    </li>
                    <li>
                      <strong>参考素材可以使用公网直链或站内 URL。</strong>
                      按模型 schema 的参考字段填写，提交时会抓取、校验并转存公网素材；内网地址、不可访问或不符合大小/格式要求的素材会被拒绝。也可先
                      <a className="inl" href="#ep-uploads">POST /uploads</a>
                      上传并复用站内 URL。
                    </li>
                    <li>
                      🟢
                      <strong>
                        可选
                        <code>callbackUrl</code>
                        （body 顶层，非
                        <code>inputs</code>
                        内）
                      </strong>
                      ：填一个你的 https 接收地址，
                      <strong>这一单</strong>
                      完成/失败时我方主动 POST 通知你，
                      <strong>免轮询</strong>
                      ——长任务强烈建议。非 https / 指向内网 → 400
                      <code>invalid_request</code>
                      （不计费）。协议、验签、重试见
                      <a className="inl" href="#ep-webhook">§8 Webhook 回调</a>
                    </li>
                    <li>
                      提交在
                      <strong>建档之后</strong>
                      被当场拒绝时（400 / 503），错误响应顶层会带
                      <code>generationId</code>
                      ——该失败任务已建档，失败不计费，已扣金额自动退回；异常可能待补退，到账另核对余额或账本，需要协查时把它一并发给我方。
                      <strong>建档前的参数、素材、回调地址或模型校验拒绝不带任务 ID</strong>
                      ，响应为
                      <code>error</code>
                      、
                      <code>code</code>
                      ；不要把
                      <code>generationId</code>
                      当成所有错误的必有字段。
                    </li>
                  </ul>
                  <h3 style={{ fontSize: "13.5px", color: "var(--amber)" }}>
                    ↳ 参考素材引用：在提示词里用
                    <code>@1</code>
                    /
                    <code>@2</code>
                  </h3>
                  <p>
                    带参考素材的模型（图生视频 / 名称含
                    <code>reference</code>
                    /
                    <code>isv2v</code>
                    /
                    <code>m2v</code>
                    等），若想在提示词里指明「用第几个参考素材」，在
                    <code>prompt</code>
                    里写
                    <code>@1</code>
                    、
                    <code>@2</code>
                    …：
                  </p>
                  <ul>
                    <li>
                      <code>@N</code>
                      是按
                      <strong>图 → 视频 → 音频</strong>
                      顺序对
                      <strong>已填充参考槽位</strong>
                      的稠密编号：
                      <code>@1</code>
                      = 你传在
                      <code>image_url</code>
                      的图，
                      <code>@2</code>
                      =
                      <code>image_url_2</code>
                      ，依此
                      <strong>顺序对应</strong>
                      （上限 = 该模型的参考槽位总数，以
                      <code>GET /api/v1/models</code>
                      返回的
                      <code>inputs</code>
                      为准）；同时带了参考视频/音频（
                      <code>video_url</code>
                      /
                      <code>audio_url</code>
                      ）时编号继续往后数——图片占满后第一个视频是
                      <code>@N+1</code>
                      ，再往后是音频
                    </li>
                    <li>
                      例：人物图传
                      <code>image_url</code>
                      、场景图传
                      <code>image_url_2</code>
                      ，提示词写
                      <code>"@1在@2里跳舞"</code>
                    </li>
                    <li>
                      <strong>多张图也可以一次给数组</strong>
                      ：
                      <code>images: ["url1","url2",…]</code>
                      与逐槽写法等效——
                      <code>images[0]</code>
                      即
                      <code>@1</code>
                      ，按顺序填进该模型的参考图槽位；同槽的显式字段优先。以下情况都 → 400
                      <code>invalid_request</code>
                      ：数组长度超过槽位数；
                      <code>images</code>
                      不是数组或是空数组；元素不是非空字符串；该模型没有参考图槽位
                    </li>
                    <li>
                      参考视频/音频同样支持符合要求的公网直链或
                      <code>/uploads</code>
                      返回的站内 URL；键名按模型 schema 填写
                    </li>
                  </ul>
                  <div className="note danger">
                    推荐
                    <strong>
                      <code>@</code>
                      紧跟数字
                    </strong>
                    （
                    <code>@1</code>
                    ）——参考类通道会在提交前把它归一到上游要求的格式。
                    <code>@图1</code>
                    /
                    <code>[@图1]</code>
                    /
                    <code>@视频1</code>
                    这类带类型字的写法也会被识别并归一（按该类型内第 N 个计）。直接写
                    <code>图1</code>
                    /
                    <code>图2</code>
                    通常也能被上游理解，但不保证生效，正式集成请用
                    <code>@N</code>
                    。
                  </div>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"cmt\">// 两张参考图 + @ 引用</span>\n<span class=\"pmt\">{</span>\n  <span class=\"key\">\"modelId\"</span>: <span class=\"str\">\"wp_a1b2c3d4e5f6\"</span>,\n  <span class=\"key\">\"inputs\"</span>: <span class=\"pmt\">{</span>\n    <span class=\"key\">\"prompt\"</span>: <span class=\"str\">\"@1在@2里跳舞\"</span>,\n    <span class=\"key\">\"duration\"</span>: <span class=\"str\">\"4\"</span>,\n    <span class=\"key\">\"resolution\"</span>: <span class=\"str\">\"720p\"</span>,\n    <span class=\"key\">\"aspect_ratio\"</span>: <span class=\"str\">\"auto\"</span>,\n    <span class=\"key\">\"image_url\"</span>: <span class=\"str\">\"https://sanhe.example/uploads/&lt;人物图&gt;.png\"</span>,\n    <span class=\"key\">\"image_url_2\"</span>: <span class=\"str\">\"https://sanhe.example/uploads/&lt;场景图&gt;.png\"</span>\n  <span class=\"pmt\">}</span>\n<span class=\"pmt\">}</span></code>" }} />
                  <div className="note">
                    <strong>
                      强烈建议带幂等头
                      <code>Idempotency-Key</code>
                    </strong>
                    （1–128 字符，自定，建议用 UUID）：网络超时后
                    <strong>用同一个 key 重发</strong>
                    ，会直接返回第一次的结果、
                    <strong>不会重复扣费</strong>
                    ；新的生成意图请用
                    <strong>新的</strong>
                    key。不带此头时，每次 POST 都视为新任务并计费。重放时按原任务
                    <strong>当前状态</strong>
                    返回：已进终态 →
                    <strong>200</strong>
                    、仍处理中 →
                    <strong>202</strong>
                    。⚠️
                    <strong>HTTP 状态码不代表结果</strong>
                    ：
                    <code>200</code>
                    也可能是
                    <code>status:"failed"</code>
                    （终态，停止轮询，读
                    <code>error</code>
                    ），或是已出片但成品尚未入库的
                    <code>status:"processing"</code>
                    /
                    <code>progress:99</code>
                    /
                    <code>resultUrl:null</code>
                    （正常中间态，继续轮询）——一律以 body 里的
                    <code>generation.status</code>
                    为准。
                  </div>
                  <p>
                    响应：异步任务返回
                    <strong>202</strong>
                    （精简版，详情请轮询 GET 查询）：
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"generation\"</span>: <span class=\"pmt\">{</span> <span class=\"key\">\"id\"</span>:<span class=\"str\">\"cmb7xxxxxxx\"</span>, <span class=\"key\">\"status\"</span>:<span class=\"str\">\"processing\"</span>, <span class=\"key\">\"progress\"</span>:0, <span class=\"key\">\"cost\"</span>:30, <span class=\"key\">\"outputType\"</span>:<span class=\"str\">\"videoUrl\"</span> <span class=\"pmt\">}</span>,\n  <span class=\"key\">\"account\"</span>: <span class=\"pmt\">{</span> <span class=\"key\">\"credits\"</span>: 1234 <span class=\"pmt\">}</span>\n<span class=\"pmt\">}</span></code>" }} />
                  <ul>
                    <li>
                      <code>generation.cost</code>
                      ：本次扣费的元宝数；
                      <code>account.credits</code>
                      ：
                      <strong>扣费后</strong>
                      的余额（同一响应即拿到「扣了多少 + 还剩多少」，无需再调 /account）
                    </li>
                    <li>
                      少数同步模型直接返回
                      <strong>200</strong>
                      +
                      <code>status:"done"</code>
                      +
                      <code>resultUrl</code>
                    </li>
                  </ul>
                </div>
              </section>
              <section id="ep-poll">
                <div className="card">
                  <h3>4 · 查询任务状态 / 结果</h3>
                  <div className="ep">
                    <span className="method get">GET</span>
                    <span className="url">/api/v1/generations/&#123;id&#125;</span>
                  </div>
                  <p>
                    提交后
                    <strong>每 5–10 秒轮询一次</strong>
                    ，直到
                    <code>status</code>
                    离开
                    <code>processing</code>
                    。
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"generation\"</span>: <span class=\"pmt\">{</span>\n    <span class=\"key\">\"id\"</span>: <span class=\"str\">\"cmb7xxxxxxx\"</span>,\n    <span class=\"key\">\"status\"</span>: <span class=\"str\">\"done\"</span>,\n    <span class=\"key\">\"progress\"</span>: 100,\n    <span class=\"key\">\"model\"</span>: <span class=\"str\">\"wp_3fa9c1d2b4e6\"</span>,\n    <span class=\"key\">\"prompt\"</span>: <span class=\"str\">\"一只猫在雨中奔跑，电影感\"</span>,\n    <span class=\"key\">\"duration\"</span>: <span class=\"str\">\"5\"</span>,\n    <span class=\"key\">\"ratio\"</span>: <span class=\"str\">\"16:9\"</span>,\n    <span class=\"key\">\"quality\"</span>: <span class=\"str\">\"480p\"</span>,\n    <span class=\"key\">\"outputType\"</span>: <span class=\"str\">\"videoUrl\"</span>,\n    <span class=\"key\">\"cost\"</span>: 30,\n    <span class=\"key\">\"createdAt\"</span>: <span class=\"str\">\"2026-06-26T08:00:00.000Z\"</span>,\n    <span class=\"key\">\"resultUrl\"</span>: <span class=\"str\">\"https://sanhe.example/media-cache/ab12....mp4\"</span>,\n    <span class=\"key\">\"thumbUrl\"</span>: <span class=\"str\">\"https://sanhe.example/media-cache/ab12....jpg\"</span>,\n    <span class=\"key\">\"mediaExpiresAt\"</span>: <span class=\"str\">\"2026-07-03T08:00:00.000Z\"</span>\n  <span class=\"pmt\">}</span>\n<span class=\"pmt\">}</span></code>" }} />
                  <ul>
                    <li>
                      <code>status</code>
                      ：
                      <code>processing</code>
                      /
                      <code>done</code>
                      /
                      <code>failed</code>
                      （failed 不计费）。
                      <code>failed</code>
                      时带
                      <strong>中性原因码</strong>
                      <code>error</code>
                      ：
                      <code>real_person_rejected</code>
                      （参考素材包含真实人物，该模型不支持真人素材——换素材，不可原样重试）/
                      <code>copyright_rejected</code>
                      （提示词或参考素材涉及版权限制）/
                      <code>generation_rejected</code>
                      （上游拒单但未返回具体原因，通常与内容或素材有关——这类失败原样重试常能成功，可先直接重试一次，连续失败再调整提示词/素材）/
                      <code>reference_constraint</code>
                      （参考素材不符合模型要求：图片或视频的尺寸/分辨率/帧率/格式不符、文件过大、音频时长超限、音频需搭配图/视频）/
                      <code>reference_sync_pending</code>
                      （参考素材在上游尚未就绪，同步延迟——可直接重试，无需修改素材）/
                      <code>content_moderated</code>
                      （审核拦截）/
                      <code>generation_timeout</code>
                      （超时）/
                      <code>canceled</code>
                      （系统或上游中止，不代表合作方可以取消）/
                      <code>invalid_reference</code>
                      （参考素材地址或内容不可用；符合要求的公网直链可使用）/
                      <code>invalid_input</code>
                      （请求内容未过上游校验，如提示词引用了不存在的场景/节点、参数非法——属请求问题、不可原样重试）/
                      <code>invalid_params</code>
                      （请求参数不符合模型要求，如比例/时长/画质不在支持范围、参考素材超总数上限、提示词缺失——属请求问题、不可原样重试）/
                      <code>upstream_error</code>
                      （其它上游错误）；并附带中文文案
                      <code>errorMessage</code>
                      （可直接展示给终端用户，程序判断请分支在
                      <code>error</code>
                      码上；
                      <code>reference_constraint</code>
                      /
                      <code>invalid_params</code>
                      能识别出具体原因时会带上实测数字，如「参考图宽度只有 203px，该模型要求至少 300px…」，文案可能变得更具体，请勿按文案做字符串匹配）
                    </li>
                    <li>
                      <strong>旧文案说明</strong>
                      ：当前异步失败响应中，
                      <code>invalid_reference</code>
                      的固定
                      <code>errorMessage</code>
                      仍提示“请先通过 POST /api/v1/uploads 上传，再把返回的站内地址填进 inputs”。这不表示禁止所有公网直链；请按
                      <code>error</code>
                      码检查地址和素材，符合要求的公网直链仍受支持。
                    </li>
                    <li>
                      <code>rejectedReferences</code>
                      （可选，字符串数组）：上游
                      <strong>点名</strong>
                      了是哪几个参考素材被拒时才出现（目前见于
                      <code>real_person_rejected</code>
                      ），值是你
                      <code>inputs</code>
                      里的键，如
                      <code>["image_url_2","image_url_5"]</code>
                      ——只需换掉这几个素材；此时
                      <code>errorMessage</code>
                      也会说出是第几个。上游没点名时该字段不存在（不是空数组）。首次
                      <code>POST</code>
                      直接返回 400 时同样带这个字段。
                    </li>
                    <li>
                      <code>duration</code>
                      /
                      <code>ratio</code>
                      /
                      <code>quality</code>
                      ：回显实际生效的
                      <strong>时长 / 画幅 / 画质（分辨率）档</strong>
                      ，可二次核对。
                      <code>quality</code>
                      对应你
                      <code>inputs</code>
                      里的
                      <code>quality</code>
                      或
                      <code>resolution</code>
                      （值原样回显，如
                      <code>720p</code>
                      ）；无画质维度的模型为
                      <code>hd</code>
                      ；无画幅参数的模型
                      <code>ratio</code>
                      回显
                      <code>16:9</code>
                      。服务端不会改这些参数——传错的值会在扣费前直接 400
                    </li>
                    <li>
                      ⚠️
                      <strong>
                        <code>resultUrl</code>
                        有效期约 7 天
                      </strong>
                      （见
                      <code>mediaExpiresAt</code>
                      ）：到期后文件清除、字段变
                      <code>null</code>
                      。请在生成完成后
                      <strong>及时下载转存</strong>
                      到你方存储
                    </li>
                    <li>
                      部分模型
                      <strong>渲染中不上报增量进度</strong>
                      （
                      <code>progress</code>
                      一直为 0，完成时直接变 100），建议用「时长估算」做进度条，不要依赖
                      <code>progress</code>
                      实时变化
                    </li>
                    <li>
                      <strong>超时保护（按输出类型分档，不是统一 2 小时）</strong>
                      ：「无进展」按
                      <strong>本次 attempt 的年龄</strong>
                      判定（透明重提的替换 attempt 重新计龄）——视频任务约
                      <strong>90 分钟</strong>
                      无进展判失败并退款（部分模型放宽到
                      <strong>2～4 小时</strong>
                      ），另有
                      <strong>6 小时</strong>
                      绝对上限兜底（视频真实长尾能到 30–90 分钟，窗口是故意留宽的）；非视频任务分别是
                      <strong>25 分钟 / 2 小时</strong>
                      ；个别模型（如 m2v enhancor）有更短的
                      <strong>25 分钟</strong>
                      放弃线。此外，任务已完成但成品持续无法入库的，完成
                      <strong>2 小时</strong>
                      后同样判失败退款。失败不计费，已扣金额自动全额退回；异常可能待补退，到账以余额或账本为准
                    </li>
                  </ul>
                </div>
              </section>
              <section id="ep-list">
                <div className="card">
                  <h3>5 · 列出历史任务（分页对账 / 补单）</h3>
                  <div className="ep">
                    <span className="method get">GET</span>
                    <span className="url">/api/v1/generations?status=done&amp;limit=20&amp;cursor=&lt;上一页最后id&gt;</span>
                  </div>
                  <ul>
                    <li>
                      <code>status</code>
                      （可选）：
                      <code>pending</code>
                      /
                      <code>processing</code>
                      /
                      <code>done</code>
                      /
                      <code>failed</code>
                    </li>
                    <li>
                      <code>limit</code>
                      （可选）：默认 20，最大 100
                    </li>
                    <li>
                      <code>cursor</code>
                      （可选）：上一页返回的
                      <code>nextCursor</code>
                      ，按时间倒序翻页；
                      <code>nextCursor</code>
                      为
                      <code>null</code>
                      表示到底了。
                      <code>cursor</code>
                      无效、不属于你这把 key、或与
                      <code>status</code>
                      过滤不匹配 → 400
                      <code>invalid_request</code>
                    </li>
                  </ul>
                  <p>
                    <strong>
                      筛选用的是数据库状态，返回的
                      <code>generation.status</code>
                      则按媒体交付情况转换。
                    </strong>
                    上游生成完成、媒体未入库时，
                    <code>?status=done</code>
                    可返回
                    <code>&#123;"status":"processing","progress":99,"resultUrl":null&#125;</code>
                    ；
                    <code>?status=processing</code>
                    不会选中这些数据库已为
                    <code>done</code>
                    的任务。要找全待交付任务，可不传
                    <code>status</code>
                    分页列出，再逐条检查并查询单任务；下载需同时确认
                    <code>status:"done"</code>
                    和有效的
                    <code>resultUrl</code>
                    。
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"generations\"</span>: [ <span class=\"pmt\">{</span> <span class=\"key\">\"id\"</span>:<span class=\"str\">\"cmb…\"</span>, <span class=\"key\">\"status\"</span>:<span class=\"str\">\"done\"</span>, <span class=\"key\">\"model\"</span>:<span class=\"str\">\"…\"</span>, <span class=\"key\">\"resultUrl\"</span>:<span class=\"str\">\"https://…\"</span>, <span class=\"cmt\">/* 与查询单任务同字段 */</span> <span class=\"pmt\">}</span> ],\n  <span class=\"key\">\"nextCursor\"</span>: <span class=\"str\">\"cmb…\"</span>\n<span class=\"pmt\">}</span></code>" }} />
                  <p>
                    只返回
                    <strong>你这把 key</strong>
                    提交的任务。注意此接口
                    <strong>不</strong>
                    触发轮询/收尾——收尾仍靠
                    <code>GET /generations/&#123;id&#125;</code>
                    。
                  </p>
                </div>
              </section>
              <section id="ep-account">
                <div className="card">
                  <h3>6 · 账户自查（余额 / 当日额度）</h3>
                  <div className="ep">
                    <span className="method get">GET</span>
                    <span className="url">/api/v1/account</span>
                  </div>
                  <p>提交前自检，避免余额不足（402）/ 当日上限（429）的意外：</p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"account\"</span>: <span class=\"pmt\">{</span>\n    <span class=\"key\">\"credits\"</span>: 1234,        <span class=\"cmt\">// 当前元宝余额</span>\n    <span class=\"key\">\"dailyCap\"</span>: 100,        <span class=\"cmt\">// 每日生成上限（null = 不限）</span>\n    <span class=\"key\">\"usedToday\"</span>: 12,        <span class=\"cmt\">// 今日（北京时间日界）已用条数（含进行中）</span>\n    <span class=\"key\">\"remainingToday\"</span>: 88,   <span class=\"cmt\">// 今日剩余（null = 不限）</span>\n    <span class=\"key\">\"webhookSecret\"</span>: <span class=\"str\">\"whsec_…\"</span> <span class=\"cmt\">// 回调验签密钥（null = 尚未生成；首次带 callbackUrl 提交后自动生成，见 §8）</span>\n  <span class=\"pmt\">}</span>\n<span class=\"pmt\">}</span></code>" }} />
                </div>
              </section>
              <section id="ep-credits">
                <div className="card">
                  <h3>6.5 · 额度同步（需单独授权）</h3>
                  <div className="ep">
                    <span className="method get">GET</span>
                    <span className="url">/api/v1/credits</span>
                  </div>
                  <div className="ep">
                    <span className="method post">POST</span>
                    <span className="url">/api/v1/credits</span>
                  </div>
                  <p>
                    <strong>⚠️ 默认关闭。</strong>
                    你的 key 必须由我方在后台勾选「额度管理权限」，否则一律
                    <code>403 forbidden</code>
                    。纯生成用的 key 不会有这个权限 —— 能花额度和能
                    <strong>造</strong>
                    额度是两回事。需要开通请联系我方。
                  </p>
                  <p>
                    给外部系统（你自己的充值后台、财务系统、分销面板）对接额度用。
                    <strong>作用域只有这把 key 绑定的账号</strong>
                    ：请求里的
                    <code>userId</code>
                    /
                    <code>email</code>
                    是
                    <strong>校验字段</strong>
                    而不是选择器，填了就必须一致，不一致直接
                    <code>403 forbidden</code>
                    。
                  </p>
                  <p>
                    <strong>读余额</strong>
                    ：
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"account\"</span>: <span class=\"pmt\">{</span>\n    <span class=\"key\">\"userId\"</span>: <span class=\"str\">\"cmb…\"</span>,\n    <span class=\"key\">\"email\"</span>: <span class=\"str\">\"you@example.com\"</span>,\n    <span class=\"key\">\"name\"</span>: <span class=\"str\">\"…\"</span>,\n    <span class=\"key\">\"credits\"</span>: 123.4      <span class=\"cmt\">// 当前元宝余额（支持 1 位小数）</span>\n  <span class=\"pmt\">}</span>\n<span class=\"pmt\">}</span></code>" }} />
                  <p>
                    <strong>改余额</strong>
                    ：以下两个请求体各自可独立使用，不要合并。不同操作使用不同幂等键，同一操作重试时原样复用。
                  </p>
                  <p>
                    增加 100 元宝（扣回时用负数
                    <code>delta</code>
                    ）：
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code>{\n  \"idempotencyKey\": \"topup-2026-08-01-0001\",\n  \"delta\": 100,\n  \"reason\": \"purchase\",\n  \"note\": \"微信支付订单 #123\"\n}</code>" }} />
                  <p>把余额同步到 500 元宝：</p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code>{\n  \"idempotencyKey\": \"balance-sync-2026-08-01-0001\",\n  \"targetCredits\": 500,\n  \"reason\": \"adjustment_correction\"\n}</code>" }} />
                  <p>
                    <code>reason</code>
                    可选，默认
                    <code>adjustment_correction</code>
                    ；
                    <code>note</code>
                    可选，写入对账备注。
                  </p>
                  <ul>
                    <li>
                      <strong>
                        <code>idempotencyKey</code>
                        必填
                      </strong>
                      ：同一个 key 重发
                      <strong>绝不会</strong>
                      改第二次，只返回
                      <code>applied: false</code>
                      和当前余额。超时了不确定有没有成功？
                      <strong>用同一个 key 原样重发</strong>
                      即可，这是安全的。
                    </li>
                    <li>
                      <code>delta</code>
                      与
                      <code>targetCredits</code>
                      <strong>必须且只能提供一个</strong>
                      ，不能同时给，也不能都不提供。
                      <code>targetCredits</code>
                      是
                      <strong>同步语义</strong>
                      ：你说「这个账号应该是 500」，差额由我方算。余额本就正确（差额为 0）的首次调用
                      <strong>也会写一条 0 金额流水</strong>
                      （返回
                      <code>applied: true</code>
                      、
                      <code>delta: 0</code>
                      、
                      <code>creditLogId</code>
                      非 null），让幂等键有据可查；
                      <code>applied: false</code>
                      只表示这个
                      <code>idempotencyKey</code>
                      已用过（幂等重放，未再写入）——这是对账循环的正常稳态，
                      <strong>不是错误</strong>
                      。
                    </li>
                    <li>
                      单位是元宝，最小 0.1。小于 0.1 会被
                      <strong>拒绝</strong>
                      （400）而不是四舍五入；单笔绝对值上限 1,000,000。
                    </li>
                    <li>
                      <code>reason</code>
                      只接受
                      <code>purchase</code>
                      /
                      <code>grant_promo</code>
                      /
                      <code>grant_admin_manual</code>
                      /
                      <code>adjustment_correction</code>
                      。
                    </li>
                    <li>
                      <strong>不会把余额扣成负数</strong>
                      ：会导致负余额的请求返回
                      <code>402 insufficient_credits</code>
                      。
                    </li>
                  </ul>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"applied\"</span>: true,        <span class=\"cmt\">// false = 这个 idempotencyKey 已用过（幂等重放），未再写入</span>\n  <span class=\"key\">\"delta\"</span>: 100,           <span class=\"cmt\">// 本次实际变动（元宝）</span>\n  <span class=\"key\">\"credits\"</span>: 223.4,       <span class=\"cmt\">// 变动后余额</span>\n  <span class=\"key\">\"creditLogId\"</span>: <span class=\"str\">\"cmb…\"</span>   <span class=\"cmt\">// 对账流水号；差额为 0 的首次同步同样写一条 0 金额流水</span>\n<span class=\"pmt\">}</span></code>" }} />
                  <p>
                    每一笔都会记进我方消费日志（带上你的
                    <code>idempotencyKey</code>
                    作为外部单号），双方可逐笔对账。限流 30 次/分钟（GET 与 POST 共用同一个限流桶）—— 这个接口动钱，比读接口严得多。
                  </p>
                  <table>
                    <thead>
                      <tr>
                        <th>状态码</th>
                        <th>code</th>
                        <th>含义</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>403</td>
                        <td>
                          <code>forbidden</code>
                        </td>
                        <td>没有额度管理权限，或试图操作别的账号</td>
                      </tr>
                      <tr>
                        <td>400</td>
                        <td>
                          <code>invalid_request</code>
                        </td>
                        <td>缺 idempotencyKey / 两个金额字段都给了或都没给 / 金额不合法 / reason 不在白名单</td>
                      </tr>
                      <tr>
                        <td>402</td>
                        <td>
                          <code>insufficient_credits</code>
                        </td>
                        <td>扣减会导致负余额</td>
                      </tr>
                      <tr>
                        <td>429</td>
                        <td>
                          <code>rate_limited</code>
                        </td>
                        <td>超过 30 次/分钟</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
              <section id="ep-usage">
                <div className="card">
                  <h3>7 · 用量对账</h3>
                  <div className="ep">
                    <span className="method get">GET</span>
                    <span className="url">/api/v1/usage?month=2026-06</span>
                  </div>
                  <p>
                    返回该月（北京时间日界）你方 key 的逐日用量。
                    <code>done</code>
                    、
                    <code>byDuration</code>
                    （按时长）与
                    <code>byTier</code>
                    （按
                    <code>秒数/画质</code>
                    ）
                    <strong>
                      按数据库中的
                      <code>done</code>
                      统计生成完成条数
                    </strong>
                    ，作为用量对账基数；媒体未入库的任务也可能计入，对外查询仍是
                    <code>processing / progress:99 / resultUrl:null</code>
                    ，不代表成品已交付。
                    <code>byTier</code>
                    键形如
                    <code>"5/480P"</code>
                    ；无画质输入的模型记为
                    <code>"5/hd"</code>
                    。
                  </p>
                  <p>
                    <code>processing</code>
                    汇总数据库中尚未进入
                    <code>done/failed</code>
                    的任务（含
                    <code>pending</code>
                    ）。
                    <strong>
                      <code>creditsSpent</code>
                      汇总所有非失败任务的已扣元宝，包含进行中的任务，不是仅已交付成品金额。
                    </strong>
                    这些数值是查询时的快照，会随收尾和失败变化；失败条数不证明退款到账，到账需核对余额或账本。
                  </p>
                  <p>
                    <strong>
                      下例的
                      <code>days</code>
                      仅展示首日，其余日期已省略；
                      <code>totals</code>
                      为全月汇总，因此不等于示例中这一日的合计。
                    </strong>
                    实际接口会返回该月所有有用量的日期。
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">{</span>\n  <span class=\"key\">\"usage\"</span>: <span class=\"pmt\">{</span>\n    <span class=\"key\">\"month\"</span>: <span class=\"str\">\"2026-06\"</span>,\n    <span class=\"key\">\"days\"</span>: [\n      <span class=\"pmt\">{</span> <span class=\"key\">\"date\"</span>:<span class=\"str\">\"2026-06-01\"</span>, <span class=\"key\">\"total\"</span>:12, <span class=\"key\">\"done\"</span>:10, <span class=\"key\">\"failed\"</span>:2, <span class=\"key\">\"processing\"</span>:0,\n        <span class=\"key\">\"byDuration\"</span>:<span class=\"pmt\">{</span><span class=\"str\">\"5\"</span>:4,<span class=\"str\">\"10\"</span>:3,<span class=\"str\">\"15\"</span>:3<span class=\"pmt\">}</span>,\n        <span class=\"key\">\"byTier\"</span>:<span class=\"pmt\">{</span><span class=\"str\">\"5/480P\"</span>:3,<span class=\"str\">\"5/720P\"</span>:1,<span class=\"str\">\"10/720P\"</span>:3,<span class=\"str\">\"15/720P\"</span>:3<span class=\"pmt\">}</span>, <span class=\"key\">\"creditsSpent\"</span>:980 <span class=\"pmt\">}</span>\n    ],\n    <span class=\"key\">\"totals\"</span>: <span class=\"pmt\">{</span> <span class=\"key\">\"total\"</span>:312, <span class=\"key\">\"done\"</span>:290, <span class=\"key\">\"failed\"</span>:22, <span class=\"key\">\"processing\"</span>:0,\n      <span class=\"key\">\"byDuration\"</span>:<span class=\"pmt\">{</span><span class=\"str\">\"5\"</span>:120,<span class=\"str\">\"10\"</span>:90,<span class=\"str\">\"15\"</span>:80<span class=\"pmt\">}</span>,\n      <span class=\"key\">\"byTier\"</span>:<span class=\"pmt\">{</span><span class=\"str\">\"5/480P\"</span>:80,<span class=\"str\">\"5/720P\"</span>:40,<span class=\"str\">\"10/720P\"</span>:90,<span class=\"str\">\"15/720P\"</span>:80<span class=\"pmt\">}</span>, <span class=\"key\">\"creditsSpent\"</span>:26800 <span class=\"pmt\">}</span>\n  <span class=\"pmt\">}</span>\n<span class=\"pmt\">}</span></code>" }} />
                </div>
              </section>
              <section id="ep-webhook">
                <div className="card">
                  <h3>8 · Webhook 回调（可选，免轮询）</h3>
                  <div className="ep">
                    <span className="method post">POST</span>
                    <span className="url">&lt;你的回调地址&gt;</span>
                  </div>
                  <p>
                    Webhook 可以免去客户端持续轮询，但
                    <strong>不是实时通道</strong>
                    。媒体任务在我方入库前会保持
                    <code>processing</code>
                    （
                    <code>progress:99</code>
                    ）；
                    <code>generation.done</code>
                    只会在第一方媒体地址可用后入队。时延包括上游生成、发现完成并收尾、媒体下载入库和回调投递等待。当前仓库的兜底收尾每 5 分钟、投递每 2 分钟调度；收尾和主动查询会立即安排入库，不必固定再等一轮定时入库。下载速度、执行预算、积压和重试都可能延长等待，
                    <strong>不保证固定送达时间</strong>
                    ；主动每 5–10 秒查询通常能更早发现完成。同一单两种方式取其一（单上带
                    <code>callbackUrl</code>
                    时该单只回调它），不同单之间可自由混用：
                  </p>
                  <ul>
                    <li>
                      <strong>方式一（自助，推荐）</strong>
                      ：在
                      <code>POST /generations</code>
                      的 body 里直接加
                      <code>"callbackUrl": "https://你的接收地址"</code>
                      （
                      <strong>必须 https</strong>
                      ），
                      <strong>该单</strong>
                      进入终态后排队回调这个地址，
                      <strong>无需向我方申请开通</strong>
                      。首次使用时系统自动为你的 key 生成签名密钥——调
                      <code>GET /account</code>
                      读
                      <code>webhookSecret</code>
                      字段即可拿到（之后固定不变）。
                    </li>
                    <li>
                      <strong>方式二（key 级全局）</strong>
                      ：把回调地址告诉我方，我方在后台为你这把 key 配置全局回调，你的
                      <strong>每一单</strong>
                      终态都推送到该地址（某单提交时带了
                      <code>callbackUrl</code>
                      的，以单里地址优先）。密钥同样从
                      <code>GET /account</code>
                      的
                      <code>webhookSecret</code>
                      读取。
                    </li>
                  </ul>
                  <p>
                    无论哪种方式，回调格式相同——每当任务进入终态，我方向你的地址
                    <code>POST</code>
                    一个事件：
                  </p>
                  <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">POST</span> &lt;你的回调地址&gt;\n<span class=\"key\">Content-Type</span>: application/json\n<span class=\"key\">X-Sanhe-Event</span>: generation.done        <span class=\"cmt\">// 或 generation.failed</span>\n<span class=\"key\">X-Sanhe-Delivery</span>: &lt;本次投递 id&gt;\n<span class=\"key\">X-Sanhe-Signature</span>: sha256=&lt;HMAC-SHA256(原始 body, 你的签名密钥)&gt;\n\n<span class=\"pmt\">{</span> <span class=\"key\">\"event\"</span>:<span class=\"str\">\"generation.done\"</span>, <span class=\"key\">\"generation\"</span>:<span class=\"pmt\">{</span> <span class=\"cmt\">/* 与查询单任务同字段 */</span> <span class=\"pmt\">}</span> <span class=\"pmt\">}</span></code>" }} />
                  <p>
                    <strong>务必校验签名</strong>
                    （防伪造）：用密钥对
                    <strong>原始请求体字节</strong>
                    做 HMAC-SHA256，与
                    <code>X-Sanhe-Signature</code>
                    常量时间比较。
                  </p>
                  <ul>
                    <li>
                      <strong>重试</strong>
                      ：非 2xx / 超时（10s）会
                      <strong>指数退避重试</strong>
                      （2/4/8…分钟，封顶 6 小时，最多 8 次），用尽则停投。请尽快返回 2xx
                    </li>
                    <li>
                      <strong>SSRF 拦截判死</strong>
                      ：投递时若你的回调地址被 SSRF 防护拦截（如 DNS 解析到内网地址），该次投递
                      <strong>直接判死、不再重试</strong>
                      ——请改用公网可达的地址
                    </li>
                    <li>
                      <strong>首次投递时延</strong>
                      ：取决于上游生成、收尾、媒体入库、投递调度及积压；调度周期不是送达时限。成功媒体必须先入库，失败事件不等媒体入库
                    </li>
                    <li>
                      <strong>幂等</strong>
                      ：同一事件只入队一次，投递可能重试（极少数先判失败、后又翻成成功的任务会先后收到
                      <code>generation.failed</code>
                      和
                      <code>generation.done</code>
                      ）；网络重试可能让你
                      <strong>收到重复投递</strong>
                      ——请按
                      <code>generation.id</code>
                      +
                      <code>X-Sanhe-Event</code>
                      去重
                    </li>
                    <li>
                      Webhook 是
                      <strong>尽力推送</strong>
                      ，不是对账依据；对账始终以
                      <code>GET /usage</code>
                      为准
                    </li>
                  </ul>
                </div>
              </section>
    </>
  );
}
