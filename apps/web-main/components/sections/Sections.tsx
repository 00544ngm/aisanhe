'use client';

import * as React from 'react';
import Link from 'next/link';
import { useLang } from '@/lib/lang';
import { ArrowRight } from '../icons';

/** "从第一段视频，到完整工作流" — `HeroCreatorProof` (links to /canvas). */
export function HeroCreatorProof() {
  const { d, lang } = useLang();
  const proof = d.hero.proof;
  return (
    <section className="HeroProof_workflowSection__JNnl8" aria-label={proof.workflowLabel}>
      <Link className="HeroProof_creatorProof__pRAgl" href="/canvas">
        <div className="HeroProof_workspaceImage__XeDiK">
          {}
          <img
            alt={proof.workflowImage}
            loading="lazy"
            width={782}
            height={378}
            sizes="(max-width: 767px) calc(100vw - 40px), 620px"
            src="/spaces-showcase/workflow-light.webp"
            style={{ color: 'transparent' }}
          />
        </div>
        <div className="HeroProof_creatorCopy__lx3au">
          <h2 className="HeroProof_creatorLabel__3kTk8">{proof.workflowLabel}</h2>
          <p>
            {lang === '中文'
              ? '在SanHe AI工作台里组合模型、素材和提示词，把复杂流程变成可复用链路。'
              : 'Combine models, assets, and prompts in the Sanhe AI workspace to make complex flows reusable.'}
          </p>
          <span className="HeroProof_workspaceLink__ixMib">
            {proof.workflowCta}
            <ArrowRight className="size-4" />
          </span>
        </div>
      </Link>
    </section>
  );
}

