import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountShell } from '@/components/account/account-shell';
import { MyReviewsSection } from '@/components/account/account-sections';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account');
  return { title: t('reviews'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/account/reviews'>) {
  setRequestLocale((await params).locale);
  return <AccountShell><MyReviewsSection /></AccountShell>;
}
