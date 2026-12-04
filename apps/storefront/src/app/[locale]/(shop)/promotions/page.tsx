import type { Metadata } from 'next';
import type { Locale } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Listing } from '@/components/catalog/listing';
import { PageHeading } from '@/components/catalog/page-heading';
import { alternates } from '@/lib/seo';

export async function generateMetadata({ params }: PageProps<'/[locale]/promotions'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'catalog' });
  return { title: t('promotionsTitle'), alternates: alternates('/promotions', null, locale) };
}

export default async function Page({ params, searchParams }: PageProps<'/[locale]/promotions'>) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations('catalog');
  const sp = await searchParams;
  return (
    <div className="container-page py-8 sm:py-10">
      <PageHeading title={t('promotionsTitle')} intro={t('promotionsIntro')} />
      <Listing locale={locale} searchParams={sp} fixed={{ ...{ onSale: 'true', sort: 'promotions' }, ...(typeof sp.sort === 'string' ? { sort: sp.sort } : {}) }} hide={['onSale']} />
    </div>
  );
}
