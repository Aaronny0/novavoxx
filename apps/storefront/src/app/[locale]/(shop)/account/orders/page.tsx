import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountShell } from '@/components/account/account-shell';
import { OrdersList } from '@/components/account/orders-list';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account');
  return { title: t('orders'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/account/orders'>) {
  setRequestLocale((await params).locale);
  return <AccountShell><OrdersList /></AccountShell>;
}
