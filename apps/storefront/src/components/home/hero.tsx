'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { cx } from '@/lib/format';
import { ChevronLeft, ChevronRight, PauseIcon, PlayIcon } from '@/components/ui/icons';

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

/**
 * Hero éditorial administrable, en carte arrondie : précédent / suivant / pause, points de navigation, défilement auto.
 * Les slides sont superposées dans la même cellule de grille : le hero prend la hauteur de la plus haute et ne bouge pas au changement.
 */
export function Hero({ campaigns }: { campaigns: HeroCampaign[] }) {
  const t = useTranslations('home');
  const [i, setI] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [stopped, setStopped] = useState(false);
  const touch = useRef<number | null>(null);
  const n = campaigns.length;

  useEffect(() => {
    if (n < 2 || hovered || stopped) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setI((x) => (x + 1) % n), 8000);
    return () => clearInterval(id);
  }, [n, hovered, stopped]);

  if (!n) return null;
  const go = (d: number) => setI((x) => (x + d + n) % n);
  const control = 'flex size-10 items-center justify-center rounded-full bg-white text-black shadow-md transition-colors hover:bg-snow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black/40';

  return (
    <div className="container-page pt-5 lg:pt-6">
      <section
        aria-roledescription="carousel"
        aria-label={t('heroNav')}
        className="relative grid overflow-hidden rounded-3xl bg-carbon text-white sm:rounded-panel"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          if (touch.current == null || n < 2) return;
          const dx = (e.changedTouches[0]?.clientX ?? 0) - touch.current;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
      >
        {campaigns.map((c, idx) => (
          <div key={c.id} role="group" aria-roledescription="slide" aria-label={`${idx + 1} / ${n}`} aria-hidden={idx !== i}
            inert={idx !== i}
            className={cx('relative [grid-area:1/1] transition-opacity duration-500', idx === i ? 'opacity-100' : 'pointer-events-none opacity-0')}
          >
            <div className="absolute inset-0">
              {c.imageUrl ? <Image src={c.imageUrl} alt={c.imageAlt ?? ''} fill priority={idx === 0} sizes="(min-width: 1440px) 92vw, 100vw" className="object-cover" /> : null}
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(18_18_18/0.82)_0%,rgb(18_18_18/0.55)_42%,rgb(18_18_18/0)_75%)]" />
            </div>
            <div className="relative flex min-h-[360px] items-center px-6 pb-20 pt-10 sm:min-h-[400px] sm:px-12 sm:pt-12 lg:min-h-[420px] lg:px-16 min-[1920px]:min-h-[520px] short:min-h-[300px]">
              <div key={idx === i ? 'on' : 'off'} className={cx('max-w-lg', idx === i && 'animate-fade-up')}>
                {c.eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/75">{c.eyebrow}</p> : null}
                <h1 className="mt-3 text-balance font-display text-[clamp(1.625rem,1.1rem+2.4vw,2.75rem)] font-bold leading-[1.1] text-white min-[1920px]:text-[3.25rem]">{c.title}</h1>
                {c.description ? <p className="mt-4 max-w-md text-[15px] leading-7 text-white/85">{c.description}</p> : null}
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  {c.primaryHref && c.primaryLabel ? (
                    <a href={c.primaryHref} className="inline-flex h-11 items-center rounded-full bg-white px-6 text-[15px] font-semibold text-black transition-colors hover:bg-snow">
                      {c.primaryLabel}
                    </a>
                  ) : null}
                  {c.secondaryHref && c.secondaryLabel ? (
                    <a href={c.secondaryHref} className="inline-flex h-11 items-center rounded-full px-6 text-[15px] font-semibold text-white ring-1 ring-white/50 transition-colors hover:bg-white/10">
                      {c.secondaryLabel}
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ))}
        {n > 1 ? (
          <>
            <div className="absolute inset-x-0 bottom-5 flex justify-start gap-0.5 pl-4 sm:justify-center sm:pl-0 pointer-coarse:bottom-3">
              {campaigns.map((c, idx) => (
                <button key={c.id} type="button" onClick={() => setI(idx)} aria-label={t('goToCampaign', { index: idx + 1 })} aria-current={idx === i} className="flex size-7 items-center justify-center pointer-coarse:h-11 pointer-coarse:w-8">
                  <span className={cx('rounded-full transition-all duration-300', idx === i ? 'size-2.5 bg-white' : 'size-2 bg-white/45 hover:bg-white/75')} />
                </button>
              ))}
            </div>
            <div className="absolute bottom-4 right-4 flex gap-2 sm:bottom-5 sm:right-6">
              <button type="button" onClick={() => go(-1)} aria-label={t('heroPrev')} className={control}>
                <ChevronLeft size={18} />
              </button>
              <button type="button" onClick={() => go(1)} aria-label={t('heroNext')} className={control}>
                <ChevronRight size={18} />
              </button>
              <button type="button" onClick={() => setStopped((s) => !s)} aria-label={stopped ? t('heroPlay') : t('heroPause')} aria-pressed={stopped} className={control}>
                {stopped ? <PlayIcon size={16} /> : <PauseIcon size={16} />}
              </button>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}
