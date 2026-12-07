'use client';
import { useState } from 'react';
import { api } from '@/services/api-client';
import { cx } from '@/lib/format';
import { Box, FormDialog, Loading, PageHeader, Pill, STATUS_OPTIONS, Table, cleanI18n, fmtDate, fmtMoney, i18nFields, useAdminMutation, useAdminQuery, type FieldDef } from '../kit';
import { ProductPicker, useCategoryOptions } from './catalog-config';

type Row = Record<string, unknown> & { id: string };

/* ───────────── Promotions ───────────── */

interface Promo extends Row { name: string; code: string | null; type: string; scope: string; value: number; currency: string | null; status: string; startsAt: string; endsAt: string | null; isFlashSale: boolean; usageLimit: number | null; products: Array<{ productId: string }>; categories: Array<{ categoryId: string }>; _count: { redemptions: number }; translations: Record<string, { label: string; description?: string }> }

const TYPE_FR: Record<string, string> = { PERCENTAGE: 'Pourcentage', FIXED_AMOUNT: 'Montant fixe', FREE_SHIPPING: 'Livraison offerte' };
const SCOPE_FR: Record<string, string> = { ORDER: 'Commande', PRODUCT: 'Produits', CATEGORY: 'Catégories' };

function promoValue(p: Promo) {
  if (p.type === 'PERCENTAGE') return `${(p.value / 100).toLocaleString('fr-FR')} %`;
  if (p.type === 'FIXED_AMOUNT') return fmtMoney(p.value, p.currency ?? 'EUR');
  return '—';
}

