// 页头：标题 / 概览 / 基础信息表
//
// 从 ApiDocsV1Content.tsx 里按 <section id="..."> 边界整段切出来的静态文档内容。
// 这里只有展示标记，没有状态与副作用；改文案直接改这里。
export function Intro() {
  return (
    <>
              <header className="hero">
                <div className="h1">
                  <span className="c">SanHe AI</span>
                  视频生成 API · 对接文档
                  <span style={{ color: "var(--faint)", fontWeight: 400, fontSize: "14px" }}>(v1)</span>
                </div>
                <p className="lead">
                  本文档用于第三方接入SanHe AI的视频生成能力。如有疑问请联系SanHe AI 对接人。错误码（
                  <code>code</code>
                  字段）只增不改，可放心据其编程。
                </p>
                <span className="base">
                  <span className="k">BASE_URL =</span>
                  <span className="v">https://sanhe.example/api/v1</span>
                </span>
              </header>
              <div className="note">
                <strong>🤖 用 AI 写对接代码?把这个地址给它:</strong>
                <a className="inl" href="/api/v1/docs.md">/api/v1/docs.md</a>
                ——
        同一份规格的
                <strong>单文件 Markdown 版</strong>
                ,一次抓取就是完整上下文。
                <strong>带上你的 Key 抓它</strong>
                (
                <code>curl -sS https://sanhe.example/api/v1/docs.md -H "Authorization: Bearer wp_live_你的key"</code>
                ),
        文末会自动附上
                <strong>你这把 Key 当前可用的模型清单 + 每个参数的键名/可选值/默认值/报价</strong>
                ,不用再猜。
              </div>
              <div className="note">
                <strong>
                  模型
                  <code>id</code>
                  长期不变,可以放进你的配置。
                </strong>
                目录里的每个
                <code>id</code>
                (不管是
                <code>video-1</code>
                这种短 id 还是
                <code>wp_…</code>
                )都对应一个固定的「货架位」:我方升级或更换背后的供给时,会把同一个 id 挪到新模型上,
                <strong>你不用改代码</strong>
                。
        会变的只有
                <strong>参数表</strong>
                :参数名我方尽量保持,可选值(时长、画幅、画质、参考素材张数)以当时
                <code>GET /api/v1/models</code>
                返回的该模型
                <code>inputs</code>
                为准,键名有变动时我方会另行通知。
        所以:
                <code>id</code>
                可以固定,
                <code>inputs</code>
                的键名和可选值请从目录读(程序启动时或每天一次),不要写死。
              </div>
              <div className="note danger">
                <strong>
                  本文档示例里的
                  <code>wp_3fa9c1d2b4e6</code>
                  一类是占位符,不是真实 id。
                </strong>
                真实 id 只在
                <code>GET /api/v1/models</code>
                的返回里,或本文档带 Key 抓取的
                <a className="inl" href="/api/v1/docs.md">/api/v1/docs.md</a>
                文末清单里。
        接口契约本身(Base URL、鉴权、请求体结构
                <code>modelId</code>
                +
                <code>inputs</code>
                、响应字段名)是稳定的,不会无通知变更。
              </div>
    </>
  );
}
