import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Locale, ProductCardView, ProductDetailView } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link, redirect } from '@/i18n/navigation';
import { apiGet, apiGetOrNull } from '@/services/api-server';
import { getTrust } from '@/services/queries';
import { Breadcrumb } from '@/components/catalog/breadcrumb';
import { ProductView } from '@/components/product/product-view';
import { ProductCarousel } from '@/components/product/product-carousel';
import { SectionNav } from '@/components/product/section-nav';
import { Collapsible } from '@/components/product/collapsible';
import { Reviews } from '@/components/product/reviews';
import { Stars } from '@/components/product/stars';
import { JsonLd } from '@/components/seo/json-ld';
import { Markdown } from '@/components/ui/markdown';
import { ChatIcon } from '@/components/ui/icons';
import { alternates } from '@/lib/seo';
import { SITE_URL } from '@/lib/paths';
import { money } from '@/lib/format';
import { cache } from 'react';

type Props = PageProps<'/[locale]/product/[slug]'>;
const load = cache((slug: string, locale: string) => apiGetOrNull<ProductDetailView>(`/products/${encodeURIComponent(slug)}`, { locale, revalidate: 30 }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await load(slug, locale);
  if (!p) return {};
  const img = p.images[0];
  return {
    title: p.seoTitle?.replace(/ \| NOVAVOX$/, '') ?? p.name,
    description: p.seoDescription ?? p.shortDescription,
    alternates: alternates('/product/[slug]', p.slugs, locale),
    openGraph: { title: p.name, description: p.shortDescription, images: img ? [{ url: img.url, alt: img.alt }] : undefined },
    robots: p.isDemo ? { index: false, follow: true } : undefined,
  };
}

export default async function ProductPage({ params }: Props) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  setRequestLocale(locale);
  const p = await load(slug, locale);
  if (!p) notFound();
  if (p.slug !== slug) redirect({ href: { pathname: '/product/[slug]', params: { slug: p.slug } }, locale });
  const [t, tc, related, trust] = await Promise.all([
    getTranslations('product'),
    getTranslations('common'),
    apiGet<{ similar: ProductCardView[]; complementary: ProductCardView[] }>(`/products/${p.id}/related`, { locale, revalidate: 120 }).catch(() => ({ similar: [], complementary: [] })),
    getTrust(locale).catch(() => null),
  ]);
  const prices = p.variants.map((v) => v.price.current.amount);
  const header = (
    <div>
      <ul className="flex flex-wrap gap-2 text-xs text-ink">
        <li><Link href={{ pathname: '/category/[slug]', params: { slug: p.category.slug } }} className="tap inline-flex items-center rounded-md bg-frost px-2.5 py-1 hover:text-navy">{p.category.name}</Link></li>
        {p.brand ? <li className="inline-flex items-center rounded-md bg-frost px-2.5 py-1">{p.brand.name}</li> : null}
        {p.isDemo ? <li className="chip bg-white text-slate ring-1 ring-line">{tc('demoProduct')}</li> : null}
      </ul>
      <h1 className="mt-3 text-balance text-[clamp(1.375rem,1.15rem+1vw,1.75rem)] font-bold leading-tight">{p.name}</h1>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
        {p.rating.count ? (
          <a href="#reviews" className="inline-flex items-center gap-1.5 hover:text-navy pointer-coarse:min-h-11">
            <Stars value={p.rating.average} /> {p.rating.average.toFixed(1)} ({p.rating.count})
          </a>
        ) : null}
        <a href="#faq" className="inline-flex items-center gap-1.5 hover:text-navy pointer-coarse:min-h-11"><ChatIcon size={16} /> {t('questions')}</a>
        <span>{t('reference', { ref: p.reference })}</span>
      </div>
      {p.missingTranslation ? <p className="mt-2 text-xs text-muted">{tc('missingTranslation')}</p> : null}
    </div>
  );

  const price = p.variants[0]?.price;
  const offers = [
    price?.discountPercent ? { key: 'promo', label: `${price.promotionLabel ?? t('goodDeal')} · −${price.discountPercent} %` } : null,
    p.delivery?.freeOver ? { key: 'delivery', label: t('deliveryFree', { price: money(p.delivery.freeOver, locale) }) } : null,
  ].filter((o) => o !== null);
  const blockTitle = 'flex items-baseline justify-between gap-3';
  const seeAll = 'tap inline-flex shrink-0 items-center text-sm text-ink underline underline-offset-4 hover:text-navy';
  const details = (
    <div className="space-y-6">
      {offers.length ? (
        <section aria-labelledby="offers-title">
          <h2 id="offers-title" className="mb-3 text-base font-semibold">{t('offers')}</h2>
          <ul className="space-y-2">
            {offers.map((o) => (
              <li key={o.key} className="rounded-md border border-l-4 border-line border-l-gold bg-white px-4 py-3 text-sm font-semibold text-navy">{o.label}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {p.shortDescription ? (
        <section aria-labelledby="summary-title">
          <div className={blockTitle}>
            <h2 id="summary-title" className="text-base font-semibold">{t('summary')}</h2>
            {p.description ? <a href="#description" className={seeAll}>{t('seeAll')}</a> : null}
          </div>
          <p className="mt-3 line-clamp-[10] whitespace-pre-line rounded-md bg-white p-4 text-sm leading-6 text-ink ring-1 ring-line">{p.shortDescription}</p>
        </section>
      ) : null}
      {p.attributes.length ? (
        <section aria-labelledby="key-specs-title">
          <div className={blockTitle}>
            <h2 id="key-specs-title" className="text-base font-semibold">{t('specs')}</h2>
            <a href="#specs" className={seeAll}>{t('seeAll')}</a>
          </div>
          <dl className="mt-3 divide-y divide-line rounded-md bg-white ring-1 ring-line">
            {p.attributes.slice(0, 3).map((a) => (
              <div key={a.code} className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-4 px-4 py-3 text-sm">
                <dt className="text-ink">{a.name}</dt>
                <dd className="text-muted">{a.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );

  const sections = [
    p.attributes.length ? { id: 'specs', label: t('specs') } : null,
    p.description ? { id: 'description', label: t('description') } : null,
    { id: 'reviews', label: t('reviews') },
    { id: 'faq', label: t('questions') },
  ].filter((x) => x !== null);
  const panel = 'rounded-lg bg-white p-4 ring-1 ring-line sm:p-7';
  const panelTitle = 'mb-5 text-lg font-semibold uppercase tracking-wide';
  const bandCard = 'flex flex-col rounded-md bg-snow p-4';
  const bandTitle = 'mb-3 text-base font-semibold uppercase';
  const bandLink = 'tap mt-auto inline-flex items-center self-end pt-3 text-xs text-muted underline underline-offset-4 hover:text-navy';
  const anyStock = p.variants.some((v) => v.availability !== 'out_of_stock');
  return (
    <div className="container-page py-8 sm:py-10">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.name,
          sku: p.reference,
          description: p.shortDescription,
          image: p.images.map((i) => `${SITE_URL}${i.url}`),
          brand: p.brand ? { '@type': 'Brand', name: p.brand.name } : undefined,
          aggregateRating: p.rating.count ? { '@type': 'AggregateRating', ratingValue: p.rating.average, reviewCount: p.rating.count } : undefined,
          offers: {
            '@type': 'AggregateOffer',
            priceCurrency: p.variants[0]?.price.current.currency,
            lowPrice: Math.min(...prices) / 100,
            highPrice: Math.max(...prices) / 100,
            offerCount: p.variants.length,
            availability: anyStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          },
        }}
      />
      <Breadcrumb items={p.breadcrumb} locale={locale} />
      <ProductView product={p} header={header} details={details} />

      <div className="mt-10 grid grid-cols-1 gap-3 rounded-lg bg-slate p-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.7fr)]">
        <section className={bandCard}>
          <div className="flex items-start justify-between gap-3">
            <h2 className={bandTitle}>{t('reviews')}</h2>
            <p className="font-display text-3xl font-bold text-navy">{p.rating.count ? `${p.rating.average.toFixed(1)}/5` : '—'}</p>
          </div>
          <ul className="flex justify-center gap-2" aria-hidden>
            {[1, 2, 3, 4, 5].map((n) => (
              <li key={n} className="flex flex-col items-center gap-1 text-xs text-muted">
                <span className="relative flex h-20 w-8 items-center justify-center overflow-hidden rounded-md bg-white ring-1 ring-line">
                  <span className="absolute inset-x-0 bottom-0 bg-gold" style={{ height: `${p.rating.count ? ((p.rating.distribution[n] ?? 0) / p.rating.count) * 100 : 0}%` }} />
                  <span className="relative text-ink">{p.rating.distribution[n] ?? 0}</span>
                </span>
                ★{n}
              </li>
            ))}
          </ul>
          <a href="#reviews" className={bandLink}>{t('allReviews')}</a>
        </section>
        <section className={bandCard}>
          <h2 className={bandTitle}>{t('deliveryReturns')}</h2>
          <p className="text-sm font-semibold text-navy">{t('faqShipping')}</p>
          <p className="mt-1 text-sm leading-6 text-muted">{t('faqShippingAnswer')}</p>
          {trust?.returns ? <p className="mt-2 text-sm leading-6 text-muted">{t('faqReturnsAnswer', { days: trust.returns.days })}</p> : null}
          <a href="#faq" className={bandLink}>{t('seeAll')}</a>
        </section>
        {p.attributes.length ? (
          <section className={`${bandCard} md:col-span-2 lg:col-span-1`}>
            <h2 className={bandTitle}>{t('specs')}</h2>
            <dl className="divide-y divide-line-strong text-sm">
              {p.attributes.slice(0, 6).map((a) => (
                <div key={a.code} className="flex justify-between gap-4 py-1.5">
                  <dt className="text-ink">{a.name}</dt>
                  <dd className="text-right text-muted">{a.value}</dd>
                </div>
              ))}
            </dl>
            <a href="#specs" className={bandLink}>{t('allSpecs')}</a>
          </section>
        ) : null}
      </div>

      <SectionNav sections={sections} name={p.name} imageUrl={p.images[0]?.url} />

      <div className="mt-6 space-y-6">
        {p.attributes.length ? (
          <section id="specs" aria-labelledby="specs-title" className={`${panel} scroll-mt-16`}>
            <h2 id="specs-title" className={panelTitle}>{t('specs')}</h2>
            <Collapsible>
              <dl className="grid grid-cols-1 gap-x-12 md:grid-cols-2">
                {p.attributes.map((a) => (
                  <div key={a.code} className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-4 border-b border-white px-4 py-3 text-sm odd:bg-snow md:odd:bg-transparent md:[&:nth-child(4n+1)]:bg-snow md:[&:nth-child(4n+2)]:bg-snow">
                    <dt className="text-ink">{a.name}</dt>
                    <dd className="text-muted">{a.value}</dd>
                  </div>
                ))}
              </dl>
            </Collapsible>
          </section>
        ) : null}

        {related.similar.length ? (
          <section className={panel} aria-labelledby="similar">
            <h2 id="similar" className={panelTitle}>{t('alsoViewed')}</h2>
            <ProductCarousel products={related.similar} />
          </section>
        ) : null}

        {p.description ? (
          <section id="description" aria-labelledby="desc-title" className={`${panel} scroll-mt-16`}>
            <h2 id="desc-title" className={panelTitle}>{t('description')}</h2>
            <Collapsible>
              <Markdown source={p.description} />
            </Collapsible>
          </section>
        ) : null}

        <section id="reviews" aria-labelledby="reviews-title" className={`${panel} scroll-mt-16`}>
          <h2 id="reviews-title" className={panelTitle}>{t('reviews')}</h2>
          <Reviews productId={p.id} rating={p.rating} />
        </section>

        {related.complementary.length ? (
          <section className={panel} aria-labelledby="compl">
            <h2 id="compl" className={panelTitle}>{t('complementary')}</h2>
            <ProductCarousel products={related.complementary} />
          </section>
        ) : null}

        <section id="faq" aria-labelledby="faq-title" className={`${panel} scroll-mt-16`}>
          <h2 id="faq-title" className={panelTitle}>{t('questions')}</h2>
          <div className="divide-y divide-line">
            <details className="py-1">
              <summary className="cursor-pointer list-none py-3 font-medium text-navy marker:hidden">{t('faqShipping')}</summary>
              <p className="mt-2 text-sm leading-6 text-muted">{t('faqShippingAnswer')}</p>
            </details>
            {trust?.returns ? (
              <details className="py-1">
                <summary className="cursor-pointer list-none py-3 font-medium text-navy">{t('faqReturns')}</summary>
                <p className="mt-2 text-sm leading-6 text-muted">{t('faqReturnsAnswer', { days: trust.returns.days })}</p>
              </details>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
