import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContactForm } from '@/components/content/contact-form';
import { alternates } from '@/lib/seo';

export async function generateMetadata({ params }: PageProps<'/[locale]/contact'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'contact' });
  return { title: t('title'), description: t('formIntro'), alternates: alternates('/contact', null, locale) };
}

export default async function Page({ params }: PageProps<'/[locale]/contact'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('contact');
  return (
    <section className="bg-white py-8 sm:py-16">
      <div className="container-page max-w-[958px]">
        <h1 className="mb-16 text-center font-sans text-[12px] font-medium leading-none tracking-[0.5em] text-black">{t('title')}</h1>
        <ContactForm />
      </div>
    </section>
  );
}
