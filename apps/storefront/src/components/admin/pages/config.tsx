'use client';
import { useState } from 'react';
import type { Paginated } from '@novavox/shared';
import { api } from '@/services/api-client';
import { useSession } from '@/hooks/use-session';
import { Box, FormDialog, Loading, PageHeader, Pager, Pill, STATUS_OPTIONS, SearchBar, Table, cleanI18n, fmtDate, fmtMoney, useAdminMutation, useAdminQuery } from '../kit';

/* ───────────── Marchés, taxes, livraison ───────────── */

interface Method { id: string; zoneId: string; code: string; carrier: string; translations: Record<string, { name: string }>; priceAmount: number; currency: string; freeOverAmount: number | null; minDays: number; maxDays: number; trackingUrlTemplate: string | null; status: string; position: number }
interface Zone { id: string; marketId: string; name: string; countryCodes: string[]; status: string; methods: Method[] }
interface Market { id: string; code: string; name: string; countryCodes: string[]; displayCurrency: string; transactionCurrency: string; defaultLocale: string; locales: string[]; timezone: string; pricesIncludeTax: boolean; status: string; isDefault: boolean; taxRates: Array<{ taxCategory: string; name: string; rateBps: number }>; zones: Zone[] }

export function AdminMarkets() {
  const q = useAdminQuery<Market[]>(['markets'], '/admin/markets');
  const [market, setMarket] = useState<Market | 'new' | null>(null);
  const [zone, setZone] = useState<{ marketId: string; zone: Zone | null } | null>(null);
  const [method, setMethod] = useState<{ zoneId: string; method: Method | null; currency: string } | null>(null);
  const saveMarket = useAdminMutation((v: Record<string, unknown>) => (market && market !== 'new' ? api('PUT', `/admin/markets/${market.id}`, { body: v }) : api('POST', '/admin/markets', { body: v })), { success: 'Marché enregistré.', invalidate: ['markets'], onDone: () => setMarket(null) });
  const saveZone = useAdminMutation((v: Record<string, unknown>) => (zone?.zone ? api('PUT', `/admin/shipping/zones/${zone.zone.id}`, { body: v }) : api('POST', '/admin/shipping/zones', { body: v })), { success: 'Zone enregistrée.', invalidate: ['markets'], onDone: () => setZone(null) });
  const saveMethod = useAdminMutation((v: Record<string, unknown>) => (method?.method ? api('PUT', `/admin/shipping/methods/${method.method.id}`, { body: v }) : api('POST', '/admin/shipping/methods', { body: v })), { success: 'Mode de livraison enregistré.', invalidate: ['markets'], onDone: () => setMethod(null) });
  return (
    <>
      <PageHeader title="Marchés, taxes & livraison" intro="Chaque marché définit ses pays, devises, langues, taxes (en points de base : 2000 = 20 %) et zones de livraison. Ces règles sont appliquées par le serveur au panier et au paiement." actions={<button type="button" className="btn-primary btn-sm" onClick={() => setMarket('new')}>Nouveau marché</button>} />
      <Loading q={q} />
      <div className="space-y-6">
        {q.data?.map((m) => (
          <Box key={m.id} title={`${m.name} (${m.code})${m.isDefault ? ' — par défaut' : ''}`} actions={<span className="flex items-center gap-2"><Pill status={m.status} /><button type="button" className="btn-secondary btn-sm" onClick={() => setMarket(m)}>Modifier</button></span>}>
            <dl className="grid gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-muted">Pays</dt><dd>{m.countryCodes.join(', ')}</dd></div>
              <div><dt className="text-xs text-muted">Devises (affichage / paiement)</dt><dd>{m.displayCurrency} / {m.transactionCurrency}</dd></div>
              <div><dt className="text-xs text-muted">Langues</dt><dd>{m.locales.join(', ')} (défaut {m.defaultLocale})</dd></div>
              <div><dt className="text-xs text-muted">Prix</dt><dd>{m.pricesIncludeTax ? 'TTC' : 'HT'} · {m.timezone}</dd></div>
            </dl>
            <p className="mt-3 text-sm"><span className="text-xs text-muted">Taxes : </span>{m.taxRates.length ? m.taxRates.map((t) => `${t.name} (${t.taxCategory}) ${(t.rateBps / 100).toLocaleString('fr-FR')} %`).join(' · ') : <span className="text-warning">aucune taxe définie</span>}</p>
            <div className="mt-4 space-y-3">
              {m.zones.map((z) => (
                <div key={z.id} className="rounded-md bg-snow p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span><strong>{z.name}</strong> · {z.countryCodes.join(', ')} <Pill status={z.status} /></span><span className="flex gap-2"><button type="button" className="btn-ghost btn-sm" onClick={() => setZone({ marketId: m.id, zone: z })}>Modifier la zone</button><button type="button" className="btn-secondary btn-sm" onClick={() => setMethod({ zoneId: z.id, method: null, currency: m.transactionCurrency })}>Ajouter un mode</button></span></div>
                  <Table rows={z.methods} empty="Aucun mode de livraison." columns={[
                    { key: 'n', label: 'Mode', render: (x) => <button type="button" className="font-medium text-navy hover:underline" onClick={() => setMethod({ zoneId: z.id, method: x, currency: x.currency })}>{x.translations.fr?.name ?? x.code}</button> },
                    { key: 'c', label: 'Transporteur', render: (x) => x.carrier },
                    { key: 'p', label: 'Prix', render: (x) => fmtMoney(x.priceAmount, x.currency) },
                    { key: 'f', label: 'Offert dès', render: (x) => (x.freeOverAmount != null ? fmtMoney(x.freeOverAmount, x.currency) : '—') },
                    { key: 'd', label: 'Délai', render: (x) => `${x.minDays}–${x.maxDays} j ouvrés` },
                    { key: 's', label: 'Statut', render: (x) => <Pill status={x.status} /> },
                  ]} />
                </div>
              ))}
              <button type="button" className="btn-secondary btn-sm" onClick={() => setZone({ marketId: m.id, zone: null })}>Ajouter une zone</button>
            </div>
          </Box>
        ))}
      </div>

      <FormDialog open={!!market} onClose={() => setMarket(null)} title={market === 'new' ? 'Nouveau marché' : 'Modifier le marché'} busy={saveMarket.isPending}
        initial={market && market !== 'new' ? market : { status: 'ACTIVE', pricesIncludeTax: true, defaultLocale: 'fr', locales: ['fr', 'es'], timezone: 'Europe/Paris', displayCurrency: 'EUR', transactionCurrency: 'EUR', isDefault: false, taxRates: [{ taxCategory: 'standard', name: 'TVA', rateBps: 2000 }] }}
        fields={[
          { name: 'code', label: 'Code', type: 'text', required: true }, { name: 'name', label: 'Nom', type: 'text', required: true },
          { name: 'countryCodes', label: 'Pays (ISO 2, séparés par des virgules)', type: 'list', upper: true, full: true },
          { name: 'displayCurrency', label: 'Devise d’affichage', type: 'text', required: true }, { name: 'transactionCurrency', label: 'Devise de paiement', type: 'text', required: true },
          { name: 'locales', label: 'Langues (fr, es)', type: 'list' }, { name: 'defaultLocale', label: 'Langue par défaut', type: 'select', required: true, options: [{ value: 'fr', label: 'Français' }, { value: 'es', label: 'Español' }] },
          { name: 'timezone', label: 'Fuseau horaire', type: 'text', required: true }, { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS },
          { name: 'pricesIncludeTax', label: 'Prix affichés TTC', type: 'checkbox' }, { name: 'isDefault', label: 'Marché par défaut', type: 'checkbox' },
          { name: 'taxRates', label: 'Taux de taxe (JSON)', type: 'json', hint: '[{ "taxCategory": "standard", "name": "TVA", "rateBps": 2000 }]' },
        ]}
        onSubmit={(v) => saveMarket.mutate({ code: v.code, name: v.name, countryCodes: v.countryCodes, displayCurrency: String(v.displayCurrency).toUpperCase(), transactionCurrency: String(v.transactionCurrency).toUpperCase(), locales: v.locales, defaultLocale: v.defaultLocale, timezone: v.timezone, status: v.status, pricesIncludeTax: v.pricesIncludeTax, isDefault: v.isDefault, taxRates: v.taxRates ?? [] })}
      />
      <FormDialog open={!!zone} onClose={() => setZone(null)} title={zone?.zone ? 'Modifier la zone' : 'Nouvelle zone'} busy={saveZone.isPending}
        initial={zone?.zone ?? { status: 'ACTIVE', countryCodes: [] }}
        fields={[{ name: 'name', label: 'Nom', type: 'text', required: true }, { name: 'countryCodes', label: 'Pays (ISO 2)', type: 'list', upper: true }, { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS }]}
        onSubmit={(v) => zone && saveZone.mutate({ marketId: zone.marketId, name: v.name, countryCodes: v.countryCodes, status: v.status })}
      />
      <FormDialog open={!!method} onClose={() => setMethod(null)} title={method?.method ? 'Modifier le mode de livraison' : 'Nouveau mode de livraison'} busy={saveMethod.isPending}
        initial={method?.method ?? { currency: method?.currency ?? 'EUR', status: 'ACTIVE', position: 0, minDays: 2, maxDays: 4, translations: {} }}
        fields={[
          { name: 'code', label: 'Code', type: 'text', required: true }, { name: 'carrier', label: 'Transporteur', type: 'text', required: true },
          { name: 'translations.fr.name', label: 'Nom (FR)', type: 'text', required: true }, { name: 'translations.es.name', label: 'Nom (ES)', type: 'text' },
          { name: 'currency', label: 'Devise', type: 'text', required: true }, { name: 'priceAmount', label: 'Prix', type: 'money', currencyField: 'currency', required: true },
          { name: 'freeOverAmount', label: 'Offert à partir de', type: 'money', currencyField: 'currency', nullable: true },
          { name: 'minDays', label: 'Délai min. (jours ouvrés)', type: 'int', required: true }, { name: 'maxDays', label: 'Délai max. (jours ouvrés)', type: 'int', required: true },
          { name: 'trackingUrlTemplate', label: 'Modèle d’URL de suivi', type: 'text', nullable: true, hint: 'utilisez {tracking} pour le numéro' },
          { name: 'position', label: 'Ordre', type: 'int' }, { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS },
        ]}
        onSubmit={(v) => method && saveMethod.mutate({ zoneId: method.zoneId, code: v.code, carrier: v.carrier, translations: cleanI18n(v.translations as never, 'name'), priceAmount: v.priceAmount ?? 0, currency: String(v.currency).toUpperCase(), freeOverAmount: v.freeOverAmount ?? null, minDays: v.minDays, maxDays: v.maxDays, trackingUrlTemplate: v.trackingUrlTemplate ?? null, status: v.status, position: v.position ?? 0 })}
      />
    </>
  );
}

