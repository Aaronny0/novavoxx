'use client';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import type { CartLineView, Locale } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { useCartMutations } from '@/hooks/use-cart';
import { money } from '@/lib/format';
import { Quantity } from '@/components/ui/quantity';
import { TrashIcon } from '@/components/ui/icons';

export function CartLines({ lines, compact = false, cards = false }: { lines: CartLineView[]; compact?: boolean; cards?: boolean }) {
  const t = useTranslations('cart');
  const tc = useTranslations('common');
  const locale = useLocale() as Locale;
  const { update, remove } = useCartMutations();
  return (
    <ul className={cards ? 'space-y-2 pb-3' : 'divide-y divide-line'}>
      {lines.map((l) => (
        <li key={l.variantId} className={`flex gap-3 sm:gap-4 ${cards ? 'rounded-2xl bg-black/[0.04] p-3' : 'py-4'}`}>
          <Link href={{ pathname: '/product/[slug]', params: { slug: l.slug } }} className={`relative shrink-0 overflow-hidden rounded-md bg-snow ${cards ? 'size-16 sm:size-20' : compact ? 'size-20' : 'size-20 sm:size-28'}`}>
            {l.image ? <Image src={l.image.url} alt={l.image.alt} fill sizes="112px" className="bg-white object-contain" /> : null}
          </Link>
          <div className="@container flex min-w-0 flex-1 flex-col">
            {/* Prix sous le nom quand la ligne est étroite, à droite sinon. */}
            <div className="flex flex-col gap-1 @[19rem]:flex-row @[19rem]:items-start @[19rem]:justify-between @[19rem]:gap-3">
              <div className="min-w-0">
                <Link href={{ pathname: '/product/[slug]', params: { slug: l.slug } }} className="line-clamp-2 text-sm font-semibold text-navy hover:underline pointer-coarse:min-h-10">
                  {l.name}
                </Link>
                {l.variantLabel ? <p className="mt-0.5 text-xs text-muted">{l.variantLabel}</p> : null}
                {!compact ? <p className="mt-0.5 text-xs text-muted">{l.sku}</p> : null}
              </div>
              <div className="flex shrink-0 items-baseline gap-2 @[19rem]:block @[19rem]:text-right">
                <p className="text-sm font-semibold text-navy">{money(l.lineTotal, locale)}</p>
                {l.originalUnitPrice ? <p className="text-xs text-muted line-through">{money({ amount: l.originalUnitPrice.amount * l.quantity, currency: l.originalUnitPrice.currency }, locale)}</p> : null}
              </div>
            </div>
            {l.issue ? (
              <p role="alert" className="mt-2 text-xs font-medium text-danger">
                {t(`issues.${l.issue}`, { count: l.availableQuantity })}
              </p>
            ) : null}
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
              <Quantity value={l.quantity} max={Math.max(l.availableQuantity, 1)} disabled={update.isPending || l.issue === 'unavailable'} onChange={(q) => update.mutate({ variantId: l.variantId, quantity: q })} label={`${tc('quantity')} — ${l.name}`} />
              <button type="button" onClick={() => remove.mutate(l.variantId)} className="tap inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-muted hover:bg-snow hover:text-danger">
                <TrashIcon size={16} /> <span className={cards ? 'sr-only @[17rem]:not-sr-only' : undefined}>{tc('remove')}</span>
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
