'use client';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Locale, ProductCardView, ProductListView } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useSession } from '@/hooks/use-session';
import { useWishlist } from '@/hooks/use-wishlist';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useUi } from '@/stores/ui';
import { useLocalLists } from '@/stores/local-lists';
import { ProductCard } from '@/components/product/product-card';
import { ProductGrid } from '@/components/product/product-grid';
import { PRODUCT_GRID } from '@/components/product/grid';
import { cx } from '@/lib/format';

interface ListItem { productId: string; addedAt: string; priceChange: number; priceChangePercent: number; product: ProductCardView | null; unavailable: boolean }
interface WishList { id: string; name: string; isDefault: boolean; items: ListItem[] }

export function WishlistPage() {
  const t = useTranslations('wishlist');
  const tc = useTranslations('common');
  const { data: user, isLoading } = useSession();
  if (isLoading) return <p className="text-sm text-muted">{tc('loading')}</p>;
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight text-navy">{t('title')}</h1>
      {user ? <RemoteWishlist /> : <GuestWishlist />}
    </div>
  );
}

function GuestWishlist() {
  const t = useTranslations('wishlist');
  const ta = useTranslations('auth');
  const ids = useLocalLists((s) => s.guestWishlist);
  const { data } = useQuery({
    queryKey: ['products', 'ids', ids],
    queryFn: () => api<ProductListView>('GET', '/products', { query: { ids: ids.join(','), pageSize: 100 } }),
    enabled: ids.length > 0,
  });
  // L'API ignore les produits non publiés : on conserve l'ordre d'ajout local.
  const ordered = ids.map((id) => data?.items.find((p) => p.id === id)).filter((p): p is ProductCardView => !!p).reverse();
  return (
    <>
      <p className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-frost px-4 py-3 text-sm text-slate">
        {t('guestNotice')}
        <Link href={{ pathname: '/login', query: { next: '/wishlist' } }} className="tap link inline-flex items-center font-semibold">{ta('login')}</Link>
      </p>
      <div className="mt-8">{ids.length === 0 ? <Empty /> : <ProductGrid products={ordered} cols="wide" />}</div>
    </>
  );
}

function Empty() {
  const t = useTranslations('wishlist');
  const tc = useTranslations('common');
  return (
    <div className="card p-10 text-center">
      <p className="text-muted">{t('empty')}</p>
      <Link href="/" className="btn-primary mt-5 inline-flex">{tc('backHome')}</Link>
    </div>
  );
}

function RemoteWishlist() {
  const t = useTranslations('wishlist');
  const tc = useTranslations('common');
  const locale = useLocale() as Locale;
  const qc = useQueryClient();
  const notify = useUi((s) => s.notify);
  const errorMessage = useErrorMessage();
  const { toggle } = useWishlist();
  const [active, setActive] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const { data: lists } = useQuery({ queryKey: ['wishlist', 'lists', locale], queryFn: () => api<WishList[]>('GET', '/wishlist') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['wishlist'] });
  const opts = { onSuccess: refresh, onError: (e: unknown) => notify('error', errorMessage(e)) };
  const create = useMutation({ mutationFn: (name: string) => api<{ id: string }>('POST', '/wishlist/lists', { body: { name } }), ...opts, onSuccess: (l) => { setNewName(''); setActive(l?.id ?? null); refresh(); } });
  const rename = useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => api('PATCH', `/wishlist/lists/${id}`, { body: { name } }), ...opts });
  const del = useMutation({ mutationFn: (id: string) => api('DELETE', `/wishlist/lists/${id}`), ...opts, onSuccess: () => { setActive(null); refresh(); } });
  const move = useMutation({ mutationFn: (b: { productId: string; fromListId: string; toListId: string }) => api('POST', '/wishlist/items/move', { body: b }), ...opts });
  const removeFrom = useMutation({ mutationFn: ({ productId, listId }: { productId: string; listId: string }) => api('DELETE', `/wishlist/items/${productId}`, { query: { listId } }), ...opts });

  if (!lists) return <p className="mt-6 text-sm text-muted">{tc('loading')}</p>;
  const current = lists.find((l) => l.id === active) ?? lists[0]!;
  const others = lists.filter((l) => l.id !== current.id);

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside aria-label={t('lists')}>
        <h2 className="eyebrow mb-3">{t('lists')}</h2>
        <ul className="space-y-1">
          {lists.map((l) => (
            <li key={l.id}>
              <button type="button" onClick={() => setActive(l.id)} aria-current={l.id === current.id ? 'true' : undefined} className={cx('flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm pointer-coarse:min-h-11', l.id === current.id ? 'bg-navy text-white' : 'hover:bg-frost')}>
                <span className="truncate">{l.isDefault ? t('default') : l.name}</span>
                <span className="text-xs opacity-75">{l.items.length}</span>
              </button>
            </li>
          ))}
        </ul>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newName.trim()) create.mutate(newName.trim()); }}>
          <label htmlFor="new-list" className="sr-only">{t('listName')}</label>
          <input id="new-list" className="field h-10" placeholder={t('newList')} value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} />
          <button type="submit" className="btn-secondary btn-sm tap shrink-0" aria-label={t('newList')} disabled={!newName.trim()}>+</button>
        </form>
      </aside>

      <section aria-labelledby="list-title" className="@container min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="list-title" className="text-lg font-semibold">{current.isDefault ? t('default') : current.name}</h2>
          {!current.isDefault ? (
            <div className="flex gap-2">
              <button type="button" className="btn-ghost btn-sm" onClick={() => { const name = window.prompt(t('listName'), current.name)?.trim(); if (name) rename.mutate({ id: current.id, name }); }}>{t('rename')}</button>
              <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => window.confirm(t('confirmDeleteList', { name: current.name })) && del.mutate(current.id)}>{t('deleteList')}</button>
            </div>
          ) : null}
        </div>
        {current.items.length === 0 ? <Empty /> : (
          <ul className={cx(PRODUCT_GRID, 'gap-y-8!')}>
            {current.items.map((it) => (
              <li key={it.productId} className="flex min-w-0 flex-col gap-2">
                {it.product ? <ProductCard product={it.product} /> : <div className="card grid aspect-square place-items-center p-4 text-center text-sm text-muted">{t('unavailable')}</div>}
                {it.unavailable && it.product ? <p className="text-xs font-medium text-danger">{t('unavailable')}</p> : null}
                {it.priceChange < 0 ? <p className="text-xs font-medium text-success">{t('priceDown', { percent: -it.priceChangePercent })}</p> : null}
                {it.priceChange > 0 ? <p className="text-xs text-muted">{t('priceUp', { percent: it.priceChangePercent })}</p> : null}
                <div className="flex flex-wrap gap-2">
                  {others.length ? (
                    <select aria-label={t('moveTo')} className="field h-9 min-w-0 flex-1 text-xs pointer-coarse:h-11" value="" onChange={(e) => e.target.value && move.mutate({ productId: it.productId, fromListId: current.id, toListId: e.target.value })}>
                      <option value="">{t('moveTo')}</option>
                      {others.map((o) => <option key={o.id} value={o.id}>{o.isDefault ? t('default') : o.name}</option>)}
                    </select>
                  ) : null}
                  <button type="button" className="btn-ghost btn-sm" onClick={() => (lists.length === 1 ? toggle(it.productId) : removeFrom.mutate({ productId: it.productId, listId: current.id }))}>{tc('remove')}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
