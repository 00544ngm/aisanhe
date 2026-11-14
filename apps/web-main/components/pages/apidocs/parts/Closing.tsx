// 收尾：典型调用流程 / 最小示例 / 代码片段 / 页脚
//
// 从 ApiDocsV1Content.tsx 里按 <section id="..."> 边界整段切出来的静态文档内容。
// 这里只有展示标记，没有状态与副作用；改文案直接改这里。
export function Closing() {
  return (
    <>
              <section id="flow">
                <h2>
                  <span className="pr">$</span>
                  典型调用流程
                  <span className="hash"># flow</span>
                </h2>
                <ol>
                  <li>
                    <code>GET /models</code>
                    拉取可用模型，确定
                    <code>modelId</code>
                    和参数档位
                  </li>
                  <li>
                    （仅图生视频 / 参考视频音频）
                    <code>POST /uploads</code>
                    上传参考素材，拿站内 URL
                  </li>
                  <li>
                    <code>POST /generations</code>
                    （带
                    <code>Idempotency-Key</code>
                    ，参考素材填上一步站内 URL，提示词用
                    <code>@1</code>
                    /
                    <code>@2</code>
                    引用参考图）提交，拿任务
                    <code>id</code>
                  </li>
                  <li>
                    每 5–10 秒
                    <code>GET /generations/&#123;id&#125;</code>
                    轮询，直到
                    <code>status=done</code>
                    （或接 Webhook 免轮询）
                  </li>
                  <li>
                    从
                    <code>resultUrl</code>
                    <strong>下载视频转存</strong>
                    （7 天内）
                  </li>
                  <li>
                    月底
                    <code>GET /usage?month=YYYY-MM</code>
                    核对条数
                  </li>
                </ol>
              </section>
              <section id="curl">
                <h2>
                  <span className="pr">$</span>
                  最小可跑示例
                  <span className="hash"># curl</span>
                </h2>
                <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"flg\">KEY</span>=<span class=\"str\">\"wp_live_你的key\"</span>\n\n<span class=\"cmt\"># 1. 拉模型</span>\n<span class=\"pmt\">curl</span> -s https://sanhe.example/api/v1/models -H <span class=\"str\">\"Authorization: Bearer $KEY\"</span>\n\n<span class=\"cmt\"># 1.5 （图生视频才需要）上传参考图，拿站内 URL</span>\n<span class=\"flg\">REF</span>=$(<span class=\"pmt\">curl</span> -s -X POST https://sanhe.example/api/v1/uploads \\\n  -H <span class=\"str\">\"Authorization: Bearer $KEY\"</span> \\\n  -F <span class=\"str\">\"file=@./ref.png;type=image/png\"</span> | <span class=\"pmt\">jq</span> -r .url)\n\n<span class=\"cmt\"># 2. 提交（纯文生；图生则把 $REF 填进 inputs.image_url，提示词用 @1 引用）</span>\n<span class=\"pmt\">curl</span> -s -X POST https://sanhe.example/api/v1/generations \\\n  -H <span class=\"str\">\"Authorization: Bearer $KEY\"</span> \\\n  -H <span class=\"str\">\"Content-Type: application/json\"</span> \\\n  -H <span class=\"str\">\"Idempotency-Key: $(uuidgen)\"</span> \\\n  -d <span class=\"str\">'{\"modelId\":\"wp_3fa9c1d2b4e6\",\"inputs\":{\"prompt\":\"日落海面，电影感\",\"duration\":\"4\",\"resolution\":\"480p\",\"aspect_ratio\":\"16:9\"}}'</span>\n\n<span class=\"cmt\"># 3. 轮询（把 &lt;id&gt; 换成上一步返回的 id）</span>\n<span class=\"pmt\">curl</span> -s https://sanhe.example/api/v1/generations/&lt;id&gt; -H <span class=\"str\">\"Authorization: Bearer $KEY\"</span>\n\n<span class=\"cmt\"># 4. 对账</span>\n<span class=\"pmt\">curl</span> -s <span class=\"str\">\"https://sanhe.example/api/v1/usage?month=2026-06\"</span> -H <span class=\"str\">\"Authorization: Bearer $KEY\"</span></code>" }} />
              </section>
              <section id="snippets">
                <h2>
                  <span className="pr">$</span>
                  即用代码片段（submit → poll → download）
                  <span className="hash"># snippets</span>
                </h2>
                <p>
                  <strong>Node（无依赖，fetch）</strong>
                </p>
                <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">const</span> BASE = <span class=\"str\">\"https://sanhe.example/api/v1\"</span>, KEY = process.env.SANHE_KEY;\n<span class=\"pmt\">const</span> H = <span class=\"pmt\">{</span> Authorization: <span class=\"str\">`Bearer ${KEY}`</span>, <span class=\"str\">\"content-type\"</span>: <span class=\"str\">\"application/json\"</span> <span class=\"pmt\">}</span>;\n\n<span class=\"pmt\">async function</span> generate(modelId, inputs) <span class=\"pmt\">{</span>\n  <span class=\"pmt\">let</span> r = <span class=\"pmt\">await</span> fetch(<span class=\"str\">`${BASE}/generations`</span>, <span class=\"pmt\">{</span>\n    method: <span class=\"str\">\"POST\"</span>, headers: <span class=\"pmt\">{</span> ...H, <span class=\"str\">\"Idempotency-Key\"</span>: crypto.randomUUID() <span class=\"pmt\">}</span>,\n    body: JSON.stringify(<span class=\"pmt\">{</span> modelId, inputs <span class=\"pmt\">}</span>),\n  <span class=\"pmt\">}</span>).then(x =&gt; x.json());\n  <span class=\"pmt\">const</span> id = r.generation.id;\n  <span class=\"pmt\">while</span> (r.generation.status === <span class=\"str\">\"processing\"</span>) <span class=\"pmt\">{</span>\n    <span class=\"pmt\">await</span> new Promise(s =&gt; setTimeout(s, 5000));\n    r = <span class=\"pmt\">await</span> fetch(<span class=\"str\">`${BASE}/generations/${id}`</span>, <span class=\"pmt\">{</span> headers: H <span class=\"pmt\">}</span>).then(x =&gt; x.json());\n  <span class=\"pmt\">}</span>\n  <span class=\"pmt\">if</span> (r.generation.status !== <span class=\"str\">\"done\"</span>) <span class=\"pmt\">throw new</span> Error(r.generation.error || <span class=\"str\">\"failed\"</span>);\n  <span class=\"pmt\">return</span> r.generation.resultUrl; <span class=\"cmt\">// 7 天内下载转存</span>\n<span class=\"pmt\">}</span></code>" }} />
                <p>
                  <strong>Python（requests）</strong>
                </p>
                <pre dangerouslySetInnerHTML={{ __html: "<code><span class=\"pmt\">import</span> os, time, uuid, requests\nBASE, KEY = <span class=\"str\">\"https://sanhe.example/api/v1\"</span>, os.environ[<span class=\"str\">\"SANHE_KEY\"</span>]\nH = <span class=\"pmt\">{</span><span class=\"str\">\"Authorization\"</span>: <span class=\"str\">f\"Bearer {KEY}\"</span><span class=\"pmt\">}</span>\n\n<span class=\"pmt\">def</span> generate(model_id, inputs):\n    r = requests.post(<span class=\"str\">f\"{BASE}/generations\"</span>, headers=<span class=\"pmt\">{</span>**H, <span class=\"str\">\"Idempotency-Key\"</span>: str(uuid.uuid4())<span class=\"pmt\">}</span>,\n                      json=<span class=\"pmt\">{</span><span class=\"str\">\"modelId\"</span>: model_id, <span class=\"str\">\"inputs\"</span>: inputs<span class=\"pmt\">}</span>).json()\n    gid = r[<span class=\"str\">\"generation\"</span>][<span class=\"str\">\"id\"</span>]\n    <span class=\"pmt\">while</span> r[<span class=\"str\">\"generation\"</span>][<span class=\"str\">\"status\"</span>] == <span class=\"str\">\"processing\"</span>:\n        time.sleep(5)\n        r = requests.get(<span class=\"str\">f\"{BASE}/generations/{gid}\"</span>, headers=H).json()\n    <span class=\"pmt\">if</span> r[<span class=\"str\">\"generation\"</span>][<span class=\"str\">\"status\"</span>] != <span class=\"str\">\"done\"</span>:\n        <span class=\"pmt\">raise</span> RuntimeError(r[<span class=\"str\">\"generation\"</span>].get(<span class=\"str\">\"error\"</span>, <span class=\"str\">\"failed\"</span>))\n    <span class=\"pmt\">return</span> r[<span class=\"str\">\"generation\"</span>][<span class=\"str\">\"resultUrl\"</span>]</code>" }} />
              </section>
              <footer>
                机器可读规格：
                <code>partner-api.openapi.yaml</code>
                （OpenAPI 3.0，可 codegen / 导入 Postman）。
                <br />
                可视化测试台（填 key 即可在浏览器跑通 拉模型 → 上传 → 提交 → 出片 → 对账 全流程）：
                <a className="inl" href="/api/v1/docs/playground" download="sanhe-api-playground.html">⬇ 点此下载</a>
                （单文件 HTML，下载后双击打开即用）。
                <span className="cursor"></span>
              </footer>
    </>
  );
}
