'use client';
import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import type { ProductCardView } from '@novavox/shared';
import { ChevronLeft, ChevronRight } from '@/components/ui/icons';
import { ProductCard } from './product-card';

/** Une seule ligne de produits : défilement au doigt sur mobile, flèches de défilement à la souris. */
export function ProductCarousel({ products }: { products: ProductCardView[] }) {
  const tc = useTranslations('common');
  const ref = useRef<HTMLUListElement>(null);
  const move = (direction: 1 | -1) => ref.current?.scrollBy({ left: direction * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  const arrow = 'absolute top-1/3 z-20 hidden size-11 items-center justify-center rounded-full bg-white text-navy shadow-pop ring-1 ring-line pointer-fine:inline-flex';
  return (
    <div className="relative">
      <ul ref={ref} className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {products.slice(0, 12).map((p) => (
          <li key={p.id} className="flex w-[46%] shrink-0 snap-start sm:w-48 lg:w-52 [&>article]:w-full">
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => move(-1)} aria-label={tc('previous')} className={`${arrow} -left-2`}><ChevronLeft size={18} /></button>
      <button type="button" onClick={() => move(1)} aria-label={tc('next')} className={`${arrow} -right-2`}><ChevronRight size={18} /></button>
    </div>
  );
}
