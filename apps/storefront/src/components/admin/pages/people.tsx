'use client';
import { useState } from 'react';
import type { Paginated } from '@novavox/shared';
import { api } from '@/services/api-client';
import { ALink, Box, Loading, PageHeader, Pager, Pill, SearchBar, STATUS_FR, Table, fmtDate, fmtMoney, useAdminMutation, useAdminQuery } from '../kit';

/* ───────────── Retours ───────────── */

const RETURN_NEXT: Record<string, string[]> = {
  REQUESTED: ['APPROVED', 'REJECTED'], APPROVED: ['RECEIVED', 'CLOSED'], RECEIVED: ['INSPECTED'],
  INSPECTED: ['REFUNDED', 'REPLACED', 'REJECTED'], REFUNDED: ['CLOSED'], REPLACED: ['CLOSED'], REJECTED: ['CLOSED'], CLOSED: [],
};
interface ReturnRow { id: string; status: string; reason: string; createdAt: string; orderId: string; order: { orderNumber: string; email: string }; lines: Array<{ id: string; quantity: number; orderLine: { name: string; sku: string; unitPrice: number } }> }

export function AdminReturns() {
  const [status, setStatus] = useState('');
  const q = useAdminQuery<ReturnRow[]>(['returns', status], '/admin/returns', { status: status || undefined });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const move = useAdminMutation(({ id, to }: { id: string; to: string }) => api('POST', `/admin/returns/${id}/transition`, { body: { to, note: notes[id] || undefined } }), { success: 'Retour mis à jour (client notifié).', invalidate: ['returns'] });
  return (
    <>
      <PageHeader title="Retours" intro="Le remboursement financier se fait depuis la commande (bouton Rembourser) ; le statut « Remboursé » ici documente l’issue du retour." />
      <div className="mb-4">
        <label htmlFor="rs" className="sr-only">Statut</label>
        <select id="rs" className="field h-10 w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous les statuts</option>
          {Object.keys(RETURN_NEXT).map((s) => <option key={s} value={s}>{STATUS_FR[s] ?? s}</option>)}
        </select>
      </div>
      <Loading q={q} />
      <div className="space-y-4">
        {q.data?.length === 0 ? <p className="text-sm text-muted">Aucune demande de retour.</p> : null}
        {q.data?.map((r) => (
          <Box key={r.id}>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Pill status={r.status} />
              <ALink href={`/admin/orders/${r.orderId}`}>Commande {r.order.orderNumber}</ALink>
              <span className="text-muted">{r.order.email} · {fmtDate(r.createdAt, true)}</span>
            </div>
            <p className="mt-2 text-sm"><span className="text-muted">Motif :</span> {r.reason}</p>
            <ul className="mt-2 text-sm">{r.lines.map((l) => <li key={l.id}>{l.quantity} × {l.orderLine.name} <code className="text-xs text-muted">{l.orderLine.sku}</code></li>)}</ul>
            {RETURN_NEXT[r.status]?.length ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input aria-label="Note au client" placeholder="Note (facultative)" className="field h-9 w-64" value={notes[r.id] ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                {RETURN_NEXT[r.status]!.map((to) => <button key={to} type="button" className={to === 'REJECTED' ? 'btn-ghost btn-sm text-danger' : 'btn-secondary btn-sm'} disabled={move.isPending} onClick={() => move.mutate({ id: r.id, to })}>→ {STATUS_FR[to] ?? to}</button>)}
              </div>
            ) : null}
          </Box>
        ))}
      </div>
    </>
  );
}

/* ───────────── Clients ───────────── */

interface CustomerRow { id: string; email: string; firstName: string; lastName: string; status: string; createdAt: string; emailVerifiedAt: string | null; _count: { orders: number } }

export function AdminCustomers() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useAdminQuery<Paginated<CustomerRow>>(['customers', search, page], '/admin/customers', { q: search || undefined, page });
  return (
    <>
      <PageHeader title="Clients" />
      <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="E-mail ou nom" />
      <Loading q={q} />
      <Table rows={q.data?.items} empty="Aucun client." columns={[
        { key: 'n', label: 'Client', render: (c) => <ALink href={`/admin/customers/${c.id}`}>{c.firstName} {c.lastName}</ALink> },
        { key: 'e', label: 'E-mail', render: (c) => <>{c.email}{c.emailVerifiedAt ? '' : <span className="ml-1 text-xs text-warning">(non vérifié)</span>}</> },
        { key: 's', label: 'Statut', render: (c) => <Pill status={c.status} /> },
        { key: 'o', label: 'Commandes', render: (c) => c._count.orders, className: 'text-right' },
        { key: 'd', label: 'Inscription', render: (c) => fmtDate(c.createdAt) },
      ]} />
      <Pager data={q.data} page={page} setPage={setPage} />
    </>
  );
}

interface Customer { id: string; email: string; firstName: string; lastName: string; phone: string | null; countryCode: string | null; locale: string; status: string; createdAt: string; emailVerifiedAt: string | null; addresses: Array<{ id: string; city: string; countryCode: string; street: string }>; orders: Array<{ id: string; orderNumber: string; status: string; total: number; currency: string; createdAt: string }>; reviews: Array<{ id: string; rating: number; status: string }> }

