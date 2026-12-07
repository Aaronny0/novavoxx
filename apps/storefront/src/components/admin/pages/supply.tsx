'use client';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Paginated } from '@novavox/shared';
import { api } from '@/services/api-client';
import { useUi } from '@/stores/ui';
import { ALink, Box, FormDialog, Loading, MODE_OPTIONS, PageHeader, Pager, Pill, SearchBar, STATUS_OPTIONS, Table, errorText, fmtDate, fmtMoney, useAdminMutation, useAdminQuery } from '../kit';

/* ───────────── Stocks ───────────── */

interface InvRow { id: string; sku: string; status: string; inventory: { quantity: number; reserved: number; alertThreshold: number } | null; product: { id: string; reference: string; fulfillmentMode: string; translations: Array<{ name: string }> } }
interface Movement { id: string; type: string; quantity: number; reference: string | null; note: string | null; createdAt: string }
const MOVE_FR: Record<string, string> = { RECEIPT: 'Réception', ADJUSTMENT: 'Ajustement', CORRECTION: 'Correction', RESERVATION: 'Réservation', RELEASE: 'Libération', SALE: 'Vente', RETURN: 'Retour' };

export function AdminInventory() {
  const sp = useSearchParams();
  const router = useRouter();
  const low = sp.get('low') === 'true';
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState<InvRow | null>(null);
  const [history, setHistory] = useState<InvRow | null>(null);
  const q = useAdminQuery<Paginated<InvRow>>(['inventory', search, low, page], '/admin/inventory', { q: search || undefined, low: low ? 'true' : undefined, page, pageSize: 50 });
  const adjust = useAdminMutation((v: Record<string, unknown>) => api('POST', '/admin/inventory/adjust', { body: v }), { success: 'Stock mis à jour (mouvement enregistré).', invalidate: ['inventory'], onDone: () => setAdjusting(null) });
  const threshold = useAdminMutation(({ id, value }: { id: string; value: number }) => api('PATCH', `/admin/inventory/${id}/threshold`, { body: { alertThreshold: value } }), { success: 'Seuil enregistré.', invalidate: ['inventory'] });
  return (
    <>
      <PageHeader title="Stocks" intro="Disponible = physique − réservé (paniers en cours de paiement). Chaque modification crée un mouvement daté et attribué ; le stock ne peut pas descendre sous la quantité réservée." />
      <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="SKU ou nom de produit">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-navy" checked={low} onChange={(e) => { setPage(1); router.replace(e.target.checked ? '/admin/inventory?low=true' : '/admin/inventory'); }} />Uniquement les alertes</label>
      </SearchBar>
      <Loading q={q} />
      <Table rows={q.data?.items} empty="Aucune variante." columns={[
        { key: 'sku', label: 'SKU', render: (r) => <code className="text-xs">{r.sku}</code> },
        { key: 'p', label: 'Produit', render: (r) => <ALink href={`/admin/products/${r.product.id}`}>{r.product.translations[0]?.name ?? r.product.reference}</ALink> },
        { key: 'm', label: 'Mode', render: (r) => <span className="text-xs">{MODE_OPTIONS.find((m) => m.value === r.product.fulfillmentMode)?.label}</span> },
        { key: 'q', label: 'Physique', render: (r) => r.inventory?.quantity ?? 0, className: 'text-right' },
        { key: 'r', label: 'Réservé', render: (r) => r.inventory?.reserved ?? 0, className: 'text-right' },
        { key: 'a', label: 'Disponible', className: 'text-right', render: (r) => { const av = (r.inventory?.quantity ?? 0) - (r.inventory?.reserved ?? 0); return <span className={av <= (r.inventory?.alertThreshold ?? 0) ? 'font-semibold text-warning' : ''}>{av}</span>; } },
        { key: 't', label: 'Seuil', className: 'text-right', render: (r) => <input aria-label={`Seuil d’alerte ${r.sku}`} type="number" min={0} defaultValue={r.inventory?.alertThreshold ?? 0} className="field h-8 w-20 text-right" onBlur={(e) => { const v = Number(e.target.value); if (Number.isInteger(v) && v >= 0 && v !== (r.inventory?.alertThreshold ?? 0)) threshold.mutate({ id: r.id, value: v }); }} /> },
        { key: 'x', label: '', render: (r) => <span className="flex gap-2 whitespace-nowrap"><button type="button" className="btn-secondary btn-sm" onClick={() => setAdjusting(r)}>Ajuster</button><button type="button" className="btn-ghost btn-sm" onClick={() => setHistory(r)}>Historique</button></span> },
      ]} />
      <Pager data={q.data} page={page} setPage={setPage} />
      <FormDialog open={!!adjusting} onClose={() => setAdjusting(null)} title={`Ajuster le stock — ${adjusting?.sku ?? ''}`} busy={adjust.isPending}
        initial={{ type: 'RECEIPT' }}
        fields={[
          { name: 'type', label: 'Type de mouvement', type: 'select', required: true, options: [{ value: 'RECEIPT', label: 'Réception (+)' }, { value: 'ADJUSTMENT', label: 'Ajustement (±)' }, { value: 'CORRECTION', label: 'Correction d’inventaire (±)' }] },
          { name: 'delta', label: 'Quantité (négative pour retirer)', type: 'int', required: true },
          { name: 'reference', label: 'Référence (bon de livraison…)', type: 'text' },
          { name: 'note', label: 'Note', type: 'textarea' },
        ]}
        onSubmit={(v) => adjusting && adjust.mutate({ variantId: adjusting.id, type: v.type, delta: v.delta, reference: v.reference, note: v.note })}
      />
      {history ? <MovementsDialog row={history} onClose={() => setHistory(null)} /> : null}
    </>
  );
}

