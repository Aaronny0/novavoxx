import type { CategoryNode, Locale, ProductCardView } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { apiGet } from '@/services/api-server';
import type { TrustView } from '@/services/queries';
import { localizeContentUrl } from '@/lib/paths';
import { Hero, type HeroCampaign } from '@/components/home/hero';
import { CategoryGrid } from '@/components/home/category-grid';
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

/** Visuels du carrousel (texte intégré à l'image), affichés après les campagnes administrées. */
const IMAGE_SLIDES: HeroCampaign[] = [
  'Envío rápido — Recibe tus compras a tiempo',
  'Navidad — Sets de regalo, listos para sorprender',
  'Navidad — Informática y tech, regalos para amantes de la tecnología',
  'Navidad — Moda de invierno, encuentra el look perfecto para regalar',
  'Navidad — Informática y tech, regalos para amantes de la tecnología',
  'Navidad — Hasta -50 %, regalos para todos',
  'Ofertas de Navidad — Hasta -40 % en tech, regalos que sorprenden',
].map((title, i) => ({ id: `slide-${i + 1}`, title, imageUrl: `/hero/slide-${i + 1}.jpg`, imageAlt: title, imageOnly: true, primaryHref: null, secondaryHref: null }));

const SECTION_LINKS: Record<string, '/new' | '/best-sellers' | '/promotions'> = { NEW_ARRIVALS: '/new', BEST_SELLERS: '/best-sellers', PROMOTIONS: '/promotions' };

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const [data, t, tc] = await Promise.all([apiGet<HomeData>('/content/home', { locale, revalidate: 60, tags: ['home'] }), getTranslations('home'), getTranslations('common')]);
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'NOVAVOX', url: `${SITE_URL}/${locale}`, potentialAction: { '@type': 'SearchAction', target: `${SITE_URL}/${locale}/${locale === 'fr' ? 'recherche' : 'buscar'}?q={q}`, 'query-input': 'required name=q' } }} />
      <Hero
        campaigns={[...data.campaigns.map((c) => ({ ...c, primaryHref: localizeContentUrl(c.primaryUrl, locale), secondaryHref: localizeContentUrl(c.secondaryUrl, locale) })), ...IMAGE_SLIDES]}
      />

      {data.categories.length ? <CategoryGrid title={t('categoriesTitle')} categories={data.categories} /> : null}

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
