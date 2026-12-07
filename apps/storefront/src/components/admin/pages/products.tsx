'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Paginated } from '@novavox/shared';
import { api } from '@/services/api-client';
import { useUi } from '@/stores/ui';
import { cx } from '@/lib/format';
import { ALink, Box, DemoTag, Loading, MODE_OPTIONS, PageHeader, Pager, Pill, SearchBar, STATUS_FR, Table, downloadCsv, errorText, fmtDate, fmtMoney, issueLabel, toMajorStr, toMinor, useAdminMutation, useAdminQuery } from '../kit';

/* ───────────── Types API ───────────── */

interface ProductRow { id: string; reference: string; status: string; isDemo: boolean; updatedAt: string; translations: Array<{ locale: string; name: string; slug: string }>; brand: { name: string } | null; images: Array<{ url: string }>; category: { code: string }; variants: Array<{ id: string; sku: string; priceAmount: number; status: string; inventory: { quantity: number; reserved: number } | null }> }
interface Tr { locale: string; name: string }
export interface AdminCategory { id: string; code: string; parentId: string | null; status: string; position: number; showOnHome: boolean; imageUrl: string | null; icon: string | null; translations: Array<Tr & { slug: string; description: string | null; seoTitle: string | null; seoDescription: string | null }>; attributes: Array<{ attributeId: string; isRequired: boolean; position: number }>; _count: { products: number; children: number } }
export interface AdminAttribute { id: string; code: string; dataType: string; unit: string | null; isFilterable: boolean; isComparable: boolean; isVariantAxis: boolean; position: number; translations: Tr[]; options: Array<{ id: string; code: string; swatch: string | null; position: number; translations: Array<{ locale: string; label: string }> }>; categories: Array<{ categoryId: string }> }
interface Brand { id: string; name: string }
interface ProductFull {
  id: string; reference: string; status: string; isDemo: boolean; categoryId: string; brandId: string | null; fulfillmentMode: string; taxCategory: string;
  translations: Array<{ locale: string; name: string; slug: string; shortDescription: string | null; description: string | null; seoTitle: string | null; seoDescription: string | null }>;
  values: Array<{ attributeId: string; optionId: string | null; valueText: string | null; valueI18n: { fr?: string; es?: string } | null; valueNumber: string | number | null; valueBoolean: boolean | null; valueDate: string | null }>;
  variants: Array<{ id: string; sku: string; priceAmount: number; weightGrams: number | null; isDefault: boolean; status: string; fulfillmentMode: string | null; inventory: { quantity: number; reserved: number; alertThreshold: number } | null; values: Array<{ attributeId: string; optionId: string | null }> }>;
  images: Array<{ url: string; alt: { fr?: string; es?: string } | null; kind: string; variant: { sku: string } | null }>;
  sources: Array<{ id: string; supplier: { name: string }; costAmount: number | null; currency: string; mode: string; isPrimary: boolean; externalReference: string | null }>;
}

const nameOf = (trs: Tr[] | undefined, fallback: string) => trs?.find((t) => t.locale === 'fr')?.name ?? trs?.[0]?.name ?? fallback;
const CURRENCY = 'EUR';

/* ───────────── Liste ───────────── */

