import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { WishlistPage } from '@/components/lists/wishlist-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('wishlist');
  return { title: t('title'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/wishlist'>) {
  setRequestLocale((await params).locale);
  return (
    <div className="container-page py-8 sm:py-10">
      <WishlistPage />
    </div>
  );
}
