import type { Locale, ProductListView } from '@novavox/shared';
import { getTranslations } from 'next-intl/server';
import { apiGet } from '@/services/api-server';
import { ProductGrid } from '@/components/product/product-grid';
import { Filters } from './filters';
import { SortSelect } from './sort-select';
import { ActiveFilters } from './active-filters';
import { Pagination } from './pagination';

const PASS = new Set(['page', 'sort', 'brand', 'priceMin', 'priceMax', 'inStock', 'ratingMin', 'onSale', 'q']);
type SP = Record<string, string | string[] | undefined>;

/** Construit la requête API à partir de l'URL (filtres partageables) et d'un périmètre fixe (catégorie, collection…). */
export function listingQuery(searchParams: SP, fixed: Record<string, string>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    const val = Array.isArray(v) ? v.join(',') : v;
    if (!val) continue;
    if (PASS.has(k) || /^a\.[a-z0-9_]{1,60}$/.test(k)) qs.set(k, val.slice(0, 400));
  }
  for (const [k, v] of Object.entries(fixed)) qs.set(k, v);
  if (!qs.has('pageSize')) qs.set('pageSize', '24');
  return qs;
}

export async function Listing({ locale, searchParams, fixed = {}, hide = [] }: { locale: Locale; searchParams: SP; fixed?: Record<string, string>; hide?: string[] }) {
  const qs = listingQuery(searchParams, fixed);
  const [data, t] = await Promise.all([apiGet<ProductListView>(`/products?${qs.toString()}`, { locale, revalidate: 30 }), getTranslations('catalog')]);
  const tc = await getTranslations('common');
  const facets = data.facets.filter((f) => !hide.includes(f.code));
  const sp = Object.fromEntries(Object.entries(searchParams).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : (v ?? '')]));
  return (
    <div className="lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8 xl:grid-cols-[260px_minmax(0,1fr)] xl:gap-10">
      <Filters facets={facets} total={data.total} hideToggles={hide} />
      <div className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted" aria-live="polite">{tc('results', { count: data.total })}</p>
          <SortSelect value={(searchParams.sort as string) ?? fixed.sort ?? 'relevance'} />
        </div>
        <ActiveFilters facets={facets} params={sp} />
        {data.items.length ? (
          <>
            <ProductGrid products={data.items} priorityCount={6} />
            <Pagination page={data.page} totalPages={data.totalPages} />
          </>
        ) : (
          <div className="rounded-lg bg-white px-6 py-16 text-center ring-1 ring-line">
            <p className="font-display text-lg font-semibold text-navy">{t('empty')}</p>
            <p className="mt-2 text-sm text-muted">{t('emptyHint')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
