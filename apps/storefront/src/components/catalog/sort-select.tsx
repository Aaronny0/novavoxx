'use client';
import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { useUrlParams } from '@/hooks/use-url-params';

const SORTS = ['relevance', 'price_asc', 'price_desc', 'newest', 'best_sellers', 'top_rated', 'promotions'] as const;

export function SortSelect({ value }: { value: string }) {
  const t = useTranslations('catalog');
  const { set } = useUrlParams();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm text-muted">{t('sort')}</label>
      <select id={id} value={value} onChange={(e) => set({ sort: e.target.value === 'relevance' ? null : e.target.value })} className="field h-10 w-auto min-w-0 max-w-full py-0 pr-8 text-sm pointer-coarse:h-11">
        {SORTS.map((s) => (
          <option key={s} value={s}>{t(`sorts.${s}`)}</option>
        ))}
      </select>
    </div>
  );
}
