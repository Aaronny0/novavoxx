import type { Locale } from '@novavox/shared';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { getCategories, getMarkets, getTrust } from '@/services/queries';
import { PaymentMarks } from '@/components/ui/payment-marks';
import { Logo } from './logo';

export async function Footer({ locale }: { locale: Locale }) {
  const [t, trust, markets, categories] = await Promise.all([getTranslations('footer'), getTrust(locale).catch(() => null), getMarkets(locale).catch(() => []), getCategories(locale).catch(() => [])]);
  const page = (slug: string) => ({ pathname: '/page/[slug]' as const, params: { slug } });
  const link = 'inline-block text-[13px] text-stone transition-colors hover:text-black pointer-coarse:py-2.5';
  const heading = 'mb-4 font-sans text-[11px] font-bold uppercase tracking-wider text-black';

  // Colonnes : rayons, service client, informations — même découpage que le parcours d'achat.
  const columns: Array<{ title: string; links: Array<{ label: string; href: Parameters<typeof Link>[0]['href'] } | { label: string; mail: string }> }> = [
    {
      title: t('departments'),
      links: categories.slice(0, 8).map((c) => ({ label: c.name, href: { pathname: '/category/[slug]' as const, params: { slug: c.slug } } })),
    },
    {
      title: t('service'),
      links: [
        { label: t('account'), href: '/account' },
        { label: t('orders'), href: '/account/orders' },
        { label: t('myReturns'), href: '/account/returns' },
        { label: t('wishlist'), href: '/wishlist' },
        { label: t('faq'), href: page('faq') },
        { label: t('shipping'), href: page('shipping') },
        { label: t('returns', { days: trust?.returns?.days ?? 14 }), href: page('returns') },
        { label: t('warranty'), href: page('warranty') },
        { label: t('securePayment'), href: page('payment') },
        { label: t('contact'), href: '/contact' },
        ...(trust?.support?.email ? [{ label: trust.support.email, mail: trust.support.email }] : []),
      ],
    },
    {
      title: t('information'),
      links: [
        { label: t('about'), href: page('about') },
        { label: t('newArrivals'), href: '/new' },
        { label: t('news'), href: '/news' },
        { label: t('terms'), href: page('terms') },
        { label: t('legalNotice'), href: page('legal') },
        { label: t('privacy'), href: page('privacy') },
        { label: t('cookies'), href: page('cookies') },
      ],
    },
  ];

  return (
    <footer className="mt-16 bg-carbon px-3 py-10 sm:mt-24 sm:px-4 sm:py-16 md:px-8">
      <div className="mx-auto w-full max-w-[1171px] rounded-3xl border border-snow bg-white p-6 text-black shadow-[0_20px_50px_rgba(0,0,0,0.05)] sm:rounded-panel sm:p-8 md:p-12">
        {/* Marque + langue */}
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-4 text-[14px] leading-relaxed text-stone sm:text-[15px]">{t('tagline')}</p>
          </div>
          <div className="flex flex-col gap-2.5 md:items-end">
            <span className="text-[13px] text-stone">{t('language')}</span>
            <div className="flex gap-2">
              {(['fr', 'es'] as const).map((l) => (
                <Link
                  key={l}
                  href="/"
                  locale={l}
                  lang={l}
                  aria-current={l === locale ? 'true' : undefined}
                  className={`tap inline-flex items-center rounded-[10px] px-3.5 py-2 text-[13px] transition-colors ${l === locale ? 'bg-ash text-white' : 'bg-black/[0.04] text-stone hover:bg-black/[0.08] hover:text-black'}`}
                >
                  {l === 'fr' ? 'Français' : 'Español'}
                </Link>
              ))}
            </div>
            {markets.length ? <span className="text-[12px] text-stone">{t('deliveringTo', { markets: markets.map((m) => m.name).join(' · ') })}</span> : null}
          </div>
        </div>

        {/* Liens */}
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 border-t sm:gap-x-6 border-black/[0.06] pt-10 md:grid-cols-3">
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className={heading}>{col.title}</h2>
              <ul className="space-y-2.5 pointer-coarse:space-y-0">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {'mail' in l ? <a className={`${link} break-all text-[10.5px] min-[360px]:text-[12px] sm:text-[13px]`} href={`mailto:${l.mail}`}>{l.label}</a> : <Link className={link} href={l.href}>{l.label}</Link>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        {/* Légal + paiements */}
        <div className="mt-10 flex flex-col gap-5 border-t border-black/[0.06] pt-6 md:flex-row md:items-center md:justify-between">
          <nav aria-label={t('legal')} className="flex flex-wrap gap-x-6 gap-y-2">
            <Link className={`${link} underline underline-offset-4`} href={page('legal')}>{t('legalNotice')}</Link>
            <Link className={`${link} underline underline-offset-4`} href={page('terms')}>{t('terms')}</Link>
            <Link className={`${link} underline underline-offset-4`} href={page('privacy')}>{t('privacy')}</Link>
            <Link className={`${link} underline underline-offset-4`} href={page('cookies')}>{t('cookies')}</Link>
          </nav>
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <span className="mr-1 text-[12px] text-stone">{t('payments')}</span>
            <PaymentMarks marks={['visa', 'mastercard', 'amex']} />
          </div>
        </div>
      </div>
      <p className="mx-auto mt-6 max-w-[1171px] text-center text-xs text-fog">
        {t('rights', { year: new Date().getFullYear() })} · {t('socialPending')}
      </p>
    </footer>
  );
}
