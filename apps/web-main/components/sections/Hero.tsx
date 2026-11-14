'use client';

import * as React from 'react';
import { useLang } from '@/lib/lang';
import { useAuth } from '@/lib/auth';
import { ArrowUpRight, FilmIcon } from '../icons';

/**
 * Homepage hero.
 *
 * Markup (classes, ids, form action, video sources) is taken from the captured
 * server-rendered DOM. Two background videos are rendered exactly as the site
 * does — the second sits at `-z-10 opacity-0` — and are rotated on `ended` so
 * playback continues. The proof form is a real GET form to `/generate`, which
 * is how the original carries the prompt into the generator.
 */
export function HeroSection({ initialAuthed, content }: { initialAuthed: boolean; content?: { title?: string; description?: string } }) {
  const { d, lang } = useLang();
  const { authed } = useAuth();
  const isAuthed = authed || initialAuthed;
  const proof = d.hero.proof;
  const title = typeof content?.title === 'string' ? content.title : d.hero.title;
  const description = typeof content?.description === 'string' ? content.description : d.hero.description;

  const v1 = React.useRef<HTMLVideoElement>(null);
  const v2 = React.useRef<HTMLVideoElement>(null);
  const [front, setFront] = React.useState<1 | 2>(1);
  const switching = React.useRef(false);

  /**
   * 两个片段交替播放。原来只在 `ended` 之后才轮到下一段：
   * A 播完 → setState → 重新渲染 → 才把 B 的 currentTime 归零并 play()，
   * 中间必然有一两帧的空档，B 还要重新解码首帧，看起来就是"黑一下再接上"。
   *
   * 现在改成**提前一点交接**：当前片段剩余不足 LEAD 秒时就把下一段从头拉起，
   * 两段在 300ms 的透明度过渡里重叠，画面不会断。
   */
  const LEAD_SECONDS = 0.35;
  const FADE_MS = 300;

  const playFromStart = React.useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    try {
      el.currentTime = 0;
    } catch {
      /* 元数据还没到时赋不进去，play() 之后会自然从头播 */
    }
    el.play().catch(() => {});
  }, []);

  const advance = React.useCallback(() => {
    if (switching.current) return;
    switching.current = true;
    const next = front === 1 ? 2 : 1;
    playFromStart(next === 1 ? v1.current : v2.current);
    setFront(next);
    // 过渡结束前不重复触发（timeupdate 与 ended 可能同时满足条件）
    window.setTimeout(() => {
      switching.current = false;
    }, FADE_MS);
  }, [front, playFromStart]);

  /** 当前片段快播完就提前交接；非当前片段的事件一律忽略 */
  const onProgress = (which: 1 | 2) => (e: React.SyntheticEvent<HTMLVideoElement>) => {
    if (front !== which) return;
    const v = e.currentTarget;
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;
    if (v.duration - v.currentTime <= LEAD_SECONDS) advance();
  };

  React.useEffect(() => {
    const video = front === 1 ? v1.current : v2.current;
    if (!video) return;
    if (video.paused) playFromStart(video);
  }, [front, playFromStart]);

  return (
    <section className="relative flex flex-col overflow-hidden bg-[#101010] pt-[72px] text-white lg:min-h-[720px]">
      <video
        ref={v1}
        autoPlay
        playsInline
        poster="/media/hero/hero-1-poster.webp"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 size-full object-cover object-center transition-opacity duration-300 motion-reduce:duration-0 z-0 ${
          front === 1 ? 'opacity-100' : 'opacity-0'
        }`}
        src="/api/landing-video/hero-1?inline=1"
        preload="auto"
        controlsList="nodownload noremoteplayback"
        disablePictureInPicture
        onEnded={() => { if (front === 1) advance(); }}
        onTimeUpdate={onProgress(1)}
      />
      <video
        ref={v2}
        playsInline
        poster="/media/hero/hero-1-poster.webp"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 size-full object-cover object-center transition-opacity duration-300 motion-reduce:duration-0 -z-10 ${
          front === 2 ? 'opacity-100' : 'opacity-0'
        }`}
        src="/api/landing-video/hero-2?inline=1"
        preload="auto"
        controlsList="nodownload noremoteplayback"
        disablePictureInPicture
        onEnded={() => { if (front === 2) advance(); }}
        onTimeUpdate={onProgress(2)}
      />
      <div className="pointer-events-none absolute inset-0 bg-black/40" />

      <div className="relative mx-auto flex w-full max-w-screen-2xl flex-1 flex-col justify-center px-5 pb-10 pt-6 sm:px-10 sm:pt-10 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-20 lg:pb-12 lg:pt-10 2xl:px-40">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1
            // The live hero bumps the headline size for Latin text: measured on
            // wangpaiai.com, 中文 is 48px/55.2px and English is 55px/63.25px
            // (recon/compare_type.mjs). Same class list otherwise.
            className={`max-w-[18ch] text-4xl font-bold leading-[1.15] tracking-tight text-white sm:text-5xl ${
              lang === 'English' ? 'lg:text-[55px]' : 'lg:text-[48px]'
            }`}
          >
            {/*
              The title comes from the site dictionary, so it follows 中文/English.
              The Chinese string keeps the original's split at the comma (second
              half in a block span on small screens); the English string is one
              line, exactly as the live page renders it.
            */}
            {(() => {
              const idx = title.search(/[，,]/);
              if (idx === -1) return title;
              return (
                <>
                  {title.slice(0, idx + 1)}
                  <span className="block sm:inline">{title.slice(idx + 1)}</span>
                </>
              );
            })()}
          </h1>
          <p className="mt-5 max-w-[42rem] text-base text-[#e3e3e3] sm:text-lg sm:leading-[27px]">
            {description}
          </p>

          <div className="HeroProof_proof__Oor3i">
            <div className="HeroProof_demo__ViEjZ">
              <form id="start-creating" action="/generate" method="get">
                <input type="hidden" value="video" name="type" />
                <label htmlFor="hero-demo-prompt" className="HeroProof_promptLabel__moswt">
                  <FilmIcon width={15} height={15} className="lucide lucide-film" />
                  {proof.promptLabel}
                </label>
                <textarea
                  // remount when the language changes: `defaultValue` is only
                  // applied on mount, and the language provider resolves the
                  // stored choice in an effect (first paint is always 中文), so
                  // without the key the sample prompt would stay Chinese.
                  key={lang}
                  id="hero-demo-prompt"
                  name="prompt"
                  maxLength={500}
                  rows={2}
                  required
                  defaultValue={proof.prompt}
                  className="HeroProof_prompt__I9RFu"
                  aria-describedby="hero-create-hint"
                />
                <div className="HeroProof_demoActions__sFk7V">
                  <button type="submit" className="HeroProof_createButton__Bt9EI">
                    {isAuthed ? proof.createAuthed : proof.create}
                    <ArrowUpRight width={16} height={16} className="lucide lucide-arrow-up-right" />
                  </button>
                  <p id="hero-create-hint" className="HeroProof_createHint__SFBqf">
                    {isAuthed ? proof.createHintAuthed : proof.createHint}
                    <a href="/pricing">{proof.pricingCta}</a>
                  </p>
                </div>
              </form>
            </div>
          </div>
        </div>

        <div className="mt-6 w-full lg:mt-0 lg:w-[420px] lg:shrink-0">
          <figure className="HeroProof_sample__Rzfs6">
            <video
              src="/api/landing-video/hero-1?inline=1"
              poster="/media/hero/hero-1-poster.webp"
              aria-label={proof.sampleLabel}
              controls
              playsInline
              preload="metadata"
            />
            <figcaption>
              <strong>{proof.sampleLabel}</strong>
              <p>{proof.sampleDescription}</p>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

/** Trust strip of the leading video models (`ModelTrustStrip`). */
export function ModelTrustStrip() {
  const { d } = useLang();
  const models = [
    { name: 'Veo', Icon: ModelVeo },
    { name: 'Kling', Icon: ModelKling },
    { name: 'Runway', Icon: ModelRunway },
    { name: 'MiniMax', Icon: ModelMiniMax },
    { name: 'Wan', Icon: ModelWan },
  ];
  return (
    <section className="HeroProof_modelStrip__26ZbC" aria-label={d.hero.proof.modelLabel}>
      <div className="HeroProof_modelInner__hWwIf">
        <p>{d.hero.proof.modelLabel}</p>
        <ul>
          {models.map(({ name, Icon }) => (
            <li key={name}>
              <Icon />
              <span>{name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

import { ModelKling, ModelMiniMax, ModelRunway, ModelVeo, ModelWan } from '../icons';