export function AdminProducts() {
  const router = useRouter();
  const notify = useUi((s) => s.notify);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const cats = useAdminQuery<AdminCategory[]>(['categories'], '/admin/categories');
  const q = useAdminQuery<Paginated<ProductRow>>(['products', search, status, categoryId, page], '/admin/products', { q: search || undefined, status: status || undefined, categoryId: categoryId || undefined, page });
  return (
    <>
      <PageHeader
        title="Produits"
        intro="Un produit n’est visible en boutique qu’une fois publié, après contrôle des traductions, prix, images et attributs obligatoires."
        actions={<>
          <button type="button" className="btn-secondary btn-sm" onClick={() => downloadCsv('/admin/products/export.csv', 'novavox-produits.csv').catch((e) => notify('error', errorText(e)))}>Exporter (CSV)</button>
          <ALink href="/admin/imports" className="btn-secondary btn-sm no-underline">Importer</ALink>
          <button type="button" className="btn-primary btn-sm" onClick={() => router.push('/admin/products/new')}>Nouveau produit</button>
        </>}
      />
      <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Nom, référence ou SKU">
        <select aria-label="Statut" className="field h-10 w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Tous les statuts</option>
          {['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((s) => <option key={s} value={s}>{STATUS_FR[s]}</option>)}
        </select>
        <select aria-label="Catégorie" className="field h-10 w-auto" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
          <option value="">Toutes les catégories</option>
          {cats.data?.map((c) => <option key={c.id} value={c.id}>{nameOf(c.translations, c.code)}</option>)}
        </select>
      </SearchBar>
      <Loading q={q} />
      <Table rows={q.data?.items} empty="Aucun produit." onRow={(p) => router.push(`/admin/products/${p.id}`)} columns={[
        { key: 'img', label: '', className: 'w-14', render: (p) => (p.images[0] ? <img src={p.images[0].url} alt="" className="size-10 rounded bg-snow object-cover" /> : <span className="block size-10 rounded bg-snow" />) },
        { key: 'n', label: 'Produit', render: (p) => <><span className="font-medium text-navy">{nameOf(p.translations, p.reference)}</span>{p.isDemo ? <DemoTag /> : null}<br /><span className="text-xs text-muted">{p.reference} · {p.category.code}{p.brand ? ` · ${p.brand.name}` : ''}</span></> },
        { key: 's', label: 'Statut', render: (p) => <Pill status={p.status} /> },
        { key: 'v', label: 'Variantes', render: (p) => p.variants.length, className: 'text-right' },
        { key: 'pr', label: 'Prix', className: 'text-right whitespace-nowrap', render: (p) => { const prices = p.variants.map((v) => v.priceAmount); return prices.length ? (Math.min(...prices) === Math.max(...prices) ? fmtMoney(prices[0], CURRENCY) : `${fmtMoney(Math.min(...prices), CURRENCY)} – ${fmtMoney(Math.max(...prices), CURRENCY)}`) : '—'; } },
        { key: 'st', label: 'Stock dispo', className: 'text-right', render: (p) => p.variants.reduce((s, v) => s + Math.max(0, (v.inventory?.quantity ?? 0) - (v.inventory?.reserved ?? 0)), 0) },
        { key: 'u', label: 'Modifié', render: (p) => fmtDate(p.updatedAt) },
      ]} />
      <Pager data={q.data} page={page} setPage={setPage} />
    </>
  );
}

/* ───────────── Éditeur ───────────── */

interface VariantDraft { id?: string; sku: string; price: string; weightGrams: string; isDefault: boolean; status: string; fulfillmentMode: string; alertThreshold: string; axes: Record<string, string>; stock?: { quantity: number; reserved: number } }
interface ImageDraft { url: string; altFr: string; altEs: string; variantSku: string; kind: 'image' | 'video' }
type AttrDraft = Record<string, { optionIds: string[]; text: string; textEs: string; number: string; bool: '' | 'true' | 'false'; date: string }>;
interface Draft {
  reference: string; categoryId: string; brandId: string; fulfillmentMode: string; taxCategory: string;
  tr: Record<'fr' | 'es', { name: string; slug: string; shortDescription: string; description: string; seoTitle: string; seoDescription: string }>;
  attrs: AttrDraft; variants: VariantDraft[]; images: ImageDraft[];
}

const emptyTr = { name: '', slug: '', shortDescription: '', description: '', seoTitle: '', seoDescription: '' };
const emptyVariant = (isDefault = false): VariantDraft => ({ sku: '', price: '', weightGrams: '', isDefault, status: 'PUBLISHED', fulfillmentMode: '', alertThreshold: '5', axes: {} });

function toDraft(p: ProductFull | null): Draft {
  if (!p) return { reference: '', categoryId: '', brandId: '', fulfillmentMode: 'STOCKED', taxCategory: 'standard', tr: { fr: { ...emptyTr }, es: { ...emptyTr } }, attrs: {}, variants: [emptyVariant(true)], images: [] };
  const tr = { fr: { ...emptyTr }, es: { ...emptyTr } };
  for (const t of p.translations) if (t.locale === 'fr' || t.locale === 'es') tr[t.locale] = { name: t.name, slug: t.slug, shortDescription: t.shortDescription ?? '', description: t.description ?? '', seoTitle: t.seoTitle ?? '', seoDescription: t.seoDescription ?? '' };
  const attrs: AttrDraft = {};
  for (const v of p.values) {
    const a = (attrs[v.attributeId] ??= { optionIds: [], text: '', textEs: '', number: '', bool: '', date: '' });
    if (v.optionId) a.optionIds.push(v.optionId);
    if (v.valueI18n) { a.text = v.valueI18n.fr ?? ''; a.textEs = v.valueI18n.es ?? ''; } else if (v.valueText) a.text = v.valueText;
    if (v.valueNumber !== null && v.valueNumber !== undefined) a.number = String(v.valueNumber);
    if (v.valueBoolean !== null && v.valueBoolean !== undefined) a.bool = v.valueBoolean ? 'true' : 'false';
    if (v.valueDate) a.date = v.valueDate.slice(0, 10);
  }
  return {
    reference: p.reference, categoryId: p.categoryId, brandId: p.brandId ?? '', fulfillmentMode: p.fulfillmentMode, taxCategory: p.taxCategory, tr, attrs,
    variants: p.variants.filter((v) => v.status !== 'ARCHIVED').map((v) => ({ id: v.id, sku: v.sku, price: toMajorStr(v.priceAmount, CURRENCY), weightGrams: v.weightGrams?.toString() ?? '', isDefault: v.isDefault, status: v.status, fulfillmentMode: v.fulfillmentMode ?? '', alertThreshold: String(v.inventory?.alertThreshold ?? 5), axes: Object.fromEntries(v.values.filter((x) => x.optionId).map((x) => [x.attributeId, x.optionId!])), stock: v.inventory ?? undefined })),
    images: p.images.map((i) => ({ url: i.url, altFr: i.alt?.fr ?? '', altEs: i.alt?.es ?? '', variantSku: i.variant?.sku ?? '', kind: i.kind === 'video' ? 'video' : 'image' })),
  };
}

function toPayload(d: Draft, applicable: AdminAttribute[]) {
  const attributes = applicable.filter((a) => !a.isVariantAxis).flatMap((a): Array<Record<string, unknown>> => {
    const v = d.attrs[a.id];
    if (!v) return [];
    switch (a.dataType) {
      case 'OPTION': case 'MULTI_OPTION': return v.optionIds.length ? [{ attributeId: a.id, optionIds: v.optionIds }] : [];
      case 'NUMBER': case 'MEASURE': return v.number.trim() ? [{ attributeId: a.id, valueNumber: Number(v.number.replace(',', '.')) }] : [];
      case 'BOOLEAN': return v.bool ? [{ attributeId: a.id, valueBoolean: v.bool === 'true' }] : [];
      case 'DATE': return v.date ? [{ attributeId: a.id, valueDate: v.date }] : [];
      default: return v.text.trim() || v.textEs.trim() ? [{ attributeId: a.id, valueI18n: { ...(v.text.trim() ? { fr: v.text.trim() } : {}), ...(v.textEs.trim() ? { es: v.textEs.trim() } : {}) } }] : [];
    }
  });
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);
  return {
    reference: d.reference.trim(), categoryId: d.categoryId, brandId: d.brandId || null, fulfillmentMode: d.fulfillmentMode, taxCategory: d.taxCategory.trim() || 'standard',
    translations: (['fr', 'es'] as const).filter((l) => d.tr[l].name.trim()).map((l) => ({ locale: l, name: d.tr[l].name.trim(), slug: opt(d.tr[l].slug), shortDescription: opt(d.tr[l].shortDescription), description: opt(d.tr[l].description), seoTitle: opt(d.tr[l].seoTitle), seoDescription: opt(d.tr[l].seoDescription) })),
    attributes,
    variants: d.variants.map((v) => ({
      id: v.id, sku: v.sku.trim(), priceAmount: v.price.trim() ? toMinor(v.price, CURRENCY) : -1, weightGrams: v.weightGrams.trim() ? Math.round(Number(v.weightGrams)) : undefined, isDefault: v.isDefault, status: v.status,
      fulfillmentMode: v.fulfillmentMode || null, alertThreshold: v.alertThreshold.trim() ? Math.round(Number(v.alertThreshold)) : undefined,
      axes: Object.entries(v.axes).filter(([, o]) => o).map(([attributeId, optionId]) => ({ attributeId, optionId })),
    })),
    images: d.images.filter((i) => i.url.trim()).map((i) => ({ url: i.url.trim(), kind: i.kind, variantSku: i.variantSku || undefined, alt: i.altFr || i.altEs ? { ...(i.altFr ? { fr: i.altFr } : {}), ...(i.altEs ? { es: i.altEs } : {}) } : undefined })),
  };
}

export function AdminProductEditor({ id }: { id: string | null }) {
  const product = useAdminQuery<ProductFull>(['product', id], `/admin/products/${id}`, undefined, !!id);
  const cats = useAdminQuery<AdminCategory[]>(['categories'], '/admin/categories');
  const attrs = useAdminQuery<AdminAttribute[]>(['attributes'], '/admin/attributes');
  const brands = useAdminQuery<Brand[]>(['brands'], '/admin/brands');
  if ((id && !product.data) || !cats.data || !attrs.data || !brands.data) return <Loading q={id && !product.data ? product : !cats.data ? cats : !attrs.data ? attrs : brands} />;
  return <Editor key={id ?? 'new'} product={product.data ?? null} categories={cats.data} attributes={attrs.data} brands={brands.data} />;
}

function Editor({ product, categories, attributes, brands }: { product: ProductFull | null; categories: AdminCategory[]; attributes: AdminAttribute[]; brands: Brand[] }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(() => toDraft(product));
  const [tab, setTab] = useState<'fr' | 'es'>('fr');
  const id = product?.id ?? null;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((s) => ({ ...s, [k]: v }));

  // Attributs applicables : ceux de la catégorie et de ses ancêtres (même règle que l'API).
  const applicable = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    const path: string[] = [];
    let cur = byId.get(d.categoryId);
    while (cur && !path.includes(cur.id)) { path.push(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined; }
    const required = new Set(path.flatMap((cid) => byId.get(cid)?.attributes.filter((a) => a.isRequired).map((a) => a.attributeId) ?? []));
    const ids = new Set(path.flatMap((cid) => byId.get(cid)?.attributes.map((a) => a.attributeId) ?? []));
    return attributes.filter((a) => ids.has(a.id)).map((a) => ({ ...a, required: required.has(a.id) }));
  }, [categories, attributes, d.categoryId]);
  const axes = applicable.filter((a) => a.isVariantAxis && (a.dataType === 'OPTION' || a.dataType === 'MULTI_OPTION'));

  const check = useAdminQuery<{ issues: string[] }>(['product', id, 'check'], `/admin/products/${id}/publication-check`, undefined, !!id);
  const save = useAdminMutation(() => (id ? api<{ id: string }>('PUT', `/admin/products/${id}`, { body: toPayload(d, applicable) }) : api<{ id: string }>('POST', '/admin/products', { body: toPayload(d, applicable) })), {
    success: 'Produit enregistré.', invalidate: ['product'],
    onDone: (r) => { if (!id && r?.id) router.replace(`/admin/products/${r.id}`); },
  });
  const action = useAdminMutation((a: 'publish' | 'unpublish' | 'archive' | 'duplicate') => api<{ id: string }>('POST', `/admin/products/${id}/${a}`), {
    success: 'Action effectuée.', invalidate: ['product'],
    onDone: (r) => { if (r && 'id' in r && r.id !== id) router.push(`/admin/products/${r.id}`); },
  });
  const remove = useAdminMutation(() => api('DELETE', `/admin/products/${id}`), { success: 'Produit supprimé.', invalidate: ['products'], onDone: () => router.replace('/admin/products') });

  const t = d.tr[tab];
  const setTr = (k: keyof typeof t, v: string) => setD((s) => ({ ...s, tr: { ...s.tr, [tab]: { ...s.tr[tab], [k]: v } } }));
  const setVariant = (i: number, patch: Partial<VariantDraft>) => setD((s) => ({ ...s, variants: s.variants.map((v, j) => (j === i ? { ...v, ...patch } : patch.isDefault ? { ...v, isDefault: false } : v)) }));
  const setImage = (i: number, patch: Partial<ImageDraft>) => setD((s) => ({ ...s, images: s.images.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));
  const moveImage = (i: number, dir: -1 | 1) => setD((s) => { const imgs = [...s.images]; const j = i + dir; if (j < 0 || j >= imgs.length) return s; [imgs[i], imgs[j]] = [imgs[j]!, imgs[i]!]; return { ...s, images: imgs }; });
  const setAttr = (aid: string, patch: Partial<AttrDraft[string]>) => setD((s) => ({ ...s, attrs: { ...s.attrs, [aid]: { ...(s.attrs[aid] ?? { optionIds: [], text: '', textEs: '', number: '', bool: '', date: '' }), ...patch } } }));
  const label = (a: AdminAttribute) => nameOf(a.translations, a.code) + (a.unit ? ` (${a.unit})` : '');
  const optLabel = (o: AdminAttribute['options'][number]) => o.translations.find((x) => x.locale === 'fr')?.label ?? o.code;

  return (
    <>
      <PageHeader
        title={id ? nameOf(product!.translations, product!.reference) : 'Nouveau produit'}
        intro={id ? <>Réf. {product!.reference} {product!.isDemo ? <DemoTag /> : null}</> : 'Le produit est créé en brouillon ; publiez-le une fois complet.'}
        actions={<>
          {id ? <Pill status={product!.status} /> : null}
          <ALink href="/admin/products" className="text-sm">← Produits</ALink>
        </>}
      />
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }} className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]" noValidate>
        <div className="space-y-6">
          <Box title="Informations">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="p-ref">Référence *</label><input id="p-ref" className="field" value={d.reference} onChange={(e) => set('reference', e.target.value)} /></div>
              <div>
                <label className="label" htmlFor="p-cat">Catégorie *</label>
                <select id="p-cat" className="field" value={d.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
                  <option value="">—</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.parentId ? '— ' : ''}{nameOf(c.translations, c.code)}{c.status !== 'ACTIVE' ? ' (inactive)' : ''}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="p-brand">Marque</label>
                <select id="p-brand" className="field" value={d.brandId} onChange={(e) => set('brandId', e.target.value)}>
                  <option value="">—</option>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="p-mode">Mode d’approvisionnement</label>
                <select id="p-mode" className="field" value={d.fulfillmentMode} onChange={(e) => set('fulfillmentMode', e.target.value)}>{MODE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              </div>
              <div><label className="label" htmlFor="p-tax">Catégorie fiscale</label><input id="p-tax" className="field" value={d.taxCategory} onChange={(e) => set('taxCategory', e.target.value)} /><p className="mt-1 text-xs text-muted">Doit correspondre à un taux défini par marché (ex. standard, reduced).</p></div>
            </div>
          </Box>

          <Box title="Contenu" actions={
            <div role="tablist" aria-label="Langue" className="flex rounded-md p-0.5 ring-1 ring-line">
              {(['fr', 'es'] as const).map((l) => <button key={l} type="button" role="tab" aria-selected={tab === l} onClick={() => setTab(l)} className={cx('rounded px-3 py-1 text-xs font-semibold', tab === l ? 'bg-navy text-white' : 'text-ink')}>{l.toUpperCase()}{!d.tr[l].name.trim() ? ' •' : ''}</button>)}
            </div>
          }>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="t-name">Nom ({tab.toUpperCase()}) {tab === 'fr' ? '*' : ''}</label><input id="t-name" className="field" value={t.name} onChange={(e) => setTr('name', e.target.value)} /></div>
              <div><label className="label" htmlFor="t-slug">Slug ({tab.toUpperCase()})</label><input id="t-slug" className="field" value={t.slug} onChange={(e) => setTr('slug', e.target.value)} /><p className="mt-1 text-xs text-muted">Généré depuis le nom si vide. Un changement crée une redirection.</p></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="t-short">Description courte</label><textarea id="t-short" rows={2} className="field h-auto py-2" value={t.shortDescription} onChange={(e) => setTr('shortDescription', e.target.value)} /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="t-desc">Description (Markdown simple)</label><textarea id="t-desc" rows={8} className="field h-auto py-2" value={t.description} onChange={(e) => setTr('description', e.target.value)} /></div>
              <div><label className="label" htmlFor="t-seot">Titre SEO ({t.seoTitle.length}/70)</label><input id="t-seot" maxLength={70} className="field" value={t.seoTitle} onChange={(e) => setTr('seoTitle', e.target.value)} /></div>
              <div><label className="label" htmlFor="t-seod">Méta-description ({t.seoDescription.length}/170)</label><input id="t-seod" maxLength={170} className="field" value={t.seoDescription} onChange={(e) => setTr('seoDescription', e.target.value)} /></div>
            </div>
          </Box>

          <Box title="Caractéristiques">
            {!d.categoryId ? <p className="text-sm text-muted">Choisissez une catégorie pour voir ses attributs.</p> : null}
            {d.categoryId && !applicable.filter((a) => !a.isVariantAxis).length ? <p className="text-sm text-muted">Aucun attribut défini pour cette catégorie.</p> : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {applicable.filter((a) => !a.isVariantAxis).map((a) => {
                const v = d.attrs[a.id];
                const lid = `a-${a.code}`;
                const lbl = <label className="label" htmlFor={lid}>{label(a)}{a.required ? <span className="text-danger"> *</span> : null}</label>;
                if (a.dataType === 'OPTION') return <div key={a.id}>{lbl}<select id={lid} className="field" value={v?.optionIds[0] ?? ''} onChange={(e) => setAttr(a.id, { optionIds: e.target.value ? [e.target.value] : [] })}><option value="">—</option>{a.options.map((o) => <option key={o.id} value={o.id}>{optLabel(o)}</option>)}</select></div>;
                if (a.dataType === 'MULTI_OPTION') return (
                  <fieldset key={a.id} className="sm:col-span-2"><legend className="label">{label(a)}{a.required ? <span className="text-danger"> *</span> : null}</legend>
                    <div className="flex flex-wrap gap-2">{a.options.map((o) => { const on = v?.optionIds.includes(o.id); return <label key={o.id} className={cx('cursor-pointer rounded-full px-3 py-1 text-xs ring-1', on ? 'bg-navy text-white ring-navy' : 'ring-line')}><input type="checkbox" className="sr-only" checked={!!on} onChange={() => setAttr(a.id, { optionIds: on ? v!.optionIds.filter((x) => x !== o.id) : [...(v?.optionIds ?? []), o.id] })} />{optLabel(o)}</label>; })}</div>
                  </fieldset>
                );
                if (a.dataType === 'NUMBER' || a.dataType === 'MEASURE') return <div key={a.id}>{lbl}<input id={lid} inputMode="decimal" className="field" value={v?.number ?? ''} onChange={(e) => setAttr(a.id, { number: e.target.value })} /></div>;
                if (a.dataType === 'BOOLEAN') return <div key={a.id}>{lbl}<select id={lid} className="field" value={v?.bool ?? ''} onChange={(e) => setAttr(a.id, { bool: e.target.value as '' | 'true' | 'false' })}><option value="">—</option><option value="true">Oui</option><option value="false">Non</option></select></div>;
                if (a.dataType === 'DATE') return <div key={a.id}>{lbl}<input id={lid} type="date" className="field" value={v?.date ?? ''} onChange={(e) => setAttr(a.id, { date: e.target.value })} /></div>;
                return <div key={a.id}>{lbl}<div className="grid grid-cols-2 gap-2"><input id={lid} placeholder="FR" className="field" value={v?.text ?? ''} onChange={(e) => setAttr(a.id, { text: e.target.value })} /><input aria-label={`${label(a)} (ES)`} placeholder="ES" className="field" value={v?.textEs ?? ''} onChange={(e) => setAttr(a.id, { textEs: e.target.value })} /></div></div>;
              })}
            </div>
          </Box>

          <Box title="Variantes" actions={<button type="button" className="btn-secondary btn-sm" onClick={() => set('variants', [...d.variants, emptyVariant(false)])}>Ajouter une variante</button>}>
            <p className="mb-3 text-xs text-muted">Prix en {CURRENCY} TTC (devise de référence du catalogue). Le stock se modifie dans <ALink href="/admin/inventory">Stocks</ALink>, avec historique des mouvements. Une variante déjà commandée n’est jamais supprimée : elle est archivée.</p>
            <div className="space-y-3">
              {d.variants.map((v, i) => (
                <fieldset key={v.id ?? `new-${i}`} className="grid gap-3 rounded-md p-3 ring-1 ring-line sm:grid-cols-6">
                  <legend className="sr-only">Variante {i + 1}</legend>
                  <div className="sm:col-span-2"><label className="label" htmlFor={`v-sku-${i}`}>SKU *</label><input id={`v-sku-${i}`} className="field h-9" value={v.sku} onChange={(e) => setVariant(i, { sku: e.target.value })} /></div>
                  <div><label className="label" htmlFor={`v-pr-${i}`}>Prix *</label><input id={`v-pr-${i}`} inputMode="decimal" className="field h-9" value={v.price} onChange={(e) => setVariant(i, { price: e.target.value })} /></div>
                  <div><label className="label" htmlFor={`v-w-${i}`}>Poids (g)</label><input id={`v-w-${i}`} inputMode="numeric" className="field h-9" value={v.weightGrams} onChange={(e) => setVariant(i, { weightGrams: e.target.value })} /></div>
                  <div><label className="label" htmlFor={`v-st-${i}`}>Statut</label><select id={`v-st-${i}`} className="field h-9" value={v.status} onChange={(e) => setVariant(i, { status: e.target.value })}>{['PUBLISHED', 'DRAFT', 'ARCHIVED'].map((s) => <option key={s} value={s}>{STATUS_FR[s]}</option>)}</select></div>
                  <div><label className="label" htmlFor={`v-th-${i}`}>Seuil d’alerte</label><input id={`v-th-${i}`} inputMode="numeric" className="field h-9" value={v.alertThreshold} onChange={(e) => setVariant(i, { alertThreshold: e.target.value })} /></div>
                  {axes.map((a) => (
                    <div key={a.id} className="sm:col-span-2"><label className="label" htmlFor={`v-ax-${i}-${a.code}`}>{label(a)}</label><select id={`v-ax-${i}-${a.code}`} className="field h-9" value={v.axes[a.id] ?? ''} onChange={(e) => setVariant(i, { axes: { ...v.axes, [a.id]: e.target.value } })}><option value="">—</option>{a.options.map((o) => <option key={o.id} value={o.id}>{optLabel(o)}</option>)}</select></div>
                  ))}
                  <div className="sm:col-span-2"><label className="label" htmlFor={`v-m-${i}`}>Mode spécifique</label><select id={`v-m-${i}`} className="field h-9" value={v.fulfillmentMode} onChange={(e) => setVariant(i, { fulfillmentMode: e.target.value })}><option value="">Hérité du produit</option>{MODE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
                  <div className="flex flex-wrap items-end gap-3 sm:col-span-6">
                    <label className="flex items-center gap-2 text-sm"><input type="radio" name="default-variant" className="accent-navy" checked={v.isDefault} onChange={() => setVariant(i, { isDefault: true })} />Variante par défaut</label>
                    {v.stock ? <span className="text-xs text-muted">Stock : {v.stock.quantity} (réservé {v.stock.reserved})</span> : null}
                    {d.variants.length > 1 ? <button type="button" className="btn-ghost btn-sm ml-auto text-danger" onClick={() => set('variants', d.variants.filter((_, j) => j !== i))}>Retirer</button> : null}
                  </div>
                </fieldset>
              ))}
            </div>
          </Box>

          <Box title="Médias" actions={<button type="button" className="btn-secondary btn-sm" onClick={() => set('images', [...d.images, { url: '', altFr: '', altEs: '', variantSku: '', kind: 'image' }])}>Ajouter un média</button>}>
            <p className="mb-3 text-xs text-muted">URL absolue (https://…) ou chemin servi par la boutique (/media/…). Le premier média est l’image principale. Texte alternatif requis pour l’accessibilité.</p>
            {!d.images.length ? <p className="text-sm text-muted">Aucun média — obligatoire pour publier.</p> : null}
            <ul className="space-y-3">
              {d.images.map((img, i) => (
                <li key={i} className="grid gap-3 rounded-md p-3 ring-1 ring-line sm:grid-cols-[72px_1fr]">
                  {img.url && img.kind === 'image' ? <img src={img.url} alt="" className="size-[72px] rounded bg-snow object-cover" /> : <span className="grid size-[72px] place-items-center rounded bg-snow text-xs text-muted">{img.kind}</span>}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input aria-label={`URL du média ${i + 1}`} placeholder="URL *" className="field h-9 sm:col-span-2" value={img.url} onChange={(e) => setImage(i, { url: e.target.value })} />
                    <input aria-label="Texte alternatif FR" placeholder="Texte alternatif FR" className="field h-9" value={img.altFr} onChange={(e) => setImage(i, { altFr: e.target.value })} />
                    <input aria-label="Texte alternatif ES" placeholder="Texte alternatif ES" className="field h-9" value={img.altEs} onChange={(e) => setImage(i, { altEs: e.target.value })} />
                    <select aria-label="Variante associée" className="field h-9" value={img.variantSku} onChange={(e) => setImage(i, { variantSku: e.target.value })}><option value="">Toutes les variantes</option>{d.variants.filter((v) => v.sku).map((v) => <option key={v.sku} value={v.sku}>{v.sku}</option>)}</select>
                    <div className="flex gap-1">
                      <select aria-label="Type" className="field h-9" value={img.kind} onChange={(e) => setImage(i, { kind: e.target.value as 'image' | 'video' })}><option value="image">Image</option><option value="video">Vidéo</option></select>
                      <button type="button" className="btn-ghost btn-sm" aria-label="Monter" onClick={() => moveImage(i, -1)}>↑</button>
                      <button type="button" className="btn-ghost btn-sm" aria-label="Descendre" onClick={() => moveImage(i, 1)}>↓</button>
                      <button type="button" className="btn-ghost btn-sm text-danger" aria-label="Retirer" onClick={() => set('images', d.images.filter((_, j) => j !== i))}>✕</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Box>
        </div>

        <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
          <Box title="Enregistrement">
            <button type="submit" className="btn-primary w-full" disabled={save.isPending}>{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
            <p className="mt-2 text-xs text-muted">Toutes les règles (SKU uniques, slugs, attributs autorisés) sont vérifiées par le serveur.</p>
          </Box>
          {id ? (
            <Box title="Publication">
              {check.data ? (check.data.issues.length ? (
                <ul className="mb-3 space-y-1 text-sm text-danger">{check.data.issues.map((i) => <li key={i}>• {issueLabel(i)}</li>)}</ul>
              ) : <p className="mb-3 text-sm text-success">Prêt à être publié.</p>) : null}
              <div className="flex flex-wrap gap-2">
                {product!.status !== 'PUBLISHED' ? <button type="button" className="btn-gold btn-sm" disabled={action.isPending || !!check.data?.issues.length} onClick={() => action.mutate('publish')}>Publier</button> : <button type="button" className="btn-secondary btn-sm" onClick={() => action.mutate('unpublish')}>Repasser en brouillon</button>}
                {product!.status !== 'ARCHIVED' ? <button type="button" className="btn-ghost btn-sm" onClick={() => window.confirm('Archiver ce produit ? Il ne sera plus visible.') && action.mutate('archive')}>Archiver</button> : null}
                <button type="button" className="btn-ghost btn-sm" onClick={() => action.mutate('duplicate')}>Dupliquer</button>
                <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => window.confirm('Supprimer définitivement ce produit ? Impossible s’il figure dans des commandes (archivez-le alors).') && remove.mutate(undefined)}>Supprimer</button>
              </div>
              {product!.status === 'PUBLISHED' && product!.translations[0] ? <a className="link mt-3 inline-block text-xs" href={`/fr/produit/${product!.translations.find((x) => x.locale === 'fr')?.slug ?? product!.translations[0].slug}`} target="_blank" rel="noopener">Voir en boutique ↗</a> : null}
            </Box>
          ) : null}
          {id && product!.sources.length ? (
            <Box title="Sources fournisseurs">
              <ul className="space-y-2 text-sm">{product!.sources.map((s) => <li key={s.id}>{s.supplier.name}{s.isPrimary ? ' (principale)' : ''}<br /><span className="text-xs text-muted">{s.externalReference ?? '—'} · coût {fmtMoney(s.costAmount, s.currency)} · {MODE_OPTIONS.find((m) => m.value === s.mode)?.label}</span></li>)}</ul>
              <p className="mt-2 text-xs text-muted">Informations internes, jamais affichées au client.</p>
            </Box>
          ) : null}
        </div>
      </form>
    </>
  );
}
