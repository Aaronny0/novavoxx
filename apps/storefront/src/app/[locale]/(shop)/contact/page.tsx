import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContactForm } from '@/components/content/contact-form';
import { PageHeading } from '@/components/catalog/page-heading';
import { alternates } from '@/lib/seo';

export async function generateMetadata({ params }: PageProps<'/[locale]/contact'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'contact' });
  return { title: t('title'), description: t('intro'), alternates: alternates('/contact', null, locale) };
}

export default async function Page({ params }: PageProps<'/[locale]/contact'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('contact');
  return (
    <div className="container-page max-w-3xl py-8 sm:py-12">
      <PageHeading title={t('title')} intro={t('intro')} />
      <ContactForm />
    </div>
  );
}
