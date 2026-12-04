import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ForgotPasswordForm } from '@/components/auth/password-reset';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('forgotTitle'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/forgot-password'>) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <ForgotPasswordForm />
    </Suspense>
  );
}
