'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import type { Locale } from '@novavox/shared';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { money } from '@/lib/format';

/**
 * Page du prestataire de TEST : n'existe que si le prestataire « test » est activé côté serveur.
 * Le choix déclenche un webhook signé traité par le backend, exactement comme un prestataire réel.
 */
export function TestPayment() {
  const t = useTranslations('payment');
  const locale = useLocale() as Locale;
  const sp = useSearchParams();
  const ref = sp.get('ref') ?? '';
  const errorMessage = useErrorMessage();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const info = useQuery({ queryKey: ['test-payment', ref], queryFn: () => api<{ amount: number; currency: string; status: string; orderNumber: string }>('GET', '/payments/test/info', { query: { ref } }), enabled: !!ref });

  async function act(outcome: 'SUCCEEDED' | 'FAILED' | 'CANCELLED') {
    setBusy(outcome);
    setError(null);
    try {
      const r = await api<{ orderNumber: string; locale: string }>('POST', '/payments/test/simulate', { body: { reference: ref, outcome } });
      window.location.assign(`/${r.locale}/payment-result?order=${encodeURIComponent(r.orderNumber)}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  }

  return (
    <div className="container-page flex justify-center py-12 sm:py-20">
      <div className="card w-full max-w-md overflow-hidden">
        <div className="bg-navy px-6 py-5 text-white">
          <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-gold">Test</p>
          <h1 className="mt-1 text-xl font-semibold text-white">{t('testTitle')}</h1>
        </div>
        <div className="space-y-5 p-6">
          <p className="text-sm leading-6 text-muted">{t('testIntro')}</p>
          {info.isError ? <p role="alert" className="text-sm text-danger">{t('unknown')}</p> : null}
          {info.data ? (
            <dl className="space-y-2 rounded-md bg-snow p-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted">{t('order', { number: info.data.orderNumber })}</dt></div>
              <div className="flex justify-between"><dt className="text-muted">{t('amount')}</dt><dd className="font-display text-lg font-bold text-navy">{money(info.data, locale)}</dd></div>
            </dl>
          ) : null}
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          <div className="grid gap-2">
            <button type="button" disabled={!info.data || !!busy} onClick={() => act('SUCCEEDED')} className="btn-primary">{busy === 'SUCCEEDED' ? t('processing') : t('succeed')}</button>
            <button type="button" disabled={!info.data || !!busy} onClick={() => act('FAILED')} className="btn-secondary">{busy === 'FAILED' ? t('processing') : t('fail')}</button>
            <button type="button" disabled={!info.data || !!busy} onClick={() => act('CANCELLED')} className="btn-ghost">{t('cancel')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
