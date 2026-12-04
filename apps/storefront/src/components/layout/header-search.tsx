'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import type { CategoryNode, ProductCardView, Locale } from '@novavox/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { money } from '@/lib/format';
import { SearchIcon } from '@/components/ui/icons';

interface Suggest {
  products: ProductCardView[];
  categories: Array<Pick<CategoryNode, 'slug' | 'name'>>;
  didYouMean?: string | null;
  brands: Array<{ name: string; slug: string }>;
  popular: string[];
}

/** Recherche instantanée (combobox ARIA) : suggestions produits / catégories / marques, requêtes populaires. */
export function HeaderSearch() {
  const t = useTranslations('search');
  const th = useTranslations('header');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(q.trim()), 180);
    return () => clearTimeout(id);
  }, [q]);

  const { data, isFetching } = useQuery({
    queryKey: ['suggest', locale, debounced],
    queryFn: ({ signal }) => api<Suggest>('GET', '/search/suggest', { query: { q: debounced }, signal }),
    enabled: open,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const products = debounced.length >= 2 ? (data?.products ?? []).slice(0, 5) : [];
  const categories = debounced.length >= 2 ? (data?.categories ?? []).slice(0, 4) : [];
  const brands = debounced.length >= 2 ? (data?.brands ?? []).slice(0, 4) : [];
  const popular = debounced.length < 2 ? (data?.popular ?? []).slice(0, 6) : [];
  const options: Array<{ key: string; go: () => void }> = [
    ...products.map((p) => ({ key: `p-${p.id}`, go: () => router.push({ pathname: '/product/[slug]', params: { slug: p.slug } }) })),
    ...categories.map((c) => ({ key: `c-${c.slug}`, go: () => router.push({ pathname: '/category/[slug]', params: { slug: c.slug } }) })),
    ...brands.map((b) => ({ key: `b-${b.slug}`, go: () => router.push({ pathname: '/search', query: { brand: b.slug } }) })),
    ...popular.map((p) => ({ key: `q-${p}`, go: () => submit(p) })),
  ];

  function submit(value = q) {
    const v = value.trim();
    if (!v) return;
    setOpen(false);
    router.push({ pathname: '/search', query: { q: v } });
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    } else if (e.key === 'Enter' && active >= 0 && options[active]) {
      e.preventDefault();
      setOpen(false);
      options[active]!.go();
    }
  }

  const optId = (i: number) => `${listId}-${i}`;
  let idx = -1;
  const showPanel = open && (options.length > 0 || debounced.length >= 2);

  return (
    <div ref={box} className="relative mx-auto w-full max-w-2xl">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label htmlFor={`${listId}-input`} className="sr-only">
          {th('searchLabel')}
        </label>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            id={`${listId}-input`}
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKey}
            placeholder={th('searchPlaceholder')}
            autoComplete="off"
            role="combobox"
            aria-expanded={showPanel}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? optId(active) : undefined}
            className="h-11 w-full rounded-md border border-line-strong bg-snow pl-11 pr-4 text-[15px] placeholder:text-muted focus:border-slate focus:bg-white focus:outline-none focus:ring-2 focus:ring-glacier"
          />
        </div>
      </form>
      {showPanel ? (
        <div id={listId} role="listbox" aria-label={t('suggestions')} className="absolute inset-x-0 top-[calc(100%+6px)] z-50 max-h-[70vh] animate-fade-up overflow-auto rounded-lg bg-white p-2 shadow-pop ring-1 ring-line">
          {debounced.length >= 2 && !isFetching && !products.length && !categories.length && !brands.length ? (
            <p className="px-3 py-4 text-sm text-muted">{t('noResults', { q: debounced })}</p>
          ) : null}
          {popular.length ? <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('popular')}</p> : null}
          {popular.map((p) => {
            idx++;
            const i = idx;
            return (
              <button key={p} id={optId(i)} role="option" aria-selected={active === i} type="button" onClick={() => submit(p)} className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm ${active === i ? 'bg-frost' : 'hover:bg-snow'}`}>
                <SearchIcon size={16} className="text-muted" /> {p}
              </button>
            );
          })}
          {products.length ? <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('products')}</p> : null}
          {products.map((p) => {
            idx++;
            const i = idx;
            return (
              <Link key={p.id} id={optId(i)} role="option" aria-selected={active === i} href={{ pathname: '/product/[slug]', params: { slug: p.slug } }} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-md px-3 py-2 ${active === i ? 'bg-frost' : 'hover:bg-snow'}`}>
                <span className="relative size-11 shrink-0 overflow-hidden rounded-md bg-snow">{p.image ? <Image src={p.image.url} alt="" fill sizes="44px" className="object-cover" /> : null}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-navy">{p.name}</span>
                  {p.brand ? <span className="block text-xs text-muted">{p.brand.name}</span> : null}
                </span>
                <span className="text-sm font-semibold text-navy">{money(p.price.current, locale)}</span>
              </Link>
            );
          })}
          {categories.length ? <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('categories')}</p> : null}
          {categories.map((c) => {
            idx++;
            const i = idx;
            return (
              <Link key={c.slug} id={optId(i)} role="option" aria-selected={active === i} href={{ pathname: '/category/[slug]', params: { slug: c.slug } }} onClick={() => setOpen(false)} className={`block rounded-md px-3 py-2 text-sm ${active === i ? 'bg-frost' : 'hover:bg-snow'}`}>
                {c.name}
              </Link>
            );
          })}
          {brands.length ? <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('brands')}</p> : null}
          {brands.map((b) => {
            idx++;
            const i = idx;
            return (
              <Link key={b.slug} id={optId(i)} role="option" aria-selected={active === i} href={{ pathname: '/search', query: { brand: b.slug } }} onClick={() => setOpen(false)} className={`block rounded-md px-3 py-2 text-sm ${active === i ? 'bg-frost' : 'hover:bg-snow'}`}>
                {b.name}
              </Link>
            );
          })}
          {debounced.length >= 2 ? (
            <button type="button" onClick={() => submit()} className="mt-1 w-full rounded-md px-3 py-2.5 text-left text-sm font-semibold text-slate hover:bg-snow">
              {t('seeAllResults', { q: debounced })}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
