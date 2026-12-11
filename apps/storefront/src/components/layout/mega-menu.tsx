'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { CategoryNode } from '@novavox/shared';
import { Link, usePathname } from '@/i18n/navigation';
import { ChevronDown, ChevronRight } from '@/components/ui/icons';

/** Mega-menu (desktop) alimenté par l'arborescence du backend : ouverture au survol ou au clic, Échap pour fermer. */
export function MegaMenu({ categories, label }: { categories: CategoryNode[]; label: string }) {
  const t = useTranslations('nav');
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const [currentSub, setCurrentSub] = useState<string | null>(null);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDoc);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDoc);
    };
  }, [open]);

  const enter = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), 120);
  };
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 180);
  };
  const cat = categories[current];
  if (!categories.length) return null;
  // Sans choix explicite, on ouvre le premier rayon qui a des sous-rayons.
  const sub = cat?.children.find((s) => s.id === currentSub) ?? cat?.children.find((s) => s.children.length) ?? cat?.children[0];
  const href = (slug: string) => ({ pathname: '/category/[slug]' as const, params: { slug } });
  const item = (active: boolean) => `flex items-center justify-between gap-2 px-5 py-2.5 text-sm font-medium ${active ? 'bg-white text-navy' : 'text-ink hover:text-navy'}`;

  return (
    <div ref={ref} className="flex h-full items-center" onMouseEnter={enter} onMouseLeave={leave}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="flex max-w-[118px] items-center gap-1 rounded-md py-1 text-left text-[13px] leading-[1.15] text-stone transition-colors hover:text-black">
        <span>{label}</span> <ChevronDown size={16} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} hidden={!open} className="container-page absolute inset-x-0 top-[84px] z-50 animate-fade-up">
        {/* Trois colonnes : rayon, sous-rayon, puis le détail (et ses propres sous-rayons). */}
        <div className="grid h-[min(560px,calc(100dvh-11rem))] max-w-[1160px] grid-cols-[210px_230px_minmax(0,1fr)] overflow-hidden rounded-lg bg-white shadow-pop ring-1 ring-line">
          <ul className="overflow-y-auto overscroll-contain border-r border-line bg-frost py-3">
            {categories.map((c, i) => (
              <li key={c.id}>
                <Link href={href(c.slug)} onMouseEnter={() => { setCurrent(i); setCurrentSub(null); }} onFocus={() => { setCurrent(i); setCurrentSub(null); }} className={item(i === current)}>
                  {c.name}
                  <ChevronRight size={16} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          <ul className="overflow-y-auto overscroll-contain border-r border-line bg-snow py-3">
            {cat?.children.map((s) => (
              <li key={s.id}>
                <Link href={href(s.slug)} onMouseEnter={() => setCurrentSub(s.id)} onFocus={() => setCurrentSub(s.id)} className={item(s.id === sub?.id)}>
                  {s.name}
                  {s.children.length ? <ChevronRight size={16} className="shrink-0 text-muted" /> : null}
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-col overflow-y-auto overscroll-contain p-7">
            {sub ? (
              <>
                <Link href={href(sub.slug)} className="mb-5 font-display text-base font-semibold text-navy hover:underline">
                  {t('seeCategory', { name: sub.name })} →
                </Link>
                {sub.children.some((c) => c.children.length) ? (
                  <div className="columns-2 gap-8 xl:columns-3">
                    {sub.children.map((group) => (
                      <div key={group.id} className="mb-6 break-inside-avoid">
                        <Link href={href(group.slug)} className="font-display text-sm font-semibold text-navy hover:underline">
                          {group.name}
                        </Link>
                        {group.children.length ? (
                          <ul className="mt-2 space-y-1.5">
                            {group.children.map((leaf) => (
                              <li key={leaf.id}>
                                <Link href={href(leaf.slug)} className="text-sm text-muted hover:text-navy">{leaf.name}</Link>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <ul className="grid grid-cols-2 content-start gap-x-8 gap-y-3 xl:grid-cols-3">
                    {sub.children.map((leaf) => (
                      <li key={leaf.id}>
                        <Link href={href(leaf.slug)} className="text-sm text-ink hover:text-navy hover:underline">{leaf.name}</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : cat ? (
              <Link href={href(cat.slug)} className="font-display text-base font-semibold text-navy hover:underline">
                {t('seeCategory', { name: cat.name })} →
              </Link>
            ) : null}
            <ul className="mt-auto flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-sm">
              <li><Link href="/new" className="hover:text-navy">{t('new')}</Link></li>
              <li><Link href="/best-sellers" className="hover:text-navy">{t('bestSellers')}</Link></li>
              <li><Link href="/promotions" className="text-danger hover:underline">{t('promotions')}</Link></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
