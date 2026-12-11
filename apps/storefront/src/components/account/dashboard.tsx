'use client';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import type { Locale, OrderStatus, ProductCardView } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { formatDate, money } from '@/lib/format';
import { StatusBadge } from '@/components/order/order-detail';
import { ProductRail } from '@/components/product/product-rail';
import { ResendVerification } from './resend-verification';

interface Dashboard {
  user: { firstName: string; lastName: string; email: string; emailVerifiedAt: string | null };
  recentOrders: Array<{ orderNumber: string; status: OrderStatus; total: number; currency: string; createdAt: string; lines?: Array<{ imageUrl: string | null }> }>;
  unreadNotifications: number;
  wishlistCount: number;
  recommendations: ProductCardView[];
}

export function AccountDashboard() {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const locale = useLocale() as Locale;
  const { data, isLoading } = useQuery({ queryKey: ['account', 'dashboard'], queryFn: () => api<Dashboard>('GET', '/account/dashboard') });
  if (isLoading || !data) return <p className="text-sm text-muted">{tc('loading')}</p>;
  return (
    <div className="space-y-8">
      {!data.user.emailVerifiedAt ? (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-ink">{t('emailNotVerified')}</p>
          <ResendVerification />
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link href="/account/orders" className="card p-5 hover:ring-navy"><p className="text-sm text-muted">{t('orders')}</p><p className="mt-1 font-display text-2xl font-bold text-navy">{data.recentOrders.length}</p></Link>
        <Link href="/wishlist" className="card p-5 hover:ring-navy"><p className="text-sm text-muted">{t('wishlist')}</p><p className="mt-1 font-display text-2xl font-bold text-navy">{data.wishlistCount}</p></Link>
        <Link href="/account/notifications" className="card p-5 hover:ring-navy"><p className="text-sm text-muted">{t('notifications')}</p><p className="mt-1 text-sm font-medium text-navy">{t('unreadNotifications', { count: data.unreadNotifications })}</p></Link>
      </div>
      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t('recentOrders')}</h2>
          <Link href="/account/orders" className="tap inline-flex shrink-0 items-center justify-end text-sm font-semibold text-slate hover:underline">{t('viewAll')}</Link>
        </div>
        {data.recentOrders.length ? (
          <ul className="divide-y divide-line">
            {data.recentOrders.map((o) => (
              <li key={o.orderNumber}>
                <Link href={{ pathname: '/account/orders/[number]', params: { number: o.orderNumber } }} className="flex flex-wrap items-center gap-4 py-3.5 text-sm hover:bg-snow">
                  <span className="flex -space-x-2">
                    {(o.lines ?? []).slice(0, 3).map((l, i) => (
                      <span key={i} className="relative size-9 overflow-hidden rounded-full bg-snow ring-2 ring-white">{l.imageUrl ? <Image src={l.imageUrl} alt="" fill sizes="36px" className="bg-white object-contain" /> : null}</span>
                    ))}
                  </span>
                  <span className="font-medium text-navy">{o.orderNumber}</span>
                  <span className="text-muted">{formatDate(o.createdAt, locale)}</span>
                  <StatusBadge status={o.status} />
                  <span className="ml-auto font-semibold">{money({ amount: o.total, currency: o.currency }, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t('noOrders')}</p>
        )}
      </section>
      {data.recommendations.length ? <ProductRail products={data.recommendations} /> : null}
    </div>
  );
}
