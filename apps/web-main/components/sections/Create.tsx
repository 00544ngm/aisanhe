'use client';

import * as React from 'react';
import Link from 'next/link';
import { useLang } from '@/lib/lang';
import { ArrowRight, BRAND_ICONS } from '../icons';

/**
 * "一个入口，完成完整创作" — `CreateAnythingTabs`.
 *
 * The shipped build exposes a single `video` tab (confirmed against the live
 * DOM and the dictionary's `create.tabs` array), so the tab list renders one
 * active pill plus its sub-pills and swaps the preview video per tab.
 */
export function CreateAnythingTabs() {
  const { d } = useLang();
  const tabs = d.create.tabs;
  const [active, setActive] = React.useState(0);
  const tab = tabs[active];

  return (
    <section className="mx-auto w-full max-w-screen-2xl px-5 py-16 sm:px-10 sm:py-20 lg:px-20 lg:py-[12vh]">
      <div className="mx-auto mb-12 max-w-3xl text-center">
        <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl lg:text-[36px] lg:leading-[43.2px]">
          {d.create.title}
        </h2>
        <p className="mt-4 text-base text-[#616161] sm:text-lg">{d.create.description}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:gap-10">
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl bg-[#1a1a1a]">
          <video
            key={tab.video}
            src={tab.video}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 size-full object-cover"
            style={{ animation: '0.45s ease-out 0s 1 normal both running fade-in' }}
          />
        </div>
        <div className="flex flex-col gap-3">
          {tabs.map((item, index) => {
            const isActive = index === active;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => setActive(index)}
                className={`shrink-0 rounded-2xl px-4 py-4 text-left transition-all xl:w-full ${
                  isActive ? 'bg-[#292928] text-white' : 'bg-white text-[#292928] hover:bg-[#ecebe6]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold">{item.label}</span>
                  <ArrowRight className="size-4" />
                </div>
                <p
                  className={`mt-1 overflow-hidden text-sm transition-all ${
                    isActive ? 'max-h-32 opacity-100 text-white/70' : 'max-h-0 opacity-0'
                  }`}
                >
                  {item.description}
                </p>
                <ul className={`mt-4 flex flex-wrap gap-2 ${isActive ? '' : 'hidden'}`}>
                  {item.subPills.map((pill) => (
                    <li
                      key={pill.label}
                      title={pill.description}
                      className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/90"
                    >
                      {pill.label}
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
          <Link
            href="/workspace"
            className="group mt-2 inline-flex items-center gap-2 self-start text-sm font-medium text-[#292928]"
          >
            {d.create.cta}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * "聚合主流 AI 生成模型" — `LatestModelsMarquee`.
 *
 * The original renders the model list three times inside one `marquee-track`
 * element and animates it with the site's own `marquee-slow` keyframes. Hover
 * starts the per-card preview clip and fades the label out
 * (`group-hover/card:opacity-0` / `group-hover/card:opacity-100`).
 */
export function LatestModelsMarquee() {
  const { d } = useLang();
  const repeated = [...d.models.cards, ...d.models.cards, ...d.models.cards];

  return (
    <section id="homepage-models" className="scroll-mt-8 overflow-hidden py-16 lg:py-24">
      <div className="mx-auto mb-12 max-w-3xl px-5 text-center sm:px-10">
        <h2 className="text-3xl font-bold tracking-tight text-[#3f0808] sm:text-4xl">{d.models.title}</h2>
        <p className="mt-4 text-base text-[#616161] sm:text-lg">{d.models.description}</p>
      </div>
      <div className="relative w-full overflow-hidden">
        <ul className="marquee-track marquee-slow flex w-max">
          {repeated.map((card, index) => (
            <ModelCard key={`${card.name}-${index}`} name={card.name} iconKey={card.iconKey} preview={card.preview} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function ModelCard({ name, iconKey, preview }: { name: string; iconKey: string; preview: string }) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const Icon = BRAND_ICONS[iconKey] ?? BRAND_ICONS.veo;

  return (
    <li className="border-r border-black/5">
      <div
        className="group/card relative flex h-[280px] w-[220px] shrink-0 items-center justify-center gap-2.5 overflow-hidden bg-white text-[#3f0808] no-underline"
        onMouseEnter={() => {
          videoRef.current?.play().catch(() => {});
        }}
        onMouseLeave={() => {
          videoRef.current?.pause();
        }}
      >
        <video
          ref={videoRef}
          loop
          muted
          playsInline
          preload="none"
          aria-hidden="true"
          src={preview}
          className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"
        />
        <div className="relative z-10 flex items-center gap-2.5 transition-opacity duration-500 group-hover/card:opacity-0">
          <Icon className="size-4 shrink-0" />
          <span className="text-sm font-medium">{name}</span>
        </div>
      </div>
    </li>
  );
}
