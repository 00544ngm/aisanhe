'use client';

import * as React from 'react';

/**
 * 生成页右下角的「上手教程」四步轮播。
 *
 * 原抓取只留了一张卡和一个假的 `1 / 4` 分页器（按钮没有 onClick），所以点了不动。
 * 这里按原样式类补成真的四步：上一步 / 下一步循环切换，切换时 .gen-tour-spot-inner
 * 会重放 gen-tour-in 动画（样式表里已有这条 keyframes）。
 */

type Step = {
  title: string;
  desc: string;
  label: string;
  rows: Array<{ text: string; price: string; focus?: boolean }>;
};

const STEPS: Step[] = [
  {
    title: '选择模型',
    desc: '挑选最契合你创作目标和风格的模型，价格就写在名字右边。',
    label: '模型',
    rows: [{ text: 'ElevenLabs 音效', price: '0.8 元宝', focus: true }],
  },
  {
    title: '上传参考音频',
    desc: '想让声音更接近某段素材时，可以附一段参考音频；不传也能直接生成。',
    label: '参考音频',
    rows: [
      { text: '参考音频 1', price: '可选' },
      { text: '参考音频 2', price: '可选' },
    ],
  },
  {
    title: '描述你想要的音频',
    desc: '写清环境、情绪、节奏和时长，模型会按描述生成。',
    label: '提示词',
    rows: [{ text: '雨夜的街道，远处有电车经过，环境音 5 秒', price: '0 / 2000' }],
  },
  {
    title: '生成并试听',
    desc: '确认模型和时长后点生成，结果会出现在右侧作品区，可下载或再次生成。',
    label: '生成',
    rows: [{ text: '生成音频', price: '3 元宝', focus: true }],
  },
];

export function AudioTour() {
  const [step, setStep] = React.useState(0);
  const current = STEPS[step];
  const total = STEPS.length;

  const go = (delta: number) => setStep((prev) => (prev + delta + total) % total);

  return (
    <section className="gen-tour" aria-label="上手教程">
      <div className="gen-tour-frame">
        <div className="gen-tour-stage" aria-hidden="true">
          <div className="gen-tour-mock">
            <div className="gen-tour-mock-rail">
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="gen-tour-mock-panel">
              <i className="gen-tour-mock-label" />
              <i className="gen-tour-mock-row" />
              <i className="gen-tour-mock-label" />
              <div className="gen-tour-mock-slots">
                <i className="gen-tour-mock-box" />
                <i className="gen-tour-mock-box" />
                <i className="gen-tour-mock-box" />
              </div>
              <i className="gen-tour-mock-label" />
              <i className="gen-tour-mock-box" />
            </div>
            <div className="gen-tour-mock-main">
              <div className="gen-tour-mock-toolbar">
                <i />
                <i />
                <i />
                <span />
              </div>
              <div className="gen-tour-mock-grid">
                <i style={{ height: '62px' }} />
                <i style={{ height: '88px' }} />
                <i style={{ height: '54px' }} />
                <i style={{ height: '74px' }} />
                <i style={{ height: '46px' }} />
                <i style={{ height: '66px' }} />
              </div>
            </div>
          </div>
        </div>
        <div className="gen-tour-card">
          <div className="gen-tour-spot">
            <div className="gen-tour-spot-inner" key={step}>
              <div className="gen-tour-panel">
                <div className="gen-tour-panel-label">{current.label}</div>
                <div className="gen-tour-rows">
                  {current.rows.map((row) => (
                    <div className={`gen-tour-row${row.focus ? ' is-focus' : ''}`} key={row.text}>
                      <span className="gen-tour-row-cover" />
                      <strong>{row.text}</strong>
                      <span className="gen-tour-row-price">{row.price}</span>
                      {row.focus ? (
                        <svg className="gen-tour-cursor" width={16} height={20} viewBox="0 0 16 20" aria-hidden="true">
                          <path d="M1.2 1.1 14 9.2l-5.5.8 3 6.3-2.4 1.1-3-6.3-3.6 3.8z" fill="#fff" stroke="#141416" strokeWidth="1.15" strokeLinejoin="round" />
                        </svg>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="gen-tour-copy" aria-live="polite">
            <h2>{current.title}</h2>
            <p>{current.desc}</p>
          </div>
        </div>
      </div>
      <div className="gen-tour-foot">
        <div className="gen-tour-pager">
          <button type="button" aria-label="上一步" onClick={() => go(-1)}>
            <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-left" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <b>
            {step + 1}
            {' / '}
            {total}
          </b>
          <button type="button" aria-label="下一步" onClick={() => go(1)}>
            <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-chevron-right" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}
