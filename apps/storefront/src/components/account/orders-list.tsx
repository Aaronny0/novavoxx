'use client';
import { useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import type { Locale, Paginated } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { formatDate, money } from '@/lib/format';
import type { OrderDetail as Order, OrderSummary } from '@/lib/order-types';
import { OrderDetail, StatusBadge } from '@/components/order/order-detail';

export function OrdersList() {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const locale = useLocale() as Locale;
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ['orders', page], queryFn: () => api<Paginated<OrderSummary>>('GET', '/orders', { query: { page, pageSize: 10 } }), placeholderData: (p) => p });
  if (isLoading) return <p className="text-sm text-muted">{tc('loading')}</p>;
  if (!data?.items.length) return <div className="card p-8 text-center text-sm text-muted">{t('noOrders')}</div>;
  return (
    <div>
      <ul className="space-y-3">
        {data.items.map((o) => (
          <li key={o.id}>
            <Link href={{ pathname: '/account/orders/[number]', params: { number: o.orderNumber } }} className="card flex flex-wrap items-center gap-4 p-4 hover:ring-navy">
              <span className="flex -space-x-2">
                {o.lines.slice(0, 4).map((l, i) => (
                  <span key={i} className="relative size-11 overflow-hidden rounded-full bg-snow ring-2 ring-white">{l.imageUrl ? <Image src={l.imageUrl} alt="" fill sizes="44px" className="bg-white object-contain" /> : null}</span>
                ))}
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-navy">{o.orderNumber}</span>
                <span className="text-xs text-muted">{formatDate(o.createdAt, locale)} · {t('items', { count: o.lines.reduce((s, l) => s + l.quantity, 0) })}</span>
              </span>
              <StatusBadge status={o.status} />
              <span className="ml-auto font-semibold">{money({ amount: o.total, currency: o.currency }, locale)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {data.totalPages > 1 ? (
        <div className="mt-6 flex items-center justify-center gap-3 text-sm">
          <button type="button" className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{tc('previous')}</button>
          <span className="text-muted">{tc('page', { page, total: data.totalPages })}</span>
          <button type="button" className="btn-secondary btn-sm" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>{tc('next')}</button>
        </div>
      ) : null}
    </div>
  );
}

export function AccountOrder({ number }: { number: string }) {
  const tc = useTranslations('common');
  const { data, isLoading, isError } = useQuery({ queryKey: ['order', number, false], queryFn: () => api<Order>('GET', `/orders/${encodeURIComponent(number)}`) });
  if (isLoading) return <p className="text-sm text-muted">{tc('loading')}</p>;
  if (isError || !data) return <p className="text-sm text-danger">{tc('notFoundText')}</p>;
  return <OrderDetail order={data} owner />;
}
