'use client';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Locale, OrderStatus } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useUi } from '@/stores/ui';
import { formatDate, money, cx } from '@/lib/format';
import type { OrderAddress, OrderDetail as Order } from '@/lib/order-types';

const FLOW: OrderStatus[] = ['PAID', 'PROCESSING', 'SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export function StatusBadge({ status }: { status: OrderStatus }) {
  const t = useTranslations('order.statuses');
  const tone = status === 'DELIVERED' ? 'bg-success/10 text-success' : status === 'CANCELLED' || status === 'REFUNDED' ? 'bg-snow text-muted ring-1 ring-line' : status === 'PENDING_PAYMENT' ? 'bg-gold/20 text-navy' : 'bg-frost text-slate';
  return <span className={cx('chip', tone)}>{t(status)}</span>;
}

/** Détail de commande : instantané figé à la commande (prix, adresses, livraison), suivi et actions autorisées. */
export function OrderDetail({ order, token, owner }: { order: Order; token?: string; owner: boolean }) {
  const t = useTranslations('order');
  const tp = useTranslations('payment');
  const locale = useLocale() as Locale;
  const qc = useQueryClient();
  const notify = useUi((s) => s.notify);
  const errorMessage = useErrorMessage();
  const m = (amount: number) => money({ amount, currency: order.currency }, locale);
  const headers = token ? { 'x-order-token': token } : undefined;

  const cancel = useMutation({
    mutationFn: () => api('POST', `/orders/${order.orderNumber}/cancel`),
    onSuccess: () => {
      notify('success', t('cancelled'));
      qc.invalidateQueries({ queryKey: ['order', order.orderNumber] });
    },
    onError: (e) => notify('error', errorMessage(e)),
  });
  const pay = useMutation({
    mutationFn: () => api<{ redirectUrl: string | null }>('POST', `/orders/${order.orderNumber}/pay`, { body: { paymentProvider: order.payments[0]?.provider ?? 'test' }, headers }),
    onSuccess: (r) => r.redirectUrl && window.location.assign(r.redirectUrl),
    onError: (e) => notify('error', errorMessage(e)),
  });

  const reached = new Set(order.history.map((h) => h.toStatus));
  const flowIndex = Math.max(...FLOW.map((s, i) => (reached.has(s) ? i : -1)));
  const shipName = typeof order.shippingMethod?.name === 'object' ? (order.shippingMethod.name[locale] ?? Object.values(order.shippingMethod.name)[0]) : order.shippingMethod?.name;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.375rem,1.1rem+1.4vw,1.875rem)] font-bold">{t('title', { number: order.orderNumber })}</h1>
          <p className="mt-1 text-sm text-muted">{t('placedOn', { date: formatDate(order.createdAt, locale, { dateStyle: 'long', timeStyle: 'short' }) })}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      {order.status === 'PENDING_PAYMENT' ? (
        <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
          <p className="text-sm text-ink">{tp('pendingHint')}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary btn-sm" disabled={pay.isPending} onClick={() => pay.mutate()}>{t('pay')}</button>
            {owner ? (
              <button type="button" className="btn-secondary btn-sm" disabled={cancel.isPending} onClick={() => window.confirm(t('confirmCancel')) && cancel.mutate()}>{t('cancel')}</button>
            ) : null}
          </div>
        </div>
      ) : null}

      {order.status !== 'CANCELLED' && order.status !== 'PENDING_PAYMENT' ? (
        <section className="card p-5 sm:p-6" aria-labelledby="timeline">
          <h2 id="timeline" className="mb-5 text-lg font-semibold">{t('timeline')}</h2>
          <ol className="grid gap-3 sm:grid-cols-6">
            {FLOW.map((s, i) => (
              <li key={s} className="flex items-center gap-3 sm:flex-col sm:items-start">
                <span className={cx('h-1.5 w-10 rounded-full sm:w-full', i <= flowIndex ? 'bg-navy' : 'bg-line')} aria-hidden />
                <span className={cx('text-xs', i <= flowIndex ? 'font-semibold text-navy' : 'text-muted')}>
                  {t(`statuses.${s}`)}
                  {i <= flowIndex ? <span className="sr-only"> ✓</span> : null}
                </span>
              </li>
            ))}
          </ol>
          {order.shipments.map((s) => (
            <div key={s.id} className="mt-6 border-t border-line pt-5 text-sm">
              <p className="font-medium text-navy">{t('carrier')} : {s.carrier}{s.trackingNumber ? ` · ${t('trackingNumber', { number: s.trackingNumber })}` : ''}</p>
              {s.trackingUrl ? <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="link mt-1 inline-block">{t('tracking')} ↗</a> : null}
              {s.events.length ? (
                <ul className="mt-3 space-y-2">
                  {s.events.map((e) => (
                    <li key={e.id} className="flex flex-col gap-0.5 text-xs sm:flex-row sm:gap-3">
                      <span className="w-36 shrink-0 text-muted">{formatDate(e.occurredAt, locale, { dateStyle: 'short', timeStyle: 'short' })}</span>
                      <span className="text-ink">{e.description ?? e.status}{e.location ? ` — ${e.location}` : ''}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card px-4 sm:px-6" aria-labelledby="lines">
          <h2 id="lines" className="pt-5 text-lg font-semibold">{t('lines')}</h2>
          <ul className="divide-y divide-line">
            {order.lines.map((l) => (
              <li key={l.id} className="flex gap-3 py-4 sm:gap-4">
                <span className="relative size-16 shrink-0 overflow-hidden rounded-md bg-snow">{l.imageUrl ? <Image src={l.imageUrl} alt="" fill sizes="64px" className="bg-white object-contain" /> : null}</span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-navy">{l.name}</p>
                  <p className="text-xs text-muted">{[l.variantLabel, l.sku].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 text-xs text-muted">{l.quantity} × {m(l.unitPrice - l.unitDiscount)}</p>
                  {owner && order.status === 'DELIVERED' && l.productSnapshot.slug ? (
                    <Link href={{ pathname: '/product/[slug]', params: { slug: l.productSnapshot.slug }, hash: 'reviews' }} className="tap mt-1 inline-flex items-center text-xs font-semibold text-slate underline underline-offset-4">{t('review')}</Link>
                  ) : null}
                </div>
                <p className="text-sm font-semibold">{m(l.total)}</p>
              </li>
            ))}
          </ul>
        </section>
        <aside className="space-y-6">
          <dl className="card space-y-2 p-5 text-sm">
            <Row label={t('subtotal')} value={m(order.subtotal)} />
            {order.discountTotal ? <Row label={t('discount')} value={`−${m(order.discountTotal)}`} tone="text-success" /> : null}
            <Row label={t('shipping')} value={m(order.shippingTotal)} />
            <Row label={t('tax')} value={m(order.taxTotal)} muted />
            <div className="flex justify-between border-t border-line pt-3 font-display text-base font-bold text-navy"><dt>{t('total')}</dt><dd>{m(order.total)}</dd></div>
          </dl>
          <div className="card space-y-4 p-5 text-sm">
            <Address title={t('shippingAddress')} a={order.shippingAddress} />
            {shipName ? <div><p className="font-semibold text-navy">{t('shippingMethod')}</p><p className="text-muted">{shipName}</p></div> : null}
            <Address title={t('billingAddress')} a={order.billingAddress} />
            {order.payments[0] ? (
              <div>
                <p className="font-semibold text-navy">{t('payment')}</p>
                <p className="text-muted">{order.payments[0].provider} · {t(`paymentStatuses.${order.payments[0].status}` as 'paymentStatuses.PENDING')}</p>
              </div>
            ) : null}
          </div>
          {owner && order.status === 'DELIVERED' ? <Link href="/account/returns" className="btn-secondary w-full">{t('requestReturn')}</Link> : null}
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value, tone, muted }: { label: string; value: string; tone?: string; muted?: boolean }) {
  return (
    <div className={cx('flex justify-between', muted && 'text-xs text-muted')}>
      <dt className={muted ? '' : 'text-muted'}>{label}</dt>
      <dd className={tone}>{value}</dd>
    </div>
  );
}

function Address({ title, a }: { title: string; a: OrderAddress }) {
  return (
    <div>
      <p className="font-semibold text-navy">{title}</p>
      <address className="not-italic leading-6 text-muted">
        {a.firstName} {a.lastName}
        {a.company ? <><br />{a.company}</> : null}
        <br />
        {[a.streetNo, a.street].filter(Boolean).join(' ')}
        {a.line2 ? <><br />{a.line2}</> : null}
        <br />
        {[a.postalCode, a.city].filter(Boolean).join(' ')}, {a.countryCode}
      </address>
    </div>
  );
}
