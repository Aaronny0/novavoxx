import Image from 'next/image';
import type { CategoryNode, Locale, ProductCardView } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { apiGet } from '@/services/api-server';
import type { TrustView } from '@/services/queries';
import { localizeContentUrl } from '@/lib/paths';
import { Hero } from '@/components/home/hero';
import { SectionHeader } from '@/components/home/section-header';
import { Trust } from '@/components/home/trust';
import { ProductRail } from '@/components/product/product-rail';
import { JsonLd } from '@/components/seo/json-ld';
import { SITE_URL } from '@/lib/paths';

interface HomeData {
  campaigns: Array<{ id: string; title: string; eyebrow?: string; description?: string; imageUrl: string | null; imageAlt?: string; primaryLabel?: string; primaryUrl: string | null; secondaryLabel?: string; secondaryUrl: string | null }>;
  categories: CategoryNode[];
  sections: Array<{ key: string; source: string; title: string; collectionSlug?: string; products: ProductCardView[] }>;
  trust: TrustView;
}

const SECTION_LINKS: Record<string, '/new' | '/best-sellers' | '/promotions'> = { NEW_ARRIVALS: '/new', BEST_SELLERS: '/best-sellers', PROMOTIONS: '/promotions' };

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const [data, t, tc] = await Promise.all([apiGet<HomeData>('/content/home', { locale, revalidate: 60, tags: ['home'] }), getTranslations('home'), getTranslations('common')]);
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'NOVAVOX', url: `${SITE_URL}/${locale}`, potentialAction: { '@type': 'SearchAction', target: `${SITE_URL}/${locale}/${locale === 'fr' ? 'recherche' : 'buscar'}?q={q}`, 'query-input': 'required name=q' } }} />
      <Hero
        campaigns={data.campaigns.map((c) => ({ ...c, primaryHref: localizeContentUrl(c.primaryUrl, locale), secondaryHref: localizeContentUrl(c.secondaryUrl, locale) }))}
      />

      {data.categories.length ? (
        <section className="container-page py-14 sm:py-20" aria-label={t('categoriesTitle')}>
          <SectionHeader title={t('categoriesTitle')} />
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-5">
            {data.categories.map((c) => (
              <li key={c.id}>
                <Link href={{ pathname: '/category/[slug]', params: { slug: c.slug } }} className="group block overflow-hidden rounded-lg bg-white ring-1 ring-line transition-shadow hover:shadow-card">
                  <span className="relative block aspect-[5/4] overflow-hidden bg-frost">
                    {c.imageUrl ? <Image src={c.imageUrl} alt="" fill sizes="(min-width:1024px) 20vw, 50vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : null}
                  </span>
                  <span className="block p-4">
                    <span className="block font-display text-[15px] font-semibold text-navy">{c.name}</span>
                    {c.description ? <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted">{c.description}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.sections.map((s, i) => {
        if (!s.products.length) return null;
        const link = SECTION_LINKS[s.source];
        const action = link ? (
          <Link href={link} className="text-sm font-semibold text-slate hover:underline">{tc('seeAll')} →</Link>
        ) : s.collectionSlug ? (
          <Link href={{ pathname: '/collection/[slug]', params: { slug: s.collectionSlug } }} className="text-sm font-semibold text-slate hover:underline">{tc('seeAll')} →</Link>
        ) : null;
        return (
          <section key={s.key} className={i % 2 === 1 ? 'bg-white py-14 sm:py-16' : 'py-14 sm:py-16'} aria-label={s.title}>
            <div className="container-page">
              <SectionHeader title={s.title} action={action} />
              <ProductRail products={s.products} />
            </div>
          </section>
        );
      })}

      <Trust trust={data.trust} locale={locale} />
    </>
  );
}
