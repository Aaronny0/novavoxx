import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { TestPayment } from '@/components/checkout/test-payment';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('payment');
  return { title: t('testTitle'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/test-payment'>) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <TestPayment />
    </Suspense>
  );
}
