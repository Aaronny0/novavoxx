'use client';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { useLocalLists } from '@/stores/local-lists';
import { CompareIcon } from '@/components/ui/icons';

/** Rappel discret de la sélection du comparateur. */
export function CompareBar() {
  const t = useTranslations('compare');
  const ids = useLocalLists((s) => s.compare);
  const clear = useLocalLists((s) => s.clearCompare);
  const pathname = usePathname();
  if (ids.length === 0 || pathname === '/compare' || pathname.startsWith('/checkout')) return null;
  return (
    <div className="fixed bottom-4 left-4 z-40 flex animate-fade-up items-center gap-2 rounded-full bg-white py-1.5 pl-4 pr-1.5 shadow-pop ring-1 ring-line">
      <CompareIcon size={18} className="text-slate" />
      <span className="text-sm font-medium text-navy">{t('bar', { count: ids.length })}</span>
      <Link href="/compare" className="btn-primary btn-sm rounded-full">{t('open')}</Link>
      <button type="button" onClick={clear} className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-snow" aria-label={t('clear')}>×</button>
    </div>
  );
}
