'use client';
import { useState, type ReactNode } from 'react';
import NextLink from 'next/link';
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { formatMoney, minorUnits, type Paginated } from '@novavox/shared';
import { api } from '@/services/api-client';
import { ApiError } from '@/services/api-error';
import { useUi } from '@/stores/ui';
import { cx } from '@/lib/format';
import { Dialog } from '@/components/ui/dialog';

/* ───────────── Formatage ───────────── */

export const fmtMoney = (amount: number | null | undefined, currency = 'EUR') => (amount == null ? '—' : formatMoney({ amount, currency }, 'fr-FR'));
export const fmtDate = (iso: string | Date | null | undefined, time = false) =>
  iso ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', ...(time ? { timeStyle: 'short' } : {}), timeZone: 'Europe/Paris' }).format(new Date(iso)) : '—';
export const toMinor = (major: string, currency = 'EUR') => Math.round(Number(major.replace(',', '.')) * 10 ** minorUnits(currency));
export const toMajorStr = (minor: number | null | undefined, currency = 'EUR') => (minor == null ? '' : String(minor / 10 ** minorUnits(currency)));
export const toLocalInput = (iso: string | Date | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Libellés des contrôles de publication renvoyés par l'API. */
export const ISSUE_FR: Record<string, string> = {
  'translation.missing.fr': 'traduction française manquante',
  'translation.missing.es': 'traduction espagnole manquante',
  'variants.none_published': 'aucune variante publiée',
  'variants.price_zero': 'une variante a un prix nul',
  'images.none': 'aucune image',
  'category.inactive': 'catégorie inactive',
};
export const issueLabel = (i: string) => ISSUE_FR[i] ?? (i.startsWith('attribute.required.') ? `attribut obligatoire manquant : ${i.slice(19)}` : i);

export function errorText(e: unknown) {
  if (e instanceof ApiError) {
    const details = Array.isArray(e.details) ? (e.details as Array<string | { path: string; message: string }>) : null;
    if (details?.length) return `${e.message} — ${details.slice(0, 6).map((i) => (typeof i === 'string' ? issueLabel(i) : `${i.path || '(racine)'} : ${i.message}`)).join(' ; ')}`;
    if (e.status === 403) return 'Action non autorisée pour votre rôle.';
    return e.message;
  }
  return 'Erreur réseau ou serveur. Réessayez.';
}

/* ───────────── Données ───────────── */

export function useAdminQuery<T>(key: QueryKey, path: string, query?: Record<string, string | number | boolean | undefined>, enabled = true) {
  return useQuery({ queryKey: ['admin', ...key, query ?? {}], queryFn: () => api<T>('GET', path, { query }), enabled });
}

/** Mutation admin : notification de succès / d'erreur et rafraîchissement des listes. */
export function useAdminMutation<V, R = unknown>(fn: (v: V) => Promise<R>, opts: { success?: string; invalidate?: QueryKey; onDone?: (r: R) => void } = {}) {
  const qc = useQueryClient();
  const notify = useUi((s) => s.notify);
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (opts.success) notify('success', opts.success);
      qc.invalidateQueries({ queryKey: ['admin', ...(opts.invalidate ?? [])] });
      opts.onDone?.(r);
    },
    onError: (e) => notify('error', errorText(e)),
  });
}

/* ───────────── Mise en page ───────────── */

