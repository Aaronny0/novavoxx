import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export default async function NotFound() {
  const t = await getTranslations('common');
  return (
    <main id="main" className="container-page flex min-h-[60vh] flex-col items-center justify-center py-24 text-center">
      <p className="font-display text-6xl font-bold text-glacier">404</p>
      <h1 className="mt-4 text-2xl font-semibold">{t('notFoundTitle')}</h1>
      <p className="mt-2 max-w-md text-sm text-muted">{t('notFoundText')}</p>
      <Link href="/" className="btn-primary mt-8">{t('backHome')}</Link>
    </main>
  );
}
