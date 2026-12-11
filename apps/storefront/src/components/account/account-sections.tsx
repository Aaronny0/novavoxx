'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { addressSchema, ES_PROVINCES, provinceFromPostalCode, changePasswordSchema, profileSchema, type Locale, type Paginated, type ProductCardView } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useUi } from '@/stores/ui';
import { formatDate } from '@/lib/format';
import type { OrderDetail, OrderSummary } from '@/lib/order-types';
import { Field } from '@/components/checkout/checkout-form';
import { PasswordInput } from '@/components/auth/password-input';
import { ProductGrid } from '@/components/product/product-grid';
import { Stars } from '@/components/product/stars';
import { useNotificationText } from './notification-text';

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function useNotifyMutation() {
  const notify = useUi((s) => s.notify);
  const errorMessage = useErrorMessage();
  return { onError: (e: unknown) => notify('error', errorMessage(e)), success: (text: string) => notify('success', text) };
}

/* ───────────────────────── Profil ───────────────────────── */

type ProfileValues = z.input<typeof profileSchema>;

export function ProfileSection() {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const ta = useTranslations('auth');
  const tk = useTranslations('checkout');
  const locale = useLocale() as Locale;
  const qc = useQueryClient();
  const n = useNotifyMutation();
  const profile = useQuery({ queryKey: ['account', 'profile'], queryFn: () => api<ProfileValues & { email: string; createdAt: string }>('GET', '/account/profile') });
  const form = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), values: profile.data ? { firstName: profile.data.firstName, lastName: profile.data.lastName, phone: profile.data.phone ?? '', locale: profile.data.locale, marketingOptIn: profile.data.marketingOptIn, countryCode: profile.data.countryCode ?? undefined } : undefined });
  const save = useMutation({
    mutationFn: (v: ProfileValues) => api('PUT', '/account/profile', { body: v }),
    onSuccess: () => {
      n.success(t('profileSaved'));
      qc.invalidateQueries({ queryKey: ['account'] });
      qc.invalidateQueries({ queryKey: ['session'] });
    },
    onError: n.onError,
  });
  if (!profile.data) return <p className="text-sm text-muted">{tc('loading')}</p>;
  const e = form.formState.errors;
  return (
    <Panel title={t('profile')}>
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="grid max-w-xl gap-4 sm:grid-cols-2">
        <p className="text-sm text-muted sm:col-span-2">{profile.data.email}</p>
        <Field label={ta('firstName')} id="p-first" error={e.firstName}><input id="p-first" className="field" {...form.register('firstName')} /></Field>
        <Field label={ta('lastName')} id="p-last" error={e.lastName}><input id="p-last" className="field" {...form.register('lastName')} /></Field>
        <Field label={tk('phone')} id="p-phone" error={e.phone} optional hint={tk('phoneHint')}><input id="p-phone" type="tel" className="field" {...form.register('phone')} /></Field>
        <Field label={t('locale')} id="p-locale" error={e.locale}>
          <select id="p-locale" className="field" {...form.register('locale')}>
            <option value="fr">Français</option>
            <option value="es">Español</option>
          </select>
        </Field>
        <label className="flex items-center gap-2.5 text-sm sm:col-span-2"><input type="checkbox" className="size-4 accent-navy" {...form.register('marketingOptIn')} />{t('marketing')}</label>
        <div className="sm:col-span-2"><button type="submit" className="btn-primary" disabled={save.isPending}>{tc('save')}</button></div>
        <p className="text-xs text-muted sm:col-span-2">{t('memberSince', { date: formatDate(profile.data.createdAt, locale) })}</p>
      </form>
    </Panel>
  );
}

/* ───────────────────────── Adresses ───────────────────────── */

type Address = z.infer<typeof addressSchema> & { id: string; isDefault: boolean };
type AddressValues = z.input<typeof addressSchema>;