export function AdminPromotions() {
  const q = useAdminQuery<Promo[]>(['promotions'], '/admin/promotions');
  const categories = useCategoryOptions();
  const [editing, setEditing] = useState<Promo | 'new' | null>(null);
  const save = useAdminMutation((v: Record<string, unknown>) => (editing && editing !== 'new' ? api('PUT', `/admin/promotions/${editing.id}`, { body: v }) : api('POST', '/admin/promotions', { body: v })), { success: 'Promotion enregistrée.', invalidate: ['promotions'], onDone: () => setEditing(null) });
  const now = Date.now();
  const fields: FieldDef[] = [
    { name: 'name', label: 'Nom interne', type: 'text', required: true },
    { name: 'code', label: 'Code promo', type: 'text', nullable: true, hint: 'vide = remise automatique (sans code)' },
    { name: 'type', label: 'Type', type: 'select', required: true, options: Object.entries(TYPE_FR).map(([value, label]) => ({ value, label })) },
    { name: 'scope', label: 'Portée', type: 'select', required: true, options: Object.entries(SCOPE_FR).map(([value, label]) => ({ value, label })) },
    { name: 'valuePct', label: 'Valeur en % (si pourcentage)', type: 'number' },
    { name: 'value', label: 'Montant (si montant fixe)', type: 'money', currencyField: 'currency' },
    { name: 'currency', label: 'Devise du montant', type: 'text', nullable: true, hint: 'ISO 3, ex. EUR' },
    { name: 'minSubtotal', label: 'Sous-total minimum', type: 'money', currencyField: 'currency', nullable: true },
    { name: 'minQuantity', label: 'Quantité minimum', type: 'int', nullable: true },
    { name: 'usageLimit', label: 'Utilisations max. (total)', type: 'int', nullable: true },
    { name: 'usageLimitPerUser', label: 'Utilisations max. par client', type: 'int', nullable: true },
    { name: 'priority', label: 'Priorité', type: 'int' },
    { name: 'startsAt', label: 'Début', type: 'datetime', required: true },
    { name: 'endsAt', label: 'Fin', type: 'datetime', nullable: true },
    { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS },
    { name: 'stackable', label: 'Cumulable', type: 'checkbox' },
    { name: 'isFlashSale', label: 'Vente flash (compte à rebours)', type: 'checkbox' },
    { name: 'categoryIds', label: 'Catégories ciblées', type: 'multiselect', options: categories, full: true },
    ...i18nFields('translations', [{ key: 'label', label: 'Libellé client', required: true }, { key: 'description', label: 'Description', type: 'textarea' }]),
  ];
  const initial = editing && editing !== 'new'
    ? { ...editing, valuePct: editing.type === 'PERCENTAGE' ? editing.value / 100 : '', value: editing.type === 'FIXED_AMOUNT' ? editing.value : null, productIds: editing.products.map((p) => p.productId), categoryIds: editing.categories.map((c) => c.categoryId) }
    : { type: 'PERCENTAGE', scope: 'ORDER', status: 'ACTIVE', priority: 0, stackable: false, isFlashSale: false, startsAt: new Date().toISOString(), currency: 'EUR', translations: {}, productIds: [], categoryIds: [] };
  return (
    <>
      <PageHeader title="Promotions" intro="Les remises sont toujours calculées par le serveur ; le prix barré n’est affiché qu’en présence d’une remise réelle et active." actions={<button type="button" className="btn-primary btn-sm" onClick={() => setEditing('new')}>Nouvelle promotion</button>} />
      <Loading q={q} />
      <Table rows={q.data} empty="Aucune promotion." columns={[
        { key: 'n', label: 'Promotion', render: (p) => <button type="button" className="text-left font-medium text-navy hover:underline" onClick={() => setEditing(p)}>{p.name}{p.isFlashSale ? <span className="ml-1 text-xs text-gold">⚡ flash</span> : null}</button> },
        { key: 'c', label: 'Code', render: (p) => (p.code ? <code className="text-xs">{p.code}</code> : <span className="text-xs text-muted">automatique</span>) },
        { key: 't', label: 'Remise', render: (p) => `${TYPE_FR[p.type]} ${promoValue(p)}` },
        { key: 's', label: 'Portée', render: (p) => SCOPE_FR[p.scope] },
        { key: 'd', label: 'Période', render: (p) => <span className="text-xs">{fmtDate(p.startsAt)} → {p.endsAt ? fmtDate(p.endsAt) : 'sans fin'}</span> },
        { key: 'u', label: 'Utilisations', render: (p) => `${p._count.redemptions}${p.usageLimit ? ` / ${p.usageLimit}` : ''}`, className: 'text-right' },
        { key: 'st', label: 'Statut', render: (p) => <>{<Pill status={p.status} />}{p.status === 'ACTIVE' && p.endsAt && new Date(p.endsAt).getTime() < now ? <span className="ml-1 text-xs text-muted">(expirée)</span> : null}</> },
      ]} />
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nouvelle promotion' : 'Modifier la promotion'} fields={fields} initial={initial} busy={save.isPending}
        onSubmit={(v) => {
          const type = String(v.type);
          save.mutate({
            name: v.name, code: v.code ? String(v.code).toUpperCase() : null, type, scope: v.scope,
            value: type === 'PERCENTAGE' ? Math.round(Number(v.valuePct ?? 0) * 100) : type === 'FIXED_AMOUNT' ? (v.value ?? 0) : 0,
            currency: v.currency ?? null, minSubtotal: v.minSubtotal ?? null, minQuantity: v.minQuantity ?? null, usageLimit: v.usageLimit ?? null, usageLimitPerUser: v.usageLimitPerUser ?? null,
            stackable: v.stackable, priority: v.priority ?? 0, isFlashSale: v.isFlashSale, startsAt: v.startsAt, endsAt: v.endsAt ?? null, status: v.status,
            productIds: v.productIds ?? [], categoryIds: v.categoryIds ?? [], translations: cleanI18n(v.translations as never, 'label'),
          });
        }}
        extra={(v, set) => (v.scope === 'PRODUCT' || v.scope === 'ORDER' ? <ProductPicker label="Produits ciblés" value={(v.productIds as string[]) ?? []} onChange={(x) => set('productIds', x)} /> : null)}
      />
    </>
  );
}

/* ───────────── Contenus : campagnes, sections, annonces, pages ───────────── */

const TABS = [
  { key: 'campaigns', label: 'Campagnes (hero)' },
  { key: 'sections', label: 'Sections d’accueil' },
  { key: 'announcements', label: 'Bandeau d’annonces' },
  { key: 'pages', label: 'Pages de contenu' },
] as const;

