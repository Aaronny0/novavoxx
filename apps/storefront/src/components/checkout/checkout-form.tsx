'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { useForm, useWatch, type Control, type FieldError, type UseFormRegister, type UseFormSetValue, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { addressSchema, checkDeliveryTerritory, ES_PROVINCES, provinceFromPostalCode, type Locale, type ShippingOptionView } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useCart } from '@/hooks/use-cart';
import { useSession } from '@/hooks/use-session';
import { useErrorMessage } from '@/hooks/use-error-message';
import { CartTotals } from '@/components/cart/cart-totals';
import { money, cx } from '@/lib/format';
import { saveGuestToken } from '@/lib/order-types';
import { LockIcon, TruckIcon } from '@/components/ui/icons';
import { PaymentMarks } from '@/components/ui/payment-marks';
import { CheckoutStepper } from './checkout-stepper';

const formSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    shippingAddress: addressSchema,
    billingSame: z.boolean(),
    billingAddress: addressSchema.optional(),
    shippingMethodId: z.string().uuid(),
    paymentProvider: z.string().min(1),
    acceptTerms: z.literal(true),
  })
  .refine((v) => v.billingSame || !!v.billingAddress, { path: ['billingAddress'] })
  .superRefine((v, ctx) => checkDeliveryTerritory(v.shippingAddress, ctx, ['shippingAddress']));
type FormValues = z.infer<typeof formSchema>;

interface SavedAddress extends z.infer<typeof addressSchema> { id: string; isDefault: boolean }
interface PaymentMethod { provider: string; methods: string[]; testMode: boolean }
interface PlaceResult { orderNumber: string; guestToken?: string | null; payment: { redirectUrl: string | null } | null }

/**
 * Tunnel de commande sur une page : identification → coordonnées & adresse → livraison → récapitulatif → paiement.
 * Les montants affichés viennent du serveur ; la commande est créée avec une clé d'idempotence (double clic, réseau instable).
 */
