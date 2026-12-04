'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { cx } from '@/lib/format';

export interface HeroCampaign {
  id: string;
  title: string;
  eyebrow?: string;
  description?: string;
  imageUrl: string | null;
  imageAlt?: string;
  primaryLabel?: string;
  primaryHref: string | null;
  secondaryLabel?: string;
  secondaryHref: string | null;
}

/** Hero éditorial administrable : navigation entre campagnes (boutons + clavier), défilement auto stoppable. */
export function Hero({ campaigns }: { campaigns: HeroCampaign[] }) {
  const t = useTranslations('home');
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (campaigns.length < 2 || paused) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const id = setInterval(() => setI((x) => (x + 1) % campaigns.length), 8000);
    return () => clearInterval(id);
  }, [campaigns.length, paused]);
  if (!campaigns.length) return null;
  return (
    <section aria-roledescription="carousel" aria-label={t('heroNav')} className="relative overflow-hidden bg-navy text-white" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)}>
      {campaigns.map((c, idx) => (
        <div key={c.id} role="group" aria-roledescription="slide" aria-label={`${idx + 1} / ${campaigns.length}`} hidden={idx !== i} className="relative">
          <div className="absolute inset-0">
            {c.imageUrl ? <Image src={c.imageUrl} alt={c.imageAlt ?? ''} fill priority={idx === 0} sizes="100vw" className="object-cover opacity-90" /> : null}
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(16_27_45/0.92)_0%,rgb(16_27_45/0.7)_45%,rgb(16_27_45/0.05)_100%)]" />
          </div>
          <div className="container-page relative flex min-h-[460px] items-center py-16 sm:min-h-[520px] lg:min-h-[560px]">
            <div className="max-w-xl animate-fade-up">
              {c.eyebrow ? <p className="font-display text-xs font-semibold uppercase tracking-[0.24em] text-gold">{c.eyebrow}</p> : null}
              <h1 className="mt-4 font-display text-4xl font-bold leading-[1.08] text-white sm:text-5xl lg:text-[56px]">{c.title}</h1>
              {c.description ? <p className="mt-5 max-w-md text-base leading-7 text-white/80">{c.description}</p> : null}
              <div className="mt-8 flex flex-wrap gap-3">
                {c.primaryHref && c.primaryLabel ? <a href={c.primaryHref} className="btn bg-white text-navy hover:bg-glacier">{c.primaryLabel}</a> : null}
                {c.secondaryHref && c.secondaryLabel ? <a href={c.secondaryHref} className="btn text-white ring-1 ring-white/40 hover:bg-white/10">{c.secondaryLabel}</a> : null}
              </div>
            </div>
          </div>
        </div>
      ))}
      {campaigns.length > 1 ? (
        <div className="container-page absolute inset-x-0 bottom-6 flex gap-2">
          {campaigns.map((c, idx) => (
            <button key={c.id} type="button" onClick={() => setI(idx)} aria-label={t('goToCampaign', { index: idx + 1 })} aria-current={idx === i} className="group flex h-6 items-center">
              <span className={cx('h-[3px] rounded-full transition-all duration-300', idx === i ? 'w-10 bg-gold' : 'w-6 bg-white/40 group-hover:bg-white/70')} />
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