const SECTION_SOURCES = [
  { value: 'BEST_SELLERS', label: 'Meilleures ventes (calculé)' }, { value: 'NEW_ARRIVALS', label: 'Nouveautés (calculé)' }, { value: 'PROMOTIONS', label: 'En promotion (calculé)' },
  { value: 'TRENDING', label: 'Tendances (calculé)' }, { value: 'TOP_RATED', label: 'Mieux notés (calculé)' }, { value: 'COLLECTION', label: 'Collection' }, { value: 'MANUAL', label: 'Sélection manuelle' },
];

interface Def { path: string; title: (r: Row) => string; fields: (collections: Array<{ value: string; label: string }>) => FieldDef[]; initial: Record<string, unknown>; required: string; columns: Array<{ key: string; label: string; render: (r: Row) => React.ReactNode }>; deletable?: boolean; withProducts?: boolean }

const tr = (r: Row, k: string) => ((r.translations as Record<string, Record<string, string>> | undefined)?.fr?.[k] ?? '');
const period = (r: Row) => (r.startsAt || r.endsAt ? `${r.startsAt ? fmtDate(r.startsAt as string) : '…'} → ${r.endsAt ? fmtDate(r.endsAt as string) : '…'}` : 'permanent');

const DEFS: Record<(typeof TABS)[number]['key'], Def> = {
  campaigns: {
    path: 'campaigns', required: 'title', title: (r) => tr(r, 'title') || String(r.key),
    initial: { theme: 'arctic', status: 'INACTIVE', position: 0, translations: {} },
    fields: () => [
      { name: 'key', label: 'Code', type: 'text', required: true }, { name: 'season', label: 'Saison', type: 'text', nullable: true },
      { name: 'theme', label: 'Thème', type: 'select', required: true, options: [{ value: 'arctic', label: 'Arctique (hiver)' }, { value: 'spring', label: 'Printemps' }, { value: 'summer', label: 'Été' }, { value: 'autumn', label: 'Automne' }] },
      { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS }, { name: 'position', label: 'Ordre', type: 'int' },
      { name: 'imageUrl', label: 'Image (URL)', type: 'text', required: true }, { name: 'primaryUrl', label: 'Lien principal', type: 'text', required: true, hint: 'ex. /fr/promotions' }, { name: 'secondaryUrl', label: 'Lien secondaire', type: 'text', nullable: true },
      { name: 'startsAt', label: 'Début', type: 'datetime', nullable: true }, { name: 'endsAt', label: 'Fin', type: 'datetime', nullable: true },
      ...i18nFields('translations', [{ key: 'eyebrow', label: 'Surtitre' }, { key: 'title', label: 'Titre', required: true }, { key: 'description', label: 'Texte', type: 'textarea' }, { key: 'primaryLabel', label: 'Bouton principal', required: true }, { key: 'secondaryLabel', label: 'Bouton secondaire' }, { key: 'imageAlt', label: 'Texte alternatif de l’image', required: true }]),
    ],
    columns: [{ key: 's', label: 'Statut', render: (r) => <Pill status={String(r.status)} /> }, { key: 'p', label: 'Période', render: period }, { key: 't', label: 'Thème', render: (r) => String(r.theme) }],
  },
  sections: {
    path: 'sections', required: 'title', title: (r) => tr(r, 'title') || String(r.key), withProducts: true,
    initial: { source: 'BEST_SELLERS', maxItems: 8, position: 0, isVisible: true, translations: {}, productIds: [] },
    fields: (collections) => [
      { name: 'key', label: 'Code', type: 'text', required: true }, { name: 'source', label: 'Source des produits', type: 'select', required: true, options: SECTION_SOURCES },
      { name: 'collectionId', label: 'Collection (si source Collection)', type: 'select', nullable: true, options: collections },
      { name: 'maxItems', label: 'Nombre de produits', type: 'int' }, { name: 'position', label: 'Ordre', type: 'int' }, { name: 'isVisible', label: 'Visible', type: 'checkbox' },
      { name: 'startsAt', label: 'Début', type: 'datetime', nullable: true }, { name: 'endsAt', label: 'Fin', type: 'datetime', nullable: true },
      ...i18nFields('translations', [{ key: 'title', label: 'Titre', required: true }, { key: 'subtitle', label: 'Sous-titre' }]),
    ],
    columns: [{ key: 'src', label: 'Source', render: (r) => SECTION_SOURCES.find((s) => s.value === r.source)?.label ?? String(r.source) }, { key: 'v', label: 'Visible', render: (r) => (r.isVisible ? 'Oui' : 'Non') }, { key: 'pos', label: 'Ordre', render: (r) => String(r.position) }],
  },
  announcements: {
    path: 'announcements', required: 'text', title: (r) => tr(r, 'text'), deletable: true,
    initial: { isActive: true, position: 0, translations: {} },
    fields: () => [
      ...i18nFields('translations', [{ key: 'text', label: 'Message', required: true }]),
      { name: 'linkUrl', label: 'Lien', type: 'text', nullable: true }, { name: 'position', label: 'Ordre', type: 'int' }, { name: 'isActive', label: 'Actif', type: 'checkbox' },
      { name: 'startsAt', label: 'Début', type: 'datetime', nullable: true }, { name: 'endsAt', label: 'Fin', type: 'datetime', nullable: true },
    ],
    columns: [{ key: 'a', label: 'Actif', render: (r) => (r.isActive ? 'Oui' : 'Non') }, { key: 'p', label: 'Période', render: period }],
  },
  pages: {
    path: 'pages', required: 'title', title: (r) => tr(r, 'title') || String(r.key),
    initial: { isPublished: false, translations: {} },
    fields: () => [
      { name: 'key', label: 'Code (about, faq, legal, terms, shipping, privacy…)', type: 'text', required: true }, { name: 'isPublished', label: 'Publiée', type: 'checkbox' },
      ...(['fr', 'es'] as const).flatMap((l) => [
        { name: `translations.${l}.title`, label: `Titre (${l.toUpperCase()})`, type: 'text', required: l === 'fr' } as FieldDef,
        { name: `translations.${l}.slug`, label: `Slug (${l.toUpperCase()})`, type: 'text', required: l === 'fr' } as FieldDef,
        { name: `translations.${l}.body`, label: `Contenu Markdown (${l.toUpperCase()})`, type: 'textarea', hint: '## titre, ### sous-titre, - liste, **gras**, [lien](/fr/contact)' } as FieldDef,
      ]),
    ],
    columns: [{ key: 'k', label: 'Code', render: (r) => <code className="text-xs">{String(r.key)}</code> }, { key: 'p', label: 'Publiée', render: (r) => (r.isPublished ? 'Oui' : 'Non') }, { key: 'u', label: 'Modifiée', render: (r) => fmtDate(r.updatedAt as string) }],
  },
};

