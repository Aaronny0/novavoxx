import type { Locale } from '@novavox/shared';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { getCategories, getMarkets } from '@/services/queries';
import { currentMarket } from '@/services/api-server';
import { HeaderSearch } from './header-search';
import { HeaderActions } from './header-actions';
import { MegaMenu } from './mega-menu';
import { MobileMenu } from './mobile-menu';
import { MarketSelector } from './market-selector';
import { Logo } from './logo';

export async function Header({ locale }: { locale: Locale }) {
  const [categories, markets, market, t, th] = await Promise.all([
    getCategories(locale).catch(() => []),
    getMarkets(locale).catch(() => []),
    currentMarket(),
    getTranslations('nav'),
    getTranslations('header'),
  ]);
  const active = markets.find((m) => m.code === market) ?? markets.find((m) => m.isDefault) ?? markets[0];
  const nav = [
    { href: '/new' as const, label: t('new') },
    { href: '/best-sellers' as const, label: t('bestSellers') },
    { href: '/promotions' as const, label: t('promotions') },
    { href: '/compare' as const, label: t('compare') },
  ];
  const scopes = categories.map((c) => ({ slug: c.slug, name: c.name }));
  const link = 'whitespace-nowrap py-1 text-[13px] text-ink transition-colors hover:text-black hover:underline underline-offset-4';

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white">
      {/* Ligne principale : marque, catégories, recherche, actions */}
      <div className="container-page flex h-14 items-center gap-1.5 md:h-16 md:gap-3 lg:h-[84px] lg:gap-4 xl:gap-6">
        <MobileMenu categories={categories} nav={nav} market={active ? <MarketSelector markets={markets} activeCode={active.code} variant="row" /> : null} />
        <Logo />
        <div className="hidden self-stretch lg:flex">
          <MegaMenu categories={categories} label={th('shopByCategory')} />
        </div>
        <div className="hidden min-w-0 flex-1 md:block">
          <HeaderSearch categories={scopes} />
        </div>
        <div className="ml-auto flex shrink-0 items-center sm:gap-1 md:ml-0 lg:gap-2">
          {active ? <MarketSelector markets={markets} activeCode={active.code} /> : null}
          <HeaderActions />
        </div>
      </div>
      <div className="container-page pb-2 md:hidden">
        <HeaderSearch />
      </div>
      {/* Ligne secondaire : liens centrés */}
      <nav aria-label={t('categories')} className="hidden lg:block">
        <ul className="container-page flex h-11 items-center justify-[safe_center] gap-x-5 overflow-x-auto [scrollbar-width:none] xl:gap-x-7 [&::-webkit-scrollbar]:hidden">
          {categories.slice(0, 7).map((c, i) => (
            // De 980 à 1279 px, les dernières catégories restent accessibles par « Toutes les catégories ».
            <li key={c.id} className={i >= 4 ? 'hidden xl:block' : undefined}>
              <Link href={{ pathname: '/category/[slug]', params: { slug: c.slug } }} className={link}>
                {c.name}
              </Link>
            </li>
          ))}
          {nav.map((n) => (
            <li key={n.href}>
              <Link href={n.href} className={n.href === '/promotions' ? `${link} font-semibold !text-danger` : link}>
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
