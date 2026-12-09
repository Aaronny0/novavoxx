'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { cx } from '@/lib/format';
import { ChevronLeft, ChevronRight } from '@/components/ui/icons';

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
  /** Visuel complet (texte intégré à l'image) : ni dégradé ni texte par-dessus. */
  imageOnly?: boolean;
}

/**
 * Hero éditorial administrable, en carte arrondie : flèches précédent / suivant à gauche et à droite, défilement auto (suspendu au survol et au focus).
 * Les slides sont superposées dans la même cellule de grille : le hero prend la hauteur de la plus haute et ne bouge pas au changement.
 */
export function Hero({ campaigns }: { campaigns: HeroCampaign[] }) {
  const t = useTranslations('home');
  const [i, setI] = useState(0);
  const [hovered, setHovered] = useState(false);
  const touch = useRef<number | null>(null);
  const n = campaigns.length;

  useEffect(() => {
    if (n < 2 || hovered) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setI((x) => (x + 1) % n), 8000);
    return () => clearInterval(id);
  }, [n, hovered]);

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
        onFocus={() => setHovered(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovered(false); }}
        onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          if (touch.current == null || n < 2) return;
          const dx = (e.changedTouches[0]?.clientX ?? 0) - touch.current;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
      >
        {campaigns.map((c, idx) => (
          <div key={c.id} role="group" aria-roledescription="slide" aria-label={c.imageOnly ? `${c.imageAlt ?? c.title} (${idx + 1} / ${n})` : `${idx + 1} / ${n}`} aria-hidden={idx !== i}
            inert={idx !== i}
            className={cx('relative [grid-area:1/1] transition-opacity duration-500', idx === i ? 'opacity-100' : 'pointer-events-none opacity-0')}
          >
            {c.imageOnly && c.imageUrl ? (
              <div className="relative h-full min-h-[360px] sm:min-h-[400px] lg:min-h-[420px] min-[1920px]:min-h-[520px] short:min-h-[300px]">
                {/* Mobile : visuel entier sur un fond flouté du même visuel ; dès sm, il remplit le bandeau (recadrage vertical, texte du visuel conservé). */}
                <Image src={c.imageUrl} alt="" fill sizes="100vw" className="scale-110 object-cover opacity-70 blur-2xl sm:hidden" />
                <Image src={c.imageUrl} alt={c.imageAlt ?? c.title} fill priority={idx === 0} sizes="(min-width: 1440px) 92vw, 100vw" className="object-contain sm:object-cover sm:object-left" />
              </div>
            ) : (
            <>
            <div className="absolute inset-0">
              {c.imageUrl ? <Image src={c.imageUrl} alt={c.imageAlt ?? ''} fill priority={idx === 0} sizes="(min-width: 1440px) 92vw, 100vw" className="object-cover" /> : null}
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(18_18_18/0.82)_0%,rgb(18_18_18/0.55)_42%,rgb(18_18_18/0)_75%)]" />
            </div>
            <div className="relative flex h-full min-h-[360px] sm:min-h-[400px] lg:min-h-[420px] min-[1920px]:min-h-[520px] short:min-h-[300px] items-center px-16 py-10 sm:px-20 sm:py-12 lg:px-24">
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
            </>
            )}
          </div>
        ))}
        {n > 1 ? (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t('heroPrev')} className={cx(control, 'absolute left-3 top-1/2 -translate-y-1/2 sm:left-5')}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t('heroNext')} className={cx(control, 'absolute right-3 top-1/2 -translate-y-1/2 sm:right-5')}>
              <ChevronRight size={20} />
            </button>
          </>
        ) : null}
      </section>
    </div>
  );
}
