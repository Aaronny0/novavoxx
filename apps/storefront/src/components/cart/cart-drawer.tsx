'use client';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useCart } from '@/hooks/use-cart';
import { useUi } from '@/stores/ui';
import { Dialog } from '@/components/ui/dialog';
import { CloseIcon } from '@/components/ui/icons';
import { CartLines } from './cart-lines';
import { CartTotals } from './cart-totals';

/** Panier latéral : montants issus du serveur, mis à jour après chaque action. */
export function CartDrawer() {
  const t = useTranslations('cart');
  const tc = useTranslations('common');
  const open = useUi((s) => s.cartOpen);
  const close = useUi((s) => s.closeCart);
  const { data: cart, isLoading, isError, refetch } = useCart();
  return (
    <Dialog open={open} onClose={close} side="right" label={t('drawerTitle')}>
      <div className="flex h-16 items-center justify-between border-b border-line px-5">
        <h2 className="text-lg font-semibold">
          {t('drawerTitle')} {cart?.itemCount ? <span className="text-sm font-normal text-muted">({tc('items', { count: cart.itemCount })})</span> : null}
        </h2>
        <button type="button" onClick={close} className="-mr-2 inline-flex size-10 items-center justify-center rounded-md hover:bg-frost" aria-label={tc('close')}>
          <CloseIcon />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-5">
        {isLoading ? <p className="py-10 text-center text-sm text-muted">{tc('loading')}</p> : null}
        {isError ? (
          <div className="py-10 text-center text-sm">
            <p className="text-danger">{tc('error')}</p>
            <button type="button" className="btn-secondary btn-sm mt-3" onClick={() => refetch()}>{tc('retry')}</button>
          </div>
        ) : null}
        {!isLoading && !isError && (!cart || cart.lines.length === 0) ? (
          <div className="py-16 text-center">
            <p className="text-sm text-muted">{t('empty')}</p>
            <Link href="/" onClick={close} className="btn-secondary mt-5">{t('emptyCta')}</Link>
          </div>
        ) : null}
        {cart && cart.lines.length > 0 ? <CartLines lines={cart.lines} compact /> : null}
      </div>
      {cart && cart.lines.length > 0 ? (
        <div className="border-t border-line bg-snow px-5 py-5">
          <CartTotals cart={cart} />
          {cart.hasIssues ? <p className="mt-3 text-xs font-medium text-danger">{t('hasIssues')}</p> : null}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/cart" onClick={close} className="btn-secondary">{t('viewCart')}</Link>
            {cart.hasIssues ? (
              <span className="btn-primary pointer-events-none opacity-50" aria-disabled>{t('checkout')}</span>
            ) : (
              <Link href="/checkout" onClick={close} className="btn-primary">{t('checkout')}</Link>
            )}
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
