'use client';
import { useTranslations } from 'next-intl';
import type { ProductDetailView } from '@novavox/shared';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompareMax } from '@/hooks/use-settings';
import { useLocalLists } from '@/stores/local-lists';
import { useUi } from '@/stores/ui';
import { CompareIcon, HeartIcon, ShareIcon } from '@/components/ui/icons';
import { cx } from '@/lib/format';

/** Favoris, comparateur et partage : colonne à côté des photos, ligne sous les photos sur mobile. */
export function ProductActions({ product: p }: { product: ProductDetailView }) {
  const t = useTranslations('product');
  const tcmp = useTranslations('compare');
  const tcard = useTranslations('card');
  const wish = useWishlist();
  const compare = useLocalLists((s) => s.compare);
  const toggleCompare = useLocalLists((s) => s.toggleCompare);
  const max = useCompareMax();
  const notify = useUi((s) => s.notify);
  const inWish = wish.has(p.id);
  const inCompare = compare.includes(p.id);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: p.name, url });
      else {
        await navigator.clipboard.writeText(url);
        notify('info', t('linkCopied'));
      }
    } catch {
      // Partage annulé par la personne : rien à signaler.
    }
  }

  const item = 'group flex min-w-16 flex-col items-center gap-1 text-xs text-muted hover:text-navy';
  const circle = 'inline-flex size-11 items-center justify-center rounded-full bg-white ring-1 ring-line-strong transition group-hover:ring-navy';
  return (
    <div className="flex shrink-0 justify-center gap-6 sm:flex-col sm:gap-3">
      <button type="button" className={item} onClick={() => wish.toggle(p.id)} aria-pressed={inWish} aria-label={inWish ? t('wishlistRemove') : t('wishlistAdd')}>
        <span className={cx(circle, inWish ? 'text-danger-soft' : 'text-navy')}><HeartIcon size={18} filled={inWish} /></span>
        {t('favorite')}
      </button>
      <button type="button" className={item} aria-pressed={inCompare} aria-label={inCompare ? tcard('inCompare') : tcard('addToCompare')} onClick={() => toggleCompare(p.id, max) === 'full' && notify('info', tcmp('limit', { max }))}>
        <span className={cx(circle, inCompare ? 'bg-navy! text-white ring-navy' : 'text-navy')}><CompareIcon size={18} /></span>
        {t('compareShort')}
      </button>
      <button type="button" className={item} onClick={share}>
        <span className={cx(circle, 'text-navy')}><ShareIcon size={18} /></span>
        {t('share')}
      </button>
    </div>
  );
}
