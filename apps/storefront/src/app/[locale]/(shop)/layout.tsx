import type { Locale } from '@novavox/shared';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AnnouncementBar } from '@/components/layout/announcement-bar';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { HideOnAuth } from '@/components/layout/hide-on-auth';
import { CartDrawer } from '@/components/cart/cart-drawer';
import { CompareBar } from '@/components/product/compare-bar';
import { CatalogSoon } from '@/components/home/catalog-soon';
import { API_MISSING } from '@/lib/api-availability';

export default async function ShopLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations('common');
  return (
    <>
      <a href="#main" className="sr-only z-[90] rounded-md bg-navy px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        {t('skipToContent')}
      </a>
      <AnnouncementBar locale={locale} />
      <Header locale={locale} />
      <main id="main" tabIndex={-1} className="focus:outline-none">
        {API_MISSING ? <CatalogSoon /> : children}
      </main>
      <HideOnAuth>
        <Footer locale={locale} />
      </HideOnAuth>
      <CartDrawer />
      <CompareBar />
    </>
  );
}
