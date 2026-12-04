import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountShell } from '@/components/account/account-shell';
import { AccountOrder } from '@/components/account/orders-list';

export async function generateMetadata({ params }: PageProps<'/[locale]/account/orders/[number]'>): Promise<Metadata> {
  const t = await getTranslations('order');
  const { number } = await params;
  return { title: t.has('title') ? t('title', { number }) : number, robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/account/orders/[number]'>) {
  const { locale, number } = await params;
  setRequestLocale(locale);
  return <AccountShell><AccountOrder number={decodeURIComponent(number)} /></AccountShell>;
}
