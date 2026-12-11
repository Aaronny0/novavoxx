'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { CartIcon } from '@/components/ui/icons';
import { cx } from '@/lib/format';

/**
 * Barre d'onglets collée sous l'en-tête : elle souligne la section lue et rappelle le produit.
 * Sur mobile les onglets défilent au doigt.
 */
export function SectionNav({ sections, name, imageUrl }: { sections: Array<{ id: string; label: string }>; name: string; imageUrl?: string }) {
  const t = useTranslations('product');
  const [active, setActive] = useState<string>();
  const ids = sections.map((s) => s.id).join(',');
  useEffect(() => {
    const onScroll = () => {
      let current: string | undefined;
      for (const id of ids.split(',')) {
        const el = document.getElementById(id);
        // Une section devient active quand son titre passe dans le tiers haut de l'écran.
        if (el && el.getBoundingClientRect().top < window.innerHeight / 3) current = id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [ids]);

  return (
    <nav aria-label={t('sections')} className="sticky top-[var(--header-h)] z-30 -mx-4 mt-3 flex items-stretch border-b border-line bg-white shadow-card sm:mx-0 sm:rounded-lg">
      <ul className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
        {sections.map((s) => (
          <li key={s.id} className="flex flex-1">
            <a
              href={`#${s.id}`}
              aria-current={active === s.id ? 'location' : undefined}
              className={cx('flex min-h-12 flex-1 items-center justify-center whitespace-nowrap border-b-4 px-4 text-sm transition-colors lg:min-h-14', active === s.id ? 'border-navy font-semibold text-navy' : 'border-transparent text-ink hover:text-navy')}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
      <div className="hidden max-w-64 items-center gap-3 border-l border-line px-4 xl:flex">
        {imageUrl ? <Image src={imageUrl} alt="" width={40} height={40} className="size-10 shrink-0 object-contain" /> : null}
        <p className="line-clamp-2 text-xs leading-snug text-ink">{name}</p>
      </div>
      <a href="#buy" aria-label={t('goToBuy')} className="hidden w-16 shrink-0 items-center justify-center rounded-r-lg bg-gold text-navy hover:brightness-95 lg:flex">
        <CartIcon size={22} />
      </a>
    </nav>
  );
}
