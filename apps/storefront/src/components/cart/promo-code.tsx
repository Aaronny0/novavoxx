'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useCartMutations, type CartData } from '@/hooks/use-cart';
import { useErrorMessage } from '@/hooks/use-error-message';

export function PromoCode({ cart }: { cart: NonNullable<CartData> }) {
  const t = useTranslations('cart');
  const te = useTranslations('errors');
  const { applyCode, removeCode } = useCartMutations();
  const errorMessage = useErrorMessage();
  const [code, setCode] = useState('');
  if (cart.promotionCode) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-frost px-3 py-2.5 text-sm">
        <span className="font-medium text-navy">{t('codeApplied', { code: cart.promotionCode })}</span>
        <button type="button" onClick={() => removeCode.mutate()} className="tap text-xs font-semibold text-slate underline underline-offset-4">{t('removeCode')}</button>
        {cart.promotionError ? <p role="alert" className="mt-1 text-xs text-danger">{te.has(cart.promotionError) ? te(cart.promotionError) : cart.promotionError}</p> : null}
      </div>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (code.trim()) applyCode.mutate(code.trim(), { onSuccess: () => setCode('') });
      }}
    >
      <label htmlFor="promo" className="label">{t('promoCode')}</label>
      <div className="flex gap-2">
        <input id="promo" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="field h-10 min-w-0 uppercase pointer-coarse:h-11" autoComplete="off" aria-invalid={applyCode.isError} aria-describedby={applyCode.isError ? 'promo-err' : undefined} />
        <button type="submit" disabled={applyCode.isPending || !code.trim()} className="btn-secondary h-10 shrink-0 px-4! pointer-coarse:h-11">{t('applyCode')}</button>
      </div>
      {applyCode.isError ? <p id="promo-err" role="alert" className="mt-1.5 text-xs text-danger">{errorMessage(applyCode.error)}</p> : null}
    </form>
  );
}
