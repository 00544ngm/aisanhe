'use client';

import * as React from 'react';
import Link from 'next/link';
import { useLang } from '@/lib/lang';
import { useAuth } from '@/lib/auth';
import { ArrowRight, PlayIcon } from '../icons';

/**
 * "用SanHe AI创作" — `MadeWithWangpai`.
 *
 * The original mounts a keen-slider with three video cards, an active slide at
 * `scale-100` and the others at `scale-[0.85]`, plus one dot per slide. The
 * replica keeps the same class names and slide markup and drives the transform
 * from React state instead of the keen-slider runtime. Drag gestures are not
 * reproduced; the dots, arrows and clicking a side slide switch the active
 * case.
 */
export function MadeWithWangpai() {
  const { d } = useLang();
  const [active, setActive] = React.useState(0);
  const cards = d.originals.cards;

  return (
    <section className="overflow-hidden py-16 lg:py-24">
      <div className="mx-auto mb-12 max-w-screen-xl px-5 sm:px-10">
        <h2 className="text-3xl font-bold tracking-tight text-[#3f0808] sm:text-4xl">{d.originals.title}</h2>
        <p className="mt-4 max-w-xl text-base text-[#616161] sm:text-lg">{d.originals.description}</p>
      </div>
      <div className="keen-slider items-center !overflow-visible">
        {cards.map((card, index) => {
          const isActive = index === active;
          return (
            <div
              key={card.title}
              className="keen-slider__slide cursor-grab !overflow-visible active:cursor-grabbing"
              style={{
                minWidth: '70%',
                maxWidth: '70%',
                transform: `translate3d(${(index - active) * 3}%, 0px, 0px)`,
              }}
              onClick={() => setActive(index)}
            >
              <div className={`aspect-video transition-all duration-300 ease-out ${isActive ? 'scale-100' : 'scale-[0.85]'}`}>
                <article className="relative size-full overflow-hidden rounded-2xl bg-[#1a1a1a]">
                  <video
                    src={card.video}
                    poster={card.poster}
                    loop
                    muted
                    playsInline
                    autoPlay={isActive}
                    preload={isActive ? 'metadata' : 'none'}
                    className="absolute inset-0 size-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 rounded-2xl bg-black/30" />
                  <div className="pointer-events-none absolute inset-0 flex flex-col justify-end gap-2 p-6 md:gap-5 md:p-12">
                    <span className="text-xs font-medium uppercase tracking-wide text-white/70">{card.subtitle}</span>
                    <h3 className="text-2xl font-bold text-white md:text-3xl">{card.title}</h3>
                    <p className="max-w-xl text-sm text-white/85 md:text-base">{card.description}</p>
                    <Link
                      href="/explore"
                      className="pointer-events-auto mt-2 inline-flex w-fit items-center justify-center gap-2 self-start rounded-lg bg-white/25 px-5 py-3 text-base font-medium text-white backdrop-blur-lg transition-colors hover:bg-white/35"
                    >
                      <PlayIcon className="size-4" />
                      {d.originals.more}
                    </Link>
                  </div>
                </article>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex items-center justify-center gap-3">
        {cards.map((card, index) => (
          <button
            type="button"
            key={card.title}
            aria-label={`${d.originals.slideLabel} ${index + 1}`}
            aria-current={index === active}
            onClick={() => setActive(index)}
            className={`h-2.5 rounded-full transition-all duration-300 ease-in-out ${
              index === active ? 'w-8 bg-neutral-700' : 'w-2.5 bg-neutral-500 hover:bg-neutral-600'
            }`}
          />
        ))}
      </div>
    </section>
  );
}

const TEAM_USAGE = [
  { initials: 'MC', name: 'Mia Carter', email: 'mia.carter@sanhe.example', used: '1.2M', available: '1.7M', width: '42%', avatar: 'linear-gradient(135deg, rgb(79, 93, 224), rgb(123, 138, 255))', bar: 'rgb(91, 108, 255)' },
  { initials: 'LT', name: 'Leo Tanaka', email: 'leo.tanaka@sanhe.example', used: '310.6K', available: '877.1K', width: '26%', avatar: 'linear-gradient(135deg, rgb(59, 79, 212), rgb(106, 120, 255))', bar: 'rgb(91, 108, 255)' },
  { initials: 'SN', name: 'Sara Novak', email: 'sara.novak@sanhe.example', used: '10.7M', available: '19.2M', width: '36%', avatar: 'linear-gradient(135deg, rgb(80, 96, 232), rgb(128, 144, 255))', bar: 'rgb(91, 108, 255)' },
  { initials: 'DR', name: 'Diego Ruiz', email: 'diego.ruiz@sanhe.example', used: '69.9K', available: '30K', width: '70%', avatar: 'linear-gradient(135deg, rgb(200, 121, 65), rgb(232, 176, 75))', bar: 'rgb(232, 176, 75)' },
];

/** "SanHe AI支持个人创作，也支持团队规模化生产" — `TeamPlansSection`. */
export function TeamPlansSection() {
  const { d } = useLang();
  const t = d.team;
  return (
    <section className="w-full bg-[#1a1a1a] text-white">
      <div className="mx-auto max-w-screen-xl px-5 py-16 sm:px-10 sm:py-20 lg:px-8 lg:py-[12vh]">
        <h2 className="max-w-xl text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[40px] lg:leading-[1.15]">
          {t.title}
        </h2>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
          {t.plans.map((plan) => (
            <article key={plan.name} className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-[#242323] p-8 md:p-10">
              <h3 className="text-xl font-bold text-white">{plan.name}</h3>
              <p className="text-sm leading-[1.55] text-white/70">{plan.description}</p>
              <Link
                href={plan.cta.href}
                className="group mt-auto inline-flex w-fit items-center gap-2 self-start rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
              >
                {plan.cta.label}
                <ArrowRight className="size-4" />
              </Link>
            </article>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          <article className="flex flex-col gap-5 overflow-hidden rounded-3xl border border-white/10 bg-[#242323]">
            <header className="flex flex-col gap-3 p-8 pb-0 md:p-10 md:pb-0">
              <h3 className="text-lg font-bold text-white">{t.bigFeatures[0].title}</h3>
              <p className="text-sm leading-[1.55] text-white/70">{t.bigFeatures[0].description}</p>
            </header>
            <figure>
              <div className="relative aspect-[16/9] w-full">
                {}
                <img
                  alt={t.bigFeatures[0].title}
                  loading="lazy"
                  className="object-cover object-center"
                  style={{ position: 'absolute', height: '100%', width: '100%', inset: 0 }}
                  src={t.bigFeatures[0].image}
                />
              </div>
            </figure>
          </article>

          <article className="flex flex-col gap-5 overflow-hidden rounded-3xl border border-white/10 bg-[#242323]">
            <header className="flex flex-col gap-3 p-8 pb-0 md:p-10 md:pb-0">
              <h3 className="text-lg font-bold text-white">{t.bigFeatures[1].title}</h3>
              <p className="text-sm leading-[1.55] text-white/70">{t.bigFeatures[1].description}</p>
            </header>
            <figure>
              <div className="relative aspect-[16/9] w-full">
                <div className="h-full w-full flex flex-col justify-center px-6 py-5 gap-0">
                  {TEAM_USAGE.map((member, index) => (
                    <div key={member.email}>
                      {index > 0 ? <div className="w-full border-t border-white/10" /> : null}
                      <div className="flex items-center gap-3 py-3.5">
                        <div
                          className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold select-none"
                          style={{ background: member.avatar }}
                        >
                          {member.initials}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-white text-sm font-semibold leading-tight truncate">{member.name}</div>
                          <div className="text-white/50 text-xs leading-tight truncate mt-0.5">{member.email}</div>
                          <div className="mt-2">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">已用 </span>
                                <span className="text-white text-[10px] font-medium">{member.used}</span>
                              </span>
                              <span className="text-white/60 text-[10px]">
                                <span className="text-white/40">可用 </span>
                                <span className="text-white text-[10px] font-medium">{member.available}</span>
                              </span>
                            </div>
                            <div className="w-full h-1 rounded-full" style={{ background: 'rgba(255, 255, 255, 0.1)' }}>
                              <div className="h-1 rounded-full" style={{ width: member.width, background: member.bar }} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <figcaption className="px-8 pb-5 text-xs leading-5 text-white/60 md:px-10">{t.usageDemoNotice}</figcaption>
            </figure>
          </article>
        </div>

        <div className="mt-14">
          <h3 className="max-w-xl text-2xl font-bold tracking-tight text-white sm:text-3xl">{t.featureTitle}</h3>
          <p className="mt-3 max-w-xl text-sm text-white/70">{t.featureDescription}</p>
          <ul className="mt-8 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {t.features.map((feature) => (
              <li key={feature.title} className="flex flex-col gap-2 border-t border-white/10 pt-5">
                <h4 className="text-base font-bold text-white">{feature.title}</h4>
                <p className="text-sm leading-[1.55] text-white/65">{feature.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/**
 * FAQ accordion (`FaqSection`).
 *
 * The original animates rows with a `grid-rows-[1fr]` / `grid-rows-[0fr]`
 * transition and keeps the first item open on first paint, which is what the
 * captured markup shows.
 */
export function FaqSection({ content }: { content?: { title?: string; support?: string; items?: Array<{ question?: string; answer?: string }> } }) {
  const { d } = useLang();
  const [open, setOpen] = React.useState<number | null>(0);
  const title = typeof content?.title === 'string' ? content.title : d.faq.title;
  const support = typeof content?.support === 'string' ? content.support : d.faq.support;
  const overrides = Array.isArray(content?.items)
    ? content.items.filter((item) => typeof item?.question === 'string' && typeof item?.answer === 'string')
    : [];
  const items = overrides.length ? overrides : d.faq.items;
  return (
    <section className="bg-[#f4f3ef] py-16 lg:py-24">
      <div className="mx-auto grid max-w-screen-xl grid-cols-1 gap-10 px-5 sm:px-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:px-8">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-[#292928] sm:text-4xl">{title}</h2>
          <Link href="/help" className="group mt-6 inline-flex w-fit items-center gap-2 text-sm font-medium text-[#292928]">
            {support}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <ul className="divide-y divide-black/10 border-y border-black/10">
          {items.map((item, index) => {
            const isOpen = open === index;
            return (
              <li key={item.question}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : index)}
                  className="flex w-full items-center justify-between gap-6 py-5 text-left"
                >
                  <span className="text-base font-medium text-[#292928] sm:text-lg">{item.question}</span>
                  <svg
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="currentColor"
                    className="size-5 shrink-0 transition-transform"
                    style={{ transform: isOpen ? 'rotate(180deg)' : undefined }}
                    aria-hidden="true"
                  >
                    <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z" />
                  </svg>
                </button>
                <div
                  className={`grid overflow-hidden transition-all duration-300 ${
                    isOpen ? 'grid-rows-[1fr] pb-5' : 'grid-rows-[0fr]'
                  }`}
                >
                  <p className="overflow-hidden text-sm leading-[1.6] text-[#616161] sm:text-base">{item.answer}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** Final CTA banner (`CtaBanner`). */
export function CtaBanner() {
  const { d } = useLang();
  const { authed } = useAuth();
  const label = authed ? d.hero.proof.createAuthed : d.cta.signup;
  return (
    <section className="relative w-full overflow-hidden bg-[#2c0000] text-white">
      {}
      <img
        alt=""
        loading="lazy"
        className="absolute inset-0 size-full object-cover object-center opacity-60"
        style={{ position: 'absolute', height: '100%', width: '100%', inset: 0 }}
        src="/media/cta/start-2x.webp"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#2c0000]/80 via-[#2c0000]/50 to-[#2c0000]/40" />
      <div className="relative mx-auto flex min-h-[460px] max-w-screen-xl flex-col items-center justify-center gap-7 px-5 py-20 text-center sm:px-10 sm:py-24 lg:px-8">
        <h2 className="text-5xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">{d.cta.title}</h2>
        <a
          href="#start-creating"
          className="inline-flex min-h-12 w-full max-w-sm items-center justify-center rounded-lg bg-[#ff58ae] px-7 text-base font-semibold text-white transition-colors hover:bg-[#ff48a4] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:w-auto"
        >
          {label}
        </a>
      </div>
    </section>
  );
}
