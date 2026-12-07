'use client';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useCart } from '@/hooks/use-cart';
import { CartLines } from './cart-lines';
import { CartTotals } from './cart-totals';
import { PromoCode } from './promo-code';

export function CartPage() {
  const t = useTranslations('cart');
  const tc = useTranslations('common');
  const { data: cart, isLoading, isFetching, isError, refetch } = useCart();
  return (
    <div className="container-page py-8 sm:py-12">
      <h1 className="mb-6 text-[clamp(1.625rem,1.2rem+1.8vw,1.875rem)] font-bold sm:mb-8">{t('title')}</h1>
      {isLoading ? <p className="text-sm text-muted">{tc('loading')}</p> : null}
      {isError ? (
        <div role="alert" className="card p-6 text-sm"><p className="text-danger">{tc('error')}</p><button type="button" onClick={() => refetch()} className="btn-secondary btn-sm mt-3">{tc('retry')}</button></div>
      ) : null}
      {!isLoading && !isError && (!cart || !cart.lines.length) ? (
        <div className="card px-6 py-16 text-center">
          <p className="text-muted">{t('empty')}</p>
          <Link href="/" className="btn-primary mt-6">{t('emptyCta')}</Link>
        </div>
      ) : null}
      {cart && cart.lines.length ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="card px-4 sm:px-6" aria-busy={isFetching}>
            {cart.hasIssues ? <p role="alert" className="mt-5 rounded-md bg-danger-soft/10 px-4 py-3 text-sm font-medium text-danger">{t('hasIssues')}</p> : null}
            <CartLines lines={cart.lines} />
          </div>
          <aside className="space-y-5 lg:sticky lg:top-36 lg:max-h-[calc(100dvh-10rem)] lg:self-start lg:overflow-y-auto lg:p-px">
            <div className="card space-y-5 p-5 sm:p-6">
              <PromoCode cart={cart} />
              <CartTotals cart={cart} />
              {cart.hasIssues ? (
                <span className="btn-primary pointer-events-none w-full opacity-50" aria-disabled>{t('checkout')}</span>
              ) : (
                <Link href="/checkout" className="btn-primary w-full">{t('checkout')}</Link>
              )}
              <p className="text-xs leading-5 text-muted">{t('serverPrices')}</p>
            </div>
            <Link href="/" className="flex min-h-11 items-center justify-center text-center text-sm font-medium text-slate hover:underline">{t('continueShopping')}</Link>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
