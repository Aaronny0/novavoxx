import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Locale, ProductCardView, ProductDetailView } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { apiGet, apiGetOrNull } from '@/services/api-server';
import { getTrust } from '@/services/queries';
import { Breadcrumb } from '@/components/catalog/breadcrumb';
import { ProductView } from '@/components/product/product-view';
import { ProductRail } from '@/components/product/product-rail';
import { Reviews } from '@/components/product/reviews';
import { Stars } from '@/components/product/stars';
import { JsonLd } from '@/components/seo/json-ld';
import { Markdown } from '@/components/ui/markdown';
import { alternates } from '@/lib/seo';
import { SITE_URL } from '@/lib/paths';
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
    <div className="mb-6">
      {p.brand ? <p className="eyebrow">{p.brand.name}</p> : null}
      <h1 className="mt-2 text-balance text-[clamp(1.5rem,1.15rem+1.5vw,2.125rem)] font-bold leading-tight">{p.name}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
        <span>{t('reference', { ref: p.reference })}</span>
        {p.rating.count ? (
          <a href="#reviews" className="inline-flex items-center gap-1.5 hover:text-navy pointer-coarse:min-h-11">
            <Stars value={p.rating.average} /> {p.rating.average.toFixed(1)} ({p.rating.count})
          </a>
        ) : null}
        {p.isDemo ? <span className="chip bg-frost text-slate">{tc('demoProduct')}</span> : null}
      </div>
      {p.shortDescription ? <p className="mt-4 text-[15px] leading-7 text-ink">{p.shortDescription}</p> : null}
      {p.missingTranslation ? <p className="mt-2 text-xs text-muted">{tc('missingTranslation')}</p> : null}
    </div>
  );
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
      <ProductView product={p} header={header} />

      <div className="mt-12 grid grid-cols-1 gap-10 sm:mt-16 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12">
        {p.description ? (
          <section aria-labelledby="desc">
            <h2 id="desc" className="mb-4 text-xl font-semibold">{t('description')}</h2>
            <Markdown source={p.description} />
          </section>
        ) : null}
        {p.attributes.length ? (
          <section aria-labelledby="specs">
            <h2 id="specs" className="mb-4 text-xl font-semibold">{t('specs')}</h2>
            <dl className="divide-y divide-line overflow-hidden rounded-lg bg-white ring-1 ring-line">
              {p.attributes.map((a) => (
                <div key={a.code} className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-4 px-4 py-3 text-sm">
                  <dt className="text-muted">{a.name}</dt>
                  <dd className="font-medium text-ink">{a.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </div>

      <section id="reviews" aria-labelledby="reviews-title" className="mt-16 scroll-mt-40">
        <h2 id="reviews-title" className="mb-6 text-xl font-semibold">{t('reviews')}</h2>
        <Reviews productId={p.id} rating={p.rating} />
      </section>

      <section aria-labelledby="faq-title" className="mt-16 max-w-3xl">
        <h2 id="faq-title" className="mb-4 text-xl font-semibold">{t('faq')}</h2>
        <div className="divide-y divide-line rounded-lg bg-white ring-1 ring-line">
          <details className="group px-5 py-1">
            <summary className="cursor-pointer list-none py-3 font-medium text-navy marker:hidden">{t('faqShipping')}</summary>
            <p className="mt-2 text-sm leading-6 text-muted">{t('faqShippingAnswer')}</p>
          </details>
          {trust?.returns ? (
            <details className="group px-5 py-1">
              <summary className="cursor-pointer list-none py-3 font-medium text-navy">{t('faqReturns')}</summary>
              <p className="mt-2 text-sm leading-6 text-muted">{t('faqReturnsAnswer', { days: trust.returns.days })}</p>
            </details>
          ) : null}
        </div>
      </section>

      {related.complementary.length ? (
        <section className="mt-16" aria-labelledby="compl">
          <h2 id="compl" className="mb-6 text-xl font-semibold">{t('complementary')}</h2>
          <ProductRail products={related.complementary} />
        </section>
      ) : null}
      {related.similar.length ? (
        <section className="mt-16" aria-labelledby="similar">
          <h2 id="similar" className="mb-6 text-xl font-semibold">{t('related')}</h2>
          <ProductRail products={related.similar} />
        </section>
      ) : null}
    </div>
  );
}
