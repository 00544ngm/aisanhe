// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: main_apidocs_v1.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
//
// 结构：外壳（顶栏 / 侧栏导航）留在这里，正文按章节拆到 ./apidocs/parts/。
// 拆之前这个文件 1965 行，全是静态标记 —— 混在一起时改一句文案都要滚很久，
// 也没法单独看某一节的结构。
import * as React from 'react';
import './apidocs-v1-page.css';
import { Intro } from './apidocs/parts/Intro';
import { GettingStarted } from './apidocs/parts/GettingStarted';
import { Endpoints } from './apidocs/parts/Endpoints';
import { Closing } from './apidocs/parts/Closing';

export function ApiDocsV1Content() {
  return (
    <>
      <div id="apidocs-root">
        <div className="topbar">
          <span className="dots">
            <i className="r"></i>
            <i className="y"></i>
            <i className="g"></i>
          </span>
          <span className="path">
            <b>sanhe</b>
            @v1 : ~/api/v1 — 对接文档
          </span>
          <span className="spacer"></span>
          <span className="tag">● live</span>
        </div>
        <div className="shell">
          <aside className="nav" id="nav">
            <div className="grp">
              <div className="lbl">开始</div>
              <a href="/api/v1/docs.md">
                <span>🤖 给 AI 的单文件版</span>
              </a>
              <a href="#access">
                <span>接入方式</span>
              </a>
              <a href="#billing">
                <span>计费与结算</span>
              </a>
              <a href="#errors">
                <span>错误响应约定</span>
              </a>
              <a href="#troubleshoot">
                <span>常见报错排查</span>
              </a>
            </div>
            <div className="grp">
              <div className="lbl">接口 / endpoints</div>
              <a href="#ep-models">
                <span className="m get">GET</span>
                <span>查询模型</span>
              </a>
              <a href="#ep-uploads">
                <span className="m post">POST</span>
                <span>上传参考素材</span>
              </a>
              <a href="#ep-submit">
                <span className="m post">POST</span>
                <span>提交生成</span>
              </a>
              <a href="#ep-poll">
                <span className="m get">GET</span>
                <span>查询状态/结果</span>
              </a>
              <a href="#ep-list">
                <span className="m get">GET</span>
                <span>列出历史</span>
              </a>
              <a href="#ep-account">
                <span className="m get">GET</span>
                <span>账户自查</span>
              </a>
              <a href="#ep-credits">
                <span className="m post">POST</span>
                <span>额度同步</span>
              </a>
              <a href="#ep-usage">
                <span className="m get">GET</span>
                <span>用量对账</span>
              </a>
              <a href="#ep-webhook">
                <span className="m post">POST</span>
                <span>Webhook 回调</span>
              </a>
            </div>
            <div className="grp">
              <div className="lbl">实操</div>
              <a href="#quickstart">
                <span>三步接入(5 分钟)</span>
              </a>
              <a href="#flow">
                <span>典型调用流程</span>
              </a>
              <a href="#curl">
                <span>curl 示例</span>
              </a>
              <a href="#snippets">
                <span>即用代码片段</span>
              </a>
            </div>
          </aside>
          <main className="doc" id="doc">
            <div className="inner">
              <Intro />
              <GettingStarted />
              <Endpoints />
              <Closing />
            </div>
          </main>
        </div>
        <iframe height={1} width={1} style={{ position: "absolute", top: "0px", left: "0px", borderWidth: "medium", borderStyle: "none", borderColor: "currentcolor", borderImage: "none", visibility: "hidden" }}></iframe>
      </div>
    </>
  );
}
