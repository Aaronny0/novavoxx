import type { Locale } from '@novavox/shared';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { getMarkets, getTrust } from '@/services/queries';
import { Logo } from './logo';

export async function Footer({ locale }: { locale: Locale }) {
  const [t, trust, markets] = await Promise.all([getTranslations('footer'), getTrust(locale).catch(() => null), getMarkets(locale).catch(() => [])]);
  const page = (slug: string) => ({ pathname: '/page/[slug]' as const, params: { slug } });
  const col = 'space-y-2.5 text-sm text-white/75';
  const a = 'hover:text-white';
  return (
    <footer className="mt-24 bg-navy text-white">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <Logo inverted />
          <p className="mt-4 max-w-xs text-sm leading-6 text-white/70">{t('discover')} — mode, technologie, maison.</p>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-gold">{t('payments')}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {trust?.paymentMethods.map((m) => (
              <li key={`${m.provider}-${m.method}`} className="rounded-sm bg-white/10 px-2 py-1 text-xs text-white/85">
                {m.label[locale] ?? m.method}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-semibold text-white">{t('discover')}</h2>
          <ul className={col}>
            <li><Link className={a} href={page('about')}>{t('about')}</Link></li>
            <li><Link className={a} href="/new">{t('discover')}</Link></li>
          </ul>
          <h2 className="mb-4 mt-8 text-sm font-semibold text-white">{t('social')}</h2>
          <p className="text-sm text-white/60">{t('socialPending')}</p>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-semibold text-white">{t('service')}</h2>
          <ul className={col}>
            <li><Link className={a} href="/contact">{t('contact')}</Link></li>
            <li><Link className={a} href={page('faq')}>{t('faq')}</Link></li>
            <li><Link className={a} href="/account/orders">{t('trackOrder')}</Link></li>
            {trust?.support?.email ? <li><a className={a} href={`mailto:${trust.support.email}`}>{trust.support.email}</a></li> : null}
          </ul>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-semibold text-white">{t('shippingReturns')}</h2>
          <ul className={col}>
            <li><Link className={a} href={page('shipping')}>{t('shipping')}</Link></li>
            {trust?.returns ? <li><Link className={a} href={page('shipping')}>{t('returns', { days: trust.returns.days })}</Link></li> : null}
          </ul>
          <h2 className="mb-4 mt-8 text-sm font-semibold text-white">{t('myAccount')}</h2>
          <ul className={col}>
            <li><Link className={a} href="/account">{t('myAccount')}</Link></li>
            <li><Link className={a} href="/account/orders">{t('orders')}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-semibold text-white">{t('legal')}</h2>
          <ul className={col}>
            <li><Link className={a} href={page('legal')}>{t('legalNotice')}</Link></li>
            <li><Link className={a} href={page('terms')}>{t('terms')}</Link></li>
            <li><Link className={a} href={page('privacy')}>{t('privacy')}</Link></li>
          </ul>
          <h2 className="mb-4 mt-8 text-sm font-semibold text-white">{t('languagesMarkets')}</h2>
          <ul className="flex flex-wrap gap-2 text-xs text-white/75">
            <li><Link href="/" locale="fr" className="rounded-sm bg-white/10 px-2 py-1 hover:bg-white/20" lang="fr">Français</Link></li>
            <li><Link href="/" locale="es" className="rounded-sm bg-white/10 px-2 py-1 hover:bg-white/20" lang="es">Español</Link></li>
            {markets.map((m) => (
              <li key={m.code} className="rounded-sm px-2 py-1 ring-1 ring-white/15">{m.name}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between">
          <p>{t('rights', { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  );
}
