import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { VerifyEmail } from '@/components/auth/password-reset';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('verifyTitle'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/verify-email'>) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <VerifyEmail />
    </Suspense>
  );
}
