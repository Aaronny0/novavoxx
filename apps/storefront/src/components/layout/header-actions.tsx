'use client';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useSession } from '@/hooks/use-session';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { useUi } from '@/stores/ui';
import { BagIcon, HeartIcon, UserIcon } from '@/components/ui/icons';

export function HeaderActions() {
  const t = useTranslations('header');
  const { data: user } = useSession();
  const { data: cart } = useCart();
  const { ids } = useWishlist();
  const openCart = useUi((s) => s.openCart);
  const count = cart?.itemCount ?? 0;
  const iconBtn = 'relative inline-flex size-10 items-center justify-center rounded-md text-navy hover:bg-frost';
  return (
    <>
      <Link href={user ? '/account' : '/login'} className={`${iconBtn} sm:w-auto sm:gap-2 sm:px-2.5`}>
        <UserIcon />
        <span className="hidden text-sm font-medium xl:inline">{user ? user.firstName : t('signIn')}</span>
        <span className="sr-only xl:hidden">{user ? t('account') : t('signIn')}</span>
      </Link>
      <Link href="/wishlist" className={iconBtn}>
        <HeartIcon />
        <span className="sr-only">{t('wishlist')}</span>
        {ids.length > 0 ? <span className="absolute right-1 top-1 size-2 rounded-full bg-gold" aria-hidden /> : null}
      </Link>
      <button type="button" onClick={openCart} className={iconBtn} aria-label={t('cartCount', { count })} aria-haspopup="dialog">
        <BagIcon />
        {count > 0 ? (
          <span aria-hidden className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-navy px-1 text-[11px] font-semibold leading-5 text-white">
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </button>
    </>
  );
}
