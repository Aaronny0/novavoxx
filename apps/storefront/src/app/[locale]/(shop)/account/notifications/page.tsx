import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountShell } from '@/components/account/account-shell';
import { NotificationsSection } from '@/components/account/account-sections';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account');
  return { title: t('notifications'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/account/notifications'>) {
  setRequestLocale((await params).locale);
  return <AccountShell><NotificationsSection /></AccountShell>;
}
