import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountShell } from '@/components/account/account-shell';
import { ProfileSection } from '@/components/account/account-sections';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account');
  return { title: t('profile'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/account/profile'>) {
  setRequestLocale((await params).locale);
  return <AccountShell><ProfileSection /></AccountShell>;
}
