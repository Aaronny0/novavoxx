'use client';
import { useState } from 'react';
import type { Paginated } from '@novavox/shared';
import { api } from '@/services/api-client';
import { cx } from '@/lib/format';
import { FormDialog, Loading, PageHeader, Pill, STATUS_OPTIONS, Table, arrToRecord, cleanI18n, i18nFields, recordToArr, useAdminMutation, useAdminQuery, type FieldDef } from '../kit';
import type { AdminAttribute, AdminCategory } from './products';

const nameFr = (trs: Array<{ locale: string; name: string }>, fb: string) => trs.find((t) => t.locale === 'fr')?.name ?? trs[0]?.name ?? fb;

/* ───────────── Catégories ───────────── */

export function AdminCategories() {
  const cats = useAdminQuery<AdminCategory[]>(['categories'], '/admin/categories');
  const attrs = useAdminQuery<AdminAttribute[]>(['attributes'], '/admin/attributes');
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const save = useAdminMutation((v: Record<string, unknown>) => (editing && editing !== 'new' ? api('PUT', `/admin/categories/${editing.id}`, { body: v }) : api('POST', '/admin/categories', { body: v })), { success: 'Catégorie enregistrée.', invalidate: ['categories'], onDone: () => setEditing(null) });
  const remove = useAdminMutation((id: string) => api('DELETE', `/admin/categories/${id}`), { success: 'Catégorie supprimée.', invalidate: ['categories'] });

  // Arborescence ordonnée (parents puis enfants, indentés).
  const rows: Array<AdminCategory & { depth: number }> = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const c of (cats.data ?? []).filter((x) => x.parentId === parentId).sort((a, b) => a.position - b.position)) {
      rows.push({ ...c, depth });
      if (depth < 8) walk(c.id, depth + 1);
    }
  };
  walk(null, 0);

  const fields: FieldDef[] = [
    { name: 'code', label: 'Code technique', type: 'text', required: true, hint: 'minuscules, chiffres, _ (stable, jamais affiché)' },
    { name: 'parentId', label: 'Catégorie parente', type: 'select', nullable: true, options: (cats.data ?? []).filter((c) => editing === 'new' || c.id !== (editing as AdminCategory | null)?.id).map((c) => ({ value: c.id, label: nameFr(c.translations, c.code) })) },
    { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS },
    { name: 'position', label: 'Ordre', type: 'int' },
    { name: 'imageUrl', label: 'Image (URL)', type: 'text', nullable: true },
    { name: 'icon', label: 'Icône', type: 'text', nullable: true },
    { name: 'showOnHome', label: 'Afficher sur l’accueil', type: 'checkbox' },
    ...i18nFields('tr', [{ key: 'name', label: 'Nom', required: true }, { key: 'slug', label: 'Slug', hint: 'généré si vide' }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'seoTitle', label: 'Titre SEO' }, { key: 'seoDescription', label: 'Méta-description' }]),
  ];
  const initial = editing && editing !== 'new'
    ? { ...editing, tr: arrToRecord(editing.translations), attrs: editing.attributes }
    : { status: 'ACTIVE', position: 0, showOnHome: false, tr: {}, attrs: [] };

  return (
    <>
      <PageHeader title="Catégories" intro="Arborescence libre. Une catégorie utilisée (produits ou sous-catégories) ne peut pas être supprimée : archivez-la." actions={<button type="button" className="btn-primary btn-sm" onClick={() => setEditing('new')}>Nouvelle catégorie</button>} />
      <Loading q={cats} />
      <Table rows={rows} columns={[
        { key: 'n', label: 'Catégorie', render: (c) => <span style={{ paddingLeft: c.depth * 20 }}>{c.depth ? '└ ' : ''}<button type="button" className="font-medium text-navy hover:underline" onClick={() => setEditing(c)}>{nameFr(c.translations, c.code)}</button> <code className="text-xs text-muted">{c.code}</code></span> },
        { key: 'l', label: 'Langues', render: (c) => c.translations.map((t) => t.locale.toUpperCase()).join(' · ') },
        { key: 's', label: 'Statut', render: (c) => <Pill status={c.status} /> },
        { key: 'a', label: 'Attributs', render: (c) => c.attributes.length, className: 'text-right' },
        { key: 'p', label: 'Produits', render: (c) => c._count.products, className: 'text-right' },
        { key: 'x', label: '', render: (c) => (!c._count.products && !c._count.children ? <button type="button" className="text-xs text-danger hover:underline" onClick={() => window.confirm('Supprimer cette catégorie ?') && remove.mutate(c.id)}>Supprimer</button> : null) },
      ]} />
      <FormDialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouvelle catégorie' : 'Modifier la catégorie'}
        fields={fields}
        initial={initial}
        busy={save.isPending}
        onSubmit={(v) => save.mutate({ code: v.code, parentId: v.parentId || null, status: v.status, position: v.position ?? 0, imageUrl: v.imageUrl ?? null, icon: v.icon ?? null, showOnHome: v.showOnHome, translations: recordToArr(v.tr as never, 'name'), attributes: v.attrs })}
        extra={(v, set) => <CategoryAttributes attrs={attrs.data ?? []} value={(v.attrs as Array<{ attributeId: string; isRequired: boolean; position: number }>) ?? []} onChange={(x) => set('attrs', x)} />}
      />
    </>
  );
}

