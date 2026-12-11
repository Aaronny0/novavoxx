'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import type { CategoryNode, ProductCardView, Locale } from '@novavox/shared';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { money } from '@/lib/format';
import { ChevronDown, SearchIcon } from '@/components/ui/icons';

interface Suggest {
  products: ProductCardView[];
  categories: Array<Pick<CategoryNode, 'slug' | 'name'>>;
  didYouMean?: string | null;
  brands: Array<{ name: string; slug: string }>;
  popular: string[];
  trending: ProductCardView[];
  newest: ProductCardView[];
}

/** Recherche instantanée (combobox ARIA) : résultats pendant la frappe, et toujours des tendances et des nouveautés à explorer. */
export function HeaderSearch({ categories: scopes = [] }: { categories?: Array<{ slug: string; name: string }> }) {
  const t = useTranslations('search');
  const th = useTranslations('header');
  const tn = useTranslations('nav');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('');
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

  const typed = debounced.length >= 2;
  const products = typed ? (data?.products ?? []).slice(0, 6) : [];
  const categories = typed ? (data?.categories ?? []) : [];
  const brands = typed ? (data?.brands ?? []) : [];
  const noResults = typed && !isFetching && !products.length && !categories.length && !brands.length;
  const popular = !typed || noResults ? (data?.popular ?? []) : [];
  // Pendant la frappe, une seule rangée de tendances sous les résultats ; sinon les deux rangées complètes.
  const found = typed && !noResults;
  const trending = (data?.trending ?? []).slice(0, found ? 4 : 8);
  const newest = found ? [] : (data?.newest ?? []).slice(0, 8);

  const openProduct = (p: ProductCardView) => () => router.push({ pathname: '/product/[slug]', params: { slug: p.slug } });
  // Même ordre qu'à l'écran : c'est celui des flèches du clavier.
  const options: Array<{ key: string; go: () => void }> = [
    ...products.map((p) => ({ key: `p-${p.id}`, go: openProduct(p) })),
    ...categories.map((c) => ({ key: `c-${c.slug}`, go: () => router.push({ pathname: '/category/[slug]', params: { slug: c.slug } }) })),
    ...brands.map((b) => ({ key: `b-${b.slug}`, go: () => router.push({ pathname: '/search', query: { brand: b.slug } }) })),
    ...popular.map((p) => ({ key: `q-${p}`, go: () => submit(p) })),
    ...trending.map((p) => ({ key: `t-${p.id}`, go: openProduct(p) })),
    ...newest.map((p) => ({ key: `n-${p.id}`, go: openProduct(p) })),
  ];

  function submit(value = q) {
    const v = value.trim();
    if (!v) return;
    setOpen(false);
    router.push({ pathname: '/search', query: scope ? { q: v, category: scope } : { q: v } });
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
  const optionProps = (key: string) => {
    const i = options.findIndex((o) => o.key === key);
    return { id: optId(i), role: 'option', 'aria-selected': active === i } as const;
  };
  const highlight = (key: string) => (options[active]?.key === key ? 'bg-frost' : 'hover:bg-snow');
  const showPanel = open && (options.length > 0 || typed);
  const heading = 'px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-muted';
  const chip = (key: string) => `inline-flex items-center gap-2 rounded-full border border-line px-4 text-sm text-navy ${highlight(key)}`;
  const shelf = (title: string, prefix: string, items: ProductCardView[]) =>
    items.length ? (
      <>
        <p className={heading}>{title}</p>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {items.map((p) => (
            <Link key={p.id} {...optionProps(`${prefix}-${p.id}`)} href={{ pathname: '/product/[slug]', params: { slug: p.slug } }} onClick={() => setOpen(false)} className={`flex min-w-0 flex-col gap-1 rounded-md p-2 ${highlight(`${prefix}-${p.id}`)}`}>
              <span className="relative aspect-square w-full overflow-hidden rounded-md bg-white">{p.image ? <Image src={p.image.url} alt="" fill sizes="(min-width: 640px) 140px, 45vw" className="object-contain" /> : null}</span>
              <span className="line-clamp-2 text-xs text-navy">{p.name}</span>
              <span className="mt-auto text-sm font-semibold text-navy">{money(p.price.current, locale)}</span>
            </Link>
          ))}
        </div>
      </>
    ) : null;

  return (
    <div ref={box} className="relative w-full">
      <form
        role="search"
        className="flex items-center gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label htmlFor={`${listId}-input`} className="sr-only">
          {th('searchLabel')}
        </label>
        <div className="relative flex h-11 min-w-0 flex-1 items-center rounded-full border-2 border-carbon bg-white transition-shadow focus-within:shadow-[0_0_0_3px_var(--color-glacier)] lg:h-12">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-stone" />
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
            className="h-full min-w-0 flex-1 rounded-full bg-transparent pl-11 pr-3 text-[15px] text-black sm:pl-12 sm:pr-4 placeholder:text-stone focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {scopes.length ? (
            <div className="relative hidden h-full shrink-0 items-center border-l border-black/10 2xl:flex">
              <label htmlFor={`${listId}-scope`} className="sr-only">
                {th('searchIn')}
              </label>
              <select
                id={`${listId}-scope`}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className="h-full max-w-[190px] cursor-pointer appearance-none truncate rounded-r-full bg-transparent pl-4 pr-10 text-[13px] text-ink focus:outline-none"
              >
                <option value="">{tn('allCategories')}</option>
                {scopes.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-4 text-stone" />
            </div>
          ) : null}
        </div>
        <button type="submit" aria-label={th('searchButton')} className="flex h-11 shrink-0 items-center justify-center rounded-full bg-navy px-4 text-[15px] font-semibold text-white transition-colors hover:bg-slate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-glacier focus-visible:ring-offset-2 lg:h-12 xl:px-8">
          <SearchIcon size={18} className="xl:hidden" />
          <span className="hidden xl:inline">{th('searchButton')}</span>
        </button>
      </form>
      {showPanel ? (
        <div id={listId} role="listbox" aria-label={t('suggestions')} className="absolute inset-x-0 top-[calc(100%+6px)] z-50 max-h-[min(75dvh,40rem,100dvh_-_10rem)] animate-fade-up overflow-auto overscroll-contain [&_a]:min-h-11 [&_button]:min-h-11 rounded-lg bg-white p-2 shadow-pop ring-1 ring-line">
          {noResults ? <p className="px-3 py-3 text-sm text-muted">{t('noResults', { q: debounced })}</p> : null}
          {products.length ? <p className={heading}>{t('products')}</p> : null}
          {products.map((p) => (
            <Link key={p.id} {...optionProps(`p-${p.id}`)} href={{ pathname: '/product/[slug]', params: { slug: p.slug } }} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-md px-3 py-2 ${highlight(`p-${p.id}`)}`}>
              <span className="relative size-11 shrink-0 overflow-hidden rounded-md bg-snow">{p.image ? <Image src={p.image.url} alt="" fill sizes="44px" className="bg-white object-contain" /> : null}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-navy">{p.name}</span>
                {p.brand ? <span className="block text-xs text-muted">{p.brand.name}</span> : null}
              </span>
              <span className="text-sm font-semibold text-navy">{money(p.price.current, locale)}</span>
            </Link>
          ))}
          {found ? (
            <button type="button" onClick={() => submit()} className="mt-1 w-full rounded-md px-3 py-2.5 text-left text-sm font-semibold text-slate hover:bg-snow">
              {t('seeAllResults', { q: debounced })}
            </button>
          ) : null}
          {categories.length ? <p className={heading}>{t('categories')}</p> : null}
          {categories.length ? (
            <div className="flex flex-wrap gap-2 px-3 py-1">
              {categories.map((c) => (
                <Link key={c.slug} {...optionProps(`c-${c.slug}`)} href={{ pathname: '/category/[slug]', params: { slug: c.slug } }} onClick={() => setOpen(false)} className={chip(`c-${c.slug}`)}>
                  {c.name}
                </Link>
              ))}
            </div>
          ) : null}
          {brands.length ? <p className={heading}>{t('brands')}</p> : null}
          {brands.length ? (
            <div className="flex flex-wrap gap-2 px-3 py-1">
              {brands.map((b) => (
                <Link key={b.slug} {...optionProps(`b-${b.slug}`)} href={{ pathname: '/search', query: { brand: b.slug } }} onClick={() => setOpen(false)} className={chip(`b-${b.slug}`)}>
                  {b.name}
                </Link>
              ))}
            </div>
          ) : null}
          {popular.length ? <p className={heading}>{t('popular')}</p> : null}
          {popular.length ? (
            <div className="flex flex-wrap gap-2 px-3 py-1">
              {popular.map((p) => (
                <button key={p} {...optionProps(`q-${p}`)} type="button" onClick={() => submit(p)} className={chip(`q-${p}`)}>
                  <SearchIcon size={14} className="text-muted" /> {p}
                </button>
              ))}
            </div>
          ) : null}
          {shelf(t('trending'), 't', trending)}
          {shelf(t('newArrivals'), 'n', newest)}
        </div>
      ) : null}
    </div>
  );
}
