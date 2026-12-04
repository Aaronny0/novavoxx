import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ComparePage } from '@/components/lists/compare-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('compare');
  return { title: t('title'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/compare'>) {
  setRequestLocale((await params).locale);
  return (
    <div className="container-page py-8 sm:py-10">
      <ComparePage />
    </div>
  );
}