function MovementsDialog({ row, onClose }: { row: InvRow; onClose: () => void }) {
  const q = useAdminQuery<Movement[]>(['inventory', row.id, 'movements'], `/admin/inventory/${row.id}/movements`);
  return (
    <FormDialog open onClose={onClose} title={`Mouvements — ${row.sku}`} fields={[]} initial={{}} submitLabel="Fermer" onSubmit={onClose}
      extra={() => (
        <>
          <Loading q={q} />
          <Table rows={q.data} empty="Aucun mouvement." columns={[
            { key: 'd', label: 'Date', render: (m) => fmtDate(m.createdAt, true) },
            { key: 't', label: 'Type', render: (m) => MOVE_FR[m.type] ?? m.type },
            { key: 'q', label: 'Qté', render: (m) => (m.quantity > 0 ? `+${m.quantity}` : m.quantity), className: 'text-right' },
            { key: 'r', label: 'Référence / note', render: (m) => [m.reference, m.note].filter(Boolean).join(' — ') || '—' },
          ]} />
        </>
      )}
    />
  );
}

/* ───────────── Fournisseurs ───────────── */

interface SupplierRow { id: string; name: string; countryCode: string | null; contactName: string | null; email: string | null; phone: string | null; website: string | null; currency: string; leadTimeDays: number | null; terms: string | null; internalNotes: string | null; status: string; _count: { sources: number } }
interface SupplierFull extends SupplierRow { sources: Array<{ id: string; productId: string; variantId: string | null; externalReference: string | null; costAmount: number | null; currency: string; mode: string; isPrimary: boolean; sourceAvailability: number | null; lastSyncedAt: string | null; product: { reference: string; translations: Array<{ name: string }> }; variant: { sku: string } | null }>; imports: Array<{ id: string; fileName: string; status: string; createdAt: string }> }

