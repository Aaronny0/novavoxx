import type { Metadata } from 'next';
import type { Locale } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getMarkets } from '@/services/queries';
import { currentMarket } from '@/services/api-server';
import { CheckoutForm } from '@/components/checkout/checkout-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('checkout');
  return { title: t('title'), robots: { index: false } };
}

export default async function CheckoutPage({ params }: PageProps<'/[locale]/checkout'>) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const [markets, code, t] = await Promise.all([getMarkets(locale), currentMarket(), getTranslations('checkout')]);
  const market = markets.find((m) => m.code === code) ?? markets.find((m) => m.isDefault) ?? markets[0];
  return (
    <div className="container-page py-8 sm:py-12">
      <h1 className="mb-8 text-3xl font-bold">{t('title')}</h1>
      <CheckoutForm countries={market?.countryCodes ?? []} />
    </div>
  );
}
