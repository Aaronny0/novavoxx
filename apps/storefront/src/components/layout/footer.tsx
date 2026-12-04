import type { Locale } from '@novavox/shared';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { getMarkets, getTrust } from '@/services/queries';
import { Logo } from './logo';

export async function Footer({ locale }: { locale: Locale }) {
  const [t, trust, markets] = await Promise.all([getTranslations('footer'), getTrust(locale).catch(() => null), getMarkets(locale).catch(() => [])]);
  const page = (slug: string) => ({ pathname: '/page/[slug]' as const, params: { slug } });
  const row = 'flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-stone';
  const a = 'transition-colors hover:text-black';
  const legal = `${a} underline underline-offset-4`;
  const chip = 'rounded-[10px] bg-ash px-3 py-1.5 text-[13px] text-white';
  const payments = trust?.paymentMethods ?? [];

  return (
    <footer className="mt-24 bg-carbon px-4 py-16 md:px-8">
      <div className="mx-auto flex w-full max-w-[1171px] flex-col items-stretch justify-between gap-12 rounded-panel border border-snow bg-white p-8 text-black shadow-[0_20px_50px_rgba(0,0,0,0.05)] md:p-12 lg:flex-row">
        <div className="flex flex-col items-start justify-between gap-8 lg:w-[45%]">
          <Logo />
          <p className="max-w-sm text-[14px] leading-relaxed text-stone sm:text-[15px]">{t('tagline')}</p>
          <nav aria-label={t('legal')} className={`${row} mt-2`}>
            <Link className={legal} href={page('legal')}>{t('legalNotice')}</Link>
            <Link className={legal} href={page('terms')}>{t('terms')}</Link>
            <Link className={legal} href={page('privacy')}>{t('privacy')}</Link>
          </nav>
        </div>

        <div className="flex flex-col items-stretch justify-between gap-10 lg:w-[50%] lg:items-end">
          <div className="flex w-full flex-col gap-2.5 lg:items-end">
            <span className="text-[13px] text-stone lg:text-right">{t('languagesMarkets')}</span>
            <ul className="flex flex-wrap gap-2 lg:justify-end">
              <li><Link href="/" locale="fr" lang="fr" className={`${chip} inline-block transition-colors hover:bg-black`}>Français</Link></li>
              <li><Link href="/" locale="es" lang="es" className={`${chip} inline-block transition-colors hover:bg-black`}>Español</Link></li>
              {markets.map((m) => <li key={m.code} className="rounded-[10px] px-3 py-1.5 text-[13px] text-stone ring-1 ring-line">{m.name}</li>)}
            </ul>
            {payments.length ? (
              <>
                <span className="mt-2 text-[13px] text-stone lg:text-right">{t('payments')}</span>
                <ul className="flex flex-wrap gap-2 lg:justify-end">
                  {payments.map((m) => <li key={`${m.provider}-${m.method}`} className={chip}>{m.label[locale] ?? m.method}</li>)}
                </ul>
              </>
            ) : null}
          </div>

          <div className="flex w-full flex-col gap-3">
            <nav aria-label={t('service')} className={`${row} lg:justify-end lg:text-right`}>
              <Link className={a} href="/contact">{t('contact')}</Link>
              <Link className={a} href={page('faq')}>{t('faq')}</Link>
              <Link className={a} href="/account/orders">{t('trackOrder')}</Link>
              <Link className={a} href={page('shipping')}>{trust?.returns ? t('shippingReturnsDays', { days: trust.returns.days }) : t('shippingReturns')}</Link>
              {trust?.support?.email ? <a className={a} href={`mailto:${trust.support.email}`}>{trust.support.email}</a> : null}
            </nav>
            <nav aria-label={t('discover')} className={`${row} lg:justify-end lg:text-right`}>
              <Link className={a} href={page('about')}>{t('about')}</Link>
              <Link className={a} href="/new">{t('newArrivals')}</Link>
              <Link className={a} href="/account">{t('myAccount')}</Link>
              <Link className={a} href="/account/orders">{t('orders')}</Link>
            </nav>
          </div>

          <p className="text-[13px] text-stone lg:text-right">{t('socialPending')}</p>
        </div>
      </div>
      <p className="mx-auto mt-6 max-w-[1171px] text-center text-xs text-fog">{t('rights', { year: new Date().getFullYear() })}</p>
    </footer>
  );
}
