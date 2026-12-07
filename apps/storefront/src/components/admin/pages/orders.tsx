'use client';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Paginated } from '@novavox/shared';
import { api } from '@/services/api-client';
import { ALink, Box, DemoTag, Loading, PageHeader, Pager, Pill, SearchBar, STATUS_FR, Table, fmtDate, fmtMoney, toMinor, useAdminMutation, useAdminQuery } from '../kit';

const STATUSES = ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'PAYMENT_FAILED', 'EXPIRED', 'REFUNDED'];
/** Transitions manuelles permises (sous-ensemble de la machine à états serveur). */
const MANUAL: Record<string, string[]> = {
  PENDING_PAYMENT: ['CANCELLED'],
  PAID: ['PROCESSING', 'SHIPPED'],
  PROCESSING: ['SHIPPED'],
  SHIPPED: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'DELIVERED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
};

interface OrderRow { id: string; orderNumber: string; email: string; status: string; total: number; currency: string; createdAt: string; isDemo: boolean; _count: { lines: number }; payments: Array<{ status: string; provider: string }> }

export function AdminOrders() {
  const sp = useSearchParams();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const q = sp.get('q') ?? '';
  const status = sp.get('status') ?? '';
  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v) p.set(k, v); else p.delete(k);
    setPage(1);
    router.replace(`/admin/orders?${p.toString()}`);
  };
  const list = useAdminQuery<Paginated<OrderRow>>(['orders', q, status, page], '/admin/orders', { q: q || undefined, status: status || undefined, page, pageSize: 25 });
  return (
    <>
      <PageHeader title="Commandes" intro="Recherche par numéro, e-mail ou SKU. Les statuts suivent la machine à états du serveur." />
      <SearchBar value={q} onChange={(v) => setParam('q', v)} placeholder="N° de commande, e-mail, SKU">
        <label className="sr-only" htmlFor="st">Statut</label>
        <select id="st" className="field h-10 w-auto" value={status} onChange={(e) => setParam('status', e.target.value)}>
          <option value="">Tous les statuts</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_FR[s] ?? s}</option>)}
        </select>
      </SearchBar>
      <Loading q={list} />
      <Table rows={list.data?.items} empty="Aucune commande." columns={[
        { key: 'n', label: 'N°', render: (o) => <><ALink href={`/admin/orders/${o.id}`}>{o.orderNumber}</ALink>{o.isDemo ? <DemoTag /> : null}</> },
        { key: 'd', label: 'Date', render: (o) => fmtDate(o.createdAt, true) },
        { key: 'c', label: 'Client', render: (o) => o.email },
        { key: 's', label: 'Statut', render: (o) => <Pill status={o.status} /> },
        { key: 'p', label: 'Paiement', render: (o) => (o.payments[0] ? <span className="text-xs">{STATUS_FR[o.payments[0].status] ?? o.payments[0].status} · {o.payments[0].provider}</span> : '—') },
        { key: 'l', label: 'Articles', render: (o) => o._count.lines, className: 'text-right' },
        { key: 't', label: 'Total', render: (o) => fmtMoney(o.total, o.currency), className: 'text-right whitespace-nowrap' },
      ]} />
      <Pager data={list.data} page={page} setPage={setPage} />
    </>
  );
}

interface Addr { firstName: string; lastName: string; company?: string; street: string; streetNo?: string; line2?: string; postalCode?: string; city: string; region?: string; countryCode: string; phone: string }
interface OrderFull {
  id: string; orderNumber: string; status: string; email: string; currency: string; isDemo: boolean; createdAt: string; paidAt: string | null; locale: string;
  subtotal: number; discountTotal: number; shippingTotal: number; taxTotal: number; total: number;
  shippingAddress: Addr; billingAddress: Addr | null; shippingMethod: { name?: string; carrier?: string; code?: string };
  user: { id: string; email: string; firstName: string; lastName: string } | null; market: { code: string; name: string };
  lines: Array<{ id: string; name: string; sku: string; variantLabel: string | null; quantity: number; unitPrice: number; total: number }>;
  history: Array<{ id: string; fromStatus: string | null; toStatus: string; source: string; note: string | null; createdAt: string }>;
  notes: Array<{ id: string; body: string; createdAt: string }>;
  payments: Array<{ id: string; provider: string; status: string; amount: number; refundedAmount: number; currency: string; providerReference: string | null; createdAt: string; refunds: Array<{ id: string; amount: number; status: string; reason: string | null; createdAt: string }>; events: Array<{ type: string; receivedAt: string; error: string | null }> }>;
  shipments: Array<{ id: string; carrier: string; trackingNumber: string | null; trackingUrl: string | null; status: string; events: Array<{ id: string; status: string; description: string | null; location: string | null; occurredAt: string; source: string }> }>;
  returns: Array<{ id: string; status: string; reason: string; createdAt: string }>;
}