export function AddressesSection() {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const qc = useQueryClient();
  const n = useNotifyMutation();
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const list = useQuery({ queryKey: ['account', 'addresses'], queryFn: () => api<Address[]>('GET', '/account/addresses') });
  const remove = useMutation({ mutationFn: (id: string) => api('DELETE', `/account/addresses/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['account', 'addresses'] }), onError: n.onError });
  return (
    <Panel title={t('addresses')} action={!editing ? <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing('new')}>{t('addAddress')}</button> : null}>
      {editing ? <AddressForm initial={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      {!editing && list.data?.length === 0 ? <p className="text-sm text-muted">{t('noAddresses')}</p> : null}
      {!editing ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.data?.map((a) => (
            <li key={a.id} className="rounded-md p-4 text-sm ring-1 ring-line">
              <p className="font-semibold text-navy">{a.label || `${a.firstName} ${a.lastName}`}{a.isDefault ? <span className="chip ml-2 bg-frost text-slate">{t('defaultShipping')}</span> : null}</p>
              <p className="mt-1 leading-6 text-muted">{a.firstName} {a.lastName}<br />{[a.streetNo, a.street].filter(Boolean).join(' ')}<br />{[a.postalCode, a.city].filter(Boolean).join(' ')}, {a.countryCode}<br />{a.phone}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(a)}>{tc('edit')}</button>
                <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => window.confirm(t('confirmDeleteAddress')) && remove.mutate(a.id)}>{tc('delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

/** L'API renvoie des `null` et des champs techniques : on ne garde que les champs du formulaire. */
function toAddressValues(a: Address): AddressValues {
  const keys = Object.keys(addressSchema.shape) as Array<keyof AddressValues>;
  return Object.fromEntries(keys.map((k) => [k, (a as Record<string, unknown>)[k] ?? undefined])) as AddressValues;
}

function AddressForm({ initial, onDone }: { initial: Address | null; onDone: () => void }) {
  const t = useTranslations('account');
  const tk = useTranslations('checkout');
  const tc = useTranslations('common');
  const qc = useQueryClient();
  const n = useNotifyMutation();
  const form = useForm<AddressValues>({ resolver: zodResolver(addressSchema), defaultValues: initial ? toAddressValues(initial) : ({ countryCode: 'ES', isDefault: false } as AddressValues) });
  const isSpain = (useWatch({ control: form.control, name: 'countryCode' }) ?? '').toUpperCase() === 'ES';
  const postalCode = useWatch({ control: form.control, name: 'postalCode' });
  // En Espagne, la province découle du code postal.
  useEffect(() => {
    const province = isSpain ? provinceFromPostalCode(postalCode) : null;
    if (province) form.setValue('region', province, { shouldValidate: true });
  }, [isSpain, postalCode, form]);
  const save = useMutation({
    mutationFn: (v: AddressValues) => (initial ? api('PUT', `/account/addresses/${initial.id}`, { body: v }) : api('POST', '/account/addresses', { body: v })),
    onSuccess: () => {
      n.success(t('addressSaved'));
      qc.invalidateQueries({ queryKey: ['account', 'addresses'] });
      onDone();
    },
    onError: n.onError,
  });
  const e = form.formState.errors;
  const f = (k: keyof AddressValues, label: string, opts: { optional?: boolean; type?: string; ac?: string; hint?: string } = {}) => (
    <Field label={label} id={`a-${k}`} error={e[k] as never} optional={opts.optional} hint={opts.hint}>
      <input id={`a-${k}`} type={opts.type ?? 'text'} autoComplete={opts.ac} className="field" aria-invalid={!!e[k]} {...form.register(k, k === 'phone' ? { setValueAs: (v: string) => v.replace(/[\s.-]/g, '') } : {})} />
    </Field>
  );
  return (
    <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="grid gap-4 sm:grid-cols-2">
      <h3 className="text-sm font-semibold sm:col-span-2">{initial ? t('editAddress') : t('addAddress')}</h3>
      {f('label', t('label'), { optional: true })}
      {f('company', tk('company'), { optional: true, ac: 'organization' })}
      {f('firstName', tk('firstName'), { ac: 'given-name' })}
      {f('lastName', tk('lastName'), { ac: 'family-name' })}
      {f('street', tk('street'), { ac: 'address-line1' })}
      {f('streetNo', tk('streetNo'), { optional: true })}
      {f('line2', tk('line2'), { optional: true, ac: 'address-line2' })}
      {f('postalCode', tk('postalCode'), { ac: 'postal-code' })}
      {f('city', tk('city'), { ac: 'address-level2' })}
      {isSpain ? (
        <Field label={tk('province')} id="a-region" error={e.region as never}>
          <select id="a-region" autoComplete="address-level1" className="field" aria-invalid={!!e.region} {...form.register('region')}>
            <option value="">—</option>
            {ES_PROVINCES.map((p) => <option key={p.code} value={p.name}>{p.name}</option>)}
          </select>
        </Field>
      ) : (
        f('region', tk('region'), { optional: true })
      )}
      {f('countryCode', tk('country'), { ac: 'country' })}
      {f('phone', tk('phone'), { type: 'tel', ac: 'tel', hint: isSpain ? tk('phoneHintEs') : tk('phoneHint') })}
      {isSpain ? (
        <Field label={tk('taxId')} id="a-taxId" error={e.taxId as never} hint={tk('taxIdHint')}>
          <input id="a-taxId" autoComplete="off" spellCheck={false} maxLength={20} className="field uppercase" aria-invalid={!!e.taxId} {...form.register('taxId', { setValueAs: (v: string) => (v ? v.toUpperCase().replace(/[s.-]/g, '') : undefined) })} />
        </Field>
      ) : null}
      <label className="flex items-center gap-2.5 text-sm sm:col-span-2"><input type="checkbox" className="size-4 accent-navy" {...form.register('isDefault')} />{t('defaultShipping')}</label>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="btn-primary" disabled={save.isPending}>{tc('save')}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>{tc('cancel')}</button>
      </div>
    </form>
  );
}

/* ───────────────────────── Sécurité ───────────────────────── */

export function SecuritySection() {
  const t = useTranslations('account');
  const locale = useLocale() as Locale;
  const qc = useQueryClient();
  const n = useNotifyMutation();
  const form = useForm<z.infer<typeof changePasswordSchema>>({ resolver: zodResolver(changePasswordSchema) });
  const change = useMutation({
    mutationFn: (v: z.infer<typeof changePasswordSchema>) => api('POST', '/auth/password', { body: v }),
    onSuccess: () => {
      n.success(t('passwordChanged'));
      form.reset();
      qc.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: n.onError,
  });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => api<Array<{ id: string; userAgent: string | null; ip: string | null; lastUsedAt: string; current: boolean }>>('GET', '/auth/sessions') });
  const revoke = useMutation({ mutationFn: (id: string) => api('DELETE', `/auth/sessions/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['sessions'] }), onError: n.onError });
  const revokeOthers = useMutation({ mutationFn: () => api('DELETE', '/auth/sessions'), onSuccess: () => qc.invalidateQueries({ queryKey: ['sessions'] }), onError: n.onError });
  const e = form.formState.errors;
  return (
    <div className="space-y-6">
      <Panel title={t('changePassword')}>
        <form onSubmit={form.handleSubmit((v) => change.mutate(v))} noValidate className="grid max-w-md gap-4">
          <Field label={t('currentPassword')} id="cur" error={e.currentPassword}><PasswordInput id="cur" autoComplete="current-password" {...form.register('currentPassword')} /></Field>
          <Field label={t('newPassword')} id="new" error={e.newPassword}><PasswordInput id="new" autoComplete="new-password" {...form.register('newPassword')} /></Field>
          <div><button type="submit" className="btn-primary" disabled={change.isPending}>{t('changePassword')}</button></div>
        </form>
      </Panel>
      <Panel title={t('sessions')} action={<button type="button" className="btn-secondary btn-sm" onClick={() => revokeOthers.mutate()}>{t('revokeOthers')}</button>}>
        <ul className="divide-y divide-line">
          {sessions.data?.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-navy">{s.userAgent ?? '—'}</p>
                <p className="text-xs text-muted">{t('lastUsed', { date: formatDate(s.lastUsedAt, locale, { dateStyle: 'medium', timeStyle: 'short' }) })}{s.ip ? ` · ${s.ip}` : ''}</p>
              </div>
              {s.current ? <span className="chip bg-frost text-slate">{t('currentSession')}</span> : <button type="button" className="btn-ghost btn-sm" onClick={() => revoke.mutate(s.id)}>{t('revoke')}</button>}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

/* ───────────────────────── Avis ───────────────────────── */

interface MyReview { id: string; rating: number; title: string | null; comment: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; createdAt: string; product: { translations: Array<{ locale: string; name: string; slug: string }> } }

export function MyReviewsSection() {
  const t = useTranslations('account');
  const tr = useTranslations('reviews');
  const locale = useLocale() as Locale;
  const { data } = useQuery({ queryKey: ['reviews', 'mine'], queryFn: () => api<MyReview[]>('GET', '/reviews/mine') });
  return (
    <Panel title={t('reviews')}>
      {!data?.length ? <p className="text-sm text-muted">{t('noReviews')}</p> : null}
      <ul className="divide-y divide-line">
        {data?.map((r) => {
          const tr8 = r.product.translations.find((x) => x.locale === locale) ?? r.product.translations[0];
          return (
            <li key={r.id} className="py-4 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                {tr8 ? <Link href={{ pathname: '/product/[slug]', params: { slug: tr8.slug } }} className="font-semibold text-navy hover:underline">{tr8.name}</Link> : null}
                <Stars value={r.rating} label={tr('stars', { count: r.rating })} />
                <span className="chip bg-frost text-slate">{r.status === 'APPROVED' ? tr('published') : r.status === 'REJECTED' ? tr('rejected') : tr('pending')}</span>
              </div>
              {r.title ? <p className="mt-2 font-medium">{r.title}</p> : null}
              <p className="mt-1 text-muted">{r.comment}</p>
              <p className="mt-1 text-xs text-muted">{formatDate(r.createdAt, locale)}</p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ───────────────────────── Retours ───────────────────────── */

interface MyReturn { id: string; status: string; reason: string; createdAt: string; order?: { orderNumber: string }; lines: Array<{ orderLineId: string; quantity: number }> }
const REASONS = ['DAMAGED', 'WRONG_ITEM', 'NOT_AS_DESCRIBED', 'CHANGED_MIND', 'OTHER'] as const;

export function ReturnsSection() {
  const t = useTranslations('account');
  const locale = useLocale() as Locale;
  const [creating, setCreating] = useState(false);
  const policy = useQuery({ queryKey: ['returns', 'policy'], queryFn: () => api<{ days: number } | null>('GET', '/account/returns/policy') });
  const list = useQuery({ queryKey: ['returns', 'mine'], queryFn: () => api<MyReturn[]>('GET', '/account/returns') });
  return (
    <Panel title={t('returns')} action={!creating && policy.data ? <button type="button" className="btn-secondary btn-sm" onClick={() => setCreating(true)}>{t('newReturn')}</button> : null}>
      {policy.data ? <p className="mb-4 text-sm text-muted">{t('returnsPolicy', { days: policy.data.days })}</p> : null}
      {creating ? <ReturnForm onDone={() => setCreating(false)} /> : null}
      {!creating && !list.data?.length ? <p className="text-sm text-muted">{t('noReturns')}</p> : null}
      <ul className="divide-y divide-line">
        {list.data?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div>
              <p className="font-medium text-navy">{r.order ? t('returnFor', { number: r.order.orderNumber }) : r.id.slice(0, 8)}</p>
              <p className="text-xs text-muted">{formatDate(r.createdAt, locale)} · {r.reason}</p>
            </div>
            <span className="chip bg-frost text-slate">{t.has(`returnStatuses.${r.status}`) ? t(`returnStatuses.${r.status}`) : r.status}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ReturnForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const locale = useLocale() as Locale;
  const qc = useQueryClient();
  const n = useNotifyMutation();
  const [orderNumber, setOrderNumber] = useState('');
  const [reason, setReason] = useState<(typeof REASONS)[number]>('DAMAGED');
  const [comment, setComment] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});
  const delivered = useQuery({ queryKey: ['orders', 'delivered'], queryFn: async () => (await api<Paginated<OrderSummary>>('GET', '/orders', { query: { pageSize: 50 } })).items.filter((o) => o.status === 'DELIVERED') });
  const order = useQuery({ queryKey: ['order', orderNumber, false], queryFn: () => api<OrderDetail>('GET', `/orders/${orderNumber}`), enabled: !!orderNumber });
  const submit = useMutation({
    mutationFn: () => api('POST', '/account/returns', { body: { orderNumber, reason: [t(`returnReasons.${reason}`), comment.trim()].filter(Boolean).join(' — '), lines: Object.entries(qty).filter(([, q]) => q > 0).map(([orderLineId, quantity]) => ({ orderLineId, quantity })) } }),
    onSuccess: () => {
      n.success(t('returnSent'));
      qc.invalidateQueries({ queryKey: ['returns'] });
      onDone();
    },
    onError: n.onError,
  });
  if (delivered.data && !delivered.data.length) return <p className="mb-4 text-sm text-muted">{t('noEligibleOrders')} <button type="button" className="link" onClick={onDone}>{tc('close')}</button></p>;
  const selected = Object.values(qty).some((q) => q > 0);
  return (
    <div className="mb-6 space-y-4 rounded-md bg-snow p-4">
      <div>
        <label htmlFor="ret-order" className="label">{t('orders')}</label>
        <select id="ret-order" className="field" value={orderNumber} onChange={(e) => { setOrderNumber(e.target.value); setQty({}); }}>
          <option value="">—</option>
          {delivered.data?.map((o) => <option key={o.id} value={o.orderNumber}>{t('orderEligible', { number: o.orderNumber, date: formatDate(o.createdAt, locale) })}</option>)}
        </select>
      </div>
      {order.data ? (
        <fieldset>
          <legend className="label">{t('selectLines')}</legend>
          <ul className="space-y-2">
            {order.data.lines.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 text-sm">
                {l.imageUrl ? <span className="relative size-10 overflow-hidden rounded bg-white"><Image src={l.imageUrl} alt="" fill sizes="40px" className="bg-white object-contain" /></span> : null}
                <span className="min-w-0 flex-1">{l.name}{l.variantLabel ? ` · ${l.variantLabel}` : ''}</span>
                <label className="flex items-center gap-2 text-xs text-muted">
                  {tc('quantity')}
                  <select className="field h-9 w-20" value={qty[l.id] ?? 0} onChange={(e) => setQty((s) => ({ ...s, [l.id]: Number(e.target.value) }))}>
                    {Array.from({ length: l.quantity + 1 }, (_, i) => <option key={i} value={i}>{i}</option>)}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ret-reason" className="label">{t('returnReason')}</label>
          <select id="ret-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
            {REASONS.map((r) => <option key={r} value={r}>{t(`returnReasons.${r}`)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ret-comment" className="label">{t('returnComment')}</label>
          <input id="ret-comment" className="field" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={800} />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn-primary" disabled={!orderNumber || !selected || submit.isPending} onClick={() => submit.mutate()}>{t('submitReturn')}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>{tc('cancel')}</button>
      </div>
    </div>
  );
}

/* ───────────────────────── Notifications ───────────────────────── */

interface Notif { id: string; type: string; messageKey: string; params: Record<string, unknown>; link: string | null; readAt: string | null; createdAt: string }

export function NotificationsSection() {
  const t = useTranslations('account');
  const tn = useTranslations('notifications');
  const locale = useLocale() as Locale;
  const text = useNotificationText();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['notifications'], queryFn: () => api<Paginated<Notif>>('GET', '/account/notifications') });
  const markAll = useMutation({ mutationFn: () => api('PATCH', '/account/notifications/read', { body: {} }), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  return (
    <Panel title={t('notifications')} action={data?.items.some((n) => !n.readAt) ? <button type="button" className="btn-secondary btn-sm" onClick={() => markAll.mutate()}>{t('markAllRead')}</button> : null}>
      {!data?.items.length ? <p className="text-sm text-muted">{tn('empty')}</p> : null}
      <ul className="divide-y divide-line">
        {data?.items.map((n) => {
          const orderMatch = n.link?.match(/^\/account\/orders\/([\w-]+)$/);
          const body = <><p className={n.readAt ? 'text-ink' : 'font-semibold text-navy'}>{text(n.messageKey, n.params)}</p><p className="text-xs text-muted">{formatDate(n.createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}</p></>;
          return (
            <li key={n.id} className="flex items-start gap-3 py-3 text-sm">
              <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? 'bg-line' : 'bg-gold'}`} />
              {orderMatch ? <Link href={{ pathname: '/account/orders/[number]', params: { number: orderMatch[1]! } }} className="hover:underline">{body}</Link> : n.link === '/account/returns' ? <Link href="/account/returns" className="hover:underline">{body}</Link> : <div>{body}</div>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ───────────────────────── Historique ───────────────────────── */

export function HistorySection() {
  const t = useTranslations('account');
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['account', 'history'], queryFn: () => api<ProductCardView[]>('GET', '/account/history') });
  const clear = useMutation({ mutationFn: () => api('DELETE', '/account/history'), onSuccess: () => qc.invalidateQueries({ queryKey: ['account', 'history'] }) });
  return (
    <Panel title={t('history')} action={data?.length ? <button type="button" className="btn-secondary btn-sm" onClick={() => clear.mutate()}>{t('clearHistory')}</button> : null}>
      {!data?.length ? <p className="text-sm text-muted">{t('noHistory')}</p> : <ProductGrid products={data} cols="wide" />}
    </Panel>
  );
}
