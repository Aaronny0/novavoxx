'use client';
import { useMemo, useState } from 'react';
import { Box, Loading, PageHeader, Table, fmtDate, fmtMoney, useAdminQuery, ALink } from '../kit';

interface Dashboard {
  period: { from: string; to: string };
  revenue: Array<{ currency: string; amount: number; orders: number; averageOrder: number }>;
  orders: number;
  unitsSold: number;
  productViews: number;
  topProducts: Array<{ productId: string; name: string; quantity: number; revenue: number }>;
  pendingPayments: number;
  ordersToPrepare: number;
  lowStock: { count: number; items: Array<{ variantId: string; sku: string; quantity: number; reserved: number; alertThreshold: number }> };
  series: Array<{ day: string; currency: string; revenue: number; orders: number }>;
}

const PERIODS = [7, 30, 90, 365];

/** Indicateurs calculés côté serveur sur les seules commandes réellement payées (hors démo). */
export function AdminDashboard() {
  const [days, setDays] = useState(30);
  // Début de période figé par sélection (sinon la clé de requête change à chaque rendu).
  const from = useMemo(() => new Date(Date.now() - days * 86_400_000).toISOString(), [days]);
  const q = useAdminQuery<Dashboard>(['dashboard', days], '/admin/dashboard', { from });
  const d = q.data;
  const main = d?.revenue[0];
  const maxDay = Math.max(1, ...(d?.series.filter((s) => s.currency === main?.currency).map((s) => s.revenue) ?? [1]));
  return (
    <>
      <PageHeader
        title="Tableau de bord"
        intro="Chiffres calculés uniquement à partir des commandes payées (les commandes de démonstration sont exclues)."
        actions={
          <div role="group" aria-label="Période" className="flex rounded-md bg-white p-1 ring-1 ring-line">
            {PERIODS.map((p) => (
              <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)} className={`rounded px-3 py-1 text-sm ${days === p ? 'bg-navy text-white' : 'text-ink hover:bg-snow'}`}>{p} j</button>
            ))}
          </div>
        }
      />
      <Loading q={q} />
      {d ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Chiffre d’affaires" value={d.revenue.length ? d.revenue.map((r) => fmtMoney(r.amount, r.currency)).join(' · ') : fmtMoney(0)} />
            <Kpi label="Commandes payées" value={String(d.orders)} sub={main ? `Panier moyen ${fmtMoney(main.averageOrder, main.currency)}` : undefined} />
            <Kpi label="Articles vendus" value={String(d.unitsSold)} />
            <Kpi label="Vues produit" value={String(d.productViews)} sub={d.productViews && d.orders ? `Conversion ≈ ${((d.orders / d.productViews) * 100).toFixed(1)} % (commandes / vues)` : undefined} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Kpi label="À préparer" value={String(d.ordersToPrepare)} href="/admin/orders?status=PAID" />
            <Kpi label="Paiements en attente" value={String(d.pendingPayments)} href="/admin/orders?status=PENDING_PAYMENT" />
            <Kpi label="Alertes de stock" value={String(d.lowStock.count)} href="/admin/inventory?low=true" tone={d.lowStock.count ? 'warn' : undefined} />
          </div>
          <Box title={`Ventes par jour${main ? ` (${main.currency})` : ''}`}>
            {d.series.length ? (
              <div className="flex h-40 items-end gap-1" role="img" aria-label="Histogramme du chiffre d’affaires quotidien">
                {d.series.filter((s) => s.currency === main?.currency).map((s) => (
                  <div key={s.day} className="group relative flex-1">
                    <div className="rounded-t bg-slate transition-colors group-hover:bg-gold" style={{ height: `${Math.max(2, (s.revenue / maxDay) * 150)}px` }} />
                    <span className="pointer-events-none absolute -top-12 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded bg-navy px-2 py-1 text-xs text-white group-hover:block">{fmtDate(s.day)} · {fmtMoney(s.revenue, s.currency)} · {s.orders} cmd</span>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-muted">Aucune vente payée sur la période.</p>}
          </Box>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Box title="Meilleures ventes">
              <Table rows={d.topProducts} rowKey={(r) => r.productId} empty="Aucune vente sur la période." columns={[
                { key: 'name', label: 'Produit', render: (r) => <ALink href={`/admin/products/${r.productId}`}>{r.name}</ALink> },
                { key: 'q', label: 'Qté', render: (r) => r.quantity, className: 'text-right' },
                { key: 'rev', label: 'CA (devise de commande)', render: (r) => (main ? fmtMoney(r.revenue, main.currency) : r.revenue), className: 'text-right' },
              ]} />
            </Box>
            <Box title="Stocks bas" actions={<ALink href="/admin/inventory?low=true" className="text-xs">Tout voir</ALink>}>
              <Table rows={d.lowStock.items} rowKey={(r) => r.variantId} empty="Aucune alerte." columns={[
                { key: 'sku', label: 'SKU', render: (r) => <code className="text-xs">{r.sku}</code> },
                { key: 'av', label: 'Disponible', render: (r) => r.quantity - r.reserved, className: 'text-right' },
                { key: 'th', label: 'Seuil', render: (r) => r.alertThreshold, className: 'text-right' },
              ]} />
            </Box>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Kpi({ label, value, sub, href, tone }: { label: string; value: string; sub?: string; href?: string; tone?: 'warn' }) {
  const body = (
    <div className={`h-full rounded-lg bg-white p-5 ring-1 ${tone === 'warn' ? 'ring-gold' : 'ring-line'} ${href ? 'hover:ring-slate' : ''}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-navy">{value}</p>
      {sub ? <p className="mt-1 text-xs text-muted">{sub}</p> : null}
    </div>
  );
  return href ? <a href={href} className="block">{body}</a> : body;
}
