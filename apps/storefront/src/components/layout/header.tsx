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
  const [categories, markets, market, t] = await Promise.all([
    getCategories(locale).catch(() => []),
    getMarkets(locale).catch(() => []),
    currentMarket(),
    getTranslations('nav'),
  ]);
  const active = markets.find((m) => m.code === market) ?? markets.find((m) => m.isDefault) ?? markets[0];
  const nav = [
    { href: '/new' as const, label: t('new') },
    { href: '/best-sellers' as const, label: t('bestSellers') },
    { href: '/promotions' as const, label: t('promotions') },
    { href: '/compare' as const, label: t('compare') },
  ];
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="container-page flex h-16 items-center gap-3 lg:h-[72px] lg:gap-6">
        <MobileMenu categories={categories} nav={nav} />
        <Logo />
        <div className="hidden flex-1 md:block">
          <HeaderSearch />
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {active ? <MarketSelector markets={markets} activeCode={active.code} /> : null}
          <HeaderActions />
        </div>
      </div>
      <div className="container-page pb-3 md:hidden">
        <HeaderSearch />
      </div>
      <nav aria-label={t('categories')} className="hidden border-t border-line lg:block">
        <div className="container-page flex h-12 items-center gap-1 overflow-hidden">
          <MegaMenu categories={categories} label={t('allCategories')} />
          {categories.slice(0, 5).map((c) => (
            <Link key={c.id} href={{ pathname: '/category/[slug]', params: { slug: c.slug } }} className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-ink hover:bg-frost hover:text-navy">
              {c.name}
            </Link>
          ))}
          <span aria-hidden className="mx-2 h-5 w-px bg-line" />
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium hover:bg-frost ${n.href === '/promotions' ? 'text-danger' : 'text-ink hover:text-navy'}`}>
              {n.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