/* ───────────── Taux de change ───────────── */

interface Rate { id: string; base: string; quote: string; rate: string; source: string; effectiveAt: string; createdAt: string }

export function AdminRates() {
  const q = useAdminQuery<Rate[]>(['rates'], '/admin/exchange-rates');
  const [adding, setAdding] = useState(false);
  const add = useAdminMutation((v: Record<string, unknown>) => api('POST', '/admin/exchange-rates', { body: v }), { success: 'Taux ajouté.', invalidate: ['rates'], onDone: () => setAdding(false) });
  return (
    <>
      <PageHeader title="Taux de change" intro="Les taux sont datés, sourcés et jamais modifiés : pour corriger, ajoutez un nouveau taux. Les prix convertis sont signalés comme tels aux clients ; le montant payé est fixé par le serveur au moment de la commande." actions={<button type="button" className="btn-primary btn-sm" onClick={() => setAdding(true)}>Ajouter un taux</button>} />
      <Loading q={q} />
      <Table rows={q.data} empty="Aucun taux." columns={[
        { key: 'p', label: 'Paire', render: (r) => `${r.base} → ${r.quote}` },
        { key: 'r', label: 'Taux', render: (r) => Number(r.rate).toLocaleString('fr-FR', { maximumFractionDigits: 8 }), className: 'text-right' },
        { key: 's', label: 'Source', render: (r) => r.source },
        { key: 'e', label: 'Effectif depuis', render: (r) => fmtDate(r.effectiveAt, true) },
        { key: 'c', label: 'Saisi le', render: (r) => fmtDate(r.createdAt, true) },
      ]} />
      <FormDialog open={adding} onClose={() => setAdding(false)} title="Nouveau taux" busy={add.isPending} initial={{ base: 'EUR', effectiveAt: new Date().toISOString() }}
        fields={[{ name: 'base', label: 'Devise de base', type: 'text', required: true }, { name: 'quote', label: 'Devise cible', type: 'text', required: true }, { name: 'rate', label: 'Taux (1 base = x cible)', type: 'number', required: true }, { name: 'source', label: 'Source', type: 'text', required: true, hint: 'ex. BCE, 2026-12-04' }, { name: 'effectiveAt', label: 'Date d’effet', type: 'datetime', required: true }]}
        onSubmit={(v) => add.mutate({ ...v, base: String(v.base).toUpperCase(), quote: String(v.quote).toUpperCase() })}
      />
    </>
  );
}