export function AdminCustomer({ id }: { id: string }) {
  const q = useAdminQuery<Customer>(['customer', id], `/admin/customers/${id}`);
  const setStatus = useAdminMutation((status: string) => api('PATCH', `/admin/customers/${id}/status`, { body: { status } }), { success: 'Statut du compte mis à jour.', invalidate: ['customer', id] });
  const c = q.data;
  if (!c) return <Loading q={q} />;
  return (
    <>
      <PageHeader
        title={`${c.firstName} ${c.lastName}`}
        intro={`${c.email} · client depuis le ${fmtDate(c.createdAt)} · langue ${c.locale.toUpperCase()}`}
        actions={<><Pill status={c.status} />{c.status === 'ACTIVE'
          ? <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => window.confirm('Suspendre ce compte ? Ses sessions seront révoquées.') && setStatus.mutate('SUSPENDED')}>Suspendre</button>
          : <button type="button" className="btn-secondary btn-sm" onClick={() => setStatus.mutate('ACTIVE')}>Réactiver</button>}</>}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Box title={`Commandes (${c.orders.length})`}>
          <Table rows={c.orders} empty="Aucune commande." columns={[
            { key: 'n', label: 'N°', render: (o) => <ALink href={`/admin/orders/${o.id}`}>{o.orderNumber}</ALink> },
            { key: 'd', label: 'Date', render: (o) => fmtDate(o.createdAt) },
            { key: 's', label: 'Statut', render: (o) => <Pill status={o.status} /> },
            { key: 't', label: 'Total', render: (o) => fmtMoney(o.total, o.currency), className: 'text-right' },
          ]} />
        </Box>
        <div className="space-y-6">
          <Box title="Coordonnées">
            <p className="text-sm">{c.phone ?? '—'}<br />{c.countryCode ?? ''}</p>
            <p className="mt-2 text-xs text-muted">E-mail {c.emailVerifiedAt ? `vérifié le ${fmtDate(c.emailVerifiedAt)}` : 'non vérifié'}</p>
          </Box>
          <Box title={`Adresses (${c.addresses.length})`}>
            <ul className="space-y-1 text-sm">{c.addresses.map((a) => <li key={a.id}>{a.street}, {a.city} ({a.countryCode})</li>)}</ul>
          </Box>
          <Box title={`Avis (${c.reviews.length})`}>
            <ul className="space-y-1 text-sm">{c.reviews.map((r) => <li key={r.id}>{r.rating}/5 · <Pill status={r.status} /></li>)}</ul>
          </Box>
        </div>
      </div>
    </>
  );
}

/* ───────────── Avis ───────────── */

interface ReviewRow { id: string; rating: number; title: string | null; comment: string; status: string; locale: string; createdAt: string; verifiedPurchase?: boolean; adminReply: string | null; user: { email: string; firstName: string }; product: { reference: string }; productId: string; _count: { reports: number }; reports: Array<{ reason: string; createdAt: string }> }

export function AdminReviews() {
  const [status, setStatus] = useState('PENDING');
  const q = useAdminQuery<ReviewRow[]>(['reviews', status], '/admin/reviews', { status: status || undefined });
  const [replies, setReplies] = useState<Record<string, string>>({});
  const moderate = useAdminMutation(({ id, body }: { id: string; body: Record<string, unknown> }) => api('PATCH', `/admin/reviews/${id}`, { body }), { success: 'Avis mis à jour.', invalidate: ['reviews'] });
  return (
    <>
      <PageHeader title="Avis clients" intro="Seuls les avis approuvés sont publiés et comptent dans la note moyenne (recalculée côté serveur)." />
      <div role="group" aria-label="Filtrer" className="mb-4 flex flex-wrap gap-2">
        {[['PENDING', 'À modérer'], ['APPROVED', 'Publiés'], ['REJECTED', 'Refusés'], ['', 'Tous']].map(([v, l]) => (
          <button key={v} type="button" aria-pressed={status === v} className={status === v ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'} onClick={() => setStatus(v!)}>{l}</button>
        ))}
      </div>
      <Loading q={q} />
      {q.data?.length === 0 ? <p className="text-sm text-muted">Aucun avis.</p> : null}
      <div className="space-y-4">
        {q.data?.map((r) => (
          <Box key={r.id}>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-semibold text-navy">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
              <Pill status={r.status} />
              <ALink href={`/admin/products/${r.productId}`}>{r.product.reference}</ALink>
              <span className="text-muted">{r.user.firstName} · {r.user.email} · {fmtDate(r.createdAt)} · {r.locale.toUpperCase()}</span>
              {r._count.reports ? <span className="rounded bg-danger/10 px-2 py-0.5 text-xs font-semibold text-danger">{r._count.reports} signalement(s)</span> : null}
            </div>
            {r.title ? <p className="mt-2 font-semibold">{r.title}</p> : null}
            <p className="mt-1 whitespace-pre-line text-sm">{r.comment}</p>
            {r.reports.length ? <ul className="mt-2 text-xs text-danger">{r.reports.map((x, i) => <li key={i}>Signalé le {fmtDate(x.createdAt)} : {x.reason}</li>)}</ul> : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {r.status !== 'APPROVED' ? <button type="button" className="btn-primary btn-sm" onClick={() => moderate.mutate({ id: r.id, body: { status: 'APPROVED' } })}>Approuver</button> : null}
              {r.status !== 'REJECTED' ? <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => moderate.mutate({ id: r.id, body: { status: 'REJECTED' } })}>Refuser</button> : null}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <input aria-label="Réponse publique de la boutique" placeholder="Réponse publique de la boutique" className="field h-9 flex-1" value={replies[r.id] ?? r.adminReply ?? ''} onChange={(e) => setReplies({ ...replies, [r.id]: e.target.value })} />
              <button type="button" className="btn-secondary btn-sm" onClick={() => moderate.mutate({ id: r.id, body: { adminReply: (replies[r.id] ?? r.adminReply ?? '').trim() || null } })}>Enregistrer la réponse</button>
            </div>
          </Box>
        ))}
      </div>
    </>
  );
}
