'use client';
import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { cartKey } from '@/hooks/use-cart';
import { readGuestToken, type PaymentStatusView } from '@/lib/order-types';
import { CheckIcon } from '@/components/ui/icons';

/** Reflet de l'état serveur : la page ne déclare jamais un paiement réussi d'elle-même, elle interroge l'API. */
export function PaymentResult() {
  const t = useTranslations('payment');
  const sp = useSearchParams();
  const number = sp.get('order') ?? '';
  const qc = useQueryClient();
  const token = typeof window !== 'undefined' ? readGuestToken(number) : undefined;
  const q = useQuery({
    queryKey: ['payment-status', number],
    queryFn: () => api<PaymentStatusView>('GET', `/orders/${encodeURIComponent(number)}/payment-status`, { headers: token ? { 'x-order-token': token } : {} }),
    enabled: !!number,
    refetchInterval: (query) => {
      const d = query.state.data;
      return d && d.orderStatus === 'PENDING_PAYMENT' && (!d.payment || ['PENDING', 'REQUIRES_ACTION', 'AUTHORIZED'].includes(d.payment.status)) ? 2000 : false;
    },
  });
  useEffect(() => {
    if (q.data && q.data.orderStatus !== 'PENDING_PAYMENT') qc.invalidateQueries({ queryKey: cartKey });
  }, [q.data, qc]);

  const d = q.data;
  const paid = d && d.orderStatus !== 'PENDING_PAYMENT' && d.orderStatus !== 'CANCELLED';
  const cancelled = d?.orderStatus === 'CANCELLED';
  const failed = d && d.orderStatus === 'PENDING_PAYMENT' && (d.payment?.status === 'FAILED' || d.payment?.status === 'CANCELLED');
  const track = { pathname: '/order/[number]' as const, params: { number } };

  return (
    <div className="container-page flex justify-center py-14 sm:py-24">
      <div className="card w-full max-w-lg p-8 text-center" aria-live="polite">
        {q.isError ? <p className="text-danger">{t('unknown')}</p> : null}
        {!d && !q.isError ? <p className="text-muted">{t('pending')}</p> : null}
        {d && paid ? (
          <>
            <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-success/10 text-success"><CheckIcon size={28} /></span>
            <h1 className="mt-5 text-2xl font-bold">{t('paid')}</h1>
            <p className="mt-2 text-sm text-muted">{t('paidText', { number })}</p>
            <Link href={track} className="btn-primary mt-8">{t('viewOrder')}</Link>
          </>
        ) : null}
        {d && failed ? (
          <>
            <h1 className="text-2xl font-bold">{d.payment?.status === 'CANCELLED' ? t('cancelled') : t('failed')}</h1>
            <p className="mt-2 text-sm text-muted">{t('failedText')}</p>
            <RetryButton number={number} token={token} provider={d.payment?.provider ?? 'test'} />
          </>
        ) : null}
        {d && cancelled ? (
          <>
            <h1 className="text-2xl font-bold">{t('expired')}</h1>
            <Link href="/cart" className="btn-secondary mt-8">{t('retry')}</Link>
          </>
        ) : null}
        {d && !paid && !failed && !cancelled ? (
          <>
            <h1 className="text-2xl font-bold">{t('pending')}</h1>
            <p className="mt-2 text-sm text-muted">{t('pendingHint')}</p>
          </>
        ) : null}
      </div>
    </div>
  );
}

function RetryButton({ number, token, provider }: { number: string; token?: string; provider: string }) {
  const t = useTranslations('payment');
  return (
    <button
      type="button"
      className="btn-primary mt-8"
      onClick={async () => {
        const r = await api<{ redirectUrl: string | null }>('POST', `/orders/${encodeURIComponent(number)}/pay`, { body: { paymentProvider: provider }, headers: token ? { 'x-order-token': token } : {} });
        if (r.redirectUrl) window.location.assign(r.redirectUrl);
      }}
    >
      {t('retry')}
    </button>
  );
}
