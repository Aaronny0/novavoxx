import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountShell } from '@/components/account/account-shell';
import { AccountDashboard } from '@/components/account/dashboard';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account');
  return { title: t('title'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/account'>) {
  setRequestLocale((await params).locale);
  return <AccountShell><AccountDashboard /></AccountShell>;
}
