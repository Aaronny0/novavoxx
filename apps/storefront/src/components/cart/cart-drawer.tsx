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
    <Dialog open={open} onClose={close} side="right" label={t('drawerTitle')} className="w-[88%]! rounded-l-[28px]">
      <div className="flex min-h-16 shrink-0 items-center justify-between gap-3 px-5 py-2">
        <h2 className="font-display text-xl font-bold text-black">
          {t('drawerTitle')} {cart?.itemCount ? <span className="inline-block text-[13px] font-medium text-stone">({tc('items', { count: cart.itemCount })})</span> : null}
        </h2>
        <button type="button" onClick={close} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-black hover:bg-black/[0.09]" aria-label={tc('close')}>
          <CloseIcon size={18} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col short:overflow-y-auto">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 short:flex-none short:overflow-visible">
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
            <Link href="/" onClick={close} className="btn-secondary mt-5 rounded-full!">{t('emptyCta')}</Link>
          </div>
        ) : null}
        {cart && cart.lines.length > 0 ? <CartLines lines={cart.lines} compact cards /> : null}
      </div>
      {cart && cart.lines.length > 0 ? (
        <div className="mx-3 mb-3 shrink-0 rounded-3xl bg-black/[0.04] p-4">
          <CartTotals cart={cart} />
          {cart.hasIssues ? <p className="mt-3 text-xs font-medium text-danger">{t('hasIssues')}</p> : null}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/cart" onClick={close} className="btn-secondary h-auto! min-h-11 rounded-full! px-3! py-1.5 text-center leading-tight text-black!">{t('viewCart')}</Link>
            {cart.hasIssues ? (
              <span className="btn-primary pointer-events-none rounded-full! bg-carbon! opacity-50" aria-disabled>{t('checkout')}</span>
            ) : (
              <Link href="/checkout" onClick={close} className="btn-primary h-auto! min-h-11 rounded-full! bg-carbon! py-1.5 text-center leading-tight hover:bg-graphite!">{t('checkout')}</Link>
            )}
          </div>
        </div>
      ) : null}
      </div>
    </Dialog>
  );
}
