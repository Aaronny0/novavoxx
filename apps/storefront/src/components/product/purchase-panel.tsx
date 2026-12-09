'use client';
import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale, ProductDetailView } from '@novavox/shared';
import { useRouter } from '@/i18n/navigation';
import { useCartMutations } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompareMax } from '@/hooks/use-settings';
import { useSession } from '@/hooks/use-session';
import { useLocalLists } from '@/stores/local-lists';
import { useUi } from '@/stores/ui';
import { api } from '@/services/api-client';
import { Quantity } from '@/components/ui/quantity';
import { CompareIcon, HeartIcon, TruckIcon } from '@/components/ui/icons';
import { formatDate, money, cx } from '@/lib/format';
import { addBusinessDays } from '@/lib/delivery';
import { Price } from './price';
import { MobileBuyBar } from './mobile-buy-bar';

/**
 * Sélection de variante sans rechargement : prix, stock, SKU et images suivent la combinaison choisie.
 * Les options sans variante disponible pour la sélection courante sont désactivées.
 */
export function PurchasePanel({ product: p, onVariantImage }: { product: ProductDetailView; onVariantImage?: (imageId: string | undefined) => void }) {
  const t = useTranslations('product');
  const ta = useTranslations('availability');
  const tc = useTranslations('common');
  const tcmp = useTranslations('compare');
  const tcard = useTranslations('card');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const { add } = useCartMutations();
  const wish = useWishlist();
  const { data: user } = useSession();
  const notify = useUi((s) => s.notify);
  const showAdded = useUi((s) => s.showAdded);
  const compare = useLocalLists((s) => s.compare);
  const toggleCompare = useLocalLists((s) => s.toggleCompare);
  const max = useCompareMax();

  const initial = useMemo(() => {
    const v = p.variants.find((x) => x.availability !== 'out_of_stock') ?? p.variants[0];
    return Object.fromEntries(Object.entries(v?.axes ?? {}).map(([k, x]) => [k, x.value]));
  }, [p.variants]);
  const [sel, setSel] = useState<Record<string, string>>(initial);
  const [qty, setQty] = useState(1);
  const [buyRow, setBuyRow] = useState<HTMLDivElement | null>(null);

  const variant = p.variants.find((v) => p.variantAxes.every((a) => v.axes[a.code]?.value === sel[a.code])) ?? (p.variantAxes.length === 0 ? p.variants[0] : undefined);
  useEffect(() => onVariantImage?.(variant?.imageIds[0]), [variant, onVariantImage]);
  useEffect(() => {
    if (user) api('POST', `/account/history/${p.id}`).catch(() => undefined);
  }, [user, p.id]);

  const optionState = (code: string, value: string) => {
    const candidate = { ...sel, [code]: value };
    const matches = p.variants.filter((v) => Object.entries(candidate).every(([k, val]) => v.axes[k]?.value === val));
    if (!matches.length) return 'none';
    return matches.some((m) => m.availability !== 'out_of_stock') ? 'ok' : 'oos';
  };

  const canBuy = !!variant && variant.availability !== 'out_of_stock';
  // Sur commande : pas de stock physique, même plafond que le panier (999).
  const maxQty = !variant ? 1 : variant.availability === 'made_to_order' ? 999 : Math.max(1, Math.min(variant.availableQuantity, 999));
  const inWish = wish.has(p.id);
  const inCompare = compare.includes(p.id);
  const now = new Date();

  function addToCart(then: 'drawer' | 'checkout') {
    if (!variant) return;
    add.mutate(
      { variantId: variant.id, quantity: qty },
      { onSuccess: () => (then === 'checkout' ? router.push('/checkout') : showAdded({ productId: p.id, name: p.name, imageUrl: (p.images.find((i) => variant.imageIds.includes(i.id)) ?? p.images[0])?.url, price: variant.price.current })) },
    );
  }

  return (
    <div className="space-y-6">
      <div>
        {variant ? <Price price={variant.price} locale={locale} size="lg" /> : <Price price={p.variants[0]!.price} locale={locale} size="lg" />}
        <p className="mt-1.5 text-xs text-muted">{t('taxInfo', { tax: (variant ?? p.variants[0])!.price.taxIncluded ? tc('taxIncluded') : tc('taxExcluded') })}</p>
        {variant?.price.promotionEndsAt ? <p className="mt-1 text-xs font-medium text-danger">{variant.price.promotionLabel} · {t('promoEnds', { date: formatDate(variant.price.promotionEndsAt, locale) })}</p> : null}
        {variant?.price.isConverted ? <p className="mt-1 text-xs text-muted">{tc('convertedNotice', { currency: variant.price.chargeCurrency })}</p> : null}
      </div>

      {p.variantAxes.map((axis) => (
        <fieldset key={axis.code}>
          <legend className="mb-2.5 text-sm">
            <span className="font-semibold text-navy">{axis.name}</span>
            {sel[axis.code] ? <span className="text-muted"> : {axis.options.find((o) => o.value === sel[axis.code])?.label}</span> : null}
          </legend>
          <div className="flex flex-wrap gap-2">
            {axis.options.map((o) => {
              const state = optionState(axis.code, o.value);
              const active = sel[axis.code] === o.value;
              return (
                <label
                  key={o.value}
                  className={cx(
                    'tap relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm ring-1 transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-slate',
                    active ? 'bg-navy text-white ring-navy' : 'bg-white text-ink ring-line-strong hover:ring-navy',
                    state === 'none' && 'cursor-not-allowed opacity-35',
                    state === 'oos' && !active && 'text-muted line-through',
                  )}
                >
                  <input type="radio" className="sr-only" name={axis.code} value={o.value} checked={active} disabled={state === 'none'} onChange={() => setSel((s) => ({ ...s, [axis.code]: o.value }))} />
                  {o.swatch ? <span aria-hidden className="size-4 rounded-full ring-1 ring-line-strong" style={{ background: o.swatch }} /> : null}
                  {o.label}
                  {state === 'oos' ? <span className="sr-only">({ta('out_of_stock')})</span> : null}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div aria-live="polite" className="text-sm">
        {!variant ? (
          <p className="font-medium text-danger">{t('unavailable')}</p>
        ) : (
          <p className={cx('font-medium', variant.availability === 'out_of_stock' ? 'text-danger' : variant.availability === 'low_stock' ? 'text-warning' : 'text-success')}>
            {variant.availability === 'low_stock' ? ta('onlyLeft', { count: variant.availableQuantity }) : ta(variant.availability)}
            <span className="ml-2 font-normal text-muted">{t('sku', { sku: variant.sku })}</span>
          </p>
        )}
      </div>

      <div ref={setBuyRow} className="flex flex-wrap items-center gap-3">
        <Quantity value={qty} max={maxQty} onChange={setQty} disabled={!canBuy} />
        <button type="button" disabled={!canBuy || add.isPending} onClick={() => addToCart('drawer')} className="btn-primary min-w-40 flex-1">
          {add.isPending ? t('adding') : t('addToCart')}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <button type="button" disabled={!canBuy || add.isPending} onClick={() => addToCart('checkout')} className="btn-gold col-span-2 sm:flex-1">
          {t('buyNow')}
        </button>
        <button type="button" onClick={() => wish.toggle(p.id)} aria-pressed={inWish} className="btn-secondary h-auto! min-h-11 px-3! py-1.5 text-center text-[13px]! leading-tight sm:px-5! sm:text-sm!">
          <HeartIcon size={18} filled={inWish} className={cx('shrink-0', inWish && 'text-danger-soft')} /> {inWish ? t('wishlistRemove') : t('wishlistAdd')}
        </button>
        <button
          type="button"
          aria-pressed={inCompare}
          onClick={() => toggleCompare(p.id, max) === 'full' && notify('info', tcmp('limit', { max }))}
          className={cx('btn-secondary h-auto! min-h-11 px-3! py-1.5 text-center text-[13px]! leading-tight sm:px-5! sm:text-sm!', inCompare && 'ring-navy')}
        >
          <CompareIcon size={18} className="shrink-0" /> {inCompare ? tcard('inCompare') : tcard('addToCompare')}
        </button>
      </div>

      <div className="rounded-lg bg-white p-4 ring-1 ring-line">
        {p.delivery ? (
          <div className="flex gap-3 text-sm">
            <TruckIcon className="mt-0.5 shrink-0 text-slate" />
            <div className="space-y-1">
              <p className="font-medium text-navy">{t('delivery', { from: formatDate(addBusinessDays(now, p.delivery.minDays), locale, { weekday: 'short', day: 'numeric', month: 'short' }), to: formatDate(addBusinessDays(now, p.delivery.maxDays), locale, { weekday: 'short', day: 'numeric', month: 'short' }) })}</p>
              <p className="text-muted">{t('deliveryFrom', { price: money(p.delivery.fromPrice, locale) })}{p.delivery.freeOver ? ` · ${t('deliveryFree', { price: money(p.delivery.freeOver, locale) })}` : ''}</p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">{t('deliveryUnavailable')}</p>
        )}
      </div>

      <MobileBuyBar
        anchor={buyRow}
        price={<Price price={(variant ?? p.variants[0])!.price} locale={locale} size="sm" />}
        label={add.isPending ? t('adding') : canBuy ? t('addToCart') : variant ? ta(variant.availability) : t('unavailable')}
        disabled={!canBuy || add.isPending}
        onAdd={() => addToCart('drawer')}
      />
    </div>
  );
}