const supplierFields = [
  { name: 'name', label: 'Nom', type: 'text', required: true },
  { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS },
  { name: 'contactName', label: 'Contact', type: 'text', nullable: true },
  { name: 'email', label: 'E-mail', type: 'email', nullable: true },
  { name: 'phone', label: 'Téléphone', type: 'text', nullable: true },
  { name: 'website', label: 'Site web', type: 'url', nullable: true },
  { name: 'countryCode', label: 'Pays (ISO 2)', type: 'text', nullable: true },
  { name: 'currency', label: 'Devise (ISO 3)', type: 'text', required: true },
  { name: 'leadTimeDays', label: 'Délai (jours)', type: 'int', nullable: true },
  { name: 'terms', label: 'Conditions commerciales', type: 'textarea', nullable: true },
  { name: 'internalNotes', label: 'Notes internes', type: 'textarea', nullable: true },
] as const;

export function AdminSuppliers() {
  const q = useAdminQuery<SupplierRow[]>(['suppliers'], '/admin/suppliers');
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  const create = useAdminMutation((v: Record<string, unknown>) => api<{ id: string }>('POST', '/admin/suppliers', { body: v }), { success: 'Fournisseur créé.', invalidate: ['suppliers'], onDone: (r) => { setCreating(false); if (r?.id) router.push(`/admin/suppliers/${r.id}`); } });
  return (
    <>
      <PageHeader title="Fournisseurs" intro="Données internes, jamais visibles des clients." actions={<button type="button" className="btn-primary btn-sm" onClick={() => setCreating(true)}>Nouveau fournisseur</button>} />
      <Loading q={q} />
      <Table rows={q.data} empty="Aucun fournisseur." onRow={(s) => router.push(`/admin/suppliers/${s.id}`)} columns={[
        { key: 'n', label: 'Fournisseur', render: (s) => <span className="font-medium text-navy">{s.name}</span> },
        { key: 'c', label: 'Contact', render: (s) => [s.contactName, s.email].filter(Boolean).join(' · ') || '—' },
        { key: 'p', label: 'Pays', render: (s) => s.countryCode ?? '—' },
        { key: 'd', label: 'Délai', render: (s) => (s.leadTimeDays != null ? `${s.leadTimeDays} j` : '—') },
        { key: 's', label: 'Statut', render: (s) => <Pill status={s.status} /> },
        { key: 'k', label: 'Produits sourcés', render: (s) => s._count.sources, className: 'text-right' },
      ]} />
      <FormDialog open={creating} onClose={() => setCreating(false)} title="Nouveau fournisseur" fields={[...supplierFields]} initial={{ status: 'ACTIVE', currency: 'EUR' }} busy={create.isPending} onSubmit={(v) => create.mutate(v)} />
    </>
  );
}