export function CheckoutForm({ countries }: { countries: string[] }) {
  const t = useTranslations('checkout');
  const tc = useTranslations('common');
  const tp = useTranslations('payment');
  const tv = useTranslations('validation');
  const locale = useLocale() as Locale;
  const { data: user } = useSession();
  const { data: cart, isLoading: cartLoading } = useCart();
  const errorMessage = useErrorMessage();
  const idempotencyKey = useRef<string>(crypto.randomUUID());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const countryNames = useMemo(() => new Intl.DisplayNames([locale], { type: 'region' }), [locale]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: { email: '', billingSame: true, shippingAddress: { countryCode: countries[0] ?? 'FR', firstName: '', lastName: '', city: '', street: '', phone: '' } as FormValues['shippingAddress'], shippingMethodId: '', paymentProvider: '' },
  });
  const { register, handleSubmit, setValue, formState, control } = form;
  const errors = formState.errors;

  const saved = useQuery({ queryKey: ['account', 'addresses'], queryFn: () => api<SavedAddress[]>('GET', '/account/addresses'), enabled: !!user });
  const methods = useQuery({ queryKey: ['payments', 'methods'], queryFn: () => api<PaymentMethod[]>('GET', '/payments/methods') });

  useEffect(() => {
    if (user) setValue('email', user.email, { shouldValidate: true });
  }, [user, setValue]);
  useEffect(() => {
    const def = saved.data?.find((a) => a.isDefault) ?? saved.data?.[0];
    if (def && countries.includes(def.countryCode)) applyAddress(def);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved.data]);
  useEffect(() => {
    const first = methods.data?.[0];
    if (first && !form.getValues('paymentProvider')) setValue('paymentProvider', first.provider);
  }, [methods.data, form, setValue]);

  const country = useWatch({ control, name: 'shippingAddress.countryCode' });
  const billingSame = useWatch({ control, name: 'billingSame' });
  const shippingMethodId = useWatch({ control, name: 'shippingMethodId' });
  const paymentProvider = useWatch({ control, name: 'paymentProvider' });

  const shipping = useQuery({
    queryKey: ['checkout', 'shipping', country, cart?.total.amount, cart?.itemCount],
    queryFn: () => api<{ available: boolean; reason?: string; options: ShippingOptionView[] }>('GET', '/checkout/shipping-options', { query: { country } }),
    enabled: !!country && !!cart?.lines.length,
  });
  useEffect(() => {
    const opts = shipping.data?.options ?? [];
    if (!opts.find((o) => o.id === form.getValues('shippingMethodId'))) setValue('shippingMethodId', opts[0]?.id ?? '', { shouldValidate: !!opts[0] });
  }, [shipping.data, form, setValue]);

  function applyAddress(a: SavedAddress) {
    const { id: _id, isDefault: _d, ...rest } = a;
    for (const [k, v] of Object.entries(rest)) setValue(`shippingAddress.${k as keyof FormValues['shippingAddress']}`, (v ?? undefined) as never, { shouldValidate: true });
  }

  const selectedShipping = shipping.data?.options.find((o) => o.id === shippingMethodId);

  // Tunnel en trois temps, comme les étapes affichées : adresse → mode de livraison → paiement.
  const [stage, setStage] = useState<'address' | 'shipping' | 'payment'>('address');
  function go(s: 'address' | 'shipping' | 'payment') {
    setStage(s);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function next() {
    if (stage === 'address') {
      const fields = ['email', 'shippingAddress', ...(form.getValues('billingSame') ? [] : ['billingAddress'])] as Array<'email' | 'shippingAddress' | 'billingAddress'>;
      if (await form.trigger(fields, { shouldFocus: true })) go('shipping');
    } else if (stage === 'shipping' && selectedShipping) go('payment');
  }

  async function onSubmit(v: FormValues) {
    setSubmitError(null);
    setPlacing(true);
    try {
      const res = await api<PlaceResult>('POST', '/checkout', {
        headers: { 'idempotency-key': idempotencyKey.current },
        body: { email: v.email, locale, shippingAddress: v.shippingAddress, billingAddress: v.billingSame ? undefined : v.billingAddress, shippingMethodId: v.shippingMethodId, paymentProvider: v.paymentProvider, acceptTerms: true },
      });
      if (res.guestToken) saveGuestToken(res.orderNumber, res.guestToken);
      if (res.payment?.redirectUrl) window.location.assign(res.payment.redirectUrl);
      else window.location.assign(`/${locale}/payment-result?order=${encodeURIComponent(res.orderNumber)}`);
    } catch (e) {
      setSubmitError(errorMessage(e));
      // Une erreur métier (stock, code promo…) nécessite une nouvelle tentative distincte.
      idempotencyKey.current = crypto.randomUUID();
      setPlacing(false);
    }
  }

  if (cartLoading) return <p className="text-sm text-muted">{tc('loading')}</p>;
  if (!cart || !cart.lines.length) {
    return (
      <div className="card px-6 py-16 text-center">
        <p className="text-muted">{t('summaryTitle')} — {tc('items', { count: 0 })}</p>
        <Link href="/" className="btn-primary mt-6">{tc('backHome')}</Link>
      </div>
    );
  }

  const total = selectedShipping ? { amount: cart.total.amount - (cart.shippingEstimate?.amount ?? 0) + selectedShipping.price.amount, currency: cart.total.currency } : cart.total;
  const addr = form.getValues('shippingAddress');
  const unavailableMethods = ['paypal', 'bizum', 'wallet'] as const;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="lg:col-span-2"><CheckoutStepper current={stage === 'payment' ? 2 : 1} /></div>
      <div className="space-y-6">
        {/* Étape « Livraison » 1/2 : identification et adresse */}
        <div className={cx('space-y-6', stage !== 'address' && 'hidden')}>
          <Step n={1} title={t('steps.identification')}>
            {user ? (
              <p className="text-sm text-ink">{t('signedInAs', { email: user.email })}</p>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted">
                  {t('haveAccount')} <Link href={{ pathname: '/login', query: { next: 'checkout' } }} className="link">{tc('continue')}</Link>
                </p>
                <Field label={t('email')} error={errors.email} id="email">
                  <input id="email" type="email" autoComplete="email" className="field" aria-invalid={!!errors.email} {...register('email')} />
                </Field>
                <p className="text-xs text-muted">{t('guestHint')}</p>
              </div>
            )}
          </Step>

          <Step n={2} title={`${t('steps.information')} & ${t('steps.address')}`}>
            {saved.data?.length ? (
              <div className="mb-4">
                <label htmlFor="saved" className="label">{t('useSaved')}</label>
                <select id="saved" className="field" defaultValue="" onChange={(e) => { const a = saved.data?.find((x) => x.id === e.target.value); if (a) applyAddress(a); }}>
                  <option value="" disabled>—</option>
                  {saved.data.filter((a) => countries.includes(a.countryCode)).map((a) => (
                    <option key={a.id} value={a.id}>{[a.label, `${a.firstName} ${a.lastName}`, a.street, a.city].filter(Boolean).join(' · ')}</option>
                  ))}
                </select>
              </div>
            ) : null}
            <AddressFields prefix="shippingAddress" register={register} control={control} setValue={setValue} errors={errors.shippingAddress} countries={countries} countryNames={countryNames} />
            <label className="mt-5 flex items-center gap-2.5 text-sm pointer-coarse:min-h-11">
              <input type="checkbox" className="size-4 accent-navy" {...register('billingSame')} />
              {t('billingSame')}
            </label>
            {!billingSame ? (
              <div className="mt-5 border-t border-line pt-5">
                <h3 className="mb-4 text-sm font-semibold">{t('billingTitle')}</h3>
                <AddressFields prefix="billingAddress" register={register} control={control} setValue={setValue} errors={errors.billingAddress as FieldErrors<FormValues['shippingAddress']> | undefined} countries={null} countryNames={countryNames} />
              </div>
            ) : null}
          </Step>
        </div>

        {stage !== 'address' ? (
          <section className="card flex items-start justify-between gap-4 p-4 sm:p-6">
            <div className="min-w-0 text-sm leading-6">
              <h2 className="mb-1 text-base font-semibold">{t('deliveryAddress')}</h2>
              <p className="font-semibold text-navy">{addr.firstName} {addr.lastName}</p>
              <p className="text-ink">{[addr.street, addr.streetNo].filter(Boolean).join(' ')}{addr.line2 ? `, ${addr.line2}` : ''}</p>
              <p className="text-ink">{[addr.postalCode, addr.city].filter(Boolean).join(' ')}{addr.region ? ` (${addr.region})` : ''}</p>
              <p className="text-muted">{addr.phone}{addr.taxId ? ` · ${addr.taxId}` : ''}</p>
            </div>
            <button type="button" onClick={() => go('address')} className="shrink-0 rounded-full px-4 py-2 text-sm font-semibold text-navy ring-[1.5px] ring-navy transition-colors hover:bg-navy hover:text-white">{t('editAddress')}</button>
          </section>
        ) : null}

        {/* Étape « Livraison » 2/2 : mode de livraison */}
        <div className={stage !== 'shipping' ? 'hidden' : undefined}>
          <Step n={3} title={t('steps.shipping')}>
            {shipping.isLoading ? <p className="text-sm text-muted">{tc('loading')}</p> : null}
            {shipping.data && !shipping.data.available ? (
              <p role="alert" className="text-sm text-danger">{shipping.data.reason === 'market.country_not_served' ? t('countryNotServed') : t('noShipping')}</p>
            ) : null}
            <fieldset>
              <legend className="mb-3 text-sm font-semibold text-navy">{t('homeDelivery')}</legend>
              <div className="space-y-2.5">
                {shipping.data?.options.map((o) => (
                  <label key={o.id} className={cx('flex cursor-pointer items-center gap-4 rounded-2xl bg-white px-4 py-4 ring-1 transition-shadow', shippingMethodId === o.id ? 'ring-2 ring-navy' : 'ring-line hover:ring-line-strong')}>
                    <input type="radio" value={o.id} className="size-5 accent-navy" {...register('shippingMethodId')} />
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-frost text-navy"><TruckIcon size={22} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-navy">{o.name}</span>
                      <span className="text-sm text-muted">{o.carrier && !o.carrier.startsWith('demo') ? `${o.carrier} · ` : ''}{t('days', { min: o.minDays, max: o.maxDays })}</span>
                    </span>
                    <span className="font-display text-lg font-bold">{o.isFree ? <span className="text-success">{t('free')}</span> : <span className="text-holly">{money(o.price, locale)}</span>}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </Step>
        </div>

        {stage === 'payment' && selectedShipping ? (
          <section className="card flex items-center justify-between gap-4 p-4 sm:p-6">
            <div className="text-sm">
              <h2 className="mb-1 text-base font-semibold">{t('steps.shipping')}</h2>
              <p className="text-ink">{selectedShipping.name} · {t('days', { min: selectedShipping.minDays, max: selectedShipping.maxDays })}</p>
            </div>
            <button type="button" onClick={() => go('shipping')} className="shrink-0 rounded-full px-4 py-2 text-sm font-semibold text-navy ring-[1.5px] ring-navy transition-colors hover:bg-navy hover:text-white">{t('editShipping')}</button>
          </section>
        ) : null}

        {/* Étape « Paiement » */}
        <div className={stage !== 'payment' ? 'hidden' : undefined}>
          <Step n={4} title={t('steps.payment')}>
            <fieldset>
              <legend className="mb-3 text-sm font-semibold text-navy">{t('payOnce')}</legend>
              <div className="space-y-2.5">
                {methods.data?.map((m) => (
                  <label key={m.provider} className={cx('flex cursor-pointer items-center gap-4 rounded-2xl bg-white px-4 py-4 ring-1', paymentProvider === m.provider ? 'ring-2 ring-navy' : 'ring-line')}>
                    <input type="radio" value={m.provider} className="size-5 accent-navy" {...register('paymentProvider')} />
                    <PaymentMarks marks={['visa', 'mastercard', 'amex']} />
                    <span className="flex-1 text-[15px] font-semibold text-navy">{m.provider === 'test' ? t('payByCard') : m.provider}</span>
                    {m.testMode ? <span className="chip bg-gold/20 text-navy">{t('testMode')}</span> : null}
                  </label>
                ))}
                {unavailableMethods.map((k) => (
                  <div key={k} aria-disabled className="flex items-center gap-4 rounded-2xl bg-white/60 px-4 py-4 ring-1 ring-line">
                    <span className="size-5 shrink-0 rounded-full ring-1 ring-line-strong" aria-hidden />
                    <PaymentMarks marks={k === 'wallet' ? ['applepay', 'googlepay'] : [k]} />
                    <span className="flex-1 text-[15px] font-semibold text-muted">{t(`pay.${k}`)}</span>
                    <span className="text-xs font-medium text-muted">{t('soon')}</span>
                  </div>
                ))}
              </div>
            </fieldset>
            <p className="mt-4 flex items-center gap-2 text-xs text-muted"><LockIcon size={14} />{t('secure')}</p>
          </Step>
        </div>
      </div>

      {/* Le récapitulatif défile seul s'il est plus haut que l'écran : le bouton reste atteignable. */}
      <aside className="lg:sticky lg:top-36 lg:max-h-[calc(100dvh-10rem)] lg:self-start lg:overflow-y-auto lg:p-px">
        <div className="card space-y-5 rounded-2xl! p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t('summaryTitle')}</h2>
            <Link href="/cart" className="tap inline-flex items-center justify-end text-xs font-semibold text-slate underline underline-offset-4">{t('editCart')}</Link>
          </div>
          <ul className="max-h-64 space-y-3 overflow-y-auto">
            {cart.lines.map((l) => (
              <li key={l.variantId} className="flex justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="line-clamp-2 font-medium text-navy">{l.quantity} × {l.name}</span>
                  {l.variantLabel ? <span className="block text-xs text-muted">{l.variantLabel}</span> : null}
                </span>
                <span className="shrink-0">{money(l.lineTotal, locale)}</span>
              </li>
            ))}
          </ul>
          <CartTotals cart={cart} shipping={selectedShipping?.price ?? null} />
          {stage === 'payment' ? (
            <>
              <label className="flex items-start gap-2.5 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-navy" aria-invalid={!!errors.acceptTerms} {...register('acceptTerms')} />
                <span>
                  {t.rich('acceptTerms', { terms: (chunks) => <Link href={{ pathname: '/page/[slug]', params: { slug: 'terms' } }} target="_blank" className="link">{chunks}</Link> })}
                </span>
              </label>
              {errors.acceptTerms ? <p className="-mt-3 text-xs text-danger">{tv('terms')}</p> : null}
              {submitError ? <p role="alert" className="rounded-md bg-danger-soft/10 px-3 py-2 text-sm text-danger">{submitError}</p> : null}
              <button type="submit" disabled={placing || cart.hasIssues || !selectedShipping} className="flex min-h-12 w-full items-center justify-center rounded-full bg-navy px-4 py-2 text-center text-[15px] font-semibold text-white transition-colors hover:bg-slate disabled:opacity-55">
                {placing ? t('placing') : t('placeOrder', { amount: money(total, locale) })}
              </button>
              <p className="text-xs leading-5 text-muted">{t('reservation')}</p>
            </>
          ) : (
            <button type="button" onClick={next} disabled={cart.hasIssues || (stage === 'shipping' && !selectedShipping)} className="flex min-h-12 w-full items-center justify-center rounded-full bg-navy px-4 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-slate disabled:opacity-55">
              {stage === 'address' ? t('toShipping') : t('toPayment')}
            </button>
          )}
        </div>
      </aside>
    </form>
  );
}


function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-6" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="mb-5 flex items-center gap-3 text-lg font-semibold">
        <span aria-hidden className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Field({ label, error, id, children, hint, optional }: { label: string; error?: FieldError | { message?: string; type?: string }; id: string; children: React.ReactNode; hint?: string; optional?: boolean }) {
  const tv = useTranslations('validation');
  const tc = useTranslations('common');
  const msg = error ? validationMessage(error, tv) : null;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label} {optional ? <span className="font-normal text-muted">({tc('optional')})</span> : null}
      </label>
      {children}
      {hint && !msg ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      {msg ? <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-danger">{msg}</p> : null}
    </div>
  );
}

type ValidationKey = 'required' | 'email' | 'phone' | 'password' | 'invalid' | 'min' | 'max' | 'taxIdEs' | 'postalEs' | 'regionEs' | 'regionMismatch' | 'territoryEs';
const SPAIN_MESSAGES: Record<string, ValidationKey> = { 'taxId.es': 'taxIdEs', 'postal.es': 'postalEs', 'region.es': 'regionEs', 'region.mismatch': 'regionMismatch', 'territory.es': 'territoryEs' };

export function validationMessage(error: { message?: string; type?: string }, tv: (k: ValidationKey) => string) {
  const m = error.message ?? '';
  if (SPAIN_MESSAGES[m]) return tv(SPAIN_MESSAGES[m]);
  if (m.startsWith('password')) return tv('password');
  if (/phone|e164|E\.164/i.test(m)) return tv('phone');
  if (/email/i.test(m)) return tv('email');
  if (/>=1 char|at least 1|Required|expected string, received undefined|Too small: expected string to have >=1/i.test(m) || error.type === 'too_small') return tv('required');
  if (/Too big/i.test(m)) return tv('max');
  return tv('invalid');
}

function AddressFields({
  prefix,
  register,
  control,
  setValue,
  errors,
  countries,
  countryNames,
}: {
  prefix: 'shippingAddress' | 'billingAddress';
  register: UseFormRegister<FormValues>;
  control: Control<FormValues>;
  setValue: UseFormSetValue<FormValues>;
  errors?: FieldErrors<FormValues['shippingAddress']>;
  countries: string[] | null;
  countryNames: Intl.DisplayNames;
}) {
  const t = useTranslations('checkout');
  const f = (k: keyof FormValues['shippingAddress']) => `${prefix}.${k}` as const;
  const id = (k: string) => `${prefix}-${k}`;
  const ac = prefix === 'shippingAddress' ? 'shipping' : 'billing';
  const country = (useWatch({ control, name: f('countryCode') }) ?? '').toString().toUpperCase();
  const postalCode = useWatch({ control, name: f('postalCode') });
  const isSpain = country === 'ES';
  // En Espagne, la province découle du code postal (deux premiers chiffres) : on la remplit pour le client.
  useEffect(() => {
    if (!isSpain) return;
    const province = provinceFromPostalCode(postalCode as string | undefined);
    if (province) setValue(f('region'), province, { shouldValidate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpain, postalCode]);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label={t('firstName')} error={errors?.firstName} id={id('firstName')}>
        <input id={id('firstName')} autoComplete={`${ac} given-name`} className="field" aria-invalid={!!errors?.firstName} {...register(f('firstName'))} />
      </Field>
      <Field label={t('lastName')} error={errors?.lastName} id={id('lastName')}>
        <input id={id('lastName')} autoComplete={`${ac} family-name`} className="field" aria-invalid={!!errors?.lastName} {...register(f('lastName'))} />
      </Field>
      <Field label={t('company')} error={errors?.company} id={id('company')} optional>
        <input id={id('company')} autoComplete={`${ac} organization`} className="field" {...register(f('company'))} />
      </Field>
      <Field label={t('phone')} error={errors?.phone} id={id('phone')} hint={isSpain ? t('phoneHintEs') : t('phoneHint')}>
        <input id={id('phone')} type="tel" autoComplete={`${ac} tel`} className="field" aria-invalid={!!errors?.phone} {...register(f('phone'), { setValueAs: (v: string) => v.replace(/[\s.-]/g, '') })} />
      </Field>
      <Field label={t('country')} error={errors?.countryCode} id={id('countryCode')}>
        {countries ? (
          <select id={id('countryCode')} autoComplete={`${ac} country`} className="field" {...register(f('countryCode'))}>
            {countries.map((c) => <option key={c} value={c}>{countryNames.of(c) ?? c}</option>)}
          </select>
        ) : (
          <input id={id('countryCode')} autoComplete={`${ac} country`} maxLength={2} className="field uppercase" {...register(f('countryCode'))} />
        )}
      </Field>
      {isSpain ? (
        <Field label={t('province')} error={errors?.region} id={id('region')}>
          <select id={id('region')} autoComplete={`${ac} address-level1`} className="field" aria-invalid={!!errors?.region} {...register(f('region'))}>
            <option value="">—</option>
            {ES_PROVINCES.map((p) => <option key={p.code} value={p.name}>{p.name}</option>)}
          </select>
        </Field>
      ) : (
        <Field label={t('region')} error={errors?.region} id={id('region')} optional>
          <input id={id('region')} autoComplete={`${ac} address-level1`} className="field" {...register(f('region'))} />
        </Field>
      )}
      {isSpain ? (
        <div className="sm:col-span-2">
          <Field label={t('taxId')} error={errors?.taxId} id={id('taxId')} hint={t('taxIdHint')}>
            <input id={id('taxId')} autoComplete="off" spellCheck={false} maxLength={20} className="field uppercase" aria-invalid={!!errors?.taxId} {...register(f('taxId'), { setValueAs: (v: string) => (v ? v.toUpperCase().replace(/[s.-]/g, '') : undefined) })} />
          </Field>
        </div>
      ) : null}
      <div className="grid grid-cols-1 items-end gap-3 min-[420px]:grid-cols-[minmax(0,1fr)_9rem] sm:col-span-2">
        <Field label={t('street')} error={errors?.street} id={id('street')}>
          <input id={id('street')} autoComplete={`${ac} address-line1`} className="field" aria-invalid={!!errors?.street} {...register(f('street'))} />
        </Field>
        <Field label={t('streetNo')} error={errors?.streetNo} id={id('streetNo')} optional>
          <input id={id('streetNo')} className="field" {...register(f('streetNo'))} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label={t('line2')} error={errors?.line2} id={id('line2')} optional>
          <input id={id('line2')} autoComplete={`${ac} address-line2`} className="field" {...register(f('line2'))} />
        </Field>
      </div>
      <Field label={t('postalCode')} error={errors?.postalCode} id={id('postalCode')}>
        <input id={id('postalCode')} autoComplete={`${ac} postal-code`} inputMode={isSpain ? 'numeric' : undefined} maxLength={isSpain ? 5 : 20} className="field" aria-invalid={!!errors?.postalCode} {...register(f('postalCode'))} />
      </Field>
      <Field label={t('city')} error={errors?.city} id={id('city')}>
        <input id={id('city')} autoComplete={`${ac} address-level2`} className="field" aria-invalid={!!errors?.city} {...register(f('city'))} />
      </Field>
    </div>
  );
}
