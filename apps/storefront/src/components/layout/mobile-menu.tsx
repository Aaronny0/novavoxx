'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import type { CategoryNode } from '@novavox/shared';
import { Link, usePathname } from '@/i18n/navigation';
import { BagIcon, ChevronLeft, ChevronRight, CloseIcon, HeartIcon, UserIcon } from '@/components/ui/icons';
import { Dialog } from '@/components/ui/dialog';

type NavHref = '/new' | '/best-sellers' | '/promotions' | '/compare';

const catHref = (slug: string) => ({ pathname: '/category/[slug]' as const, params: { slug } });

/** Vignette ronde de catégorie (photo ou initiale). */
function Thumb({ c, onDark }: { c: CategoryNode; onDark?: boolean }) {
  return (
    <span className={`relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-semibold text-stone ${onDark ? 'bg-white' : 'bg-black/[0.05]'}`}>
      {c.imageUrl ? <Image src={c.imageUrl} alt="" fill sizes="44px" className="object-contain p-1 mix-blend-multiply" /> : c.name.charAt(0)}
    </span>
  );
}

/** Navigation tactile (mobile / tablette) : tiroir arrondi, raccourcis compte, catégories illustrées avec sous-niveaux en glissé. */
export function MobileMenu({ categories, nav, market }: { categories: CategoryNode[]; nav: Array<{ href: NavHref; label: string }>; market?: React.ReactNode }) {
  const t = useTranslations('nav');
  const th = useTranslations('header');
  const ta = useTranslations('account');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) setCurrentId(null);
  }, [open]);
  const current = categories.find((c) => c.id === currentId) ?? null;

  const shortcuts = [
    { href: '/account' as const, label: th('account'), Icon: UserIcon },
    { href: '/wishlist' as const, label: th('wishlist'), Icon: HeartIcon },
    { href: '/account/orders' as const, label: ta('orders'), Icon: BagIcon },
  ];
  const row = 'flex w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left text-[15px] font-medium text-black transition-colors hover:bg-black/[0.04] active:bg-black/[0.06]';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group -ml-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/[0.05] lg:hidden"
        aria-label={t('openMenu')}
      >
        <span aria-hidden className="flex w-[18px] flex-col items-start gap-[5px]">
          <span className="h-[2px] w-full rounded-full bg-black" />
          <span className="h-[2px] w-[11px] rounded-full bg-black transition-all duration-200 group-hover:w-full" />
        </span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} side="left" label={t('menu')} className="w-[88%]! rounded-r-[28px]">
        {/* En-tête */}
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          {current ? (
            <button type="button" onClick={() => setCurrentId(null)} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full py-2 pl-1 pr-3 text-sm font-semibold text-black hover:bg-black/[0.05]">
              <ChevronLeft size={18} /> {t('back')}
            </button>
          ) : (
            <span className="font-display text-xl font-bold text-black">{t('menu')}</span>
          )}
          <button type="button" onClick={() => setOpen(false)} className="inline-flex size-11 items-center justify-center rounded-full bg-black/[0.05] text-black hover:bg-black/[0.09]" aria-label={t('closeMenu')}>
            <CloseIcon size={18} />
          </button>
        </div>

        <nav aria-label={t('categories')} className="flex-1 overflow-y-auto overscroll-contain px-3 pb-6">
          {current ? (
            /* Sous-niveau : catégorie choisie */
            <div key={current.id} className="animate-fade-up [animation-duration:200ms]">
              <Link href={catHref(current.slug)} className="mx-2 mb-3 flex items-center gap-3.5 rounded-3xl bg-carbon p-3 text-white">
                <Thumb c={current} onDark />
                <span className="flex-1">
                  <span className="block font-display text-[17px] font-semibold">{current.name}</span>
                  <span className="block text-[13px] text-white/70">{t('seeCategory', { name: current.name })}</span>
                </span>
                <ChevronRight size={18} className="mr-1 text-white/70" />
              </Link>
              <ul>
                {current.children.map((s) => (
                  <li key={s.id} className="border-b border-black/[0.05] last:border-0">
                    <Link href={catHref(s.slug)} className={row}>
                      <span className="flex-1">{s.name}</span>
                      <ChevronRight size={16} className="text-fog" />
                    </Link>
                    {s.children.length ? (
                      <div className="flex flex-wrap gap-2 px-3 pb-3">
                        {s.children.map((leaf) => (
                          <Link key={leaf.id} href={catHref(leaf.slug)} className="tap inline-flex items-center justify-center rounded-full bg-black/[0.05] px-3.5 py-1.5 text-[13px] text-ink hover:bg-black/[0.09]">
                            {leaf.name}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div key="root" className="animate-fade-up [animation-duration:200ms]">
              {/* Raccourcis compte */}
              <ul className="grid grid-cols-3 gap-2 px-2">
                {shortcuts.map(({ href, label, Icon }) => (
                  <li key={href}>
                    <Link href={href} className="flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-black/[0.04] text-center text-[12px] font-medium text-black hover:bg-black/[0.08]">
                      <Icon size={20} />
                      <span className="line-clamp-1 px-1">{label}</span>
                    </Link>
                  </li>
                ))}
              </ul>

              {/* Catégories */}
              <p className="mb-1 mt-6 px-5 text-[11px] font-bold uppercase tracking-[0.18em] text-stone">{t('categories')}</p>
              <ul>
                {categories.map((c) => (
                  <li key={c.id}>
                    {c.children.length ? (
                      <button type="button" onClick={() => setCurrentId(c.id)} className={row}>
                        <Thumb c={c} />
                        <span className="flex-1">{c.name}</span>
                        <ChevronRight size={18} className="text-fog" />
                      </button>
                    ) : (
                      <Link href={catHref(c.slug)} className={row}>
                        <Thumb c={c} />
                        <span className="flex-1">{c.name}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>

              {/* Raccourcis boutique */}
              <p className="mb-2.5 mt-6 px-5 text-[11px] font-bold uppercase tracking-[0.18em] text-stone">{t('shortcuts')}</p>
              <div className="flex flex-wrap gap-2 px-4">
                {nav.map((n) => (
                  <Link
                    key={n.href}
                    href={n.href}
                    className={`tap inline-flex items-center rounded-full px-4 py-2 text-[13px] ${n.href === '/promotions' ? 'bg-danger font-semibold text-white' : 'font-medium text-black ring-1 ring-black/15 hover:bg-black/[0.04]'}`}
                  >
                    {n.label}
                  </Link>
                ))}
              </div>

              {/* Destination (absente de l'en-tête sur les écrans les plus étroits) et langue */}
              {market ? <div className="mx-4 mt-7 min-[360px]:hidden">{market}</div> : null}
              <div className="mx-4 mt-7 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/[0.04] p-1.5 pl-4">
                <span className="text-[13px] text-stone">{th('language')}</span>
                <div className="flex gap-1">
                  {(['fr', 'es'] as const).map((l) => (
                    <Link
                      key={l}
                      href="/"
                      locale={l}
                      lang={l}
                      aria-current={l === locale ? 'true' : undefined}
                      className={`tap inline-flex items-center rounded-xl px-3 py-2 text-[13px] font-medium ${l === locale ? 'bg-carbon text-white' : 'text-stone hover:text-black'}`}
                    >
                      {l === 'fr' ? 'Français' : 'Español'}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}
        </nav>
      </Dialog>
    </>
  );
}