export function PageHeader({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-navy">{title}</h1>
        {intro ? <p className="mt-1 max-w-3xl text-sm text-muted">{intro}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Box({ title, children, actions, className }: { title?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={cx('min-w-0 rounded-lg bg-white p-4 ring-1 ring-line sm:p-5', className)}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title ? <h2 className="text-sm font-semibold uppercase tracking-wide text-slate">{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Loading({ q }: { q: { isLoading: boolean; isError: boolean; error: unknown } }) {
  if (q.isLoading) return <p className="py-6 text-sm text-muted">Chargement…</p>;
  if (q.isError) return <p role="alert" className="py-6 text-sm text-danger">{errorText(q.error)}</p>;
  return null;
}

const PILL: Record<string, string> = {
  PUBLISHED: 'bg-success/10 text-success', ACTIVE: 'bg-success/10 text-success', APPROVED: 'bg-success/10 text-success', PAID: 'bg-success/10 text-success', DELIVERED: 'bg-success/10 text-success', SUCCEEDED: 'bg-success/10 text-success', VALID: 'bg-success/10 text-success', IMPORTED: 'bg-success/10 text-success', VALIDATED: 'bg-glacier/30 text-navy', PARTIALLY_VALID: 'bg-warning/10 text-warning', UPLOADED: 'bg-frost text-slate', SKIPPED: 'bg-line text-muted', COMMITTED: 'bg-success/10 text-success', REFUNDED: 'bg-frost text-slate',
  DRAFT: 'bg-frost text-slate', PENDING: 'bg-warning/10 text-warning', PENDING_PAYMENT: 'bg-warning/10 text-warning', REQUESTED: 'bg-warning/10 text-warning', PREVIEW: 'bg-warning/10 text-warning', PROCESSING: 'bg-glacier/30 text-navy', SHIPPED: 'bg-glacier/30 text-navy', IN_TRANSIT: 'bg-glacier/30 text-navy', OUT_FOR_DELIVERY: 'bg-glacier/30 text-navy',
  INACTIVE: 'bg-line text-muted', ARCHIVED: 'bg-line text-muted', CLOSED: 'bg-line text-muted', CANCELLED: 'bg-line text-muted', EXPIRED: 'bg-line text-muted',
  REJECTED: 'bg-danger/10 text-danger', SUSPENDED: 'bg-danger/10 text-danger', FAILED: 'bg-danger/10 text-danger', INVALID: 'bg-danger/10 text-danger', DUPLICATE: 'bg-warning/10 text-warning', PAYMENT_FAILED: 'bg-danger/10 text-danger',
};
export const STATUS_FR: Record<string, string> = {
  PUBLISHED: 'Publié', DRAFT: 'Brouillon', ARCHIVED: 'Archivé', ACTIVE: 'Actif', INACTIVE: 'Inactif', SUSPENDED: 'Suspendu',
  PENDING_PAYMENT: 'Paiement en attente', PAID: 'Payée', PROCESSING: 'En préparation', SHIPPED: 'Expédiée', IN_TRANSIT: 'En transit', OUT_FOR_DELIVERY: 'En livraison', DELIVERED: 'Livrée', CANCELLED: 'Annulée', PAYMENT_FAILED: 'Paiement échoué', EXPIRED: 'Expirée', REFUNDED: 'Remboursée', PARTIALLY_REFUNDED: 'Partiellement remboursée',
  PENDING: 'En attente', APPROVED: 'Approuvé', REJECTED: 'Refusé', REQUESTED: 'Demandé', RECEIVED: 'Reçu', INSPECTED: 'Contrôlé', REPLACED: 'Remplacé', CLOSED: 'Clôturé',
  SUCCEEDED: 'Réussi', FAILED: 'Échoué', EXCEPTION: 'Incident', RETURNED: 'Retourné à l’expéditeur', VALID: 'Valide', INVALID: 'Invalide', DUPLICATE: 'Doublon', PREVIEW: 'Prévisualisation', COMMITTED: 'Validé', UPLOADED: 'Déposé', VALIDATED: 'Analysé', PARTIALLY_VALID: 'Partiellement valide', IMPORTED: 'Importée', SKIPPED: 'Ignorée',
};
export function Pill({ status }: { status: string }) {
  return <span className={cx('inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', PILL[status] ?? 'bg-line text-ink')}>{STATUS_FR[status] ?? status}</span>;
}

export function DemoTag() {
  return <span className="ml-1 rounded bg-gold/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink">Démo</span>;
}

/* ───────────── Tableau ───────────── */

export interface Column<T> { key: string; label: string; render: (row: T) => ReactNode; className?: string }

export function Table<T extends object>({ rows, columns, empty = 'Aucun élément.', rowKey, onRow }: { rows: T[] | undefined; columns: Column<T>[]; empty?: string; rowKey?: (r: T) => string; onRow?: (r: T) => void }) {
  if (!rows) return null;
  if (!rows.length) return <p className="py-6 text-sm text-muted">{empty}</p>;
  return (
    <div className="relative overflow-x-auto rounded-lg ring-1 ring-line">
      <table className="w-full border-collapse bg-white text-sm">
        <thead className="bg-snow text-left text-xs uppercase tracking-wide text-muted">
          <tr>{columns.map((c) => <th key={c.key} scope="col" className={cx('px-3 py-2.5 font-semibold', c.className)}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey ? rowKey(r) : ((r as { id?: string }).id ?? i)} className={cx('border-t border-line', onRow && 'cursor-pointer hover:bg-snow')} onClick={onRow ? () => onRow(r) : undefined}>
              {columns.map((c) => <td key={c.key} className={cx('px-3 py-2.5 align-top', c.className)}>{c.render(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ data, page, setPage }: { data?: Paginated<unknown>; page: number; setPage: (p: number) => void }) {
  if (!data || data.totalPages <= 1) return data ? <p className="mt-3 text-xs text-muted">{data.total} résultat(s)</p> : null;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-xs text-muted">{data.total} résultat(s) — page {page} / {data.totalPages}</span>
      <div className="flex gap-2">
        <button type="button" className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button>
        <button type="button" className="btn-secondary btn-sm" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Suivant</button>
      </div>
    </div>
  );
}

export function SearchBar({ value, onChange, placeholder = 'Rechercher…', children }: { value: string; onChange: (v: string) => void; placeholder?: string; children?: ReactNode }) {
  const [draft, setDraft] = useState(value);
  return (
    <form className="mb-4 flex flex-wrap items-center gap-2" role="search" onSubmit={(e) => { e.preventDefault(); onChange(draft.trim()); }}>
      <label className="sr-only" htmlFor="admin-search">{placeholder}</label>
      <input id="admin-search" className="field h-10 max-w-sm" placeholder={placeholder} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button type="submit" className="btn-secondary btn-sm h-10">Rechercher</button>
      {children}
    </form>
  );
}

export function ALink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return <NextLink href={href} className={cx('font-medium text-navy underline-offset-4 hover:underline', className)}>{children}</NextLink>;
}

/* ───────────── Formulaire générique ───────────── */

export type FieldDef =
  | { name: string; label: string; type: 'text' | 'textarea' | 'email' | 'url'; required?: boolean; hint?: string; full?: boolean; nullable?: boolean }
  | { name: string; label: string; type: 'number' | 'int'; required?: boolean; hint?: string; nullable?: boolean }
  | { name: string; label: string; type: 'money'; currencyField?: string; currency?: string; required?: boolean; hint?: string; nullable?: boolean }
  | { name: string; label: string; type: 'checkbox'; hint?: string }
  | { name: string; label: string; type: 'select'; options: Array<{ value: string; label: string }>; required?: boolean; hint?: string; nullable?: boolean }
  | { name: string; label: string; type: 'multiselect'; options: Array<{ value: string; label: string }>; hint?: string; full?: boolean }
  | { name: string; label: string; type: 'datetime'; required?: boolean; hint?: string; nullable?: boolean }
  | { name: string; label: string; type: 'list'; hint?: string; full?: boolean; upper?: boolean }
  | { name: string; label: string; type: 'json'; hint?: string; full?: boolean };

type Values = Record<string, unknown>;

function getPath(o: Values, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, k) => (acc && typeof acc === 'object' ? (acc as Values)[k] : undefined), o);
}
function setPath(o: Values, path: string, v: unknown): Values {
  const [head, ...rest] = path.split('.');
  if (!rest.length) return { ...o, [head!]: v };
  return { ...o, [head!]: setPath(((o[head!] as Values) ?? {}) as Values, rest.join('.'), v) };
}

/**
 * Formulaire piloté par une définition de champs. La validation fait autorité côté API (schémas Zod) :
 * les erreurs renvoyées sont affichées telles quelles, champ par champ.
 */
export function ResourceForm({ fields, initial, onSubmit, submitLabel = 'Enregistrer', busy, onCancel, extra }: { fields: FieldDef[]; initial: object; onSubmit: (v: Values) => void; submitLabel?: string; busy?: boolean; onCancel?: () => void; extra?: (v: Values, set: (path: string, v: unknown) => void) => ReactNode }) {
  const [values, setValues] = useState<Values>(() => {
    let v: Values = { ...(initial as Values) };
    for (const f of fields) {
      const cur = getPath(v, f.name);
      if (f.type === 'money') v = setPath(v, f.name, toMajorStr(cur as number | null, (f.currencyField ? (getPath(initial as Values, f.currencyField) as string) : f.currency) ?? 'EUR'));
      if (f.type === 'datetime') v = setPath(v, f.name, toLocalInput(cur as string | null));
      if (f.type === 'list') v = setPath(v, f.name, Array.isArray(cur) ? cur.join(', ') : '');
      if (f.type === 'json') v = setPath(v, f.name, cur === undefined ? '' : JSON.stringify(cur, null, 2));
    }
    return v;
  });
  const [jsonError, setJsonError] = useState<string | null>(null);
  const set = (path: string, v: unknown) => setValues((s) => setPath(s, path, v));

  const submit = () => {
    let out: Values = { ...values };
    for (const f of fields) {
      const raw = getPath(values, f.name);
      const empty = raw === '' || raw === undefined || raw === null;
      const nullable = 'nullable' in f && f.nullable;
      let v: unknown = raw;
      if (f.type === 'number' || f.type === 'int') v = empty ? (nullable ? null : undefined) : f.type === 'int' ? Math.round(Number(raw)) : Number(String(raw).replace(',', '.'));
      else if (f.type === 'money') v = empty ? (nullable ? null : undefined) : toMinor(String(raw), (f.currencyField ? (getPath(values, f.currencyField) as string) : f.currency) ?? 'EUR');
      else if (f.type === 'datetime') v = empty ? (nullable ? null : undefined) : new Date(String(raw)).toISOString();
      else if (f.type === 'list') v = String(raw ?? '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean).map((s) => (f.upper ? s.toUpperCase() : s));
      else if (f.type === 'json') {
        try { v = empty ? undefined : JSON.parse(String(raw)); } catch { setJsonError(`${f.label} : JSON invalide`); return; }
      } else if (f.type === 'checkbox') v = !!raw;
      else if (empty) v = nullable ? null : undefined;
      out = setPath(out, f.name, v);
    }
    setJsonError(null);
    onSubmit(out);
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
      {fields.map((f) => {
        const id = `f-${f.name.replace(/\W/g, '-')}`;
        const val = getPath(values, f.name);
        const full = ('full' in f && f.full) || f.type === 'textarea' || f.type === 'json';
        if (f.type === 'checkbox') {
          return (
            <label key={f.name} className="flex items-center gap-2.5 self-end text-sm sm:col-span-1">
              <input type="checkbox" className="size-4 accent-navy" checked={!!val} onChange={(e) => set(f.name, e.target.checked)} />
              {f.label}
              {f.hint ? <span className="text-xs text-muted">({f.hint})</span> : null}
            </label>
          );
        }
        let control: ReactNode;
        if (f.type === 'textarea' || f.type === 'json') control = <textarea id={id} rows={f.type === 'json' ? 8 : 5} className={cx('field h-auto py-2', f.type === 'json' && 'font-mono text-xs')} value={String(val ?? '')} onChange={(e) => set(f.name, e.target.value)} />;
        else if (f.type === 'select') control = (
          <select id={id} className="field" value={String(val ?? '')} onChange={(e) => set(f.name, e.target.value)}>
            {!('required' in f && f.required) ? <option value="">—</option> : null}
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
        else if (f.type === 'multiselect') {
          const arr = Array.isArray(val) ? (val as string[]) : [];
          control = (
            <div id={id} className="flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-md p-2 ring-1 ring-line">
              {f.options.map((o) => (
                <label key={o.value} className={cx('cursor-pointer rounded-full px-3 py-1 text-xs ring-1 pointer-coarse:py-2.5', arr.includes(o.value) ? 'bg-navy text-white ring-navy' : 'ring-line hover:bg-snow')}>
                  <input type="checkbox" className="sr-only" checked={arr.includes(o.value)} onChange={(e) => set(f.name, e.target.checked ? [...arr, o.value] : arr.filter((x) => x !== o.value))} />
                  {o.label}
                </label>
              ))}
            </div>
          );
        } else control = (
          <input
            id={id}
            className="field"
            type={f.type === 'datetime' ? 'datetime-local' : f.type === 'int' || f.type === 'number' ? 'number' : f.type === 'money' ? 'text' : f.type === 'list' ? 'text' : f.type}
            inputMode={f.type === 'money' ? 'decimal' : undefined}
            step={f.type === 'number' ? 'any' : undefined}
            value={String(val ?? '')}
            onChange={(e) => set(f.name, e.target.value)}
          />
        );
        return (
          <div key={f.name} className={full ? 'sm:col-span-2' : undefined}>
            <label htmlFor={id} className="label">{f.label}{'required' in f && f.required ? <span aria-hidden className="text-danger"> *</span> : null}</label>
            {control}
            {f.hint ? <p className="mt-1 text-xs text-muted">{f.hint}</p> : null}
          </div>
        );
      })}
      {extra ? <div className="sm:col-span-2">{extra(values, set)}</div> : null}
      {jsonError ? <p role="alert" className="text-sm text-danger sm:col-span-2">{jsonError}</p> : null}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Enregistrement…' : submitLabel}</button>
        {onCancel ? <button type="button" className="btn-ghost" onClick={onCancel}>Annuler</button> : null}
      </div>
    </form>
  );
}

/** Ouvre un formulaire générique dans une modale. */
export function FormDialog({ open, onClose, title, ...form }: { open: boolean; onClose: () => void; title: string } & Parameters<typeof ResourceForm>[0]) {
  return (
    <Dialog open={open} onClose={onClose} label={title} className="max-h-[90dvh] w-[min(760px,94vw)] overflow-y-auto rounded-xl bg-white p-6">
      <h2 className="mb-5 text-lg font-semibold text-navy">{title}</h2>
      {open ? <ResourceForm {...form} onCancel={onClose} /> : null}
    </Dialog>
  );
}

export const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Actif' },
  { value: 'INACTIVE', label: 'Inactif' },
  { value: 'ARCHIVED', label: 'Archivé' },
];
export const MODE_OPTIONS = [
  { value: 'STOCKED', label: 'Stock propre' },
  { value: 'MADE_TO_ORDER', label: 'Sur commande' },
  { value: 'DROPSHIP', label: 'Expédition fournisseur' },
  { value: 'HYBRID', label: 'Hybride' },
];

/** Traductions stockées en tableau [{ locale, ... }] ↔ objet { fr: {...}, es: {...} } pour l'édition. */
export function arrToRecord<T extends { locale: string }>(arr: T[] | undefined): Record<string, Omit<T, 'locale'>> {
  return Object.fromEntries((arr ?? []).map(({ locale, ...rest }) => [locale, rest]));
}
export function recordToArr(rec: Record<string, Record<string, unknown> | undefined> | undefined, requiredKey: string) {
  return Object.entries(rec ?? {})
    .filter(([, v]) => v && typeof v[requiredKey] === 'string' && (v[requiredKey] as string).trim())
    .map(([locale, v]) => ({ locale, ...Object.fromEntries(Object.entries(v!).filter(([, x]) => x !== '' && x !== null && x !== undefined)) }));
}
/** Supprime les langues dont le champ obligatoire est vide (traductions JSON). */
export function cleanI18n(rec: Record<string, Record<string, unknown> | undefined> | undefined, requiredKey: string) {
  return Object.fromEntries(
    Object.entries(rec ?? {})
      .filter(([, v]) => v && typeof v[requiredKey] === 'string' && (v[requiredKey] as string).trim())
      .map(([l, v]) => [l, Object.fromEntries(Object.entries(v!).filter(([, x]) => x !== '' && x !== null && x !== undefined))]),
  );
}

export const i18nFields = (prefix: string, defs: Array<{ key: string; label: string; type?: 'text' | 'textarea'; required?: boolean; hint?: string }>): FieldDef[] =>
  (['fr', 'es'] as const).flatMap((l) => defs.map((d) => ({ name: `${prefix}.${l}.${d.key}`, label: `${d.label} (${l.toUpperCase()})`, type: d.type ?? 'text', required: d.required && l === 'fr', hint: d.hint }) as FieldDef));

export async function downloadCsv(path: string, filename: string) {
  const res = await fetch(`/api/v1${path}`, { credentials: 'include' });
  if (!res.ok) throw new Error(`Export impossible (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