/* ───────────── Paramètres ───────────── */

const SETTING_HELP: Record<string, string> = {
  'catalog.currency': 'Devise de référence des prix du catalogue (ex. "EUR").',
  'compare.max': 'Nombre maximum de produits dans le comparateur (ex. 4).',
  'returns.policy': 'Politique de retour : { "days": 14, "demo": true } — demo=true tant que la politique n’est pas validée juridiquement.',
  'support.contact': 'Réception des messages du formulaire de contact : { "email": "support@…" }.',
  'payments.methods': 'Prestataires de paiement proposés (le prestataire « test » ne doit pas être actif en production).',
  'legal.company': 'Informations légales de la société (raison sociale, adresse, immatriculation…).',
};

export function AdminSettings() {
  const q = useAdminQuery<Array<{ key: string; value: unknown; updatedAt: string }>>(['settings'], '/admin/settings');
  const [editing, setEditing] = useState<string | null>(null);
  const save = useAdminMutation(({ key, value }: { key: string; value: unknown }) => api('PUT', `/admin/settings/${key}`, { body: { value } }), { success: 'Paramètre enregistré.', invalidate: ['settings'], onDone: () => setEditing(null) });
  const byKey = new Map(q.data?.map((s) => [s.key, s]));
  return (
    <>
      <PageHeader title="Paramètres" intro="Valeurs JSON lues par le serveur. Chaque modification est journalisée." />
      <Loading q={q} />
      <div className="space-y-4">
        {Object.keys(SETTING_HELP).map((k) => {
          const s = byKey.get(k);
          return (
            <Box key={k} title={k} actions={<button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(k)}>Modifier</button>}>
              <p className="mb-2 text-xs text-muted">{SETTING_HELP[k]}</p>
              {s ? <pre className="overflow-x-auto rounded bg-snow p-3 text-xs">{JSON.stringify(s.value, null, 2)}</pre> : <p className="text-sm text-warning">Non défini.</p>}
              {s ? <p className="mt-1 text-xs text-muted">Modifié le {fmtDate(s.updatedAt, true)}</p> : null}
            </Box>
          );
        })}
      </div>
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={`Modifier ${editing ?? ''}`} busy={save.isPending}
        initial={{ value: editing ? byKey.get(editing)?.value ?? null : null }}
        fields={[{ name: 'value', label: 'Valeur (JSON)', type: 'json', hint: editing ? SETTING_HELP[editing] : undefined }]}
        onSubmit={(v) => editing && save.mutate({ key: editing, value: v.value ?? null })}
      />
    </>
  );
}

