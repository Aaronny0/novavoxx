'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { CategoryNode } from '@novavox/shared';
import { Link, usePathname } from '@/i18n/navigation';
import { ChevronDown, CloseIcon, MenuIcon } from '@/components/ui/icons';
import { Dialog } from '@/components/ui/dialog';

type NavHref = '/new' | '/best-sellers' | '/promotions' | '/compare';

/** Navigation tactile (mobile / tablette) : panneau latéral avec accordéons de catégories. */
export function MobileMenu({ categories, nav }: { categories: CategoryNode[]; nav: Array<{ href: NavHref; label: string }> }) {
  const t = useTranslations('nav');
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="-ml-2 inline-flex size-10 items-center justify-center rounded-md text-navy hover:bg-frost lg:hidden" aria-label={t('openMenu')}>
        <MenuIcon />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} side="left" label={t('categories')}>
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
          <span className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-navy">{t('categories')}</span>
          <button type="button" onClick={() => setOpen(false)} className="inline-flex size-10 items-center justify-center rounded-md hover:bg-frost" aria-label={t('closeMenu')}>
            <CloseIcon />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          <ul>
            {categories.map((c) => (
              <li key={c.id} className="border-b border-line/70">
                <div className="flex items-center">
                  <Link href={{ pathname: '/category/[slug]', params: { slug: c.slug } }} className="flex-1 px-3 py-3.5 font-medium text-navy">
                    {c.name}
                  </Link>
                  {c.children.length ? (
                    <button type="button" aria-expanded={expanded === c.id} onClick={() => setExpanded((x) => (x === c.id ? null : c.id))} className="inline-flex size-11 items-center justify-center text-muted" aria-label={c.name}>
                      <ChevronDown className={`transition-transform ${expanded === c.id ? 'rotate-180' : ''}`} />
                    </button>
                  ) : null}
                </div>
                {expanded === c.id ? (
                  <ul className="pb-3 pl-4">
                    {c.children.map((s) => (
                      <li key={s.id}>
                        <Link href={{ pathname: '/category/[slug]', params: { slug: s.slug } }} className="block px-3 py-2.5 text-sm text-ink">
                          {s.name}
                        </Link>
                        {s.children.map((leaf) => (
                          <Link key={leaf.id} href={{ pathname: '/category/[slug]', params: { slug: leaf.slug } }} className="block px-6 py-2 text-sm text-muted">
                            {leaf.name}
                          </Link>
                        ))}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
          <ul className="mt-4 space-y-1">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className={`block rounded-md px-3 py-3 text-sm font-medium ${n.href === '/promotions' ? 'text-danger' : 'text-ink'} hover:bg-frost`}>
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Dialog>
    </>
  );
}
