import type { Locale } from '@novavox/shared';
import { getTranslations } from 'next-intl/server';
import type { TrustView } from '@/services/queries';
import { money } from '@/lib/format';
import { ShieldIcon, TruckIcon, ReturnIcon, ChatIcon } from '@/components/ui/icons';

/** Uniquement des informations vérifiables, issues de la configuration réelle (paiement, livraison, retours, assistance). */
export async function Trust({ trust, locale }: { trust: TrustView; locale: Locale }) {
  const t = await getTranslations('home');
  const items = [
    trust.paymentMethods.length
      ? { icon: ShieldIcon, title: t('trustPayments'), text: trust.paymentMethods.map((m) => `${m.label[locale] ?? m.method}${m.testMode ? ` (${t('trustTestMode')})` : ''}`).join(', ') }
      : null,
    trust.delivery
      ? { icon: TruckIcon, title: t('trustDelivery'), text: `${t('trustDeliveryText', { min: trust.delivery.minDays, max: trust.delivery.maxDays, price: money(trust.delivery.fromPrice, locale) })}${trust.delivery.freeOver ? ` ${t('trustFreeOver', { price: money(trust.delivery.freeOver, locale) })}` : ''}` }
      : null,
    trust.returns ? { icon: ReturnIcon, title: t('trustReturns'), text: t('trustReturnsText', { days: trust.returns.days }) } : null,
    trust.support ? { icon: ChatIcon, title: t('trustSupport'), text: [trust.support.email, trust.support.hours?.[locale]].filter(Boolean).join(' · ') } : null,
  ].filter((x): x is NonNullable<typeof x> => !!x);
  if (!items.length) return null;
  return (
    <section aria-labelledby="trust-title" className="border-y border-line bg-white">
      <div className="container-page py-10">
        <h2 id="trust-title" className="sr-only">{t('trustTitle')}</h2>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-frost text-slate">
                <Icon size={22} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-navy">{title}</p>
                <p className="mt-1 text-sm leading-6 text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>
        {trust.returns?.demo ? <p className="mt-6 text-xs text-muted">{t('trustDemoNote')}</p> : null}
      </div>
    </section>
  );
}
