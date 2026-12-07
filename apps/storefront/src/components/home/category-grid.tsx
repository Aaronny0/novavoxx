'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { CategoryNode } from '@novavox/shared';
import { Link } from '@/i18n/navigation';

const VISIBLE_COLUMNS = 10;

/**
 * Grille de catégories de l'accueil : panneau blanc, deux rangées de cellules séparées par des filets,
 * vignette ronde + libellé. Au-delà de 10 colonnes, défilement horizontal avec flèches rondes au bord.
 */
export function CategoryGrid({ title, categories }: { title: string; categories: CategoryNode[] }) {
  const t = useTranslations('home');
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });
  // Catégories principales suivies de leurs sous-catégories directes.
  const items = categories.flatMap((c) => [c, ...c.children]);
  // Moins de 20 catégories : les colonnes s'élargissent pour remplir toute la largeur.
  const colWidth = `${100 / Math.min(VISIBLE_COLUMNS, Math.ceil(items.length / 2))}%`;

  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdges({ prev: el.scrollLeft > 4, next: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [update]);
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * track.current.clientWidth, behavior: 'smooth' });
  const arrow = 'absolute top-1/2 z-10 hidden size-[25px] pointer-coarse:size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-muted shadow-[0_1px_12px_rgba(0,0,0,0.12)] transition-transform hover:scale-110 md:flex';

  return (
    <section className="container-page py-8 sm:py-10" aria-labelledby="home-categories">
      <div className="bg-white">
        <h2 id="home-categories" className="flex min-h-[60px] items-center border-b border-black/[0.05] px-5 py-2 font-sans text-base font-normal uppercase tracking-normal text-black/55">
          {title}
        </h2>
        <div className="relative">
          <ul
            ref={track}
            onScroll={update}
            style={{ gridAutoColumns: `max(${colWidth}, 104px)` }}
            className="grid snap-x snap-mandatory grid-flow-col grid-rows-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {items.map((c) => (
              <li key={c.id} className="snap-start border-b border-r border-black/[0.05]">
                <Link
                  href={{ pathname: '/category/[slug]', params: { slug: c.slug } }}
                  className="relative flex h-[150px] flex-col items-center px-2 pt-[10%] text-center transition-shadow hover:z-10 hover:shadow-[0_0_8px_rgba(0,0,0,0.12)]"
                >
                  <span className="relative mb-2.5 flex aspect-square w-[70%] max-w-[88px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-black/[0.04]">
                    {c.imageUrl ? (
                      <Image src={c.imageUrl} alt="" fill sizes="88px" className="object-contain mix-blend-multiply" />
                    ) : (
                      <span aria-hidden className="font-display text-2xl font-semibold text-slate">{c.name.charAt(0)}</span>
                    )}
                  </span>
                  <span className="line-clamp-2 text-[14px] leading-[1.15] text-black/80">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          {edges.prev ? (
            <button type="button" onClick={() => scroll(-1)} aria-label={t('categoriesPrev')} className={`${arrow} -left-3`}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>
            </button>
          ) : null}
          {edges.next ? (
            <button type="button" onClick={() => scroll(1)} aria-label={t('categoriesNext')} className={`${arrow} -right-3`}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="m9 18 6-6-6-6" /></svg>
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
