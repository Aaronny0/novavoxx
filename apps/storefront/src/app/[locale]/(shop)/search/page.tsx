import type { Metadata } from 'next';
import type { Locale } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Listing } from '@/components/catalog/listing';
import { PageHeading } from '@/components/catalog/page-heading';

type Props = PageProps<'/[locale]/search'>;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = (await searchParams).q;
  const t = await getTranslations('search');
  return { title: typeof q === 'string' && q ? t('title', { q }) : t('titleEmpty'), robots: { index: false, follow: true } };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 120) : '';
  const t = await getTranslations('search');
  return (
    <div className="container-page py-8 sm:py-10">
      <PageHeading title={q ? t('title', { q }) : t('titleEmpty')} />
      {q.length === 1 ? <p className="mb-6 text-sm text-muted">{t('minChars')}</p> : null}
      <Listing locale={locale} searchParams={sp} />
    </div>
  );
}