function CategoryAttributes({ attrs, value, onChange }: { attrs: AdminAttribute[]; value: Array<{ attributeId: string; isRequired: boolean; position: number }>; onChange: (v: Array<{ attributeId: string; isRequired: boolean; position: number }>) => void }) {
  return (
    <fieldset>
      <legend className="label">Attributs de la catégorie (hérités par les sous-catégories)</legend>
      <ul className="max-h-56 space-y-1 overflow-y-auto rounded-md p-2 ring-1 ring-line">
        {attrs.map((a) => {
          const cur = value.find((x) => x.attributeId === a.id);
          return (
            <li key={a.id} className="flex items-center gap-3 text-sm">
              <label className="flex flex-1 items-center gap-2"><input type="checkbox" className="accent-navy" checked={!!cur} onChange={(e) => onChange(e.target.checked ? [...value, { attributeId: a.id, isRequired: false, position: value.length }] : value.filter((x) => x.attributeId !== a.id))} />{nameFr(a.translations, a.code)} <span className="text-xs text-muted">{a.dataType}{a.isVariantAxis ? ' · axe de variante' : ''}</span></label>
              {cur ? <label className="flex items-center gap-1 text-xs"><input type="checkbox" className="accent-navy" checked={cur.isRequired} onChange={(e) => onChange(value.map((x) => (x.attributeId === a.id ? { ...x, isRequired: e.target.checked } : x)))} />obligatoire</label> : null}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/* ───────────── Attributs ───────────── */

const DATA_TYPES = [
  { value: 'TEXT', label: 'Texte' }, { value: 'NUMBER', label: 'Nombre' }, { value: 'MEASURE', label: 'Mesure (avec unité)' }, { value: 'BOOLEAN', label: 'Oui / non' },
  { value: 'DATE', label: 'Date' }, { value: 'OPTION', label: 'Liste (choix unique)' }, { value: 'MULTI_OPTION', label: 'Liste (choix multiples)' },
];

interface OptDraft { id?: string; code: string; fr: string; es: string; swatch: string }

export function AdminAttributes() {
  const q = useAdminQuery<AdminAttribute[]>(['attributes'], '/admin/attributes');
  const [editing, setEditing] = useState<AdminAttribute | 'new' | null>(null);
  const save = useAdminMutation((v: Record<string, unknown>) => (editing && editing !== 'new' ? api('PUT', `/admin/attributes/${editing.id}`, { body: v }) : api('POST', '/admin/attributes', { body: v })), { success: 'Attribut enregistré.', invalidate: ['attributes'], onDone: () => setEditing(null) });
  const fields: FieldDef[] = [
    { name: 'code', label: 'Code technique', type: 'text', required: true },
    { name: 'dataType', label: 'Type', type: 'select', required: true, options: DATA_TYPES },
    { name: 'unit', label: 'Unité', type: 'text', nullable: true, hint: 'ex. Go, cm, W' },
    { name: 'position', label: 'Ordre', type: 'int' },
    { name: 'isFilterable', label: 'Filtrable', type: 'checkbox' },
    { name: 'isComparable', label: 'Comparable', type: 'checkbox' },
    { name: 'isVariantAxis', label: 'Axe de variante (taille, couleur…)', type: 'checkbox' },
    { name: 'tr.fr.name', label: 'Nom (FR)', type: 'text', required: true },
    { name: 'tr.es.name', label: 'Nom (ES)', type: 'text' },
  ];
  const initial = editing && editing !== 'new'
    ? { ...editing, tr: arrToRecord(editing.translations), opts: editing.options.map((o) => ({ id: o.id, code: o.code, swatch: o.swatch ?? '', fr: o.translations.find((t) => t.locale === 'fr')?.label ?? '', es: o.translations.find((t) => t.locale === 'es')?.label ?? '' })) }
    : { dataType: 'TEXT', position: 0, isFilterable: false, isComparable: true, isVariantAxis: false, tr: {}, opts: [] };
  return (
    <>
      <PageHeader title="Attributs" intro="Caractéristiques typées, rattachées aux catégories. Une valeur de liste utilisée par des produits ne peut pas être supprimée." actions={<button type="button" className="btn-primary btn-sm" onClick={() => setEditing('new')}>Nouvel attribut</button>} />
      <Loading q={q} />
      <Table rows={q.data} columns={[
        { key: 'n', label: 'Attribut', render: (a) => <button type="button" className="font-medium text-navy hover:underline" onClick={() => setEditing(a)}>{nameFr(a.translations, a.code)}</button> },
        { key: 'c', label: 'Code', render: (a) => <code className="text-xs">{a.code}</code> },
        { key: 't', label: 'Type', render: (a) => DATA_TYPES.find((d) => d.value === a.dataType)?.label ?? a.dataType },
        { key: 'f', label: 'Usage', render: (a) => [a.isFilterable && 'filtre', a.isComparable && 'comparateur', a.isVariantAxis && 'variante'].filter(Boolean).join(' · ') || '—' },
        { key: 'o', label: 'Valeurs', render: (a) => a.options.length || '—', className: 'text-right' },
        { key: 'k', label: 'Catégories', render: (a) => a.categories.length, className: 'text-right' },
      ]} />
      <FormDialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouvel attribut' : 'Modifier l’attribut'}
        fields={fields}
        initial={initial}
        busy={save.isPending}
        onSubmit={(v) => save.mutate({
          code: v.code, dataType: v.dataType, unit: v.unit ?? null, position: v.position ?? 0, isFilterable: v.isFilterable, isComparable: v.isComparable, isVariantAxis: v.isVariantAxis,
          translations: recordToArr(v.tr as never, 'name'),
          options: ((v.opts as OptDraft[]) ?? []).filter((o) => o.code.trim()).map((o, position) => ({ id: o.id, code: o.code.trim(), swatch: o.swatch || null, position, labels: { ...(o.fr ? { fr: o.fr } : {}), ...(o.es ? { es: o.es } : {}) } })),
        })}
        extra={(v, set) => (['OPTION', 'MULTI_OPTION'].includes(String(v.dataType)) ? <OptionsEditor value={(v.opts as OptDraft[]) ?? []} onChange={(x) => set('opts', x)} /> : null)}
      />
    </>
  );
}

function OptionsEditor({ value, onChange }: { value: OptDraft[]; onChange: (v: OptDraft[]) => void }) {
  const upd = (i: number, p: Partial<OptDraft>) => onChange(value.map((o, j) => (j === i ? { ...o, ...p } : o)));
  return (
    <fieldset>
      <legend className="label">Valeurs possibles</legend>
      <ul className="space-y-2">
        {value.map((o, i) => (
          <li key={o.id ?? i} className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(3,minmax(0,1fr))_90px_auto]">
            <input aria-label="Code" placeholder="code" className="field h-9" value={o.code} onChange={(e) => upd(i, { code: e.target.value.toLowerCase() })} />
            <input aria-label="Libellé FR" placeholder="Libellé FR" className="field h-9" value={o.fr} onChange={(e) => upd(i, { fr: e.target.value })} />
            <input aria-label="Libellé ES" placeholder="Libellé ES" className="field h-9" value={o.es} onChange={(e) => upd(i, { es: e.target.value })} />
            <input aria-label="Pastille couleur" placeholder="#hex" className="field h-9" value={o.swatch} onChange={(e) => upd(i, { swatch: e.target.value })} />
            <button type="button" className="btn-ghost btn-sm text-danger" aria-label="Retirer" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn-secondary btn-sm mt-2" onClick={() => onChange([...value, { code: '', fr: '', es: '', swatch: '' }])}>Ajouter une valeur</button>
    </fieldset>
  );
}

/* ───────────── Marques ───────────── */

interface BrandRow { id: string; name: string; slug: string; logoUrl: string | null; status: string; _count: { products: number } }

export function AdminBrands() {
  const q = useAdminQuery<BrandRow[]>(['brands'], '/admin/brands');
  const [editing, setEditing] = useState<BrandRow | 'new' | null>(null);
  const save = useAdminMutation((v: Record<string, unknown>) => (editing && editing !== 'new' ? api('PUT', `/admin/brands/${editing.id}`, { body: v }) : api('POST', '/admin/brands', { body: v })), { success: 'Marque enregistrée.', invalidate: ['brands'], onDone: () => setEditing(null) });
  return (
    <>
      <PageHeader title="Marques" actions={<button type="button" className="btn-primary btn-sm" onClick={() => setEditing('new')}>Nouvelle marque</button>} />
      <Loading q={q} />
      <Table rows={q.data} columns={[
        { key: 'n', label: 'Marque', render: (b) => <button type="button" className="font-medium text-navy hover:underline" onClick={() => setEditing(b)}>{b.name}</button> },
        { key: 's', label: 'Slug', render: (b) => <code className="text-xs">{b.slug}</code> },
        { key: 'st', label: 'Statut', render: (b) => <Pill status={b.status} /> },
        { key: 'p', label: 'Produits', render: (b) => b._count.products, className: 'text-right' },
      ]} />
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nouvelle marque' : 'Modifier la marque'} busy={save.isPending}
        initial={editing && editing !== 'new' ? editing : { status: 'ACTIVE' }}
        fields={[
          { name: 'name', label: 'Nom', type: 'text', required: true },
          { name: 'slug', label: 'Slug', type: 'text', required: true, hint: 'minuscules et tirets' },
          { name: 'logoUrl', label: 'Logo (URL)', type: 'text', nullable: true },
          { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS },
        ]}
        onSubmit={(v) => save.mutate({ name: v.name, slug: v.slug, logoUrl: v.logoUrl ?? null, status: v.status })}
      />
    </>
  );
}

/* ───────────── Collections ───────────── */

interface CollectionRow { id: string; slug: string; imageUrl: string | null; status: string; position: number; translations: Record<string, { name: string; description?: string }>; products: Array<{ productId: string }> }

export function AdminCollections() {
  const q = useAdminQuery<CollectionRow[]>(['collections'], '/admin/collections');
  const [editing, setEditing] = useState<CollectionRow | 'new' | null>(null);
  const save = useAdminMutation((v: Record<string, unknown>) => (editing && editing !== 'new' ? api('PUT', `/admin/collections/${editing.id}`, { body: v }) : api('POST', '/admin/collections', { body: v })), { success: 'Collection enregistrée.', invalidate: ['collections'], onDone: () => setEditing(null) });
  return (
    <>
      <PageHeader title="Collections" intro="Sélections éditoriales de produits (ordre conservé)." actions={<button type="button" className="btn-primary btn-sm" onClick={() => setEditing('new')}>Nouvelle collection</button>} />
      <Loading q={q} />
      <Table rows={q.data} columns={[
        { key: 'n', label: 'Collection', render: (c) => <button type="button" className="font-medium text-navy hover:underline" onClick={() => setEditing(c)}>{c.translations.fr?.name ?? c.slug}</button> },
        { key: 's', label: 'Slug', render: (c) => <code className="text-xs">{c.slug}</code> },
        { key: 'st', label: 'Statut', render: (c) => <Pill status={c.status} /> },
        { key: 'p', label: 'Produits', render: (c) => c.products.length, className: 'text-right' },
      ]} />
      <FormDialog open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nouvelle collection' : 'Modifier la collection'} busy={save.isPending}
        initial={editing && editing !== 'new' ? { ...editing, productIds: editing.products.map((p) => p.productId) } : { status: 'ACTIVE', position: 0, translations: {}, productIds: [] }}
        fields={[
          { name: 'slug', label: 'Slug', type: 'text', required: true },
          { name: 'status', label: 'Statut', type: 'select', required: true, options: STATUS_OPTIONS },
          { name: 'position', label: 'Ordre', type: 'int' },
          { name: 'imageUrl', label: 'Image (URL)', type: 'text', nullable: true },
          ...i18nFields('translations', [{ key: 'name', label: 'Nom', required: true }, { key: 'description', label: 'Description', type: 'textarea' }]),
        ]}
        onSubmit={(v) => save.mutate({ slug: v.slug, status: v.status, position: v.position ?? 0, imageUrl: v.imageUrl ?? null, translations: cleanI18n(v.translations as never, 'name'), productIds: v.productIds })}
        extra={(v, set) => <ProductPicker value={(v.productIds as string[]) ?? []} onChange={(x) => set('productIds', x)} />}
      />
    </>
  );
}

/* ───────────── Sélecteur de produits (réutilisable) ───────────── */

interface PickRow { id: string; reference: string; status: string; translations: Array<{ locale: string; name: string }> }

export function ProductPicker({ value, onChange, label = 'Produits' }: { value: string[]; onChange: (v: string[]) => void; label?: string }) {
  const [search, setSearch] = useState('');
  const results = useAdminQuery<Paginated<PickRow>>(['products', 'pick', search], '/admin/products', { q: search || undefined, pageSize: 20 }, search.length >= 2);
  const selected = useAdminQuery<Paginated<PickRow>>(['products', 'pick-selected', value.join(',')], '/admin/products', { pageSize: 100 }, value.length > 0);
  const names = new Map([...(selected.data?.items ?? []), ...(results.data?.items ?? [])].map((p) => [p.id, `${nameFr(p.translations, p.reference)} (${p.reference})`]));
  return (
    <fieldset>
      <legend className="label">{label} ({value.length})</legend>
      <ol className="mb-2 space-y-1">
        {value.map((id, i) => (
          <li key={id} className="flex items-center gap-2 rounded bg-snow px-2 py-1 text-sm">
            <span className="w-6 text-xs text-muted">{i + 1}.</span>
            <span className="flex-1 truncate">{names.get(id) ?? id}</span>
            <button type="button" className="text-xs" aria-label="Monter" onClick={() => { if (i === 0) return; const v = [...value]; [v[i - 1], v[i]] = [v[i]!, v[i - 1]!]; onChange(v); }}>↑</button>
            <button type="button" className="text-xs text-danger" aria-label="Retirer" onClick={() => onChange(value.filter((x) => x !== id))}>✕</button>
          </li>
        ))}
      </ol>
      <input aria-label="Rechercher un produit à ajouter" placeholder="Rechercher un produit (2 lettres min.)" className="field h-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      {results.data?.items.length ? (
        <ul className="mt-1 max-h-40 overflow-y-auto rounded-md ring-1 ring-line">
          {results.data.items.map((p) => (
            <li key={p.id}><button type="button" disabled={value.includes(p.id)} className={cx('w-full px-3 py-1.5 text-left text-sm hover:bg-snow', value.includes(p.id) && 'opacity-50')} onClick={() => onChange([...value, p.id])}>{nameFr(p.translations, p.reference)} <span className="text-xs text-muted">{p.reference} · {p.status}</span></button></li>
          ))}
        </ul>
      ) : null}
    </fieldset>
  );
}

export function useCategoryOptions() {
  const cats = useAdminQuery<AdminCategory[]>(['categories'], '/admin/categories');
  return (cats.data ?? []).map((c) => ({ value: c.id, label: nameFr(c.translations, c.code) }));
}

