'use client';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale, ProductCardView } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { useCartMutations } from '@/hooks/use-cart';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCompareMax } from '@/hooks/use-settings';
import { useLocalLists } from '@/stores/local-lists';
import { useUi } from '@/stores/ui';
import { HeartIcon, CompareIcon, CartIcon, SnowflakeIcon } from '@/components/ui/icons';
import { cx } from '@/lib/format';
import { Price } from './price';
import { Stars } from './stars';
import { PRODUCT_IMAGE_SIZES } from './grid';

/** Carte produit réutilisable. Aucune information essentielle ne dépend du survol. */
export function ProductCard({ product: p, priority = false }: { product: ProductCardView; priority?: boolean }) {
  const t = useTranslations('card');
  const ta = useTranslations('availability');
  const tc = useTranslations('common');
  const tcmp = useTranslations('compare');
  const locale = useLocale() as Locale;
  const wish = useWishlist();
  const { add } = useCartMutations();
  const compare = useLocalLists((s) => s.compare);
  const toggleCompare = useLocalLists((s) => s.toggleCompare);
  const max = useCompareMax();
  const notify = useUi((s) => s.notify);
  const showAdded = useUi((s) => s.showAdded);
  const inWish = wish.has(p.id);
  const inCompare = compare.includes(p.id);
  const href = { pathname: '/product/[slug]' as const, params: { slug: p.slug } };
  const unavailable = p.availability === 'out_of_stock';
  const quickAdd = p.variantCount === 1 && p.defaultVariantId && !unavailable;

  return (
    <article className="@container group relative flex flex-col overflow-hidden rounded-lg bg-white ring-1 ring-line transition-shadow duration-300 hover:shadow-card">
      <div className="relative aspect-square overflow-hidden bg-white">
        <Link href={href} tabIndex={-1} aria-hidden className="absolute inset-0">
          {p.image ? (
            <Image src={p.image.url} alt="" fill quality={90} priority={priority} sizes={PRODUCT_IMAGE_SIZES} className={cx('object-contain p-2 transition-opacity duration-300', p.secondaryImage && 'md:group-hover:opacity-0')} />
          ) : (
            <span className="flex size-full items-center justify-center text-line-strong">
              <SnowflakeIcon size={40} />
            </span>
          )}
          {p.secondaryImage ? <Image src={p.secondaryImage.url} alt="" fill sizes={PRODUCT_IMAGE_SIZES} className="hidden bg-white object-contain p-2 opacity-0 transition-opacity duration-300 md:block md:group-hover:opacity-100" /> : null}
        </Link>
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col items-start gap-1">
          {p.price.discountPercent ? (
            <>
              <span className="chip bg-danger uppercase text-white">{t('goodDeal')}</span>
              <span className="chip bg-white text-danger ring-1 ring-danger-soft">{t('off', { percent: p.price.discountPercent })}</span>
            </>
          ) : null}
          {p.isDemo ? <span className="chip bg-white/90 text-muted ring-1 ring-line">{tc('demo')}</span> : null}
        </div>
        <button
          type="button"
          onClick={() => wish.toggle(p.id)}
          aria-pressed={inWish}
          aria-label={inWish ? t('removeFromWishlist', { name: p.name }) : t('addToWishlist', { name: p.name })}
          className={cx('absolute right-2 top-2 z-10 inline-flex size-9 pointer-coarse:size-11 items-center justify-center rounded-full bg-white/90 shadow-sm ring-1 ring-line transition-colors hover:bg-white', inWish ? 'text-danger-soft' : 'text-navy')}
        >
          <HeartIcon size={18} filled={inWish} />
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-2.5 sm:p-3">
        {p.brand ? <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{p.brand.name}</p> : null}
        <h3 className="font-display text-[13px] font-semibold leading-snug text-navy">
          <Link href={href} className="line-clamp-2 after:absolute after:inset-0 after:content-[''] focus:outline-none focus-visible:underline">
            {p.name}
          </Link>
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          {p.rating.count > 0 ? (
            <>
              <Stars value={p.rating.average} label={t('rating', { value: p.rating.average.toFixed(1), count: p.rating.count })} />
              <span aria-hidden>({p.rating.count})</span>
            </>
          ) : (
            <span>{t('noReviews')}</span>
          )}
        </div>
        <Price price={p.price} locale={locale} />
        <p className={cx('text-xs font-medium', unavailable ? 'text-danger' : p.availability === 'low_stock' ? 'text-warning' : 'text-success')}>{ta(p.availability)}</p>
        <div className="relative z-10 mt-auto flex items-center gap-2 pt-1.5">
          {quickAdd ? (
            <button
              type="button"
              disabled={add.isPending}
              onClick={() => add.mutate({ variantId: p.defaultVariantId!, quantity: 1 }, { onSuccess: () => showAdded({ productId: p.id, name: p.name, imageUrl: p.image?.url, price: p.price.current }) })}
              className="btn-primary btn-sm min-w-0 flex-1 whitespace-nowrap px-2! text-[12px]! sm:px-3! sm:text-[13px]!"
            >
              <CartIcon size={16} className="hidden shrink-0 @[13rem]:block" /> {t('addToCart')}
            </button>
          ) : (
            <Link href={href} className={cx('btn-secondary btn-sm min-w-0 flex-1 whitespace-nowrap px-2! text-[12px]! sm:px-3! sm:text-[13px]!', unavailable && 'pointer-events-none opacity-50')} aria-disabled={unavailable || undefined}>
              {t('chooseOptions')}
            </Link>
          )}
          <button
            type="button"
            aria-pressed={inCompare}
            onClick={() => {
              const r = toggleCompare(p.id, max);
              if (r === 'full') notify('info', tcmp('limit', { max }));
            }}
            className={cx('hidden size-9 pointer-coarse:size-11 shrink-0 @[190px]:inline-flex items-center justify-center rounded-md ring-1 transition-colors', inCompare ? 'bg-navy text-white ring-navy' : 'text-navy ring-line-strong hover:ring-navy')}
            aria-label={`${inCompare ? t('inCompare') : t('addToCompare')} — ${p.name}`}
          >
            <CompareIcon size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}
