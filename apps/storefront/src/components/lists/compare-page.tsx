'use client';
import { useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import type { Locale, ProductCardView } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useLocalLists } from '@/stores/local-lists';
import { Price } from '@/components/product/price';
import { Stars } from '@/components/product/stars';
import { CloseIcon } from '@/components/ui/icons';
import { cx } from '@/lib/format';

interface CompareView {
  max: number;
  products: ProductCardView[];
  attributes: Array<{ code: string; name: string; values: Record<string, string>; differs: boolean }>;
  mixedFamilies: boolean;
}

/** Comparateur : données et attributs comparables calculés par l'API (aucune valeur inventée). */
export function ComparePage() {
  const t = useTranslations('compare');
  const ta = useTranslations('availability');
  const tr = useTranslations('reviews');
  const locale = useLocale() as Locale;
  const ids = useLocalLists((s) => s.compare);
  const removeCompare = useLocalLists((s) => s.removeCompare);
  const clear = useLocalLists((s) => s.clearCompare);
  const [diffOnly, setDiffOnly] = useState(false);
  const { data } = useQuery({ queryKey: ['compare', ids, locale], queryFn: () => api<CompareView>('GET', '/products/compare', { query: { ids: ids.join(',') } }), enabled: ids.length > 0 });

  if (!ids.length) {
    return (
      <div className="card mx-auto max-w-xl p-10 text-center">
        <h1 className="text-2xl font-semibold text-navy">{t('title')}</h1>
        <p className="mt-3 text-muted">{t('empty')}</p>
      </div>
    );
  }
  const products = ids.map((id) => data?.products.find((p) => p.id === id)).filter((p): p is ProductCardView => !!p);
  const rows = (data?.attributes ?? []).filter((r) => !diffOnly || r.differs);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-navy">{t('title')}</h1>
          {data ? <p className="mt-1 text-sm text-muted">{t('limit', { max: data.max })}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm pointer-coarse:min-h-11"><input type="checkbox" className="size-4 accent-navy" checked={diffOnly} onChange={(e) => setDiffOnly(e.target.checked)} />{t('differencesOnly')}</label>
          <button type="button" className="btn-ghost btn-sm" onClick={clear}>{t('clear')}</button>
        </div>
      </div>
      {data?.mixedFamilies ? <p className="mt-4 rounded-md bg-frost px-4 py-3 text-sm text-slate">{t('mixedFamilies')}</p> : null}
      {products.length > 3 ? <p className="mt-4 text-xs text-muted md:hidden">{t('scrollHint')}</p> : null}
      <div className="relative mt-4 overflow-x-auto overscroll-x-contain rounded-lg ring-1 ring-line" tabIndex={0} role="region" aria-label={t('title')}>
        <table className="w-full border-collapse bg-white text-sm">
          <caption className="sr-only">{t('title')}</caption>
          <thead>
            <tr>
              <td className="sticky left-0 z-20 w-44 border-b border-line bg-white p-4 max-sm:hidden" />
              {products.map((p) => (
                <th key={p.id} scope="col" className="w-1/4 min-w-24 border-b border-l border-line p-2 text-left align-top font-normal max-sm:first-of-type:border-l-0 sm:min-w-32 sm:p-4 lg:min-w-40">
                  <div className="relative">
                    <button type="button" onClick={() => removeCompare(p.id)} aria-label={t('remove', { name: p.name })} className="absolute right-0 top-0 z-10 grid size-8 pointer-coarse:size-11 place-items-center rounded-full bg-white/90 text-muted ring-1 ring-line hover:text-navy">
                      <CloseIcon size={14} />
                    </button>
                    <Link href={{ pathname: '/product/[slug]', params: { slug: p.slug } }} className="group block">
                      <span className="relative block aspect-square overflow-hidden rounded-md bg-snow">
                        {p.image ? <Image src={p.image.url} alt={p.image.alt} fill sizes="220px" className="bg-white object-contain" /> : null}
                      </span>
                      <span className="mt-3 block font-semibold text-navy group-hover:underline">{p.name}</span>
                    </Link>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <Row label={t('price')} span={products.length}>{products.map((p) => <td key={p.id} className={CELL}><Price price={p.price} locale={locale} size="sm" /></td>)}</Row>
            <Row label={t('availability')} span={products.length}>{products.map((p) => <td key={p.id} className={CELL}>{ta(p.availability)}</td>)}</Row>
            <Row label={t('brand')} span={products.length}>{products.map((p) => <td key={p.id} className={CELL}>{p.brand?.name ?? '—'}</td>)}</Row>
            <Row label={t('rating')} span={products.length}>{products.map((p) => <td key={p.id} className={CELL}>{p.rating.count ? <span className="flex flex-wrap items-center gap-2"><Stars value={p.rating.average} label={tr('stars', { count: Math.round(p.rating.average) })} /><span className="text-xs text-muted">({p.rating.count})</span></span> : '—'}</td>)}</Row>
            {rows.map((r) => (
              <Row key={r.code} label={r.name} highlight={r.differs} span={products.length}>
                {products.map((p) => <td key={p.id} className={CELL}>{r.values[p.id] ?? '—'}</td>)}
              </Row>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const CELL = 'border-l border-t border-line p-2 align-top max-sm:first-of-type:border-l-0 sm:p-4';

function Row({ label, children, highlight, span }: { label: string; children: React.ReactNode; highlight?: boolean; span: number }) {
  const tone = highlight ? 'bg-frost/40' : undefined;
  return (
    <>
      {/* Mobile : le libellé devient un intertitre sur toute la largeur. */}
      <tr className={cx('sm:hidden', tone)}>
        <th colSpan={span} scope="colgroup" className="border-t border-line px-2 pt-3 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</th>
      </tr>
      <tr className={tone}>
        <th scope="row" className="sticky left-0 z-10 border-t border-line bg-white p-4 text-left text-xs font-semibold uppercase tracking-wide text-muted max-sm:hidden">{label}</th>
        {children}
      </tr>
    </>
  );
}
