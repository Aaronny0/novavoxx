'use client';
import { useLocale, useTranslations } from 'next-intl';
import { formatMoney, type FacetView } from '@novavox/shared';
import { useUrlParams } from '@/hooks/use-url-params';

/** Filtres actifs sous forme de puces supprimables (libellés traduits issus des facettes serveur). */
export function ActiveFilters({ facets, params }: { facets: FacetView[]; params: Record<string, string> }) {
  const t = useTranslations('catalog');
  const locale = useLocale();
  const { set } = useUrlParams();
  const chips: Array<{ key: string; label: string; remove: () => void }> = [];
  const label = (code: string, value: string) => facets.find((f) => f.code === code)?.options?.find((o) => o.value === value)?.label ?? value;
  for (const [k, v] of Object.entries(params)) {
    if (!v) continue;
    if (k === 'brand' || k.startsWith('a.')) {
      const code = k === 'brand' ? 'brand' : k.slice(2);
      const facet = facets.find((f) => f.code === code);
      if (v.includes('..')) {
        const [min, max] = v.split('..');
        chips.push({ key: k, label: `${facet?.name ?? code}: ${min || '…'}–${max || '…'}${facet?.unit ? ` ${facet.unit}` : ''}`, remove: () => set({ [k]: null }) });
      } else if (v === 'true') {
        chips.push({ key: k, label: facet?.name ?? code, remove: () => set({ [k]: null }) });
      } else {
        for (const val of v.split(',')) {
          chips.push({ key: `${k}:${val}`, label: label(code, val), remove: () => set({ [k]: v.split(',').filter((x) => x !== val).join(',') || null }) });
        }
      }
    } else if (k === 'priceMin' || k === 'priceMax') {
      const cur = facets.find((f) => f.code === 'price')?.unit ?? 'EUR';
      chips.push({ key: k, label: `${t('price')} ${k === 'priceMin' ? '≥' : '≤'} ${formatMoney({ amount: Number(v), currency: cur }, locale)}`, remove: () => set({ [k]: null }) });
    } else if (k === 'inStock') chips.push({ key: k, label: t('inStock'), remove: () => set({ inStock: null }) });
    else if (k === 'onSale') chips.push({ key: k, label: t('onSale'), remove: () => set({ onSale: null }) });
    else if (k === 'ratingMin') chips.push({ key: k, label: t('ratingAtLeast', { count: Number(v) }), remove: () => set({ ratingMin: null }) });
  }
  if (!chips.length) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2" aria-label={t('activeFilters')}>
      {chips.map((c) => (
        <button key={c.key} type="button" onClick={c.remove} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-navy ring-1 ring-line-strong hover:ring-navy pointer-coarse:min-h-11" aria-label={t('removeFilter', { label: c.label })}>
          {c.label} <span aria-hidden>×</span>
        </button>
      ))}
      <button
        type="button"
        onClick={() => set(Object.fromEntries(Object.keys(params).filter((k) => k !== 'sort' && k !== 'q').map((k) => [k, null])))}
        className="tap text-xs font-semibold text-slate underline underline-offset-4"
      >
        {t('clearFilters')}
      </button>
    </div>
  );
}
