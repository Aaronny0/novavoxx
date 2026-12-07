'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { useForm, type FieldError } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { contactSchema, type ContactInput } from '@novavox/shared';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useSession } from '@/hooks/use-session';
import { validationMessage } from '@/components/checkout/checkout-form';
import { ArrowUpRight } from '@/components/ui/arrow-up-right';

const input =
  'block w-full rounded-xl border border-line bg-white px-4 py-3 text-xs text-black placeholder:text-muted-soft focus:border-ember focus:outline-none aria-[invalid=true]:border-danger-soft';

function DarkField({ label, id, error, errorText, children }: { label: string; id: string; error?: FieldError; errorText?: string; children: React.ReactNode }) {
  const tv = useTranslations('validation');
  const msg = error ? (errorText ?? validationMessage(error, tv)) : null;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[10px] font-bold uppercase tracking-wider text-fog">
        {label} <span aria-hidden className="text-ember">*</span>
      </label>
      {children}
      {msg ? <p id={`${id}-error`} role="alert" className="text-xs text-ember">{msg}</p> : null}
    </div>
  );
}

export function ContactForm() {
  const t = useTranslations('contact');
  const tv = useTranslations('validation');
  const errorMessage = useErrorMessage();
  const { data: user } = useSession();
  const [result, setResult] = useState<{ delivered: boolean } | null>(null);
  const form = useForm<ContactInput>({
    resolver: zodResolver(contactSchema),
    values: user ? { lastName: user.lastName, firstName: user.firstName, email: user.email, phone: '', message: '' } : undefined,
  });
  const send = useMutation({ mutationFn: (v: ContactInput) => api<{ ok: boolean; delivered: boolean }>('POST', '/content/contact', { body: v }), onSuccess: (r) => setResult(r ?? { delivered: false }) });
  const e = form.formState.errors;
  const reg = (k: keyof ContactInput) => ({ 'aria-invalid': !!e[k], 'aria-describedby': e[k] ? `c-${k}-error` : undefined, required: true, ...form.register(k) });

  return (
    <div className="rounded-3xl bg-graphite p-6 text-white shadow-2xl sm:rounded-panel-lg sm:p-8 md:p-12 lg:p-16">
      <div className="mb-6">
        <h2 className="mb-4 font-sans text-[22px] font-semibold uppercase leading-none tracking-normal text-white sm:text-[25px]">{t('formTitle')}</h2>
        <p className="max-w-[396px] text-[13px] leading-[1.4] text-fog">{t('formIntro')}</p>
      </div>
      {result ? (
        <div role="status" className="rounded-xl bg-white/10 p-5">
          <p className="font-semibold">{t('sent')}</p>
          {!result.delivered ? <p className="mt-2 text-sm text-fog">{t('notConfigured')}</p> : null}
        </div>
      ) : (
        <form onSubmit={form.handleSubmit((v) => send.mutate(v))} noValidate className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DarkField label={t('lastName')} id="c-lastName" error={e.lastName}>
              <input id="c-lastName" className={input} autoComplete="family-name" placeholder={t('lastNamePlaceholder')} {...reg('lastName')} />
            </DarkField>
            <DarkField label={t('firstName')} id="c-firstName" error={e.firstName}>
              <input id="c-firstName" className={input} autoComplete="given-name" placeholder={t('firstNamePlaceholder')} {...reg('firstName')} />
            </DarkField>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DarkField label={t('email')} id="c-email" error={e.email}>
              <input id="c-email" type="email" className={input} autoComplete="email" placeholder={t('emailPlaceholder')} {...reg('email')} />
            </DarkField>
            <DarkField label={t('phone')} id="c-phone" error={e.phone} errorText={form.getValues('phone')?.trim() ? t('phoneInvalid') : tv('required')}>
              <input id="c-phone" type="tel" className={input} autoComplete="tel" placeholder={t('phonePlaceholder')} {...reg('phone')} />
            </DarkField>
          </div>
          <DarkField label={t('message')} id="c-message" error={e.message}>
            <textarea id="c-message" rows={3} className={input} placeholder={t('messagePlaceholder')} {...reg('message')} />
          </DarkField>
          {send.isError ? <p role="alert" className="text-sm text-ember">{errorMessage(send.error)}</p> : null}
          <div className="flex justify-center pt-2 sm:justify-end">
            <button
              type="submit"
              disabled={send.isPending}
              className="group inline-flex h-[47px] w-[250px] max-w-full items-center justify-between rounded-full bg-white pl-[17px] pr-[2px] text-[15px] font-medium leading-[26px] text-black transition-all duration-300 hover:bg-snow disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{t('send')}</span>
              <span className="flex size-[43px] shrink-0 items-center justify-center rounded-full bg-ember text-white transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1">
                <ArrowUpRight size={18} />
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