/** "先快速出片， 再沉淀工作流" — `ScaleWhenReady`. */
export function ScaleSection() {
  const { d } = useLang();
  const s = d.scale;
  return (
    <section className="w-full py-16 sm:py-20 lg:py-[12vh]">
      <div className="mx-auto max-w-screen-xl px-5 sm:px-10 lg:px-8">
        <div className="mx-auto mb-12 max-w-3xl text-center">
          <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl">{s.title}</h2>
          <p className="mt-4 text-base text-[#616161] sm:text-lg">{s.description}</p>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:grid-rows-2">
          <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-[#292928] text-white transition-transform duration-300 hover:-translate-y-1 lg:col-span-5 lg:row-span-2">
            <header className="flex flex-col gap-4 p-8 md:p-10">
              <h3 className="text-2xl font-bold tracking-tight">{s.toolTitle}</h3>
              <p className="text-sm leading-[1.55] text-white/70">{s.toolDescription}</p>
            </header>
            <div className="relative mt-auto h-[320px] w-full lg:h-[420px]">
              {}
              <img
                alt=""
                loading="lazy"
                className="object-cover object-center"
                style={{ position: 'absolute', height: '100%', width: '100%', inset: 0 }}
                src="/media/usecases/card-alltools.webp"
              />
            </div>
          </article>

          <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-[#2c0000] text-white transition-transform duration-300 hover:-translate-y-1 lg:col-span-7">
            <header className="flex flex-col gap-4 p-8 md:p-10">
              <h3 className="text-2xl font-bold tracking-tight">{s.workflowTitle}</h3>
              <p className="text-sm leading-[1.55] text-white/70">{s.workflowDescription}</p>
              <Link
                href="/workspace"
                className="group inline-flex w-fit items-center gap-2 self-start text-sm font-medium text-white"
              >
                {s.workflowCta}
                <ArrowRight className="size-4" />
              </Link>
            </header>
            <div className="relative mt-auto h-[260px] w-full overflow-hidden">
              {}
              <img
                alt=""
                loading="lazy"
                className="object-cover object-center"
                style={{ position: 'absolute', height: '100%', width: '100%', inset: 0 }}
                src="/media/usecases/card-yourentire.webp"
              />
            </div>
          </article>

          <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-white text-[#292928] transition-transform duration-300 hover:-translate-y-1 lg:col-span-4">
            <header className="flex flex-col gap-4 p-8 md:p-10">
              <h3 className="text-2xl font-bold tracking-tight">{s.managementTitle}</h3>
              <p className="text-sm leading-[1.55] text-[#616161]">{s.managementDescription}</p>
            </header>
            <div className="relative mt-auto h-[200px] w-full">
              {}
              <img
                alt=""
                loading="lazy"
                className="object-cover object-center"
                style={{ position: 'absolute', height: '100%', width: '100%', inset: 0 }}
                src="/media/usecases/card-oneplace.webp"
              />
            </div>
          </article>

          <article className="group relative flex flex-col overflow-hidden rounded-3xl bg-[#1a1a1a] text-white transition-transform duration-300 hover:-translate-y-1 lg:col-span-3">
            <header className="relative z-10 flex flex-col gap-4 p-8 md:p-10">
              <h3 className="text-xl font-bold tracking-tight">{s.reuseTitle}</h3>
              <p className="text-sm leading-[1.55] text-white/70">{s.reuseDescription}</p>
            </header>
            <div className="relative mt-auto h-[200px] w-full overflow-hidden">
              {}
              <img
                alt=""
                loading="lazy"
                className="object-cover object-bottom"
                style={{ position: 'absolute', height: '100%', width: '100%', inset: 0 }}
                src="/media/usecases/card-workflow.webp"
              />
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

/** "选择工具，开始创作" — `PickAToolRail`. */
export function PickAToolRail() {
  const { d } = useLang();
  return (
    <section className="overflow-hidden py-16 lg:py-24">
      <div className="mx-auto mb-10 max-w-screen-xl px-5 sm:px-10">
        <div className="max-w-3xl">
          <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl">{d.tools.title}</h2>
          <p className="mt-4 text-base text-[#616161] sm:text-lg">{d.tools.description}</p>
        </div>
      </div>
      <div className="mx-auto max-w-screen-xl px-5 sm:px-10">
        <div className="no-scrollbar flex gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-8 lg:gap-4 lg:overflow-visible">
          {d.tools.cards.map((card) => (
            <Link
              key={card.label}
              href={card.href}
              className="group relative flex h-56 w-[180px] shrink-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#1a1a1a] p-4 text-white transition-transform hover:-translate-y-0.5 lg:w-auto"
            >
              {}
              <img
                alt=""
                loading="lazy"
                sizes="(min-width: 1024px) 12vw, 180px"
                className="absolute inset-0 size-full object-cover opacity-60 transition-opacity group-hover:opacity-80"
                src={card.image}
              />
              <span className="relative z-10 text-sm font-semibold text-white drop-shadow">{card.label}</span>
            </Link>
          ))}
          <Link
            href="/tools"
            className="group flex h-56 w-[180px] shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border border-[#292928] bg-transparent p-4 text-center text-[#292928] transition-colors hover:bg-[#292928] hover:text-white lg:w-auto"
          >
            <span className="text-sm font-semibold">{d.tools.allTools}</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/** "从产品镜头到传播短片" — `UseCasesGrid`. */
export function UseCasesGrid() {
  const { d } = useLang();
  return (
    <section className="mx-auto w-full max-w-screen-xl px-5 py-16 sm:px-10 sm:py-20 lg:px-8 lg:py-[12vh]">
      <div className="mb-12 max-w-3xl">
        <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl">{d.useCases.title}</h2>
        <p className="mt-4 text-base text-[#616161] sm:text-lg">{d.useCases.description}</p>
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {d.useCases.cards.map((card) => (
          <UseCaseCard key={card.title} card={card} />
        ))}
      </div>
    </section>
  );
}

function UseCaseCard({
  card,
}: {
  card: { title: string; description: string; media: { type: string; src: string; poster?: string } };
}) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const hoverable = card.media.type === 'video';
  return (
    <article
      className="group relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-[#1a1a1a] transition-transform duration-300 hover:-translate-y-1"
      onMouseEnter={() => hoverable && videoRef.current?.play().catch(() => {})}
      onMouseLeave={() => hoverable && videoRef.current?.pause()}
    >
      {hoverable ? (
        <video
          ref={videoRef}
          src={card.media.src}
          poster={card.media.poster}
          loop
          muted
          playsInline
          preload="none"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <img
          alt={card.title}
          loading="lazy"
          sizes="(min-width: 768px) 50vw, 100vw"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          src={card.media.src}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
        <h3 className="text-xl font-bold text-white sm:text-2xl">{card.title}</h3>
        <p className="mt-2 max-w-md text-sm text-white/80">{card.description}</p>
      </div>
    </article>
  );
}
