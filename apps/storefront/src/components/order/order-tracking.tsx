'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useSession } from '@/hooks/use-session';
import { readGuestToken, saveGuestToken, type OrderDetail as Order } from '@/lib/order-types';
import { OrderDetail } from './order-detail';

/** Suivi d'une commande : propriétaire connecté, ou invité muni du lien reçu par e-mail (jeton). */
export function OrderTracking({ number }: { number: string }) {
  const t = useTranslations('order');
  const tp = useTranslations('payment');
  const tc = useTranslations('common');
  const sp = useSearchParams();
  const { data: user, isLoading: sessionLoading } = useSession();
  const [token, setToken] = useState<string | undefined>();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const fromUrl = sp.get('token');
    if (fromUrl) {
      saveGuestToken(number, fromUrl);
      // Le jeton ne reste pas dans l'URL (historique, partage d'écran, en-tête Referer).
      window.history.replaceState(null, '', window.location.pathname);
    }
    setToken(fromUrl ?? readGuestToken(number));
    setReady(true);
  }, [sp, number]);

  const q = useQuery({
    queryKey: ['order', number, !!token],
    queryFn: () => api<Order>('GET', `/orders/${encodeURIComponent(number)}`, { headers: token ? { 'x-order-token': token } : {} }),
    enabled: ready && !sessionLoading,
    retry: false,
  });

  if (q.isLoading || !ready) return <p className="text-sm text-muted">{tc('loading')}</p>;
  if (q.isError || !q.data) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-semibold">{t('lookupTitle')}</h1>
        <p className="mt-2 text-sm text-muted">{tp('unknown')}</p>
        <p className="mt-1 text-sm text-muted">{t('lookupIntro')}</p>
        {!user ? <Link href="/login" className="btn-primary mt-6">{tc('continue')}</Link> : null}
      </div>
    );
  }
  return <OrderDetail order={q.data} token={token} owner={!!user && user.email === q.data.email} />;
}