export function AdminOrder({ id }: { id: string }) {
  const q = useAdminQuery<OrderFull>(['order', id], `/admin/orders/${id}`);
  const inv = { invalidate: ['order', id] as const };
  const [note, setNote] = useState('');
  const [transitionNote, setTransitionNote] = useState('');
  const transition = useAdminMutation((to: string) => api('POST', `/admin/orders/${id}/transition`, { body: { to, note: transitionNote || undefined } }), { success: 'Statut mis à jour.', ...inv, onDone: () => setTransitionNote('') });
  const addNote = useAdminMutation(() => api('POST', `/admin/orders/${id}/notes`, { body: { body: note } }), { success: 'Note ajoutée.', ...inv, onDone: () => setNote('') });
  const [ship, setShip] = useState({ carrier: '', trackingNumber: '', trackingUrl: '' });
  const addShipment = useAdminMutation(() => api('POST', `/admin/orders/${id}/shipments`, { body: { carrier: ship.carrier, trackingNumber: ship.trackingNumber || undefined, trackingUrl: ship.trackingUrl || undefined } }), { success: 'Expédition créée.', ...inv, onDone: () => setShip({ carrier: '', trackingNumber: '', trackingUrl: '' }) });

  const o = q.data;
  if (!o) return <Loading q={q} />;
  const options = MANUAL[o.status] ?? [];
  return (
    <>
      <PageHeader
        title={`Commande ${o.orderNumber}`}
        intro={<>Créée le {fmtDate(o.createdAt, true)} · marché {o.market.name} · langue {o.locale.toUpperCase()} {o.isDemo ? <DemoTag /> : null}</>}
        actions={<><Pill status={o.status} /><ALink href="/admin/orders" className="text-sm">← Toutes les commandes</ALink></>}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Box title="Articles (instantané de commande)">
            <Table rows={o.lines} columns={[
              { key: 'n', label: 'Produit', render: (l) => <>{l.name}{l.variantLabel ? <span className="text-muted"> · {l.variantLabel}</span> : null}<br /><code className="text-xs text-muted">{l.sku}</code></> },
              { key: 'q', label: 'Qté', render: (l) => l.quantity, className: 'text-right' },
              { key: 'u', label: 'Prix unitaire', render: (l) => fmtMoney(l.unitPrice, o.currency), className: 'text-right' },
              { key: 't', label: 'Total', render: (l) => fmtMoney(l.total, o.currency), className: 'text-right' },
            ]} />
            <dl className="ml-auto mt-4 max-w-xs space-y-1 text-sm">
              <Row k="Sous-total" v={fmtMoney(o.subtotal, o.currency)} />
              {o.discountTotal ? <Row k="Remises" v={`− ${fmtMoney(o.discountTotal, o.currency)}`} /> : null}
              <Row k="Livraison" v={fmtMoney(o.shippingTotal, o.currency)} />
              <Row k="dont taxes" v={fmtMoney(o.taxTotal, o.currency)} />
              <Row k="Total" v={fmtMoney(o.total, o.currency)} strong />
            </dl>
          </Box>

          <Box title="Paiements & remboursements">
            {o.payments.length ? o.payments.map((p) => <PaymentBlock key={p.id} p={p} orderId={o.id} />) : <p className="text-sm text-muted">Aucun paiement.</p>}
          </Box>

          <Box title="Expéditions">
            {o.shipments.map((s) => <ShipmentBlock key={s.id} s={s} orderId={o.id} />)}
            {['PAID', 'PROCESSING'].includes(o.status) ? (
              <form className="mt-4 grid gap-3 rounded-md bg-snow p-4 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); if (ship.carrier.trim()) addShipment.mutate(undefined); }}>
                <p className="text-sm font-semibold sm:col-span-3">Nouvelle expédition</p>
                <input aria-label="Transporteur" placeholder="Transporteur *" className="field" value={ship.carrier} onChange={(e) => setShip({ ...ship, carrier: e.target.value })} />
                <input aria-label="N° de suivi" placeholder="N° de suivi" className="field" value={ship.trackingNumber} onChange={(e) => setShip({ ...ship, trackingNumber: e.target.value })} />
                <input aria-label="URL de suivi" placeholder="URL de suivi (sinon modèle du mode)" className="field" value={ship.trackingUrl} onChange={(e) => setShip({ ...ship, trackingUrl: e.target.value })} />
                <div className="sm:col-span-3"><button type="submit" className="btn-primary btn-sm" disabled={!ship.carrier.trim() || addShipment.isPending}>Créer l’expédition</button></div>
              </form>
            ) : !o.shipments.length ? <p className="text-sm text-muted">Expédition possible une fois la commande payée.</p> : null}
          </Box>

          <Box title="Historique des statuts">
            <ol className="space-y-2 text-sm">
              {o.history.map((h) => (
                <li key={h.id} className="flex flex-wrap gap-2">
                  <span className="text-muted">{fmtDate(h.createdAt, true)}</span>
                  <span>{h.fromStatus ? `${STATUS_FR[h.fromStatus] ?? h.fromStatus} → ` : ''}<strong>{STATUS_FR[h.toStatus] ?? h.toStatus}</strong></span>
                  <span className="text-xs text-muted">({h.source})</span>
                  {h.note ? <span className="text-muted">— {h.note}</span> : null}
                </li>
              ))}
            </ol>
          </Box>
        </div>

        <div className="space-y-6">
          <Box title="Changer le statut">
            {options.length ? (
              <div className="space-y-3">
                <input aria-label="Note (facultative)" placeholder="Note (facultative)" className="field" value={transitionNote} onChange={(e) => setTransitionNote(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  {options.map((to) => (
                    <button key={to} type="button" className={to === 'CANCELLED' ? 'btn-ghost btn-sm text-danger' : 'btn-secondary btn-sm'} disabled={transition.isPending} onClick={() => (to !== 'CANCELLED' || window.confirm('Annuler cette commande ? Le stock réservé sera libéré.')) && transition.mutate(to)}>
                      → {STATUS_FR[to] ?? to}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted">Une commande payée ne s’annule pas : effectuez un remboursement.</p>
              </div>
            ) : <p className="text-sm text-muted">Aucune transition manuelle possible depuis ce statut.</p>}
          </Box>
          <Box title="Client">
            <p className="text-sm">{o.user ? <ALink href={`/admin/customers/${o.user.id}`}>{o.user.firstName} {o.user.lastName}</ALink> : 'Invité'}<br /><span className="text-muted">{o.email}</span></p>
          </Box>
          <Box title="Livraison">
            <AddressView a={o.shippingAddress} />
            <p className="mt-2 text-xs text-muted">{o.shippingMethod.name ?? o.shippingMethod.code} {o.shippingMethod.carrier ? `· ${o.shippingMethod.carrier}` : ''}</p>
          </Box>
          {o.billingAddress ? <Box title="Facturation"><AddressView a={o.billingAddress} /></Box> : null}
          {o.returns.length ? (
            <Box title="Retours">
              <ul className="space-y-1 text-sm">{o.returns.map((r) => <li key={r.id}><Pill status={r.status} /> <span className="text-muted">{fmtDate(r.createdAt)} — {r.reason}</span></li>)}</ul>
              <ALink href="/admin/returns" className="mt-2 inline-block text-xs">Gérer les retours</ALink>
            </Box>
          ) : null}
          <Box title="Notes internes">
            <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate(undefined); }} className="space-y-2">
              <textarea aria-label="Nouvelle note" rows={3} className="field h-auto py-2" value={note} onChange={(e) => setNote(e.target.value)} />
              <button type="submit" className="btn-secondary btn-sm" disabled={!note.trim() || addNote.isPending}>Ajouter</button>
            </form>
            <ul className="mt-4 space-y-3 text-sm">{o.notes.map((n) => <li key={n.id} className="rounded bg-snow p-3"><p className="whitespace-pre-line">{n.body}</p><p className="mt-1 text-xs text-muted">{fmtDate(n.createdAt, true)}</p></li>)}</ul>
          </Box>
        </div>
      </div>
    </>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={`flex justify-between ${strong ? 'border-t border-line pt-1 font-semibold text-navy' : ''}`}><dt>{k}</dt><dd>{v}</dd></div>;
}

function AddressView({ a }: { a: Addr }) {
  return <p className="text-sm leading-6">{a.firstName} {a.lastName}{a.company ? `, ${a.company}` : ''}<br />{[a.streetNo, a.street].filter(Boolean).join(' ')}{a.line2 ? <><br />{a.line2}</> : null}<br />{[a.postalCode, a.city].filter(Boolean).join(' ')}{a.region ? `, ${a.region}` : ''} · {a.countryCode}<br /><span className="text-muted">{a.phone}</span></p>;
}

function PaymentBlock({ p, orderId }: { p: OrderFull['payments'][number]; orderId: string }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const refundable = p.amount - p.refundedAmount;
  const refund = useAdminMutation(() => api('POST', '/admin/refunds', { body: { paymentId: p.id, amount: toMinor(amount, p.currency), reason: reason || undefined } }), { success: 'Remboursement enregistré.', invalidate: ['order', orderId], onDone: () => { setAmount(''); setReason(''); } });
  const canRefund = ['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(p.status) && refundable > 0;
  return (
    <div className="border-b border-line py-3 text-sm last:border-0">
      <div className="flex flex-wrap items-center gap-3">
        <Pill status={p.status} />
        <span>{p.provider}</span>
        <span className="font-semibold">{fmtMoney(p.amount, p.currency)}</span>
        {p.refundedAmount ? <span className="text-muted">remboursé : {fmtMoney(p.refundedAmount, p.currency)}</span> : null}
        <span className="text-xs text-muted">{fmtDate(p.createdAt, true)}</span>
      </div>
      {p.providerReference ? <p className="mt-1 text-xs text-muted">Réf. prestataire : <code>{p.providerReference}</code></p> : null}
      {p.events.length ? <p className="mt-1 text-xs text-muted">Événements : {p.events.map((e) => `${e.type}${e.error ? ' (erreur)' : ''}`).join(', ')}</p> : null}
      {p.refunds.map((r) => <p key={r.id} className="mt-1 text-xs">↩ {fmtMoney(r.amount, p.currency)} · <Pill status={r.status} /> {r.reason ? `· ${r.reason}` : ''} · {fmtDate(r.createdAt, true)}</p>)}
      {canRefund ? (
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const minor = toMinor(amount, p.currency); if (minor > 0 && minor <= refundable && window.confirm(`Rembourser ${fmtMoney(minor, p.currency)} via ${p.provider} ?`)) refund.mutate(undefined); }}>
          <input aria-label="Montant à rembourser" inputMode="decimal" placeholder={`Montant (max ${fmtMoney(refundable, p.currency)})`} className="field h-9 w-56" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <input aria-label="Motif" placeholder="Motif" className="field h-9 w-56" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="submit" className="btn-secondary btn-sm" disabled={!amount || refund.isPending}>Rembourser</button>
        </form>
      ) : null}
    </div>
  );
}

const SHIP_EVENTS = ['SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'EXCEPTION', 'RETURNED'];

function ShipmentBlock({ s, orderId }: { s: OrderFull['shipments'][number]; orderId: string }) {
  const [ev, setEv] = useState({ status: 'SHIPPED', description: '', location: '', occurredAt: new Date().toISOString().slice(0, 16) });
  const add = useAdminMutation(() => api('POST', `/admin/shipments/${s.id}/events`, { body: { status: ev.status, description: ev.description || undefined, location: ev.location || undefined, occurredAt: new Date(ev.occurredAt).toISOString() } }), { success: 'Événement de suivi ajouté.', invalidate: ['order', orderId] });
  return (
    <div className="border-b border-line py-3 text-sm last:border-0">
      <p className="flex flex-wrap items-center gap-2"><strong>{s.carrier}</strong>{s.trackingNumber ? <code className="text-xs">{s.trackingNumber}</code> : null}<Pill status={s.status} />{s.trackingUrl ? <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="link text-xs">Suivi transporteur ↗</a> : null}</p>
      <ul className="mt-2 space-y-1 text-xs text-muted">{s.events.map((e) => <li key={e.id}>{fmtDate(e.occurredAt, true)} · {STATUS_FR[e.status] ?? e.status}{e.location ? ` · ${e.location}` : ''}{e.description ? ` — ${e.description}` : ''} <span className="uppercase">({e.source === 'MANUAL' ? 'saisie manuelle' : e.source})</span></li>)}</ul>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); add.mutate(undefined); }}>
        <select aria-label="Statut de suivi" className="field h-9 w-auto" value={ev.status} onChange={(e) => setEv({ ...ev, status: e.target.value })}>{SHIP_EVENTS.map((x) => <option key={x} value={x}>{STATUS_FR[x] ?? x}</option>)}</select>
        <input aria-label="Date" type="datetime-local" className="field h-9 w-auto" value={ev.occurredAt} onChange={(e) => setEv({ ...ev, occurredAt: e.target.value })} />
        <input aria-label="Lieu" placeholder="Lieu" className="field h-9 w-40" value={ev.location} onChange={(e) => setEv({ ...ev, location: e.target.value })} />
        <input aria-label="Description" placeholder="Description" className="field h-9 w-56" value={ev.description} onChange={(e) => setEv({ ...ev, description: e.target.value })} />
        <button type="submit" className="btn-secondary btn-sm" disabled={add.isPending}>Ajouter un événement</button>
      </form>
    </div>
  );
}
