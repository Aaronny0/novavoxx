'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { CategoryNode } from '@novavox/shared';
import { Link, usePathname } from '@/i18n/navigation';
import { ChevronLeft, ChevronRight } from '@/components/ui/icons';
import { useUi } from '@/stores/ui';
import { cx } from '@/lib/format';
import { CategoryIcon } from './drill-menu-icons';
import { DRILL_MENU_LINKS } from './drill-menu-links';

const catHref = (slug: string) => ({ pathname: '/category/[slug]' as const, params: { slug } });
const row = 'flex min-h-11 w-full items-center gap-3 py-2 pr-4 text-left text-[15px] text-black transition-colors hover:bg-black/[0.04] active:bg-black/[0.07]';

function indexTree(nodes: CategoryNode[], map = new Map<string, CategoryNode>()) {
  for (const n of nodes) {
    map.set(n.id, n);
    indexTree(n.children, map);
  }
  return map;
}

/**
 * Menu mobile / tablette à navigation par niveaux : une pile de panneaux sous l'en-tête.
 * `path` contient les ids des rayons ouverts ; chaque panneau reste monté, ce qui conserve son défilement.
 * L'ouverture ajoute une entrée d'historique, pour que « Retour » du navigateur ferme le menu.
 */
export function DrillMenu({ categories, market }: { categories: CategoryNode[]; market?: React.ReactNode }) {
  const t = useTranslations('nav');
  const tr = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const id = useId();
  const burger = useRef<HTMLButtonElement>(null);
  const titles = useRef<Array<HTMLHeadingElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(0);
  const [path, setPath] = useState<string[]>([]);
  // Panneau en train de repartir vers la droite, retiré à la fin de son glissement.
  const [leaving, setLeaving] = useState<string | null>(null);
  const byId = useMemo(() => indexTree(categories), [categories]);
  const cartOpen = useUi((s) => s.cartOpen);

  const headerBottom = () => Math.max(0, burger.current?.closest('header')?.getBoundingClientRect().bottom ?? 0);

  function openMenu() {
    setTop(headerBottom());
    setPath([]);
    setLeaving(null);
    window.history.pushState({ nvMenu: true }, '');
    setOpen(true);
  }

  function close() {
    setOpen(false);
    if (window.history.state?.nvMenu) window.history.back();
  }

  function drill(childId: string) {
    setLeaving(null);
    setPath((p) => [...p, childId]);
  }

  function back() {
    setLeaving(path.at(-1) ?? null);
    setPath(path.slice(0, -1));
  }

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (cartOpen && open) close();
  }, [cartOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus sur le titre du panneau à chaque changement de niveau.
  useEffect(() => {
    if (open) titles.current[path.length]?.focus({ preventScroll: true });
  }, [open, path.length]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const behind = Array.from(document.querySelectorAll<HTMLElement>('body > main, body > footer'));
    behind.forEach((el) => (el.inert = true));

    const onPop = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      // Une fenêtre ouverte par-dessus (destination, panier) gère elle-même Échap.
      if (e.key !== 'Escape' || document.querySelector('[aria-modal="true"]')) return;
      close();
      burger.current?.focus();
    };
    // Un lien (menu ou en-tête) remplace l'entrée d'historique du menu au lieu d'en empiler une.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
      if (!a || !(a.closest('header') || document.getElementById(id)?.contains(a))) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const url = new URL(a.href);
      if (url.origin !== window.location.origin) return;
      e.preventDefault();
      if (url.href === window.location.href) return close();
      setOpen(false);
      router.replace(url.pathname + url.search + url.hash);
    };
    // La recherche de l'en-tête affiche ses suggestions sous elle : le menu s'efface.
    const onFocus = (e: FocusEvent) => {
      const el = e.target as Element;
      if (el.matches?.('header input')) close();
    };
    const onResize = () => (window.matchMedia('(min-width: 61.25rem)').matches ? close() : setTop(headerBottom()));

    window.addEventListener('popstate', onPop);
    window.addEventListener('click', onClick, true);
    window.addEventListener('resize', onResize);
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    return () => {
      root.style.overflow = overflow;
      behind.forEach((el) => (el.inert = false));
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const levels = [null, ...path, ...(leaving ? [leaving] : [])];
  const bar = 'absolute left-0 h-[2px] rounded-full bg-black transition-all duration-200';

  return (
    <>
      <button
        ref={burger}
        type="button"
        onClick={() => (open ? close() : openMenu())}
        className="-ml-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/[0.05] lg:hidden"
        aria-label={open ? t('closeMenu') : t('openMenu')}
        aria-expanded={open}
        aria-controls={id}
      >
        <span aria-hidden className="relative block h-3 w-[18px]">
          <span className={cx(bar, 'w-full', open ? 'top-[5px] rotate-45' : 'top-[1.5px]')} />
          <span className={cx(bar, open ? 'top-[5px] w-full -rotate-45' : 'top-[8.5px] w-[11px]')} />
        </span>
      </button>

      {open
        ? createPortal(
            <nav id={id} aria-label={t('menu')} className="fixed inset-x-0 bottom-0 z-[65] overflow-clip bg-white lg:hidden" style={{ top }}>
              {levels.map((levelId, i) => {
                const node = levelId ? byId.get(levelId) : null;
                const active = i === path.length;
                const gone = i > path.length;
                const title = node ? node.name : t('allDepartments');
                return (
                  <div
                    key={levelId ?? 'root'}
                    data-level={i}
                    inert={!active}
                    onTransitionEnd={(e) => {
                      if (gone && e.target === e.currentTarget) setLeaving(null);
                    }}
                    className={cx(
                      'absolute inset-0 overflow-y-auto overscroll-contain bg-white pb-8',
                      i > 0 && 'transition-transform duration-[250ms] ease-in-out starting:translate-x-full',
                      gone && 'translate-x-full',
                    )}
                  >
                    {node ? (
                      <button type="button" onClick={back} className="flex min-h-11 w-full items-center gap-2 bg-black/[0.06] px-3 text-sm font-semibold text-black">
                        <ChevronLeft size={18} /> {t('back')}
                      </button>
                    ) : null}
                    <h2
                      ref={(el) => {
                        titles.current[i] = el;
                      }}
                      tabIndex={-1}
                      className="bg-carbon px-4 py-3 font-display text-lg font-bold text-white! focus:outline-none"
                    >
                      {title}
                    </h2>
                    {node ? (
                      <Link href={catHref(node.slug)} className="flex min-h-12 items-center gap-3 border-b border-l-4 border-b-line border-l-ember bg-white py-2 pl-3 pr-4 text-[15px] font-semibold text-black hover:bg-black/[0.04]">
                        <span className="flex-1">{t('seeAll')}</span>
                        <span className="sr-only">{node.name}</span>
                      </Link>
                    ) : null}
                    <ul>
                      {(node ? node.children : categories).map((c) => {
                        const content = (
                          <>
                            {node ? null : <CategoryIcon code={c.code} className="shrink-0 text-stone" />}
                            <span className="flex-1">{c.name}</span>
                            {c.children.length ? <ChevronRight size={18} className="shrink-0 text-stone" /> : null}
                          </>
                        );
                        const cls = cx(row, node ? 'pl-8' : 'pl-4');
                        return (
                          <li key={c.id} className="border-b border-line">
                            {c.children.length ? (
                              <button type="button" onClick={() => drill(c.id)} className={cls}>
                                {content}
                              </button>
                            ) : (
                              <Link href={catHref(c.slug)} className={cls}>
                                {content}
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {node ? null : (
                      <>
                        <ul className="mt-3 border-t-8 border-snow pt-1">
                          {DRILL_MENU_LINKS.map(({ href, labelKey, Icon }) => (
                            <li key={href}>
                              <Link href={href} className={cx(row, 'pl-4 text-sm', href === '/promotions' && 'font-semibold text-danger!')}>
                                <Icon size={20} className="shrink-0" />
                                <span className="flex-1">{tr(labelKey)}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                        {market ? <div className="mx-4 mt-5 min-[360px]:hidden">{market}</div> : null}
                      </>
                    )}
                  </div>
                );
              })}
            </nav>,
            document.body,
          )
        : null}
    </>
  );
}
