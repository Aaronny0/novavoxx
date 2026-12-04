import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Locale } from '@novavox/shared';
import { setRequestLocale } from 'next-intl/server';
import { getCollections } from '@/services/queries';
import { Listing } from '@/components/catalog/listing';
import { PageHeading } from '@/components/catalog/page-heading';

type Props = PageProps<'/[locale]/collection/[slug]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const c = (await getCollections(locale)).find((x) => x.slug === slug);
  return c ? { title: c.name, description: c.description } : {};
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  setRequestLocale(locale);
  const c = (await getCollections(locale)).find((x) => x.slug === slug);
  if (!c) notFound();
  return (
    <div className="container-page py-8 sm:py-10">
      <PageHeading title={c.name} intro={c.description} />
      <Listing locale={locale} searchParams={await searchParams} fixed={{ collection: c.slug }} />
    </div>
  );
}