export function AdminSupplier({ id }: { id: string }) {
  const q = useAdminQuery<SupplierFull>(['supplier', id], `/admin/suppliers/${id}`);
  const [editing, setEditing] = useState(false);
  const [source, setSource] = useState<SupplierFull['sources'][number] | 'new' | null>(null);
  const update = useAdminMutation((v: Record<string, unknown>) => api('PUT', `/admin/suppliers/${id}`, { body: v }), { success: 'Fournisseur enregistré.', invalidate: ['supplier', id], onDone: () => setEditing(false) });
  const saveSource = useAdminMutation((v: Record<string, unknown>) => (source && source !== 'new' ? api('PUT', `/admin/sources/${source.id}`, { body: v }) : api('POST', '/admin/sources', { body: v })), { success: 'Source enregistrée.', invalidate: ['supplier', id], onDone: () => setSource(null) });
  const s = q.data;
  if (!s) return <Loading q={q} />;
  const { sources: _s, imports: _i, _count, id: _id, ...editable } = s;
  return (
    <>
      <PageHeader title={s.name} intro={[s.contactName, s.email, s.phone].filter(Boolean).join(' · ')} actions={<><Pill status={s.status} /><button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(true)}>Modifier</button><ALink href="/admin/suppliers" className="text-sm">← Fournisseurs</ALink></>} />
      <div className="space-y-6">
        <Box title="Produits sourcés" actions={<button type="button" className="btn-secondary btn-sm" onClick={() => setSource('new')}>Ajouter une source</button>}>
          <Table rows={s.sources} empty="Aucun produit rattaché." columns={[
            { key: 'p', label: 'Produit', render: (x) => <><ALink href={`/admin/products/${x.productId}`}>{x.product.translations[0]?.name ?? x.product.reference}</ALink>{x.variant ? <code className="ml-1 text-xs">{x.variant.sku}</code> : null}</> },
            { key: 'r', label: 'Réf. fournisseur', render: (x) => x.externalReference ?? '—' },
            { key: 'c', label: 'Coût', render: (x) => fmtMoney(x.costAmount, x.currency), className: 'text-right' },
            { key: 'm', label: 'Mode', render: (x) => MODE_OPTIONS.find((m) => m.value === x.mode)?.label ?? x.mode },
            { key: 'a', label: 'Dispo. fournisseur', render: (x) => x.sourceAvailability ?? '—', className: 'text-right' },
            { key: 'i', label: 'Principale', render: (x) => (x.isPrimary ? 'Oui' : '') },
            { key: 'u', label: 'Mise à jour', render: (x) => fmtDate(x.lastSyncedAt) },
            { key: 'e', label: '', render: (x) => <button type="button" className="text-xs text-navy hover:underline" onClick={() => setSource(x)}>Modifier</button> },
          ]} />
        </Box>
        {s.terms || s.internalNotes ? <Box title="Conditions & notes"><p className="whitespace-pre-line text-sm">{s.terms}</p>{s.internalNotes ? <p className="mt-3 whitespace-pre-line text-sm text-muted">{s.internalNotes}</p> : null}</Box> : null}
        <Box title="Imports récents">
          <ul className="space-y-1 text-sm">{s.imports.map((i) => <li key={i.id}><ALink href={`/admin/imports?job=${i.id}`}>{i.fileName}</ALink> · <JobPill status={i.status} /> · {fmtDate(i.createdAt, true)}</li>)}</ul>
          {!s.imports.length ? <p className="text-sm text-muted">Aucun import.</p> : null}
        </Box>
      </div>
      <FormDialog open={editing} onClose={() => setEditing(false)} title="Modifier le fournisseur" fields={[...supplierFields]} initial={editable} busy={update.isPending} onSubmit={(v) => update.mutate(Object.fromEntries(supplierFields.map((f) => [f.name, v[f.name]])))} />
      <FormDialog open={!!source} onClose={() => setSource(null)} title={source === 'new' ? 'Nouvelle source' : 'Modifier la source'} busy={saveSource.isPending}
        initial={source && source !== 'new' ? source : { currency: s.currency, mode: 'DROPSHIP', isPrimary: true }}
        fields={[
          { name: 'productId', label: 'ID produit', type: 'text', required: true, hint: 'visible dans l’URL de la fiche produit admin' },
          { name: 'variantId', label: 'ID variante (facultatif)', type: 'text', nullable: true },
          { name: 'externalReference', label: 'Référence fournisseur', type: 'text', nullable: true },
          { name: 'costAmount', label: 'Coût d’achat', type: 'money', currencyField: 'currency', nullable: true },
          { name: 'currency', label: 'Devise', type: 'text', required: true },
          { name: 'mode', label: 'Mode', type: 'select', required: true, options: MODE_OPTIONS },
          { name: 'sourceAvailability', label: 'Disponibilité annoncée', type: 'int', nullable: true },
          { name: 'isPrimary', label: 'Source principale', type: 'checkbox' },
        ]}
        onSubmit={(v) => saveSource.mutate({ productId: v.productId, variantId: v.variantId || null, supplierId: id, externalReference: v.externalReference ?? null, costAmount: v.costAmount ?? null, currency: v.currency, mode: v.mode, isPrimary: v.isPrimary, sourceAvailability: v.sourceAvailability ?? null })}
      />
    </>
  );
}

/* ───────────── Imports ───────────── */