export function AdminContent() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('campaigns');
  return (
    <>
      <PageHeader title="Contenus & accueil" intro="Tout le contenu éditorial est bilingue ; une langue non renseignée est signalée et remplacée par le français côté boutique." />
      <div role="tablist" aria-label="Type de contenu" className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={cx(tab === t.key ? 'btn-primary btn-sm' : 'btn-secondary btn-sm')} onClick={() => setTab(t.key)}>{t.label}</button>)}
      </div>
      <ContentList key={tab} def={DEFS[tab]} />
    </>
  );
}

function ContentList({ def }: { def: Def }) {
  const q = useAdminQuery<Row[]>([def.path], `/admin/${def.path}`);
  const collections = useAdminQuery<Array<{ id: string; slug: string }>>(['collections'], '/admin/collections', undefined, def.path === 'sections');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const save = useAdminMutation((v: Record<string, unknown>) => (editing && editing !== 'new' ? api('PUT', `/admin/${def.path}/${editing.id}`, { body: v }) : api('POST', `/admin/${def.path}`, { body: v })), { success: 'Contenu enregistré.', invalidate: [def.path], onDone: () => setEditing(null) });
  const remove = useAdminMutation((id: string) => api('DELETE', `/admin/${def.path}/${id}`), { success: 'Supprimé.', invalidate: [def.path] });
  const fields = def.fields((collections.data ?? []).map((c) => ({ value: c.id, label: c.slug })));
  const strip = (v: Record<string, unknown>) => {
    const out: Record<string, unknown> = {};
    for (const f of fields) { const top = f.name.split('.')[0]!; out[top] = v[top]; }
    if (def.withProducts) out.productIds = v.productIds ?? [];
    out.translations = cleanI18n(v.translations as never, def.required);
    return out;
  };
  return (
    <Box actions={<button type="button" className="btn-primary btn-sm" onClick={() => setEditing('new')}>Ajouter</button>}>
      <Loading q={q} />
      <Table rows={q.data} empty="Aucun élément." columns={[
        { key: 'title', label: 'Titre', render: (r) => <button type="button" className="text-left font-medium text-navy hover:underline" onClick={() => setEditing(r)}>{def.title(r) || '(sans titre FR)'}</button> },
        { key: 'langs', label: 'Langues', render: (r) => Object.keys((r.translations as object) ?? {}).map((l) => l.toUpperCase()).join(' · ') || '—' },
        ...def.columns,
        ...(def.deletable ? [{ key: 'del', label: '', render: (r: Row) => <button type="button" className="text-xs text-danger hover:underline" onClick={() => window.confirm('Supprimer ?') && remove.mutate(r.id)}>Supprimer</button> }] : []),
      ]} />
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Ajouter' : 'Modifier'} fields={fields} initial={editing && editing !== 'new' ? editing : def.initial} busy={save.isPending}
        onSubmit={(v) => save.mutate(strip(v))}
        extra={def.withProducts ? (v, set) => (v.source === 'MANUAL' ? <ProductPicker label="Produits (sélection manuelle)" value={(v.productIds as string[]) ?? []} onChange={(x) => set('productIds', x)} /> : null) : undefined}
      />
    </Box>
  );
}

