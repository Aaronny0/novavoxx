import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { RegisterForm } from '@/components/auth/register-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('registerTitle'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/register'>) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
