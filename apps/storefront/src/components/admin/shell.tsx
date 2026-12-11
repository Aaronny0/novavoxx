'use client';
import { usePathname } from 'next/navigation';
import NextLink from 'next/link';
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/hooks/use-session';
import { api } from '@/services/api-client';
import { cx } from '@/lib/format';
import { Logo } from '@/components/layout/logo';
import { AdminCodeGate } from './code-gate';
import { registerAdminSw } from './pwa';

const NAV: Array<{ group: string; items: Array<{ href: string; label: string; perm: string }> }> = [
  { group: 'Pilotage', items: [
    { href: '/admin', label: 'Tableau de bord', perm: 'dashboard.read' },
    { href: '/admin/orders', label: 'Commandes', perm: 'orders.read' },
    { href: '/admin/returns', label: 'Retours', perm: 'returns.write' },
    { href: '/admin/customers', label: 'Clients', perm: 'customers.read' },
    { href: '/admin/analytics', label: 'Visites & clics', perm: 'dashboard.read' },
    { href: '/admin/notifications', label: 'Notifications', perm: 'dashboard.read' },
    { href: '/admin/reviews', label: 'Avis', perm: 'reviews.moderate' },
  ] },
  { group: 'Catalogue', items: [
    { href: '/admin/products', label: 'Produits', perm: 'catalog.read' },
    { href: '/admin/categories', label: 'Catégories', perm: 'catalog.read' },
    { href: '/admin/attributes', label: 'Attributs', perm: 'catalog.read' },
    { href: '/admin/brands', label: 'Marques', perm: 'catalog.read' },
    { href: '/admin/collections', label: 'Collections', perm: 'catalog.read' },
    { href: '/admin/inventory', label: 'Stocks', perm: 'inventory.read' },
    { href: '/admin/suppliers', label: 'Fournisseurs', perm: 'suppliers.write' },
    { href: '/admin/imports', label: 'Imports', perm: 'imports.write' },
  ] },
  { group: 'Commerce', items: [
    { href: '/admin/promotions', label: 'Promotions', perm: 'promotions.write' },
    { href: '/admin/content', label: 'Contenus & accueil', perm: 'content.write' },
    { href: '/admin/search', label: 'Recherche & traductions', perm: 'translations.write' },
  ] },
  { group: 'Configuration', items: [
    { href: '/admin/markets', label: 'Marchés, taxes & livraison', perm: 'settings.write' },
    { href: '/admin/rates', label: 'Taux de change', perm: 'settings.write' },
    { href: '/admin/settings', label: 'Paramètres', perm: 'settings.write' },
    { href: '/admin/payment-account', label: 'Compte de paiement', perm: 'admins.manage' },
    { href: '/admin/staff', label: 'Équipe & rôles', perm: 'admins.manage' },
    { href: '/admin/audit', label: 'Journal d’activité', perm: 'audit.read' },
  ] },
];

