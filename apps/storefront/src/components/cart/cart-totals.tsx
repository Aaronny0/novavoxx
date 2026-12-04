'use client';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@novavox/shared';
import type { CartData } from '@/hooks/use-cart';
import { money } from '@/lib/format';

export function CartTotals({ cart, shipping }: { cart: NonNullable<CartData>; shipping?: { amount: number; currency: string } | null }) {
  const t = useTranslations('cart');
  const tc = useTranslations('common');
  const tk = useTranslations('checkout');
  const locale = useLocale() as Locale;
  const ship = shipping ?? cart.shippingEstimate ?? null;
  const total = ship && shipping ? { amount: cart.total.amount - (cart.shippingEstimate?.amount ?? 0) + ship.amount, currency: cart.total.currency } : cart.total;
  const row = 'flex justify-between text-sm';
  return (
    <dl className="space-y-2.5">
      <div className={row}>
        <dt className="text-muted">{t('subtotal')}</dt>
        <dd className="font-medium text-ink">{money(cart.subtotal, locale)}</dd>
      </div>
      {cart.appliedPromotions.map((p) => (
        <div key={p.label} className={row}>
          <dt className="text-success">{p.label}</dt>
          <dd className="font-medium text-success">−{money(p.amount, locale)}</dd>
        </div>
      ))}
      <div className={row}>
        <dt className="text-muted">{t('shippingEstimate')}</dt>
        <dd className="text-ink">{ship ? (ship.amount === 0 ? <span className="font-medium text-success">{tk('free')}</span> : money(ship, locale)) : <span className="text-muted">{t('shippingAtCheckout')}</span>}</dd>
      </div>
      <div className="flex items-baseline justify-between border-t border-line pt-3">
        <dt className="font-display text-base font-semibold text-navy">{ship ? t('total') : t('estimatedTotal')}</dt>
        <dd className="font-display text-lg font-bold text-navy">{money(total, locale)}</dd>
      </div>
      <div className="flex justify-between text-xs text-muted">
        <dt>{cart.taxIncluded ? t('tax') : t('taxExcl')}</dt>
        <dd>{money(cart.tax, locale)}</dd>
      </div>
      {cart.chargeTotal && cart.chargeTotal.currency !== cart.total.currency ? <p className="text-xs text-muted">{tc('convertedNotice', { currency: cart.chargeTotal.currency })}</p> : null}
    </dl>
  );
}