interface Job { id: string; fileName: string; format: string; status: string; totalRows: number; validRows: number; invalidRows: number; importedRows: number; createdAt: string; completedAt: string | null; supplier: { name: string } | null }
interface JobFull extends Job { rows: Array<{ id: string; rowNumber: number; status: string; raw: Record<string, string>; errors: string[] | Array<{ field: string; message: string }> | null; productId: string | null }> }

export function AdminImports() {
  const sp = useSearchParams();
  const router = useRouter();
  const notify = useUi((s) => s.notify);
  const jobId = sp.get('job');
  const jobs = useAdminQuery<Job[]>(['imports'], '/admin/imports');
  const suppliers = useAdminQuery<SupplierRow[]>(['suppliers'], '/admin/suppliers');
  const [file, setFile] = useState<File | null>(null);
  const [delimiter, setDelimiter] = useState(',');
  const [supplierId, setSupplierId] = useState('');
  const upload = useAdminMutation(async () => {
    if (!file) throw new Error('Fichier manquant');
    if (file.size > 5_000_000) throw new Error('Fichier trop volumineux (5 Mo max.)');
    return api<JobFull>('POST', '/admin/imports', { body: { fileName: file.name, content: await file.text(), delimiter, supplierId: supplierId || undefined } });
  }, { success: 'Fichier analysé : vérifiez la prévisualisation.', invalidate: ['imports'], onDone: (r) => r && router.replace(`/admin/imports?job=${r.id}`) });
  return (
    <>
      <PageHeader title="Imports de catalogue" intro="Étape 1 : déposer un CSV. Étape 2 : vérifier les lignes (valides, invalides, doublons). Étape 3 : valider — les produits sont créés en brouillon, jamais publiés automatiquement." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-6">
          <Box title="Nouveau fichier">
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); upload.mutate(undefined, { onError: (er) => notify('error', er instanceof Error && !('status' in er) ? er.message : errorText(er)) }); }}>
              <div><label className="label" htmlFor="imp-file">Fichier CSV (UTF-8, en-tête obligatoire)</label><input id="imp-file" type="file" accept=".csv,text/csv" className="block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="imp-d">Séparateur</label><select id="imp-d" className="field" value={delimiter} onChange={(e) => setDelimiter(e.target.value)}><option value=",">Virgule</option><option value=";">Point-virgule</option><option value={'\t'}>Tabulation</option></select></div>
                <div><label className="label" htmlFor="imp-s">Fournisseur</label><select id="imp-s" className="field" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}><option value="">—</option>{suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
              </div>
              <button type="submit" className="btn-primary btn-sm" disabled={!file || upload.isPending}>{upload.isPending ? 'Analyse…' : 'Analyser le fichier'}</button>
            </form>
            <details className="mt-4 text-xs text-muted">
              <summary className="cursor-pointer py-3 font-semibold text-ink">Colonnes attendues</summary>
              <p className="mt-2">Obligatoires : <code>reference, sku, category_code, name_fr, price</code></p>
              <p className="mt-1">Facultatives : <code>name_es, brand, short_description_fr, short_description_es, description_fr, description_es, stock, image_urls</code> (séparées par |), <code>supplier_reference, cost, mode</code> (STOCKED, MADE_TO_ORDER, DROPSHIP, HYBRID).</p>
              <p className="mt-1">Prix et coût en unités (ex. 129.90). Format Excel : enregistrez la feuille en CSV UTF-8.</p>
            </details>
          </Box>
          <Box title="Historique">
            <Loading q={jobs} />
            <ul className="divide-y divide-line text-sm">
              {jobs.data?.map((j) => (
                <li key={j.id}><button type="button" className={`w-full py-2 text-left hover:bg-snow ${j.id === jobId ? 'font-semibold' : ''}`} onClick={() => router.replace(`/admin/imports?job=${j.id}`)}>{j.fileName} <JobPill status={j.status} /><br /><span className="text-xs text-muted">{fmtDate(j.createdAt, true)} · {j.validRows}/{j.totalRows} valides{j.supplier ? ` · ${j.supplier.name}` : ''}</span></button></li>
              ))}
            </ul>
            {jobs.data?.length === 0 ? <p className="text-sm text-muted">Aucun import.</p> : null}
          </Box>
        </div>
        {jobId ? <ImportJobView id={jobId} /> : <Box><p className="text-sm text-muted">Sélectionnez ou déposez un fichier pour voir la prévisualisation.</p></Box>}
      </div>
    </>
  );
}

