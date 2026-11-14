// AUTO-CONVERTED from the captured DOM of the live site, then finished by hand.
// Source capture: D:\1688\niudun\recon\main_console.html
// Type checking is off for the generated markup: React's SVG/DOM prop types are
// stricter than the attribute strings the original document ships.
 
import * as React from 'react';

export function ConsoleContent() {
  return (
    <>
      <section className="relative flex flex-col overflow-hidden bg-[#101010] pt-[72px] text-white lg:min-h-[720px]">
        <video autoPlay playsInline poster="/media/hero/hero-1-poster.webp" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover object-center transition-opacity duration-300 motion-reduce:duration-0 z-0 opacity-100" src="/api/landing-video/hero-1?inline=1" preload="auto" controlsList="nodownload noremoteplayback" disablePictureInPicture disableRemotePlayback></video>
        <video playsInline poster="/media/hero/hero-1-poster.webp" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover object-center transition-opacity duration-300 motion-reduce:duration-0 -z-10 opacity-0" src="/api/landing-video/hero-2?inline=1" preload="auto" controlsList="nodownload noremoteplayback" disablePictureInPicture disableRemotePlayback></video>
        <div className="pointer-events-none absolute inset-0 bg-black/40"></div>
        <div className="relative mx-auto flex w-full max-w-screen-2xl flex-1 flex-col justify-center px-5 pb-10 pt-6 sm:px-10 sm:pt-10 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-20 lg:pb-12 lg:pt-10 2xl:px-40">
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="max-w-[18ch] text-4xl font-bold leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-[48px]">
              用一句话，
              <span className="block sm:inline">创作你的 AI 视频</span>
            </h1>
            <p className="mt-5 max-w-[42rem] text-base text-[#e3e3e3] sm:text-lg sm:leading-[27px]">写下镜头描述或上传参考图，选择视频模型开始生成。作品和生成记录都留在同一个工作台。</p>
            <div className="HeroProof_proof__Oor3i">
              <div className="HeroProof_demo__ViEjZ">
                <form id="start-creating" action="/generate" method="get">
                  <input type="hidden" value="video" name="type" />
                  <label htmlFor="hero-demo-prompt" className="HeroProof_promptLabel__moswt">
                    <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-film" aria-hidden="true">
                      <rect width={18} height={18} x="3" y="3" rx="2"></rect>
                      <path d="M7 3v18"></path>
                      <path d="M3 7.5h4"></path>
                      <path d="M3 12h18"></path>
                      <path d="M3 16.5h4"></path>
                      <path d="M17 3v18"></path>
                      <path d="M17 7.5h4"></path>
                      <path d="M17 16.5h4"></path>
                    </svg>
                    你的第一个镜头，从一句话开始
                  </label>
                  <textarea id="hero-demo-prompt" name="prompt" maxLength={500} rows={2} required className="HeroProof_prompt__I9RFu" aria-describedby="hero-create-hint">一位旅人站在日落时的海边，金色阳光洒在海浪上，镜头缓缓推进，电影质感。</textarea>
                  <div className="HeroProof_demoActions__sFk7V">
                    <button type="submit" className="HeroProof_createButton__Bt9EI">
                      带着提示词进入视频生成
                      <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-up-right" aria-hidden="true">
                        <path d="M7 7h10v10"></path>
                        <path d="M7 17 17 7"></path>
                      </svg>
                    </button>
                    <p id="hero-create-hint" className="HeroProof_createHint__SFBqf">
                      进入后选择模型，确认价格再生成。
                      <a href="/pricing">查看模型价格</a>
                    </p>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <div className="mt-6 w-full lg:mt-0 lg:w-[420px] lg:shrink-0">
            <figure className="HeroProof_sample__Rzfs6">
              <video src="/api/landing-video/hero-1?inline=1" poster="/media/hero/hero-1-poster.webp" aria-label="先看看视频画面风格" controls playsInline preload="metadata"></video>
              <figcaption>
                <strong>先看看视频画面风格</strong>
                <p>播放已有的 8 秒视觉参考。它与输入框中的提示词独立；你的镜头将在生成页创建。</p>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>
      <section className="HeroProof_modelStrip__26ZbC" aria-label="主流视频模型，一个工作台">
        <div className="HeroProof_modelInner__hWwIf">
          <p>主流视频模型，一个工作台</p>
          <ul>
            <li>
              <svg viewBox="0 0 340 340" fill="currentColor" aria-hidden="true">
                <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
              </svg>
              <span>Veo</span>
            </li>
            <li>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M21.973 15.22a287 287 0 0 1-2.218-1.758c-.4-.32-.825-.659-1.347-1.073 3.47-4.107 1.171-7.015-.336-8.523-1.883-1.884-4.869-2.44-7.824-1.922-3.49.613-6.526 2.806-8.331 6.02l-.317.562s3.7 2.937 4.357 3.455c-3.27 4.432-1.227 7.086-.223 8.091 1.477 1.477 3.952 2.296 6.207 2.296.62 0 1.256-.054 1.894-.166 3.49-.613 6.527-2.807 8.333-6.02l.317-.563-.507-.398zM5.264 9.508a317 317 0 0 0-1.706-1.355c1.608-2.515 4.11-4.224 6.948-4.722 1.782-.312 3.51-.112 4.96.548-3.776.91-7.148 3.758-8.802 6.645L5.262 9.507zm4.096-.265c2.787-3.17 6.368-4.578 7.995-3.146s.69 5.163-2.099 8.333c-2.787 3.17-6.368 4.577-7.995 3.146-1.627-1.433-.69-5.164 2.099-8.333m4.213 11.476c-1.783.313-3.509.113-4.96-.547 3.776-.91 7.149-3.758 8.801-6.644.548.435.988.785 1.402 1.116.534.427 1.046.835 1.704 1.355-1.608 2.516-4.109 4.225-6.947 4.722z"></path>
              </svg>
              <span>Kling</span>
            </li>
            <li>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20.678 14.063 17.99 11.38c5.666-.768 5.122-9.298-.61-9.298-2.358-.003-8.2.003-10.628 0-1.611-.018-3.192.878-4.011 2.266a4.7 4.7 0 0 0-.661 2.396c0 2.33.003 8.208 0 10.615-.005 5.726 8.526 6.262 9.31.616 1.55 1.437 3.572 4.27 5.99 4.05h-.002c4.038.123 6.254-5.183 3.3-7.96ZM8.594 17.36c.036 2.394-3.73 2.386-3.692 0V6.777A1.86 1.86 0 0 1 6.23 4.974c1.138-.367 2.396.577 2.364 1.768zM11.05 4.9h6.33c2.391-.039 2.394 3.723 0 3.684h-5.964c-.008-1.096.114-2.672-.366-3.684m5.027 13.764-.629-.632-4.029-4.022v-2.606h2.607l4.66 4.654c1.717 1.664-.944 4.323-2.61 2.606Z"></path>
              </svg>
              <span>Runway</span>
            </li>
            <li>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M21.883 14.418c-.17-5.9-.992-8.025-3.715-10.123C12.355-.13 3.904 2.96 2.317 10.023 1.21 14.9 4.075 19.92 8.838 21.452c1.021.312 3.716.481 6.522.454 4.623-.085 4.934-.142 5.786-1.22.793-.991.907-1.615.709-6.266h.028zm-2.41.624c-.48 1.248-1.53.794-1.53-.624 0-1.417-.992-4.027-2.185-5.104-1.388-1.248-4.85-1.446-6.635-.312-2.637 1.645-2.779 6.267-.227 7.6 3.488 1.872 7.288-1.645 5.02-4.566-1.021-1.304-2.156-1.531-3.716-.71-.907.398-.851.369.143-.48.793-.71 1.446-.908 2.41-.71 3.772.767 4.425 5.162 1.22 8.055-1.333 1.248-4.424 1.389-6.125.368C.672 14.02 4.925 3.103 13.291 4.35c2.325.312 4.935 2.382 5.813 4.566.624 1.476.851 4.877.368 6.125z"></path>
              </svg>
              <span>MiniMax</span>
            </li>
            <li>
              <svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" clipRule="evenodd" d="M248.813 28.444c3.976 0 7.653 2.12 9.604 5.605l28.732 50.288h121.385c2.026 0 3.901.53 5.552 1.515s3.076 2.348 4.051 4.09l31.958 55.817c.976 1.742 1.501 3.635 1.501 5.604s-.525 3.862-1.501 5.604l-28.732 50.213 6.376 11.209 54.241 94.897.075.152c.975 1.741 1.501 3.635 1.501 5.604-.001 1.969-.526 3.862-1.501 5.604l-31.96 55.817c-.975 1.742-2.4 3.105-4.051 4.09a10.9 10.9 0 0 1-5.551 1.515h-57.466l-60.692 106.105c-.975 1.742-2.402 3.105-4.052 4.09a10.9 10.9 0 0 1-5.552 1.515h-63.843c-3.976 0-7.652-2.121-9.602-5.605l-28.734-50.288H89.243c-2.025 0-3.9-.53-5.551-1.515-1.65-.985-3.076-2.348-4.051-4.09l-31.96-55.817c-.975-1.742-1.5-3.635-1.5-5.604s.525-3.863 1.5-5.604l28.734-50.289L15.723 212.86c-.976-1.742-1.5-3.635-1.5-5.604s.524-3.862 1.5-5.604l31.883-55.893c.975-1.742 2.402-3.105 4.052-4.09a10.9 10.9 0 0 1 5.552-1.515h57.466l60.692-106.105c.975-1.742 2.4-3.105 4.051-4.09a10.9 10.9 0 0 1 5.551-1.515zm89.426 189.945L216.93 430.6l31.883 55.817.037-.065.038.065L376.59 263.1l31.944 55.79h63.919l-57.467-100.501zm-281.03-67.026 127.674 223.269h-63.755l-31.96 55.892h.043l-.043.076h114.933l38.336-67.026-121.31-212.211zM184.97 39.653l-57.541 100.501 38.336 67.026h242.769l31.96-55.817H184.971l31.959-55.817z"></path>
              </svg>
              <span>Wan</span>
            </li>
          </ul>
        </div>
      </section>
      <div className="bg-[#f4f3ef] text-[#292928]">
        <section className="mx-auto w-full max-w-screen-2xl px-5 py-16 sm:px-10 sm:py-20 lg:px-20 lg:py-[12vh]">
          <div className="mx-auto mb-12 max-w-3xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl lg:text-[36px] lg:leading-[43.2px]">一个入口，完成完整创作</h2>
            <p className="mt-4 text-base text-[#616161] sm:text-lg">从图像、视频、音频到工作流，SanHe AI把常用创作能力放到同一个工作台。</p>
          </div>
          <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:gap-10">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl bg-[#1a1a1a]">
              <video src="/media/originals/video-1.webm" autoPlay loop playsInline className="absolute inset-0 size-full object-cover" style={{ animation: "0.45s ease-out 0s 1 normal both running fade-in" }}></video>
            </div>
            <div className="flex flex-col gap-3">
              <button type="button" className="shrink-0 rounded-2xl px-4 py-4 text-left transition-all xl:w-full bg-[#292928] text-white">
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold">视频</span>
                  <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4 text-white/70">
                    <path d="M5 13h11.17l-4.88 4.88a.996.996 0 1 0 1.41 1.41l6.59-6.59a.996.996 0 0 0 0-1.41l-6.58-6.6a.996.996 0 1 0-1.41 1.41L16.17 11H5c-.55 0-1 .45-1 1s.45 1 1 1z"></path>
                  </svg>
                </div>
                <p className="mt-1 overflow-hidden text-sm transition-all max-h-32 opacity-100 text-white/70">从提示词、图片或分镜开始，生成可控的 AI 视频镜头。</p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  <li className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/90">视频生成</li>
                  <li className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/90">视频续写</li>
                </ul>
              </button>
              <a href="/workspace" className="group mt-2 inline-flex items-center gap-2 self-start text-sm font-medium text-[#292928]">
                进入工作台
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4 transition-transform group-hover:translate-x-0.5">
                  <path d="M5 13h11.17l-4.88 4.88a.996.996 0 1 0 1.41 1.41l6.59-6.59a.996.996 0 0 0 0-1.41l-6.58-6.6a.996.996 0 1 0-1.41 1.41L16.17 11H5c-.55 0-1 .45-1 1s.45 1 1 1z"></path>
                </svg>
              </a>
            </div>
          </div>
        </section>
        <section id="homepage-models" className="scroll-mt-8 overflow-hidden py-16 lg:py-24">
          <div className="mx-auto mb-12 max-w-3xl px-5 text-center sm:px-10">
            <h2 className="text-3xl font-bold tracking-tight text-[#3f0808] sm:text-4xl">聚合主流 AI 生成模型</h2>
            <p className="mt-4 text-base text-[#616161] sm:text-lg">SanHe AI把模型选择、生成任务和资产管理放在一起，让创作流程更直接。</p>
          </div>
          <div className="relative w-full overflow-hidden">
            <ul className="marquee-track marquee-slow flex w-max">
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 340 340" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
                    </svg>
                    <span className="text-sm font-medium">Nano Banana 2</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 340 340" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
                    </svg>
                    <span className="text-sm font-medium">Veo 3</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 32 32" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M5.915 25.44 1 26.702V4.311l4.915 1.263zm23.75 1.31-4.924 1.264V3l4.924 1.254zm-15.952-.627-4.915 1.264v-13.19l4.915 1.263zm3.21-13.883 4.925-1.264v13.19l-4.924-1.264z"></path>
                    </svg>
                    <span className="text-sm font-medium">Seedream 5</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M21.973 15.22a287 287 0 0 1-2.218-1.758c-.4-.32-.825-.659-1.347-1.073 3.47-4.107 1.171-7.015-.336-8.523-1.883-1.884-4.869-2.44-7.824-1.922-3.49.613-6.526 2.806-8.331 6.02l-.317.562s3.7 2.937 4.357 3.455c-3.27 4.432-1.227 7.086-.223 8.091 1.477 1.477 3.952 2.296 6.207 2.296.62 0 1.256-.054 1.894-.166 3.49-.613 6.527-2.807 8.333-6.02l.317-.563-.507-.398zM5.264 9.508a317 317 0 0 0-1.706-1.355c1.608-2.515 4.11-4.224 6.948-4.722 1.782-.312 3.51-.112 4.96.548-3.776.91-7.148 3.758-8.802 6.645L5.262 9.507zm4.096-.265c2.787-3.17 6.368-4.578 7.995-3.146s.69 5.163-2.099 8.333c-2.787 3.17-6.368 4.577-7.995 3.146-1.627-1.433-.69-5.164 2.099-8.333m4.213 11.476c-1.783.313-3.509.113-4.96-.547 3.776-.91 7.149-3.758 8.801-6.644.548.435.988.785 1.402 1.116.534.427 1.046.835 1.704 1.355-1.608 2.516-4.109 4.225-6.947 4.722z"></path>
                    </svg>
                    <span className="text-sm font-medium">Kling 3</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 490 345" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M349.391 147.163h-52.114l-52.113-73.418L82.594 302.52h52.227l110.341-155.352h52.113L186.935 302.52h52.369l110.087-155.355v73.417l-58.013 81.949v42.597h-30.154l-.001.002h-52.114l.001-.002h-52.439l-.004.006h-52.113l.004-.006H0L245.164 0zM490 345.13h-52.114l-.001-.002h-30.156v-42.44l-58.338-82.106v-73.417z"></path>
                    </svg>
                    <span className="text-sm font-medium">Flux 2</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M2 0h6v24H2zM16 0h6v24h-6z"></path>
                    </svg>
                    <span className="text-sm font-medium">ElevenLabs</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M20.678 14.063 17.99 11.38c5.666-.768 5.122-9.298-.61-9.298-2.358-.003-8.2.003-10.628 0-1.611-.018-3.192.878-4.011 2.266a4.7 4.7 0 0 0-.661 2.396c0 2.33.003 8.208 0 10.615-.005 5.726 8.526 6.262 9.31.616 1.55 1.437 3.572 4.27 5.99 4.05h-.002c4.038.123 6.254-5.183 3.3-7.96ZM8.594 17.36c.036 2.394-3.73 2.386-3.692 0V6.777A1.86 1.86 0 0 1 6.23 4.974c1.138-.367 2.396.577 2.364 1.768zM11.05 4.9h6.33c2.391-.039 2.394 3.723 0 3.684h-5.964c-.008-1.096.114-2.672-.366-3.684m5.027 13.764-.629-.632-4.029-4.022v-2.606h2.607l4.66 4.654c1.717 1.664-.944 4.323-2.61 2.606Z"></path>
                    </svg>
                    <span className="text-sm font-medium">Runway Gen 4.5</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 512 512" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path fillRule="evenodd" clipRule="evenodd" d="M248.813 28.444c3.976 0 7.653 2.12 9.604 5.605l28.732 50.288h121.385c2.026 0 3.901.53 5.552 1.515s3.076 2.348 4.051 4.09l31.958 55.817c.976 1.742 1.501 3.635 1.501 5.604s-.525 3.862-1.501 5.604l-28.732 50.213 6.376 11.209 54.241 94.897.075.152c.975 1.741 1.501 3.635 1.501 5.604-.001 1.969-.526 3.862-1.501 5.604l-31.96 55.817c-.975 1.742-2.4 3.105-4.051 4.09a10.9 10.9 0 0 1-5.551 1.515h-57.466l-60.692 106.105c-.975 1.742-2.402 3.105-4.052 4.09a10.9 10.9 0 0 1-5.552 1.515h-63.843c-3.976 0-7.652-2.121-9.602-5.605l-28.734-50.288H89.243c-2.025 0-3.9-.53-5.551-1.515-1.65-.985-3.076-2.348-4.051-4.09l-31.96-55.817c-.975-1.742-1.5-3.635-1.5-5.604s.525-3.863 1.5-5.604l28.734-50.289L15.723 212.86c-.976-1.742-1.5-3.635-1.5-5.604s.524-3.862 1.5-5.604l31.883-55.893c.975-1.742 2.402-3.105 4.052-4.09a10.9 10.9 0 0 1 5.552-1.515h57.466l60.692-106.105c.975-1.742 2.4-3.105 4.051-4.09a10.9 10.9 0 0 1 5.551-1.515zm89.426 189.945L216.93 430.6l31.883 55.817.037-.065.038.065L376.59 263.1l31.944 55.79h63.919l-57.467-100.501zm-281.03-67.026 127.674 223.269h-63.755l-31.96 55.892h.043l-.043.076h114.933l38.336-67.026-121.31-212.211zM184.97 39.653l-57.541 100.501 38.336 67.026h242.769l31.96-55.817H184.971l31.959-55.817z"></path>
                    </svg>
                    <span className="text-sm font-medium">Wan</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M21.883 14.418c-.17-5.9-.992-8.025-3.715-10.123C12.355-.13 3.904 2.96 2.317 10.023 1.21 14.9 4.075 19.92 8.838 21.452c1.021.312 3.716.481 6.522.454 4.623-.085 4.934-.142 5.786-1.22.793-.991.907-1.615.709-6.266h.028zm-2.41.624c-.48 1.248-1.53.794-1.53-.624 0-1.417-.992-4.027-2.185-5.104-1.388-1.248-4.85-1.446-6.635-.312-2.637 1.645-2.779 6.267-.227 7.6 3.488 1.872 7.288-1.645 5.02-4.566-1.021-1.304-2.156-1.531-3.716-.71-.907.398-.851.369.143-.48.793-.71 1.446-.908 2.41-.71 3.772.767 4.425 5.162 1.22 8.055-1.333 1.248-4.424 1.389-6.125.368C.672 14.02 4.925 3.103 13.291 4.35c2.325.312 4.935 2.382 5.813 4.566.624 1.476.851 4.877.368 6.125z"></path>
                    </svg>
                    <span className="text-sm font-medium">Minimax</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 340 340" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
                    </svg>
                    <span className="text-sm font-medium">Nano Banana 2</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 340 340" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
                    </svg>
                    <span className="text-sm font-medium">Veo 3</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 32 32" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M5.915 25.44 1 26.702V4.311l4.915 1.263zm23.75 1.31-4.924 1.264V3l4.924 1.254zm-15.952-.627-4.915 1.264v-13.19l4.915 1.263zm3.21-13.883 4.925-1.264v13.19l-4.924-1.264z"></path>
                    </svg>
                    <span className="text-sm font-medium">Seedream 5</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M21.973 15.22a287 287 0 0 1-2.218-1.758c-.4-.32-.825-.659-1.347-1.073 3.47-4.107 1.171-7.015-.336-8.523-1.883-1.884-4.869-2.44-7.824-1.922-3.49.613-6.526 2.806-8.331 6.02l-.317.562s3.7 2.937 4.357 3.455c-3.27 4.432-1.227 7.086-.223 8.091 1.477 1.477 3.952 2.296 6.207 2.296.62 0 1.256-.054 1.894-.166 3.49-.613 6.527-2.807 8.333-6.02l.317-.563-.507-.398zM5.264 9.508a317 317 0 0 0-1.706-1.355c1.608-2.515 4.11-4.224 6.948-4.722 1.782-.312 3.51-.112 4.96.548-3.776.91-7.148 3.758-8.802 6.645L5.262 9.507zm4.096-.265c2.787-3.17 6.368-4.578 7.995-3.146s.69 5.163-2.099 8.333c-2.787 3.17-6.368 4.577-7.995 3.146-1.627-1.433-.69-5.164 2.099-8.333m4.213 11.476c-1.783.313-3.509.113-4.96-.547 3.776-.91 7.149-3.758 8.801-6.644.548.435.988.785 1.402 1.116.534.427 1.046.835 1.704 1.355-1.608 2.516-4.109 4.225-6.947 4.722z"></path>
                    </svg>
                    <span className="text-sm font-medium">Kling 3</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 490 345" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M349.391 147.163h-52.114l-52.113-73.418L82.594 302.52h52.227l110.341-155.352h52.113L186.935 302.52h52.369l110.087-155.355v73.417l-58.013 81.949v42.597h-30.154l-.001.002h-52.114l.001-.002h-52.439l-.004.006h-52.113l.004-.006H0L245.164 0zM490 345.13h-52.114l-.001-.002h-30.156v-42.44l-58.338-82.106v-73.417z"></path>
                    </svg>
                    <span className="text-sm font-medium">Flux 2</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M2 0h6v24H2zM16 0h6v24h-6z"></path>
                    </svg>
                    <span className="text-sm font-medium">ElevenLabs</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M20.678 14.063 17.99 11.38c5.666-.768 5.122-9.298-.61-9.298-2.358-.003-8.2.003-10.628 0-1.611-.018-3.192.878-4.011 2.266a4.7 4.7 0 0 0-.661 2.396c0 2.33.003 8.208 0 10.615-.005 5.726 8.526 6.262 9.31.616 1.55 1.437 3.572 4.27 5.99 4.05h-.002c4.038.123 6.254-5.183 3.3-7.96ZM8.594 17.36c.036 2.394-3.73 2.386-3.692 0V6.777A1.86 1.86 0 0 1 6.23 4.974c1.138-.367 2.396.577 2.364 1.768zM11.05 4.9h6.33c2.391-.039 2.394 3.723 0 3.684h-5.964c-.008-1.096.114-2.672-.366-3.684m5.027 13.764-.629-.632-4.029-4.022v-2.606h2.607l4.66 4.654c1.717 1.664-.944 4.323-2.61 2.606Z"></path>
                    </svg>
                    <span className="text-sm font-medium">Runway Gen 4.5</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 512 512" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path fillRule="evenodd" clipRule="evenodd" d="M248.813 28.444c3.976 0 7.653 2.12 9.604 5.605l28.732 50.288h121.385c2.026 0 3.901.53 5.552 1.515s3.076 2.348 4.051 4.09l31.958 55.817c.976 1.742 1.501 3.635 1.501 5.604s-.525 3.862-1.501 5.604l-28.732 50.213 6.376 11.209 54.241 94.897.075.152c.975 1.741 1.501 3.635 1.501 5.604-.001 1.969-.526 3.862-1.501 5.604l-31.96 55.817c-.975 1.742-2.4 3.105-4.051 4.09a10.9 10.9 0 0 1-5.551 1.515h-57.466l-60.692 106.105c-.975 1.742-2.402 3.105-4.052 4.09a10.9 10.9 0 0 1-5.552 1.515h-63.843c-3.976 0-7.652-2.121-9.602-5.605l-28.734-50.288H89.243c-2.025 0-3.9-.53-5.551-1.515-1.65-.985-3.076-2.348-4.051-4.09l-31.96-55.817c-.975-1.742-1.5-3.635-1.5-5.604s.525-3.863 1.5-5.604l28.734-50.289L15.723 212.86c-.976-1.742-1.5-3.635-1.5-5.604s.524-3.862 1.5-5.604l31.883-55.893c.975-1.742 2.402-3.105 4.052-4.09a10.9 10.9 0 0 1 5.552-1.515h57.466l60.692-106.105c.975-1.742 2.4-3.105 4.051-4.09a10.9 10.9 0 0 1 5.551-1.515zm89.426 189.945L216.93 430.6l31.883 55.817.037-.065.038.065L376.59 263.1l31.944 55.79h63.919l-57.467-100.501zm-281.03-67.026 127.674 223.269h-63.755l-31.96 55.892h.043l-.043.076h114.933l38.336-67.026-121.31-212.211zM184.97 39.653l-57.541 100.501 38.336 67.026h242.769l31.96-55.817H184.971l31.959-55.817z"></path>
                    </svg>
                    <span className="text-sm font-medium">Wan</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M21.883 14.418c-.17-5.9-.992-8.025-3.715-10.123C12.355-.13 3.904 2.96 2.317 10.023 1.21 14.9 4.075 19.92 8.838 21.452c1.021.312 3.716.481 6.522.454 4.623-.085 4.934-.142 5.786-1.22.793-.991.907-1.615.709-6.266h.028zm-2.41.624c-.48 1.248-1.53.794-1.53-.624 0-1.417-.992-4.027-2.185-5.104-1.388-1.248-4.85-1.446-6.635-.312-2.637 1.645-2.779 6.267-.227 7.6 3.488 1.872 7.288-1.645 5.02-4.566-1.021-1.304-2.156-1.531-3.716-.71-.907.398-.851.369.143-.48.793-.71 1.446-.908 2.41-.71 3.772.767 4.425 5.162 1.22 8.055-1.333 1.248-4.424 1.389-6.125.368C.672 14.02 4.925 3.103 13.291 4.35c2.325.312 4.935 2.382 5.813 4.566.624 1.476.851 4.877.368 6.125z"></path>
                    </svg>
                    <span className="text-sm font-medium">Minimax</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 340 340" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
                    </svg>
                    <span className="text-sm font-medium">Nano Banana 2</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 340 340" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M0 170C0 76.3 76.3 0 170 0c37.8 0 73.7 12.2 103.7 35.2l-39.5 51.3c-18.6-14.3-40.8-21.8-64.2-21.8-58.1 0-105.3 47.2-105.3 105.3S111.9 275.3 170 275.3c46.8 0 86.4-30.7 100.2-72.9H170v-64.7h170V170c0 93.7-76.3 170-170 170S0 263.7 0 170"></path>
                    </svg>
                    <span className="text-sm font-medium">Veo 3</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 32 32" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M5.915 25.44 1 26.702V4.311l4.915 1.263zm23.75 1.31-4.924 1.264V3l4.924 1.254zm-15.952-.627-4.915 1.264v-13.19l4.915 1.263zm3.21-13.883 4.925-1.264v13.19l-4.924-1.264z"></path>
                    </svg>
                    <span className="text-sm font-medium">Seedream 5</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M21.973 15.22a287 287 0 0 1-2.218-1.758c-.4-.32-.825-.659-1.347-1.073 3.47-4.107 1.171-7.015-.336-8.523-1.883-1.884-4.869-2.44-7.824-1.922-3.49.613-6.526 2.806-8.331 6.02l-.317.562s3.7 2.937 4.357 3.455c-3.27 4.432-1.227 7.086-.223 8.091 1.477 1.477 3.952 2.296 6.207 2.296.62 0 1.256-.054 1.894-.166 3.49-.613 6.527-2.807 8.333-6.02l.317-.563-.507-.398zM5.264 9.508a317 317 0 0 0-1.706-1.355c1.608-2.515 4.11-4.224 6.948-4.722 1.782-.312 3.51-.112 4.96.548-3.776.91-7.148 3.758-8.802 6.645L5.262 9.507zm4.096-.265c2.787-3.17 6.368-4.578 7.995-3.146s.69 5.163-2.099 8.333c-2.787 3.17-6.368 4.577-7.995 3.146-1.627-1.433-.69-5.164 2.099-8.333m4.213 11.476c-1.783.313-3.509.113-4.96-.547 3.776-.91 7.149-3.758 8.801-6.644.548.435.988.785 1.402 1.116.534.427 1.046.835 1.704 1.355-1.608 2.516-4.109 4.225-6.947 4.722z"></path>
                    </svg>
                    <span className="text-sm font-medium">Kling 3</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 490 345" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M349.391 147.163h-52.114l-52.113-73.418L82.594 302.52h52.227l110.341-155.352h52.113L186.935 302.52h52.369l110.087-155.355v73.417l-58.013 81.949v42.597h-30.154l-.001.002h-52.114l.001-.002h-52.439l-.004.006h-52.113l.004-.006H0L245.164 0zM490 345.13h-52.114l-.001-.002h-30.156v-42.44l-58.338-82.106v-73.417z"></path>
                    </svg>
                    <span className="text-sm font-medium">Flux 2</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M2 0h6v24H2zM16 0h6v24h-6z"></path>
                    </svg>
                    <span className="text-sm font-medium">ElevenLabs</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M20.678 14.063 17.99 11.38c5.666-.768 5.122-9.298-.61-9.298-2.358-.003-8.2.003-10.628 0-1.611-.018-3.192.878-4.011 2.266a4.7 4.7 0 0 0-.661 2.396c0 2.33.003 8.208 0 10.615-.005 5.726 8.526 6.262 9.31.616 1.55 1.437 3.572 4.27 5.99 4.05h-.002c4.038.123 6.254-5.183 3.3-7.96ZM8.594 17.36c.036 2.394-3.73 2.386-3.692 0V6.777A1.86 1.86 0 0 1 6.23 4.974c1.138-.367 2.396.577 2.364 1.768zM11.05 4.9h6.33c2.391-.039 2.394 3.723 0 3.684h-5.964c-.008-1.096.114-2.672-.366-3.684m5.027 13.764-.629-.632-4.029-4.022v-2.606h2.607l4.66 4.654c1.717 1.664-.944 4.323-2.61 2.606Z"></path>
                    </svg>
                    <span className="text-sm font-medium">Runway Gen 4.5</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 512 512" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path fillRule="evenodd" clipRule="evenodd" d="M248.813 28.444c3.976 0 7.653 2.12 9.604 5.605l28.732 50.288h121.385c2.026 0 3.901.53 5.552 1.515s3.076 2.348 4.051 4.09l31.958 55.817c.976 1.742 1.501 3.635 1.501 5.604s-.525 3.862-1.501 5.604l-28.732 50.213 6.376 11.209 54.241 94.897.075.152c.975 1.741 1.501 3.635 1.501 5.604-.001 1.969-.526 3.862-1.501 5.604l-31.96 55.817c-.975 1.742-2.4 3.105-4.051 4.09a10.9 10.9 0 0 1-5.551 1.515h-57.466l-60.692 106.105c-.975 1.742-2.402 3.105-4.052 4.09a10.9 10.9 0 0 1-5.552 1.515h-63.843c-3.976 0-7.652-2.121-9.602-5.605l-28.734-50.288H89.243c-2.025 0-3.9-.53-5.551-1.515-1.65-.985-3.076-2.348-4.051-4.09l-31.96-55.817c-.975-1.742-1.5-3.635-1.5-5.604s.525-3.863 1.5-5.604l28.734-50.289L15.723 212.86c-.976-1.742-1.5-3.635-1.5-5.604s.524-3.862 1.5-5.604l31.883-55.893c.975-1.742 2.402-3.105 4.052-4.09a10.9 10.9 0 0 1 5.552-1.515h57.466l60.692-106.105c.975-1.742 2.4-3.105 4.051-4.09a10.9 10.9 0 0 1 5.551-1.515zm89.426 189.945L216.93 430.6l31.883 55.817.037-.065.038.065L376.59 263.1l31.944 55.79h63.919l-57.467-100.501zm-281.03-67.026 127.674 223.269h-63.755l-31.96 55.892h.043l-.043.076h114.933l38.336-67.026-121.31-212.211zM184.97 39.653l-57.541 100.501 38.336 67.026h242.769l31.96-55.817H184.971l31.959-55.817z"></path>
                    </svg>
                    <span className="text-sm font-medium">Wan</span>
                  </div>
                </div>
              </li>
              <li className="border-r border-black/5">
                <div className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline">
                  <video loop autoPlay playsInline preload="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"></video>
                  <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden="true">
                      <path d="M21.883 14.418c-.17-5.9-.992-8.025-3.715-10.123C12.355-.13 3.904 2.96 2.317 10.023 1.21 14.9 4.075 19.92 8.838 21.452c1.021.312 3.716.481 6.522.454 4.623-.085 4.934-.142 5.786-1.22.793-.991.907-1.615.709-6.266h.028zm-2.41.624c-.48 1.248-1.53.794-1.53-.624 0-1.417-.992-4.027-2.185-5.104-1.388-1.248-4.85-1.446-6.635-.312-2.637 1.645-2.779 6.267-.227 7.6 3.488 1.872 7.288-1.645 5.02-4.566-1.021-1.304-2.156-1.531-3.716-.71-.907.398-.851.369.143-.48.793-.71 1.446-.908 2.41-.71 3.772.767 4.425 5.162 1.22 8.055-1.333 1.248-4.424 1.389-6.125.368C.672 14.02 4.925 3.103 13.291 4.35c2.325.312 4.935 2.382 5.813 4.566.624 1.476.851 4.877.368 6.125z"></path>
                    </svg>
                    <span className="text-sm font-medium">Minimax</span>
                  </div>
                </div>
              </li>
            </ul>
          </div>
        </section>
        <section className="HeroProof_workflowSection__JNnl8" aria-label="从第一段视频，到完整工作流">
          <a className="HeroProof_creatorProof__pRAgl" href="/canvas">
            <div className="HeroProof_workspaceImage__XeDiK">
              <img alt="可视化创作画布界面示例" loading="lazy" width={782} height={378} decoding="async" data-nimg="1" sizes="(max-width: 767px) calc(100vw - 40px), 620px" srcSet="/_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=32&q=75 32w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=48&q=75 48w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=64&q=75 64w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=96&q=75 96w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=128&q=75 128w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=256&q=75 256w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=384&q=75 384w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=640&q=75 640w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=750&q=75 750w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=828&q=75 828w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=1080&q=75 1080w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=1200&q=75 1200w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=1920&q=75 1920w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=2048&q=75 2048w, /_next/image?url=%2Fspaces-showcase%2Fworkflow-light.webp&w=3840&q=75 3840w" src="/spaces-showcase/workflow-light.webp" style={{ color: "transparent" }} />
            </div>
            <div className="HeroProof_creatorCopy__lx3au">
              <h2 className="HeroProof_creatorLabel__3kTk8">从第一段视频，到完整工作流</h2>
              <p>在SanHe AI工作台里组合模型、素材和提示词，把复杂流程变成可复用链路。</p>
              <span className="HeroProof_workspaceLink__ixMib">
                看看创作画布
                <svg xmlns="http://www.w3.org/2000/svg" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-arrow-up-right" aria-hidden="true">
                  <path d="M7 7h10v10"></path>
                  <path d="M7 17 17 7"></path>
                </svg>
              </span>
            </div>
          </a>
        </section>
        <section className="w-full py-16 sm:py-20 lg:py-[12vh]">
          <div className="mx-auto max-w-screen-xl px-5 sm:px-10 lg:px-8">
            <div className="mx-auto mb-12 max-w-3xl text-center">
              <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl">先快速出片， 再沉淀工作流</h2>
              <p className="mt-4 text-base text-[#616161] sm:text-lg">SanHe AI既适合单次生成，也能支撑团队持续生产视觉内容。</p>
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:grid-rows-2">
              <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-[#292928] text-white transition-transform duration-300 hover:-translate-y-1 lg:col-span-5 lg:row-span-2">
                <header className="flex flex-col gap-4 p-8 md:p-10">
                  <h3 className="text-2xl font-bold tracking-tight">常用工具开箱即用</h3>
                  <p className="text-sm leading-[1.55] text-white/70">图像、视频、音频和素材管理集中在一个入口，打开就能开始创作。</p>
                </header>
                <div className="relative mt-auto h-[320px] w-full lg:h-[420px]">
                  <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="object-cover object-center" sizes="100vw" srcSet="/_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fusecases%2Fcard-alltools.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                </div>
              </article>
              <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-[#2c0000] text-white transition-transform duration-300 hover:-translate-y-1 lg:col-span-7">
                <header className="flex flex-col gap-4 p-8 md:p-10">
                  <h3 className="text-2xl font-bold tracking-tight">把完整创作流程放到一个画布里</h3>
                  <p className="text-sm leading-[1.55] text-white/70">在SanHe AI工作台里组合模型、素材和提示词，把复杂流程变成可复用链路。</p>
                  <a href="/workspace" className="group inline-flex w-fit items-center gap-2 self-start text-sm font-medium text-white">
                    了解工作台
                    <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4 transition-transform group-hover:translate-x-0.5">
                      <path d="M5 13h11.17l-4.88 4.88a.996.996 0 1 0 1.41 1.41l6.59-6.59a.996.996 0 0 0 0-1.41l-6.58-6.6a.996.996 0 1 0-1.41 1.41L16.17 11H5c-.55 0-1 .45-1 1s.45 1 1 1z"></path>
                    </svg>
                  </a>
                </header>
                <div className="relative mt-auto h-[260px] w-full overflow-hidden">
                  <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="object-cover object-center" sizes="100vw" srcSet="/_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fusecases%2Fcard-yourentire.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                </div>
              </article>
              <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-white text-[#292928] transition-transform duration-300 hover:-translate-y-1 lg:col-span-4">
                <header className="flex flex-col gap-4 p-8 md:p-10">
                  <h3 className="text-2xl font-bold tracking-tight">素材、作品和团队集中管理</h3>
                  <p className="text-sm leading-[1.55] text-[#616161]">登录后保留生成记录、素材和项目上下文，下一次创作可以直接接上。</p>
                </header>
                <div className="relative mt-auto h-[200px] w-full">
                  <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="object-cover object-center" sizes="100vw" srcSet="/_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fusecases%2Fcard-oneplace.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                </div>
              </article>
              <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-[#1a1a1a] text-white transition-transform duration-300 hover:-translate-y-1 lg:col-span-3">
                <header className="relative z-10 flex flex-col gap-4 p-8 md:p-10">
                  <h3 className="text-xl font-bold tracking-tight">一键复用创作流程</h3>
                  <p className="text-sm leading-[1.55] text-white/70">把稳定提示词、参考图和模型设置沉淀下来，团队成员可以快速复用。</p>
                </header>
                <div className="relative mt-auto h-[200px] w-full overflow-hidden">
                  <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="object-cover object-bottom" sizes="100vw" srcSet="/_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fusecases%2Fcard-workflow.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                </div>
              </article>
            </div>
          </div>
        </section>
        <section className="overflow-hidden py-16 lg:py-24">
          <div className="mx-auto mb-10 max-w-screen-xl px-5 sm:px-10">
            <div className="max-w-3xl">
              <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl">选择工具，开始创作</h2>
              <p className="mt-4 text-base text-[#616161] sm:text-lg">生成、编辑、放大和管理素材，SanHe AI把常用入口放在同一排。</p>
            </div>
          </div>
          <div className="mx-auto max-w-screen-xl px-5 sm:px-10">
            <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-8 lg:gap-4 lg:overflow-visible">
              <a href="/generate" className="group relative flex h-56 w-[180px] shrink-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#1a1a1a] p-4 text-white transition-transform hover:-translate-y-0.5 lg:w-auto">
                <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover opacity-60 transition-opacity group-hover:opacity-80" sizes="(min-width: 1024px) 12vw, 180px" srcSet="/_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=96&q=75 96w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=128&q=75 128w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=256&q=75 256w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fusecases%2Ffilmmaking-preview.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                <span className="relative z-10 text-sm font-semibold text-white drop-shadow">视频生成</span>
              </a>
              <a href="/tools" className="group relative flex h-56 w-[180px] shrink-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#1a1a1a] p-4 text-white transition-transform hover:-translate-y-0.5 lg:w-auto">
                <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover opacity-60 transition-opacity group-hover:opacity-80" sizes="(min-width: 1024px) 12vw, 180px" srcSet="/_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=96&q=75 96w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=128&q=75 128w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=256&q=75 256w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Ftools%2Fimage-generator.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                <span className="relative z-10 text-sm font-semibold text-white drop-shadow">高清放大</span>
              </a>
              <a href="/tools" className="group relative flex h-56 w-[180px] shrink-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#1a1a1a] p-4 text-white transition-transform hover:-translate-y-0.5 lg:w-auto">
                <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover opacity-60 transition-opacity group-hover:opacity-80" sizes="(min-width: 1024px) 12vw, 180px" srcSet="/_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=96&q=75 96w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=128&q=75 128w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=256&q=75 256w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Ftools%2Fedit-image.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                <span className="relative z-10 text-sm font-semibold text-white drop-shadow">图像编辑</span>
              </a>
              <a href="/tools" className="group relative flex h-56 w-[180px] shrink-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#1a1a1a] p-4 text-white transition-transform hover:-translate-y-0.5 lg:w-auto">
                <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover opacity-60 transition-opacity group-hover:opacity-80" sizes="(min-width: 1024px) 12vw, 180px" srcSet="/_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=96&q=75 96w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=128&q=75 128w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=256&q=75 256w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Ftools%2Fbg-remover.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                <span className="relative z-10 text-sm font-semibold text-white drop-shadow">去除背景</span>
              </a>
              <a href="/tools" className="group relative flex h-56 w-[180px] shrink-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#1a1a1a] p-4 text-white transition-transform hover:-translate-y-0.5 lg:w-auto">
                <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover opacity-60 transition-opacity group-hover:opacity-80" sizes="(min-width: 1024px) 12vw, 180px" srcSet="/_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=96&q=75 96w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=128&q=75 128w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=256&q=75 256w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Ftools%2Fvoice-generator.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                <span className="relative z-10 text-sm font-semibold text-white drop-shadow">声音生成</span>
              </a>
              <a href="/workspace" className="group relative flex h-56 w-[180px] shrink-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#1a1a1a] p-4 text-white transition-transform hover:-translate-y-0.5 lg:w-auto">
                <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover opacity-60 transition-opacity group-hover:opacity-80" sizes="(min-width: 1024px) 12vw, 180px" srcSet="/_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=96&q=75 96w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=128&q=75 128w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=256&q=75 256w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Ftools%2Fchange-camera.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                <span className="relative z-10 text-sm font-semibold text-white drop-shadow">镜头控制</span>
              </a>
              <a href="/tools" className="group flex h-56 w-[180px] shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border border-[#292928] bg-transparent p-4 text-center text-[#292928] transition-colors hover:bg-[#292928] hover:text-white lg:w-auto">
                <span className="text-sm font-semibold">全部工具</span>
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                  <path d="M9 5v2h6.59L4.46 18.13l1.41 1.41L17 8.41V15h2V5H9z"></path>
                </svg>
              </a>
            </div>
          </div>
        </section>
        <section className="mx-auto w-full max-w-screen-xl px-5 py-16 sm:px-10 sm:py-20 lg:px-8 lg:py-[12vh]">
          <div className="mb-12 max-w-3xl">
            <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl">从产品镜头到传播短片</h2>
            <p className="mt-4 text-base text-[#616161] sm:text-lg">SanHe AI覆盖广告、电商、品牌内容和影视分镜，让不同场景都能快速进入制作。</p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <article className="group relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-[#1a1a1a] transition-transform duration-300 hover:-translate-y-1">
              <img alt="广告短片" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" sizes="(min-width: 768px) 50vw, 100vw" srcSet="/_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fusecases%2Fadvertising.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
                <h3 className="text-xl font-bold text-white sm:text-2xl">广告短片</h3>
                <p className="mt-2 max-w-md text-sm text-white/80">快速生成投放素材、产品镜头和社媒版本。</p>
              </div>
            </article>
            <article className="group relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-[#1a1a1a] transition-transform duration-300 hover:-translate-y-1">
              <img alt="产品展示" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" sizes="(min-width: 768px) 50vw, 100vw" srcSet="/_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fusecases%2Fproduct-shots.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
                <h3 className="text-xl font-bold text-white sm:text-2xl">产品展示</h3>
                <p className="mt-2 max-w-md text-sm text-white/80">不搭影棚，也能获得质感稳定的商品视觉。</p>
              </div>
            </article>
            <article className="group relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-[#1a1a1a] transition-transform duration-300 hover:-translate-y-1">
              <img alt="品牌内容" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" sizes="(min-width: 768px) 50vw, 100vw" srcSet="/_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=384&q=75 384w, /_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fusecases%2Fbrand-campaign.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
                <h3 className="text-xl font-bold text-white sm:text-2xl">品牌内容</h3>
                <p className="mt-2 max-w-md text-sm text-white/80">把统一风格扩展到海报、视频和活动物料。</p>
              </div>
            </article>
            <article className="group relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-[#1a1a1a] transition-transform duration-300 hover:-translate-y-1">
              <video src="/media/usecases/filmmaking.webm" poster="/media/usecases/filmmaking-preview.webp" loop playsInline preload="none" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"></video>
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
                <h3 className="text-xl font-bold text-white sm:text-2xl">影视分镜</h3>
                <p className="mt-2 max-w-md text-sm text-white/80">从创意到镜头预演，在同一个平台完成。</p>
              </div>
            </article>
          </div>
        </section>
        <section className="overflow-hidden py-16 lg:py-24">
          <div className="mx-auto mb-12 max-w-screen-xl px-5 sm:px-10">
            <h2 className="text-3xl font-bold tracking-tight text-[#3f0808] sm:text-4xl">用SanHe AI创作</h2>
            <p className="mt-4 max-w-xl text-base text-[#616161] sm:text-lg">用真实创作场景展示从灵感、镜头到成片预览的完整路径。</p>
          </div>
          <div className="keen-slider items-center !overflow-visible">
            <div className="keen-slider__slide cursor-grab !overflow-visible active:cursor-grabbing" style={{ minWidth: "715.619px", maxWidth: "715.619px", transform: "translate3d(18.1905px, 0px, 0px)" }}>
              <div className="aspect-video transition-all duration-300 ease-out scale-100">
                <article className="relative size-full overflow-hidden rounded-2xl bg-[#1a1a1a]">
                  <video src="/media/originals/video-2.webm" poster="/media/originals/preview-2.webp" loop playsInline preload="none" className="absolute inset-0 size-full object-cover"></video>
                  <div className="pointer-events-none absolute inset-0 rounded-2xl bg-black/30"></div>
                  <div className="pointer-events-none absolute inset-0 flex flex-col justify-end gap-2 p-6 md:gap-5 md:p-12">
                    <span className="text-xs font-medium uppercase tracking-wide text-white/70">SanHe AI 案例</span>
                    <h3 className="text-2xl font-bold text-white md:text-3xl">城市新品预告片</h3>
                    <p className="max-w-xl text-sm text-white/85 md:text-base">用混合工作流完成产品概念、镜头生成和质感统一。</p>
                    <a href="/explore" className="pointer-events-auto mt-2 inline-flex w-fit items-center justify-center gap-2 self-start rounded-lg bg-white/25 px-5 py-3 text-base font-medium text-white backdrop-blur-lg transition-colors hover:bg-white/35">
                      <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4">
                        <path d="M8 5v14l11-7z"></path>
                      </svg>
                      查看更多案例
                    </a>
                  </div>
                </article>
              </div>
            </div>
            <div className="keen-slider__slide cursor-grab !overflow-visible active:cursor-grabbing" style={{ minWidth: "715.619px", maxWidth: "715.619px", transform: "translate3d(30.1905px, 0px, 0px)" }}>
              <div className="aspect-video transition-all duration-300 ease-out scale-[0.85]">
                <article className="relative size-full overflow-hidden rounded-2xl bg-[#1a1a1a]">
                  <video src="/media/originals/video-1.webm" poster="/media/originals/preview-1.webp" loop playsInline preload="none" className="absolute inset-0 size-full object-cover"></video>
                  <div className="pointer-events-none absolute inset-0 rounded-2xl bg-black/30"></div>
                  <div className="pointer-events-none absolute inset-0 flex flex-col justify-end gap-2 p-6 md:gap-5 md:p-12">
                    <span className="text-xs font-medium uppercase tracking-wide text-white/70">SanHe AI 案例</span>
                    <h3 className="text-2xl font-bold text-white md:text-3xl">角色概念短片</h3>
                    <p className="max-w-xl text-sm text-white/85 md:text-base">围绕角色一致性搭建分镜，快速验证故事节奏。</p>
                    <a href="/explore" className="pointer-events-auto mt-2 inline-flex w-fit items-center justify-center gap-2 self-start rounded-lg bg-white/25 px-5 py-3 text-base font-medium text-white backdrop-blur-lg transition-colors hover:bg-white/35">
                      <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4">
                        <path d="M8 5v14l11-7z"></path>
                      </svg>
                      查看更多案例
                    </a>
                  </div>
                </article>
              </div>
            </div>
            <div className="keen-slider__slide cursor-grab !overflow-visible active:cursor-grabbing" style={{ minWidth: "715.619px", maxWidth: "715.619px", transform: "translate3d(-2140.67px, 0px, 0px)" }}>
              <div className="aspect-video transition-all duration-300 ease-out scale-[0.85]">
                <article className="relative size-full overflow-hidden rounded-2xl bg-[#1a1a1a]">
                  <video src="/media/originals/video-3.webm" poster="/media/originals/preview-3.webp" loop playsInline preload="none" className="absolute inset-0 size-full object-cover"></video>
                  <div className="pointer-events-none absolute inset-0 rounded-2xl bg-black/30"></div>
                  <div className="pointer-events-none absolute inset-0 flex flex-col justify-end gap-2 p-6 md:gap-5 md:p-12">
                    <span className="text-xs font-medium uppercase tracking-wide text-white/70">SanHe AI 案例</span>
                    <h3 className="text-2xl font-bold text-white md:text-3xl">未来工坊</h3>
                    <p className="max-w-xl text-sm text-white/85 md:text-base">将参考图、提示词和视频模型组合成完整视觉实验。</p>
                    <a href="/explore" className="pointer-events-auto mt-2 inline-flex w-fit items-center justify-center gap-2 self-start rounded-lg bg-white/25 px-5 py-3 text-base font-medium text-white backdrop-blur-lg transition-colors hover:bg-white/35">
                      <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4">
                        <path d="M8 5v14l11-7z"></path>
                      </svg>
                      查看更多案例
                    </a>
                  </div>
                </article>
              </div>
            </div>
          </div>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button type="button" aria-label="切换到案例 1" className="h-2.5 rounded-full transition-all duration-300 ease-in-out w-8 bg-neutral-700"></button>
            <button type="button" aria-label="切换到案例 2" className="h-2.5 rounded-full transition-all duration-300 ease-in-out w-2.5 bg-neutral-500 hover:bg-neutral-600"></button>
            <button type="button" aria-label="切换到案例 3" className="h-2.5 rounded-full transition-all duration-300 ease-in-out w-2.5 bg-neutral-500 hover:bg-neutral-600"></button>
          </div>
        </section>
      </div>
      <section className="w-full bg-[#1a1a1a] text-white">
        <div className="mx-auto max-w-screen-xl px-5 py-16 sm:px-10 sm:py-20 lg:px-8 lg:py-[12vh]">
          <h2 className="max-w-xl text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[40px] lg:leading-[1.15]">SanHe AI支持个人创作，也支持团队规模化生产</h2>
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            <article className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-[#242323] p-8 md:p-10">
              <h3 className="text-xl font-bold text-white">创作者套餐</h3>
              <p className="text-sm leading-[1.55] text-white/70">适合个人创作者和小团队。按需购买视频额度，快速体验主流 AI 生成能力。</p>
              <a href="/pricing" className="group mt-auto inline-flex w-fit items-center gap-2 self-start rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10">
                查看价格
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4 transition-transform group-hover:translate-x-0.5">
                  <path d="M5 13h11.17l-4.88 4.88a.996.996 0 1 0 1.41 1.41l6.59-6.59a.996.996 0 0 0 0-1.41l-6.58-6.6a.996.996 0 1 0-1.41 1.41L16.17 11H5c-.55 0-1 .45-1 1s.45 1 1 1z"></path>
                </svg>
              </a>
            </article>
            <article className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-[#242323] p-8 md:p-10">
              <h3 className="text-xl font-bold text-white">团队与企业</h3>
              <p className="text-sm leading-[1.55] text-white/70">适合需要成员协作、资产管理、权限控制和稳定产能的商业团队。</p>
              <a href="/help" className="group mt-auto inline-flex w-fit items-center gap-2 self-start rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10">
                联系支持
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4 transition-transform group-hover:translate-x-0.5">
                  <path d="M5 13h11.17l-4.88 4.88a.996.996 0 1 0 1.41 1.41l6.59-6.59a.996.996 0 0 0 0-1.41l-6.58-6.6a.996.996 0 1 0-1.41 1.41L16.17 11H5c-.55 0-1 .45-1 1s.45 1 1 1z"></path>
                </svg>
              </a>
            </article>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <article className="flex flex-col gap-5 overflow-hidden rounded-3xl border border-white/10 bg-[#242323]">
              <header className="flex flex-col gap-3 p-8 pb-0 md:p-10 md:pb-0">
                <h3 className="text-lg font-bold text-white">把主流 AI 工具放在一个地方</h3>
                <p className="text-sm leading-[1.55] text-white/70">统一入口、统一资产、统一生成记录，减少在多个平台之间来回切换。</p>
              </header>
              <figure>
                <div className="relative aspect-[16/9] w-full">
                  <img alt="把主流 AI 工具放在一个地方" loading="lazy" decoding="async" data-nimg="fill" className="object-cover object-center" sizes="100vw" srcSet="/_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fteams%2Fai-tools.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
                </div>
              </figure>
            </article>
            <article className="flex flex-col gap-5 overflow-hidden rounded-3xl border border-white/10 bg-[#242323]">
              <header className="flex flex-col gap-3 p-8 pb-0 md:p-10 md:pb-0">
                <h3 className="text-lg font-bold text-white">灵活额度，支持多人创作</h3>
                <p className="text-sm leading-[1.55] text-white/70">团队成员可以共享流程和素材，按实际生成消耗管理成本。</p>
              </header>
              <figure>
                <div className="relative aspect-[16/9] w-full">
                  <div className="h-full w-full flex flex-col justify-center px-6 py-5 gap-0">
                    <div>
                      <div className="flex items-center gap-3 py-3.5">
                        <div className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold select-none" style={{ background: "linear-gradient(135deg, rgb(79, 93, 224), rgb(123, 138, 255))" }}>MC</div>
                        <div className="flex-1 min-w-0">
                          <div className="text-white text-sm font-semibold leading-tight truncate">Mia Carter</div>
                          <div className="text-white/50 text-xs leading-tight truncate mt-0.5">mia.carter@sanhe.example</div>
                          <div className="mt-2">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">已用</span>
                                <span className="text-white text-[10px] font-medium">1.2M</span>
                              </span>
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">可用</span>
                                <span className="text-white text-[10px] font-medium">1.7M</span>
                              </span>
                            </div>
                            <div className="w-full h-1 rounded-full" style={{ background: "rgba(255, 255, 255, 0.1)" }}>
                              <div className="h-1 rounded-full" style={{ width: "42%", background: "rgb(91, 108, 255)" }}></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div>
                      <div className="w-full border-t border-white/10"></div>
                      <div className="flex items-center gap-3 py-3.5">
                        <div className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold select-none" style={{ background: "linear-gradient(135deg, rgb(59, 79, 212), rgb(106, 120, 255))" }}>LT</div>
                        <div className="flex-1 min-w-0">
                          <div className="text-white text-sm font-semibold leading-tight truncate">Leo Tanaka</div>
                          <div className="text-white/50 text-xs leading-tight truncate mt-0.5">leo.tanaka@sanhe.example</div>
                          <div className="mt-2">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">已用</span>
                                <span className="text-white text-[10px] font-medium">310.6K</span>
                              </span>
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">可用</span>
                                <span className="text-white text-[10px] font-medium">877.1K</span>
                              </span>
                            </div>
                            <div className="w-full h-1 rounded-full" style={{ background: "rgba(255, 255, 255, 0.1)" }}>
                              <div className="h-1 rounded-full" style={{ width: "26%", background: "rgb(91, 108, 255)" }}></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div>
                      <div className="w-full border-t border-white/10"></div>
                      <div className="flex items-center gap-3 py-3.5">
                        <div className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold select-none" style={{ background: "linear-gradient(135deg, rgb(80, 96, 232), rgb(128, 144, 255))" }}>SN</div>
                        <div className="flex-1 min-w-0">
                          <div className="text-white text-sm font-semibold leading-tight truncate">Sara Novak</div>
                          <div className="text-white/50 text-xs leading-tight truncate mt-0.5">sara.novak@sanhe.example</div>
                          <div className="mt-2">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">已用</span>
                                <span className="text-white text-[10px] font-medium">10.7M</span>
                              </span>
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">可用</span>
                                <span className="text-white text-[10px] font-medium">19.2M</span>
                              </span>
                            </div>
                            <div className="w-full h-1 rounded-full" style={{ background: "rgba(255, 255, 255, 0.1)" }}>
                              <div className="h-1 rounded-full" style={{ width: "36%", background: "rgb(91, 108, 255)" }}></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div>
                      <div className="w-full border-t border-white/10"></div>
                      <div className="flex items-center gap-3 py-3.5">
                        <div className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold select-none" style={{ background: "linear-gradient(135deg, rgb(200, 121, 65), rgb(232, 176, 75))" }}>DR</div>
                        <div className="flex-1 min-w-0">
                          <div className="text-white text-sm font-semibold leading-tight truncate">Diego Ruiz</div>
                          <div className="text-white/50 text-xs leading-tight truncate mt-0.5">diego.ruiz@sanhe.example</div>
                          <div className="mt-2">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">已用</span>
                                <span className="text-white text-[10px] font-medium">69.9K</span>
                              </span>
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">可用</span>
                                <span className="text-white text-[10px] font-medium">30K</span>
                              </span>
                            </div>
                            <div className="w-full h-1 rounded-full" style={{ background: "rgba(255, 255, 255, 0.1)" }}>
                              <div className="h-1 rounded-full" style={{ width: "70%", background: "rgb(232, 176, 75)" }}></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <figcaption className="px-8 pb-5 text-xs leading-5 text-white/60 md:px-10">团队用量界面示意 · 姓名和额度均为演示数据</figcaption>
              </figure>
            </article>
          </div>
          <div className="mt-14">
            <h3 className="max-w-xl text-2xl font-bold tracking-tight text-white sm:text-3xl">为团队准备的核心能力</h3>
            <p className="mt-3 max-w-xl text-sm text-white/70">从账号、额度到素材管理，沿用当前SanHe AI应用能力。</p>
            <ul className="mt-8 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              <li className="flex flex-col gap-2 border-t border-white/10 pt-5">
                <h4 className="text-base font-bold text-white">账号与权限</h4>
                <p className="text-sm leading-[1.55] text-white/65">登录、注册、用户资料和管理后台都接入现有SanHe AI账号体系。</p>
              </li>
              <li className="flex flex-col gap-2 border-t border-white/10 pt-5">
                <h4 className="text-base font-bold text-white">生成记录</h4>
                <p className="text-sm leading-[1.55] text-white/65">登录后进入工作台，统一查看历史作品和素材。</p>
              </li>
              <li className="flex flex-col gap-2 border-t border-white/10 pt-5">
                <h4 className="text-base font-bold text-white">按量计费</h4>
                <p className="text-sm leading-[1.55] text-white/65">每次生成按所选模型的元宝单价扣费，简单透明。</p>
              </li>
              <li className="flex flex-col gap-2 border-t border-white/10 pt-5">
                <h4 className="text-base font-bold text-white">素材管理</h4>
                <p className="text-sm leading-[1.55] text-white/65">生成资产可以沉淀到个人素材库，方便复用。</p>
              </li>
              <li className="flex flex-col gap-2 border-t border-white/10 pt-5">
                <h4 className="text-base font-bold text-white">管理控制台</h4>
                <p className="text-sm leading-[1.55] text-white/65">管理员继续通过控制台管理用户、模型和配置。</p>
              </li>
              <li className="flex flex-col gap-2 border-t border-white/10 pt-5">
                <h4 className="text-base font-bold text-white">商业交付</h4>
                <p className="text-sm leading-[1.55] text-white/65">适合广告、短剧、产品展示和品牌内容工作流。</p>
              </li>
            </ul>
          </div>
        </div>
      </section>
      <section className="bg-[#f4f3ef] py-16 lg:py-24">
        <div className="mx-auto grid max-w-screen-xl grid-cols-1 gap-10 px-5 sm:px-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:px-8">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl">关于SanHe AI的常见问题</h2>
            <a href="/help" className="group mt-6 inline-flex w-fit items-center gap-2 text-sm font-medium text-[#292928]">
              联系支持
              <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-4 transition-transform group-hover:translate-x-0.5">
                <path d="M5 13h11.17l-4.88 4.88a.996.996 0 1 0 1.41 1.41l6.59-6.59a.996.996 0 0 0 0-1.41l-6.58-6.6a.996.996 0 1 0-1.41 1.41L16.17 11H5c-.55 0-1 .45-1 1s.45 1 1 1z"></path>
              </svg>
            </a>
          </div>
          <ul className="divide-y divide-black/10 border-y border-black/10">
            <li>
              <button type="button" aria-expanded="true" className="flex w-full items-center justify-between gap-6 py-5 text-left">
                <span className="text-base font-medium text-[#292928] sm:text-lg">SanHe AI需要注册后才能使用吗？</span>
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-5 shrink-0 text-[#292928]">
                  <path d="M19 13H5v-2h14v2z"></path>
                </svg>
              </button>
              <div className="grid overflow-hidden transition-all duration-300 grid-rows-[1fr] pb-5">
                <p className="overflow-hidden text-sm leading-[1.6] text-[#616161] sm:text-base">浏览首页和部分公开页面不需要登录。开始生成、查看历史、管理素材和购买额度需要登录或注册。</p>
              </div>
            </li>
            <li>
              <button type="button" aria-expanded="false" className="flex w-full items-center justify-between gap-6 py-5 text-left">
                <span className="text-base font-medium text-[#292928] sm:text-lg">注册账号和生成视频都免费吗？</span>
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-5 shrink-0 text-[#292928]">
                  <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"></path>
                </svg>
              </button>
              <div className="grid overflow-hidden transition-all duration-300 grid-rows-[0fr]">
                <p className="overflow-hidden text-sm leading-[1.6] text-[#616161] sm:text-base">注册账号免费。生成视频会按所选模型和生成设置消耗飞币，你可以先在价格页查看计费方式。</p>
              </div>
            </li>
            <li>
              <button type="button" aria-expanded="false" className="flex w-full items-center justify-between gap-6 py-5 text-left">
                <span className="text-base font-medium text-[#292928] sm:text-lg">登录后会去哪里？</span>
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-5 shrink-0 text-[#292928]">
                  <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"></path>
                </svg>
              </button>
              <div className="grid overflow-hidden transition-all duration-300 grid-rows-[0fr]">
                <p className="overflow-hidden text-sm leading-[1.6] text-[#616161] sm:text-base">进入工作台后，你可以选择创作工具、查看生成记录和管理素材。从首页镜头示例开始时，提示词会带到视频生成页。</p>
              </div>
            </li>
            <li>
              <button type="button" aria-expanded="false" className="flex w-full items-center justify-between gap-6 py-5 text-left">
                <span className="text-base font-medium text-[#292928] sm:text-lg">现在支持哪些创作能力？</span>
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-5 shrink-0 text-[#292928]">
                  <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"></path>
                </svg>
              </button>
              <div className="grid overflow-hidden transition-all duration-300 grid-rows-[0fr]">
                <p className="overflow-hidden text-sm leading-[1.6] text-[#616161] sm:text-base">你可以用文字或参考图生成视频，也可以创作图像和音频。打开工作台即可查看当前可用模型、创作工具和素材库。</p>
              </div>
            </li>
            <li>
              <button type="button" aria-expanded="false" className="flex w-full items-center justify-between gap-6 py-5 text-left">
                <span className="text-base font-medium text-[#292928] sm:text-lg">团队或企业怎么使用？</span>
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" className="size-5 shrink-0 text-[#292928]">
                  <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"></path>
                </svg>
              </button>
              <div className="grid overflow-hidden transition-all duration-300 grid-rows-[0fr]">
                <p className="overflow-hidden text-sm leading-[1.6] text-[#616161] sm:text-base">可以先注册账号体验，再通过价格页或帮助入口联系支持，按实际额度和管理需求配置。</p>
              </div>
            </li>
          </ul>
        </div>
      </section>
      <section className="relative w-full overflow-hidden bg-[#2c0000] text-white">
        <img alt="" loading="lazy" decoding="async" data-nimg="fill" className="absolute inset-0 size-full object-cover object-center opacity-60" sizes="100vw" srcSet="/_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=750&q=75 750w, /_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=828&q=75 828w, /_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=1080&q=75 1080w, /_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=1200&q=75 1200w, /_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=1920&q=75 1920w, /_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=2048&q=75 2048w, /_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=3840&q=75 3840w" src="/_next/image?url=%2Fmedia%2Fcta%2Fstart-2x.webp&w=3840&q=75" style={{ position: "absolute", height: "100%", width: "100%", inset: "0px", color: "transparent" }} />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2c0000]/80 via-[#2c0000]/50 to-[#2c0000]/40"></div>
        <div className="relative mx-auto flex min-h-[460px] max-w-screen-xl flex-col items-center justify-center gap-7 px-5 py-20 text-center sm:px-10 sm:py-24 lg:px-8">
          <h2 className="text-5xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">开始创作你的下一段视频</h2>
          <a href="#start-creating" className="inline-flex min-h-12 w-full max-w-sm items-center justify-center rounded-lg bg-[#ff58ae] px-7 text-base font-semibold text-white transition-colors hover:bg-[#ff48a4] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:w-auto">带着提示词进入视频生成</a>
        </div>
      </section>
    </>
  );
}
