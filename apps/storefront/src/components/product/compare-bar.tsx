'use client';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { useLocalLists } from '@/stores/local-lists';
import { CompareIcon } from '@/components/ui/icons';
import { useReservedSpace } from '@/hooks/use-reserved-space';

/** Rappel discret de la sélection du comparateur. */
export function CompareBar() {
  const t = useTranslations('compare');
  const ids = useLocalLists((s) => s.compare);
  const clear = useLocalLists((s) => s.clearCompare);
  const pathname = usePathname();
  const ref = useReservedSpace('comparebar');
  if (ids.length === 0 || pathname === '/compare' || pathname.startsWith('/checkout')) return null;
  return (
    <div ref={ref} className="fixed bottom-[calc(var(--buybar,0px)+0.75rem)] left-3 right-3 z-40 flex animate-fade-up items-center gap-2 rounded-full bg-white py-1.5 pl-4 pr-1.5 shadow-pop ring-1 ring-line sm:left-auto sm:right-4">
      <CompareIcon size={18} className="text-slate" />
      <span className="min-w-0 flex-1 text-sm font-medium leading-tight text-navy">{t('bar', { count: ids.length })}</span>
      <Link href="/compare" className="btn-primary btn-sm rounded-full">{t('open')}</Link>
      <button type="button" onClick={clear} className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-snow pointer-coarse:size-11" aria-label={t('clear')}>×</button>
    </div>
  );
}