/* ───────────── Recherche & traductions ───────────── */

interface Synonym { id: string; terms: string[]; createdAt: string }
interface Missing { products: Array<{ id: string; locale: string }>; categories: Array<{ id: string; locale: string }>; attributes: Array<{ id: string; locale: string }> }

export function AdminSearch() {
  const syn = useAdminQuery<Synonym[]>(['synonyms'], '/admin/synonyms');
  const missing = useAdminQuery<Missing>(['translations', 'missing'], '/admin/translations/missing');
  const [terms, setTerms] = useState('');
  const add = useAdminMutation(() => api('POST', '/admin/synonyms', { body: { terms: terms.split(',').map((t) => t.trim()).filter(Boolean) } }), { success: 'Synonymes ajoutés.', invalidate: ['synonyms'], onDone: () => setTerms('') });
  const del = useAdminMutation((id: string) => api('DELETE', `/admin/synonyms/${id}`), { success: 'Supprimé.', invalidate: ['synonyms'] });
  return (
    <>
      <PageHeader title="Recherche & traductions" intro="Les synonymes élargissent la recherche (FR/ES, tolérance aux fautes gérée par le moteur)." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Box title="Synonymes">
          <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); add.mutate(undefined); }}>
            <label htmlFor="syn" className="sr-only">Termes équivalents</label>
            <input id="syn" className="field h-10" placeholder="ex. portable, ordinateur portable, laptop, portátil" value={terms} onChange={(e) => setTerms(e.target.value)} />
            <button type="submit" className="btn-primary btn-sm h-10" disabled={terms.split(',').filter((t) => t.trim()).length < 2}>Ajouter</button>
          </form>
          <Loading q={syn} />
          <ul className="divide-y divide-line text-sm">
            {syn.data?.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-2"><span>{s.terms.join(' ⇄ ')}</span><button type="button" className="text-xs text-danger hover:underline" onClick={() => del.mutate(s.id)}>Supprimer</button></li>)}
          </ul>
          {syn.data?.length === 0 ? <p className="text-sm text-muted">Aucun synonyme.</p> : null}
        </Box>
        <Box title="Traductions manquantes">
          <Loading q={missing} />
          {missing.data ? (
            <div className="space-y-4 text-sm">
              {(['products', 'categories', 'attributes'] as const).map((k) => (
                <div key={k}>
                  <p className="font-semibold">{{ products: 'Produits', categories: 'Catégories', attributes: 'Attributs' }[k]} ({missing.data![k].length})</p>
                  {missing.data![k].length ? <p className="mt-1 text-muted">{missing.data![k].slice(0, 60).map((m) => `${m.id} (${m.locale.toUpperCase()})`).join(', ')}{missing.data![k].length > 60 ? '…' : ''}</p> : <p className="mt-1 text-success">Complet.</p>}
                </div>
              ))}
            </div>
          ) : null}
        </Box>
      </div>
    </>
  );
}
