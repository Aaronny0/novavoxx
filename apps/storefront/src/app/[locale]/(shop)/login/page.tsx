import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { LoginForm } from '@/components/auth/login-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('loginTitle'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/login'>) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