/* ───────────── Équipe & rôles ───────────── */

interface Staff { id: string; email: string; firstName: string; lastName: string; status: string; createdAt: string; roles: Array<{ role: { key: string; name: string } }> }
interface Role { id: string; key: string; name: string; description: string | null; permissions: Array<{ permission: { key: string } }>; _count: { users: number } }

export function AdminStaff() {
  const { data: me } = useSession();
  const staff = useAdminQuery<Staff[]>(['staff'], '/admin/staff');
  const roles = useAdminQuery<Role[]>(['roles'], '/admin/roles');
  const perms = useAdminQuery<Array<{ key: string; description: string }>>(['permissions'], '/admin/permissions');
  const [member, setMember] = useState<Staff | 'new' | null>(null);
  const [role, setRole] = useState<Role | 'new' | null>(null);
  const roleOptions = (roles.data ?? []).filter((r) => r.key !== 'owner').map((r) => ({ value: r.key, label: r.name }));
  const saveMember = useAdminMutation((v: Record<string, unknown>) => (member && member !== 'new' ? api('PUT', `/admin/staff/${member.id}`, { body: v }) : api('POST', '/admin/staff', { body: v })), { success: 'Membre enregistré.', invalidate: ['staff'], onDone: () => setMember(null) });
  const saveRole = useAdminMutation((v: Record<string, unknown>) => api('POST', '/admin/roles', { body: v }), { success: 'Rôle enregistré.', invalidate: ['roles'], onDone: () => setRole(null) });
  return (
    <>
      <PageHeader title="Équipe & rôles" intro="Accès par rôles et permissions, vérifiés par l’API à chaque requête. Le rôle Propriétaire n’est ni attribuable ni modifiable ici." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Box title="Membres" actions={<button type="button" className="btn-primary btn-sm" onClick={() => setMember('new')}>Ajouter</button>}>
          <Loading q={staff} />
          <Table rows={staff.data} columns={[
            { key: 'n', label: 'Membre', render: (s) => <>{s.firstName} {s.lastName}<br /><span className="text-xs text-muted">{s.email}</span></> },
            { key: 'r', label: 'Rôles', render: (s) => s.roles.map((r) => r.role.name).join(', ') || '—' },
            { key: 's', label: 'Statut', render: (s) => <Pill status={s.status} /> },
            { key: 'e', label: '', render: (s) => (s.id !== me?.id && !s.roles.some((r) => r.role.key === 'owner') ? <button type="button" className="text-xs text-navy hover:underline" onClick={() => setMember(s)}>Modifier</button> : null) },
          ]} />
        </Box>
        <Box title="Rôles" actions={<button type="button" className="btn-primary btn-sm" onClick={() => setRole('new')}>Nouveau rôle</button>}>
          <Loading q={roles} />
          <Table rows={roles.data} columns={[
            { key: 'n', label: 'Rôle', render: (r) => (r.key === 'owner' ? <span className="font-medium">{r.name}</span> : <button type="button" className="font-medium text-navy hover:underline" onClick={() => setRole(r)}>{r.name}</button>) },
            { key: 'p', label: 'Permissions', render: (r) => <span className="text-xs">{r.permissions.length}</span> },
            { key: 'u', label: 'Membres', render: (r) => r._count.users, className: 'text-right' },
          ]} />
        </Box>
      </div>
      <FormDialog open={!!member} onClose={() => setMember(null)} title={member === 'new' ? 'Ajouter un membre' : 'Modifier les droits'} busy={saveMember.isPending}
        initial={member && member !== 'new' ? { roleKeys: member.roles.map((r) => r.role.key), status: member.status } : { roleKeys: [] }}
        fields={member === 'new' ? [
          { name: 'email', label: 'E-mail', type: 'email', required: true }, { name: 'firstName', label: 'Prénom', type: 'text', required: true }, { name: 'lastName', label: 'Nom', type: 'text', required: true },
          { name: 'temporaryPassword', label: 'Mot de passe temporaire (12 caractères min.)', type: 'text', required: true, hint: 'à transmettre par un canal sûr ; le membre le change à la première connexion' },
          { name: 'roleKeys', label: 'Rôles', type: 'multiselect', options: roleOptions, full: true },
        ] : [
          { name: 'status', label: 'Statut', type: 'select', required: true, options: [{ value: 'ACTIVE', label: 'Actif' }, { value: 'SUSPENDED', label: 'Suspendu' }] },
          { name: 'roleKeys', label: 'Rôles (aucun = retrait de l’accès admin)', type: 'multiselect', options: roleOptions, full: true },
        ]}
        onSubmit={(v) => saveMember.mutate(v)}
      />
      <FormDialog open={!!role} onClose={() => setRole(null)} title={role === 'new' ? 'Nouveau rôle' : 'Modifier le rôle'} busy={saveRole.isPending}
        initial={role && role !== 'new' ? { key: role.key, name: role.name, description: role.description ?? '', permissions: role.permissions.map((p) => p.permission.key) } : { permissions: [] }}
        fields={[
          { name: 'key', label: 'Code', type: 'text', required: true }, { name: 'name', label: 'Nom', type: 'text', required: true }, { name: 'description', label: 'Description', type: 'text' },
          { name: 'permissions', label: 'Permissions', type: 'multiselect', options: (perms.data ?? []).map((p) => ({ value: p.key, label: `${p.key} — ${p.description}` })), full: true },
        ]}
        onSubmit={(v) => saveRole.mutate(v)}
      />
    </>
  );
}

