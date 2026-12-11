import type { Locale, PriceView } from '@novavox/shared';
import { money, cx } from '@/lib/format';

/** Prix calculé côté serveur : prix courant, ancien prix et remise réelle uniquement si une promotion s'applique. */
export function Price({ price, locale, size = 'md', offLabel }: { price: PriceView; locale: Locale; size?: 'sm' | 'md' | 'lg' | 'xl'; offLabel?: string }) {
  const big = size === 'xl' ? 'text-3xl' : size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-sm' : 'text-base';
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={cx('font-display font-bold', big, price.original ? 'text-danger' : 'text-navy')}>{money(price.current, locale)}</span>
      {price.original ? (
        <>
          <span className={cx('text-muted line-through', size === 'lg' || size === 'xl' ? 'text-lg' : 'text-xs')}>
            <span className="sr-only">—</span>
            {money(price.original, locale)}
          </span>
          {price.discountPercent ? <span className="chip bg-danger-soft/10 text-danger">{offLabel ?? `−${price.discountPercent} %`}</span> : null}
        </>
      ) : null}
    </div>
  );
}
