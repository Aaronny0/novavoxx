'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import type { ProductCardView } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useCart } from '@/hooks/use-cart';
import { CheckoutStepper } from '@/components/checkout/checkout-stepper';
import { ProductRail } from '@/components/product/product-rail';
import { CartLines } from './cart-lines';
import { CartTotals } from './cart-totals';
import { PromoCode } from './promo-code';

/** Première étape du tunnel : détail du panier, récapitulatif, puis « Choisir ma livraison ». */
export function CartPage() {
  const t = useTranslations('cart');
  const tc = useTranslations('common');
  const { data: cart, isLoading, isFetching, isError, refetch } = useCart();
  const first = cart?.lines[0]?.productId;
  const inCart = new Set(cart?.lines.map((l) => l.productId));
  const related = useQuery({
    queryKey: ['related', first],
    queryFn: () => api<{ similar: ProductCardView[]; complementary: ProductCardView[] }>('GET', `/products/${first}/related`),
    enabled: !!first,
    staleTime: 5 * 60_000,
  });
  const recommended = [...(related.data?.complementary ?? []), ...(related.data?.similar ?? [])].filter((p) => !inCart.has(p.id)).slice(0, 12);
  return (
    <div className="container-page py-6 sm:py-10">
      {cart && cart.lines.length ? <CheckoutStepper current={0} /> : null}
      <h1 className="mb-6 text-[clamp(1.625rem,1.2rem+1.8vw,1.875rem)] font-bold sm:mb-8">
        {t('detailTitle')} {cart?.itemCount ? <span className="text-base font-medium text-muted">({tc('items', { count: cart.itemCount })})</span> : null}
      </h1>
      {isLoading ? <p className="text-sm text-muted">{tc('loading')}</p> : null}
      {isError ? (
        <div role="alert" className="card p-6 text-sm"><p className="text-danger">{tc('error')}</p><button type="button" onClick={() => refetch()} className="btn-secondary btn-sm mt-3">{tc('retry')}</button></div>
      ) : null}
      {!isLoading && !isError && (!cart || !cart.lines.length) ? (
        <div className="card px-6 py-16 text-center">
          <p className="text-muted">{t('empty')}</p>
          <Link href="/" className="btn-primary mt-6 rounded-full!">{t('emptyCta')}</Link>
        </div>
      ) : null}
      {cart && cart.lines.length ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="card rounded-2xl! px-4 sm:px-6" aria-busy={isFetching}>
            {cart.hasIssues ? <p role="alert" className="mt-5 rounded-md bg-danger-soft/10 px-4 py-3 text-sm font-medium text-danger">{t('hasIssues')}</p> : null}
            <CartLines lines={cart.lines} />
          </div>
          <aside className="space-y-4 lg:sticky lg:top-36 lg:self-start">
            <div className="card space-y-5 rounded-2xl! p-5 sm:p-6">
              <h2 className="text-lg font-bold">{t('summary', { count: cart.itemCount })}</h2>
              <CartTotals cart={cart} />
              {cart.hasIssues ? (
                <span className="flex h-12 w-full items-center justify-center rounded-full bg-navy text-[15px] font-semibold text-white opacity-50" aria-disabled>{t('chooseDelivery')}</span>
              ) : (
                <Link href="/checkout" className="flex h-12 w-full items-center justify-center rounded-full bg-navy text-[15px] font-semibold text-white transition-colors hover:bg-slate">{t('chooseDelivery')}</Link>
              )}
            </div>
            <div className="card rounded-2xl! p-5 sm:p-6"><PromoCode cart={cart} /></div>
            <Link href="/" className="flex min-h-11 items-center justify-center text-center text-sm font-semibold text-slate underline underline-offset-4 hover:text-navy">{t('continueShopping')}</Link>
          </aside>
        </div>
      ) : null}
      {recommended.length ? (
        <section className="mt-10 sm:mt-14">
          <h2 className="mb-4 text-xl font-bold sm:text-2xl">{t('recommended')}</h2>
          <ProductRail products={recommended} />
        </section>
      ) : null}
    </div>
  );
}