/** Back-office : accès réservé au personnel ; chaque appel est de toute façon contrôlé par l'API (permissions). */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const { data: user, isLoading } = useSession();
  const pathname = usePathname();
  const qc = useQueryClient();
  const access = useQuery({
    queryKey: ['admin-access', user?.id],
    queryFn: () => api<{ allowed: boolean; verified: boolean }>('GET', '/auth/admin-access'),
    enabled: !!user?.isStaff,
  });
  const verified = !!user?.isStaff && !!access.data?.allowed && !!access.data.verified;
  const unread = useQuery({
    queryKey: ['admin', 'unread-count'],
    queryFn: () => api<{ unreadCount: number }>('GET', '/admin/notifications', { query: { unread: true } }),
    enabled: verified,
    refetchInterval: 20_000,
  });
  useEffect(() => { if (verified) void registerAdminSw(); }, [verified]);
  if (isLoading || (user?.isStaff && access.isLoading)) return <p className="p-10 text-sm text-muted">Chargement…</p>;
  if (!user) {
    return (
      <main id="main" className="grid min-h-dvh place-items-center bg-snow p-6">
        <div className="card max-w-md p-8 text-center">
          <Logo />
          <h1 className="mt-6 text-xl font-semibold">Administration NOVAVOX</h1>
          <p className="mt-2 text-sm text-muted">Connectez-vous avec un compte d’équipe.</p>
          <a href="/fr/connexion?next=/admin" className="btn-primary mt-6 inline-flex">Se connecter</a>
        </div>
      </main>
    );
  }
  if (!user.isStaff) {
    return (
      <main id="main" className="grid min-h-dvh place-items-center bg-snow p-6">
        <div className="card max-w-md p-8 text-center">
          <h1 className="text-xl font-semibold">Accès refusé</h1>
          <p className="mt-2 text-sm text-muted">Ce compte n’a pas accès à l’administration.</p>
          <a href="/fr" className="btn-secondary mt-6 inline-flex">Retour à la boutique</a>
        </div>
      </main>
    );
  }
  if (!access.data?.allowed) {
    return (
      <main id="main" className="grid min-h-dvh place-items-center bg-snow p-6">
        <div className="card max-w-md p-8 text-center">
          <h1 className="text-xl font-semibold">Accès refusé</h1>
          <p className="mt-2 text-sm text-muted">L’adresse {user.email} n’est pas autorisée à administrer la boutique.</p>
          <a href="/fr" className="btn-secondary mt-6 inline-flex">Retour à la boutique</a>
        </div>
      </main>
    );
  }
  // Code e-mail vérifié : toutes les requêtes admin refusées jusque-là (403) sont rejouées.
  if (!access.data.verified) return <AdminCodeGate email={user.email} onVerified={() => void qc.invalidateQueries()} />;
  const can = (p: string) => user.permissions.includes(p);
  const logout = async () => {
    await api('POST', '/auth/logout').catch(() => null);
    qc.clear();
    window.location.assign('/fr');
  };
  return (
    <div className="admin-shell min-h-dvh bg-snow lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2">Aller au contenu</a>
      <aside className="border-b border-line bg-navy text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-b-0">
        <div className="flex items-center justify-between px-5 py-4">
          <Logo inverted />
          <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-glacier">Admin</span>
        </div>
        <nav aria-label="Administration" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-5 lg:pb-6">
          {NAV.map((g) => {
            const items = g.items.filter((i) => can(i.perm));
            if (!items.length) return null;
            return (
              <div key={g.group} className="flex gap-1 lg:block">
                <p className="hidden px-2 pb-1 text-[11px] font-semibold uppercase tracking-widest text-white/50 lg:block">{g.group}</p>
                {items.map((i) => {
                  const active = i.href === '/admin' ? pathname === '/admin' : pathname.startsWith(i.href);
                  return (
                    <NextLink key={i.href} href={i.href} aria-current={active ? 'page' : undefined} className={cx('block whitespace-nowrap rounded-md px-3 py-1.5 text-sm pointer-coarse:py-3', active ? 'bg-white text-navy' : 'text-white/85 hover:bg-white/10')}>
                      {i.label}
                      {i.href === '/admin/notifications' && unread.data?.unreadCount ? <span className="ml-2 rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-bold text-navy">{unread.data.unreadCount}</span> : null}
                    </NextLink>
                  );
                })}
              </div>
            );
          })}
        </nav>
        {/* Visible aussi sur mobile : sans cela, impossible de se déconnecter. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-white/10 px-5 py-2 text-xs text-white/70 lg:block lg:py-4">
          <p className="min-w-0 truncate">{user.email}</p>
          <div className="flex gap-4 lg:mt-2">
            <a href="/fr" className="tap inline-flex items-center underline-offset-4 hover:underline">Voir la boutique</a>
            <button type="button" onClick={logout} className="tap underline-offset-4 hover:underline">Se déconnecter</button>
          </div>
        </div>
      </aside>
      <main id="main" className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
