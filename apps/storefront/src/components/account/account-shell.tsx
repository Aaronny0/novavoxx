'use client';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import type { AppPathname } from '@/i18n/routing';
import { api } from '@/services/api-client';
import { useSession } from '@/hooks/use-session';
import { cx } from '@/lib/format';

const NAV: Array<{ href: AppPathname; key: string }> = [
  { href: '/account', key: 'dashboard' },
  { href: '/account/orders', key: 'orders' },
  { href: '/wishlist', key: 'wishlist' },
  { href: '/account/addresses', key: 'addresses' },
  { href: '/account/profile', key: 'profile' },
  { href: '/account/security', key: 'security' },
  { href: '/account/reviews', key: 'reviews' },
  { href: '/account/returns', key: 'returns' },
  { href: '/account/notifications', key: 'notifications' },
  { href: '/account/history', key: 'history' },
];

/** Espace client : accès réservé (session vérifiée par l'API à chaque appel ; redirection si absente). */
export function AccountShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations('account');
  const ta = useTranslations('auth');
  const tc = useTranslations('common');
  const { data: user, isLoading } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();

  useEffect(() => {
    if (!isLoading && !user) router.replace('/login');
  }, [isLoading, user, router]);

  if (isLoading || !user) return <div className="container-page py-16 text-sm text-muted">{tc('loading')}</div>;

  async function logout() {
    await api('POST', '/auth/logout').catch(() => undefined);
    qc.clear();
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{t('title')}</p>
          <h1 className="mt-1 text-3xl font-bold">{t('hello', { name: user.firstName })}</h1>
        </div>
        <button type="button" onClick={logout} className="btn-secondary btn-sm">{ta('logout')}</button>
      </div>
      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <nav aria-label={t('title')} className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <ul className="flex gap-1 lg:flex-col">
            {NAV.map((n) => {
              const active = n.href === '/account' ? pathname === '/account' : pathname.startsWith(n.href);
              return (
                <li key={n.href}>
                  <Link href={n.href as '/account'} aria-current={active ? 'page' : undefined} className={cx('block whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium', active ? 'bg-navy text-white' : 'text-ink hover:bg-white')}>
                    {t(n.key)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
