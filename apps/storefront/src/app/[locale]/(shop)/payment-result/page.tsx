import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PaymentResult } from '@/components/checkout/payment-result';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('payment');
  return { title: t('resultTitle'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/payment-result'>) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <PaymentResult />
    </Suspense>
  );
}
