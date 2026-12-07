'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { CategoryNode } from '@novavox/shared';
import { Link, usePathname } from '@/i18n/navigation';
import { ChevronDown, ChevronRight } from '@/components/ui/icons';

/** Mega-menu (desktop) alimenté par l'arborescence du backend : ouverture au survol ou au clic, Échap pour fermer. */
export function MegaMenu({ categories, label }: { categories: CategoryNode[]; label: string }) {
  const t = useTranslations('nav');
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(0);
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

  return (
    <div ref={ref} className="flex h-full items-center" onMouseEnter={enter} onMouseLeave={leave}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="flex max-w-[118px] items-center gap-1 rounded-md py-1 text-left text-[13px] leading-[1.15] text-stone transition-colors hover:text-black">
        <span>{label}</span> <ChevronDown size={16} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id} hidden={!open} className="container-page absolute inset-x-0 top-[84px] z-50 animate-fade-up">
        <div className="grid max-h-[calc(100dvh-11rem)] max-w-[1080px] grid-cols-[220px_minmax(0,1fr)] overflow-y-auto overscroll-contain rounded-lg bg-white shadow-pop ring-1 ring-line xl:grid-cols-[260px_minmax(0,1fr)_240px]">
          <ul className="border-r border-line bg-snow py-3">
            {categories.map((c, i) => (
              <li key={c.id}>
                <Link
                  href={{ pathname: '/category/[slug]', params: { slug: c.slug } }}
                  onMouseEnter={() => setCurrent(i)}
                  onFocus={() => setCurrent(i)}
                  className={`flex items-center justify-between px-5 py-2.5 text-sm font-medium ${i === current ? 'bg-white text-navy' : 'text-ink hover:text-navy'}`}
                >
                  {c.name}
                  <ChevronRight size={16} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          {cat ? (
            <div className="grid grid-cols-2 content-start gap-x-8 gap-y-6 p-7 xl:grid-cols-3">
              {cat.children.map((sub) => (
                <div key={sub.id}>
                  <Link href={{ pathname: '/category/[slug]', params: { slug: sub.slug } }} className="font-display text-sm font-semibold text-navy hover:underline">
                    {sub.name}
                  </Link>
                  {sub.children.length ? (
                    <ul className="mt-2 space-y-1.5">
                      {sub.children.map((leaf) => (
                        <li key={leaf.id}>
                          <Link href={{ pathname: '/category/[slug]', params: { slug: leaf.slug } }} className="text-sm text-muted hover:text-navy">
                            {leaf.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
              <Link href={{ pathname: '/category/[slug]', params: { slug: cat.slug } }} className="col-span-full text-sm font-semibold text-slate hover:underline">
                {t('seeCategory', { name: cat.name })} →
              </Link>
            </div>
          ) : null}
          <div className="hidden border-l border-line p-5 xl:block">
            <p className="eyebrow mb-3">{t('quickAccess')}</p>
            <ul className="space-y-2 text-sm">
              <li><Link href="/new" className="hover:text-navy">{t('new')}</Link></li>
              <li><Link href="/best-sellers" className="hover:text-navy">{t('bestSellers')}</Link></li>
              <li><Link href="/promotions" className="text-danger hover:underline">{t('promotions')}</Link></li>
            </ul>
            {cat?.imageUrl ? (
              <div className="relative mt-5 aspect-[4/3] overflow-hidden rounded-md bg-frost">
                <Image src={cat.imageUrl} alt="" fill sizes="200px" className="object-cover" />
              </div>
            ) : null}
            {cat?.description ? <p className="mt-3 text-xs leading-5 text-muted">{cat.description}</p> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
