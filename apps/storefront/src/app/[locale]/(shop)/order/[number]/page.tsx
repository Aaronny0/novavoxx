import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { OrderTracking } from '@/components/order/order-tracking';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('order');
  return { title: t('lookupTitle'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/order/[number]'>) {
  const { locale, number } = await params;
  setRequestLocale(locale);
  return (
    <div className="container-page py-8 sm:py-12">
      <Suspense>
        <OrderTracking number={number} />
      </Suspense>
    </div>
  );
}