function ImportJobView({ id }: { id: string }) {
  const [status, setStatus] = useState('');
  const q = useAdminQuery<JobFull>(['import', id, status], `/admin/imports/${id}`, { status: status || undefined });
  const commit = useAdminMutation(() => api('POST', `/admin/imports/${id}/commit`), { success: 'Import validé : produits créés en brouillon.', invalidate: ['import'] });
  const cancel = useAdminMutation(() => api('POST', `/admin/imports/${id}/cancel`), { success: 'Import annulé.', invalidate: ['import'] });
  const j = q.data;
  if (!j) return <Loading q={q} />;
  const open = ['UPLOADED', 'VALIDATED', 'PARTIALLY_VALID'].includes(j.status);
  const errs = (e: JobFull['rows'][number]['errors']) => (Array.isArray(e) ? e.map((x) => (typeof x === 'string' ? x : `${x.field} : ${x.message}`)).join(' ; ') : '');
  return (
    <Box title={j.fileName} actions={<JobPill status={j.status} />}>
      <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Stat k="Lignes" v={j.totalRows} /><Stat k="Valides" v={j.validRows} /><Stat k="Invalides" v={j.invalidRows} /><Stat k="Importées" v={j.importedRows} />
      </div>
      {open ? (
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" className="btn-primary btn-sm" disabled={!j.validRows || commit.isPending} onClick={() => window.confirm(`Créer ${j.validRows} produit(s) en brouillon ?`) && commit.mutate(undefined)}>Valider l’import ({j.validRows} lignes valides)</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => cancel.mutate(undefined)}>Annuler</button>
        </div>
      ) : null}
      <div role="group" aria-label="Filtrer les lignes" className="mb-3 flex flex-wrap gap-2">
        {[['', 'Toutes'], ['VALID', 'Valides'], ['INVALID', 'Invalides'], ['DUPLICATE', 'Doublons']].map(([v, l]) => <button key={v} type="button" aria-pressed={status === v} className={status === v ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'} onClick={() => setStatus(v!)}>{l}</button>)}
      </div>
      <Table rows={j.rows} empty="Aucune ligne." columns={[
        { key: 'n', label: 'Ligne', render: (r) => r.rowNumber },
        { key: 's', label: 'Statut', render: (r) => <Pill status={r.status} /> },
        { key: 'ref', label: 'Référence / SKU', render: (r) => <>{r.raw.reference}<br /><code className="text-xs text-muted">{r.raw.sku}</code></> },
        { key: 'name', label: 'Nom (FR)', render: (r) => r.raw.name_fr },
        { key: 'price', label: 'Prix', render: (r) => r.raw.price, className: 'text-right' },
        { key: 'e', label: 'Erreurs', render: (r) => <span className="text-xs text-danger">{errs(r.errors)}</span> },
        { key: 'p', label: '', render: (r) => (r.productId ? <ALink href={`/admin/products/${r.productId}`} className="text-xs">Produit</ALink> : null) },
      ]} />
      {j.rows.length >= 500 ? <p className="mt-2 text-xs text-muted">Affichage limité aux 500 premières lignes.</p> : null}
    </Box>
  );
}

/** Un import validé porte le statut technique PUBLISHED : affiché « Importé » (produits créés en brouillon). */
function JobPill({ status }: { status: string }) {
  return status === 'PUBLISHED' ? <span className="inline-flex rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">Importé</span> : <Pill status={status} />;
}

function Stat({ k, v }: { k: string; v: number }) {
  return <div className="rounded-md bg-snow p-3"><p className="text-xs text-muted">{k}</p><p className="text-lg font-semibold text-navy">{v}</p></div>;
}
