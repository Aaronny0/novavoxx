'use client';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useSession } from '@/hooks/use-session';
import { useCart } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { useUi } from '@/stores/ui';
import { CartIcon, HeartIcon, UserIcon } from '@/components/ui/icons';

export function HeaderActions() {
  const t = useTranslations('header');
  const { data: user } = useSession();
  const { data: cart } = useCart();
  const { ids } = useWishlist();
  const openCart = useUi((s) => s.openCart);
  const count = cart?.itemCount ?? 0;
  const iconBtn = 'relative inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-md text-navy hover:bg-frost min-[400px]:w-11';
  return (
    <>
      <Link href={user ? '/account' : '/login'} className={`${iconBtn} xl:w-auto! xl:gap-2 xl:px-2.5`}>
        <UserIcon />
        <span className="hidden max-w-32 truncate text-sm font-medium xl:inline">{user ? user.firstName : t('signIn')}</span>
        <span className="sr-only xl:hidden">{user ? t('account') : t('signIn')}</span>
      </Link>
      <Link href="/wishlist" className={iconBtn}>
        <HeartIcon />
        <span className="sr-only">{t('wishlist')}</span>
        {ids.length > 0 ? <span className="absolute right-1 top-1 size-2 rounded-full bg-gold" aria-hidden /> : null}
      </Link>
      <button type="button" onClick={openCart} className={`${iconBtn} rounded-full! hover:bg-black/[0.05]!`} aria-label={t('cartCount', { count })} aria-haspopup="dialog">
        <CartIcon size={22} />
        {count > 0 ? (
          <span aria-hidden className="absolute right-0 top-0 flex min-w-5 items-center justify-center rounded-full bg-navy px-1 text-[11px] font-semibold leading-5 text-white">
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </button>
    </>
  );
}