/* ───────────── Journal ───────────── */

interface Audit { id: string; action: string; entity: string; entityId: string | null; metadata: unknown; ip: string | null; createdAt: string; actor: { email: string } | null }

export function AdminAudit() {
  const [search, setSearch] = useState('');
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const q = useAdminQuery<Paginated<Audit>>(['audit', search, entity, page], '/admin/audit', { q: search || undefined, entity: entity || undefined, page, pageSize: 50 });
  return (
    <>
      <PageHeader title="Journal d’activité" intro="Actions sensibles de l’équipe (catalogue, prix, stocks, commandes, remboursements, droits)." />
      <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Action (ex. order.transition)">
        <input aria-label="Entité" placeholder="Entité (product, order…)" className="field h-10 w-48" value={entity} onChange={(e) => { setEntity(e.target.value.trim()); setPage(1); }} />
      </SearchBar>
      <Loading q={q} />
      <Table rows={q.data?.items} empty="Aucune entrée." columns={[
        { key: 'd', label: 'Date', render: (a) => <span className="whitespace-nowrap">{fmtDate(a.createdAt, true)}</span> },
        { key: 'u', label: 'Auteur', render: (a) => a.actor?.email ?? 'système' },
        { key: 'a', label: 'Action', render: (a) => <code className="text-xs">{a.action}</code> },
        { key: 'e', label: 'Entité', render: (a) => <span className="text-xs">{a.entity}{a.entityId ? ` · ${a.entityId.slice(0, 8)}` : ''}</span> },
        { key: 'm', label: 'Détails', render: (a) => (a.metadata ? (open === a.id ? <pre className="max-w-md overflow-x-auto whitespace-pre-wrap text-xs">{JSON.stringify(a.metadata, null, 2)}</pre> : <button type="button" className="text-xs text-navy hover:underline" onClick={() => setOpen(a.id)}>Afficher</button>) : '—') },
      ]} />
      <Pager data={q.data} page={page} setPage={setPage} />
    </>
  );
}
