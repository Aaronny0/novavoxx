'use client';
import { useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import type { Locale, ProductCardView } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useCartMutations } from '@/hooks/use-cart';
import { useUi } from '@/stores/ui';
import { Dialog } from '@/components/ui/dialog';
import { CheckIcon, CloseIcon, SnowflakeIcon } from '@/components/ui/icons';
import { money, cx } from '@/lib/format';

/**
 * Fenêtre « Produit ajouté au panier » : confirme l'ajout, propose les produits complémentaires (même marque, autre rayon)
 * et les meilleures ventes du même rayon, chacun ajoutable en un clic, puis mène au panier.
 */
export function AddedToCart() {
  const t = useTranslations('added');
  const tc = useTranslations('common');
  const locale = useLocale() as Locale;
  const added = useUi((s) => s.added);
  const close = useUi((s) => s.closeAdded);
  const related = useQuery({
    queryKey: ['related', added?.productId],
    queryFn: () => api<{ similar: ProductCardView[]; complementary: ProductCardView[] }>('GET', `/products/${added!.productId}/related`),
    enabled: !!added,
    staleTime: 5 * 60_000,
  });
  const quick = (list: ProductCardView[] = []) => list.filter((p) => p.variantCount === 1 && p.defaultVariantId && p.availability !== 'out_of_stock');
  const complementary = quick(related.data?.complementary).slice(0, 3);
  const shown = new Set(complementary.map((p) => p.id));
  const similar = quick(related.data?.similar).filter((p) => !shown.has(p.id)).slice(0, 5);

  return (
    <Dialog open={!!added} onClose={close} side="right" label={t('title')} className="w-[94%]! max-w-md! rounded-l-[28px] bg-snow!">
      <div className="flex min-h-16 shrink-0 items-center justify-between gap-3 bg-white px-5 py-2 shadow-[0_1px_0_var(--color-line)]">
        <h2 className="flex items-center gap-2.5 font-display text-lg font-bold text-navy">
          <span className="flex size-7 items-center justify-center rounded-full bg-success/10 text-success ring-1 ring-success/40"><CheckIcon size={16} /></span>
          {t('title')}
        </h2>
        <button type="button" onClick={close} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-navy hover:bg-black/[0.05]" aria-label={tc('close')}>
          <CloseIcon size={20} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-3 sm:p-4">
        {added ? (
          <div className="flex items-center gap-4 rounded-2xl bg-white p-3 ring-1 ring-line">
            <Thumb url={added.imageUrl} size={84} />
            <div className="min-w-0">
              <p className="line-clamp-2 text-[15px] font-medium leading-snug text-navy">{added.name}</p>
              {added.variantLabel ? <p className="mt-0.5 text-xs text-muted">{added.variantLabel}</p> : null}
              <p className="mt-1.5 font-display text-lg font-bold text-holly">{money(added.price, locale)}</p>
            </div>
          </div>
        ) : null}

        {complementary.length ? <Section title={t('complete')} items={complementary} locale={locale} /> : null}
        {related.isLoading ? <p className="px-2 text-sm text-muted">{tc('loading')}</p> : null}
        {similar.length ? <Section title={t('recommended')} items={similar} locale={locale} /> : null}
      </div>

      <div className="grid shrink-0 grid-cols-[auto_1fr] items-center gap-3 bg-white px-4 py-4 sm:gap-4 sm:px-5 shadow-[0_-1px_0_var(--color-line)]">
        <button type="button" onClick={close} className="tap whitespace-nowrap text-sm font-semibold text-slate underline underline-offset-4 hover:text-navy">{t('continue')}</button>
        <Link href="/cart" onClick={close} className="flex h-12 items-center justify-center whitespace-nowrap rounded-full bg-navy px-4 text-[15px] font-semibold text-white transition-colors hover:bg-slate">{t('viewCart')}</Link>
      </div>
    </Dialog>
  );
}

function Section({ title, items, locale }: { title: string; items: ProductCardView[]; locale: Locale }) {
  return (
    <section>
      <h3 className="mb-2.5 px-1 font-display text-[17px] font-bold text-navy">{title}</h3>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white ring-1 ring-line">
        {items.map((p) => <Row key={p.id} p={p} locale={locale} />)}
      </ul>
    </section>
  );
}

function Row({ p, locale }: { p: ProductCardView; locale: Locale }) {
  const t = useTranslations('added');
  const { add } = useCartMutations();
  const close = useUi((s) => s.closeAdded);
  const [done, setDone] = useState(false);
  return (
    <li className="flex items-center gap-3 p-3">
      <Thumb url={p.image?.url} size={64} />
      <div className="min-w-0 flex-1">
        <Link href={{ pathname: '/product/[slug]', params: { slug: p.slug } }} onClick={close} className="line-clamp-2 text-sm leading-snug text-navy hover:underline">{p.name}</Link>
        <p className="mt-1 font-display text-[15px] font-bold text-holly">{money(p.price.current, locale)}</p>
      </div>
      <button
        type="button"
        disabled={add.isPending || done}
        onClick={() => add.mutate({ variantId: p.defaultVariantId!, quantity: 1 }, { onSuccess: () => setDone(true) })}
        className={cx('inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-[1.5px] transition-colors', done ? 'bg-success/10 text-success ring-success/50' : 'text-navy ring-navy hover:bg-navy hover:text-white')}
      >
        {done ? <><CheckIcon size={15} />{t('addedShort')}</> : t('add')}
      </button>
    </li>
  );
}

function Thumb({ url, size }: { url?: string; size: number }) {
  return (
    <span className="relative shrink-0 overflow-hidden rounded-xl bg-white" style={{ width: size, height: size }}>
      {url ? <Image src={url} alt="" fill sizes={`${size}px`} className="object-contain p-1" /> : <span className="flex size-full items-center justify-center text-line-strong"><SnowflakeIcon size={24} /></span>}
    </span>
  );
}
