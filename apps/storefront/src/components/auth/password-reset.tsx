'use client';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { forgotPasswordSchema, resetPasswordSchema } from '@novavox/shared';
import type { z } from 'zod';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { Field } from '@/components/checkout/checkout-form';
import { AuthCard } from './auth-card';
import { PasswordInput } from './password-input';
import { IconField } from './icon-field';
import { LockIcon, MailIcon } from '@/components/ui/icons';

const codeSchema = resetPasswordSchema.pick({ code: true, newPassword: true });

/** Mot de passe oublié en deux temps : l'e-mail, puis le code à 6 chiffres et le nouveau mot de passe. */
export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const errorMessage = useErrorMessage();
  const emailForm = useForm<z.infer<typeof forgotPasswordSchema>>({ resolver: zodResolver(forgotPasswordSchema) });
  const codeForm = useForm<z.infer<typeof codeSchema>>({ resolver: zodResolver(codeSchema), defaultValues: { code: '', newPassword: '' } });
  const ask = useMutation({ mutationFn: (v: { email: string }) => api<{ devCode?: string }>('POST', '/auth/password/forgot', { body: v }) });
  const change = useMutation({ mutationFn: (v: z.infer<typeof codeSchema>) => api('POST', '/auth/password/reset', { body: { email: emailForm.getValues('email'), ...v } }) });
  const codeError = codeForm.formState.errors.code;

  if (change.isSuccess) {
    return (
      <AuthCard title={t('resetTitle')}>
        <p role="status" className="rounded-md bg-frost px-4 py-3 text-sm text-navy">{t('resetDone')}</p>
        <Link href="/login" className="btn-primary mt-5 w-full">{t('login')}</Link>
      </AuthCard>
    );
  }
  if (ask.isSuccess) {
    return (
      <AuthCard title={t('resetTitle')} intro={t('codeSent', { email: emailForm.getValues('email') })}>
        {ask.data?.devCode ? <p role="status" className="mb-4 rounded-md bg-frost px-4 py-3 text-sm text-navy">{t('devCode', { code: ask.data.devCode })}</p> : null}
        <form onSubmit={codeForm.handleSubmit((v) => change.mutate(v))} noValidate className="space-y-4">
          <Field label={t('code')} id="code" hint={t('codeHint')}>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="field text-center text-lg tracking-[0.5em]" aria-invalid={!!codeError} {...codeForm.register('code')} />
          </Field>
          {codeError ? <p role="alert" className="-mt-2 text-xs text-danger">{t('codeHint')}</p> : null}
          <Field label={t('newPassword')} id="newPassword" error={codeForm.formState.errors.newPassword} hint={t('passwordHint')}>
            <PasswordInput icon={<LockIcon size={18} />} placeholder="••••••••" id="newPassword" autoComplete="new-password" {...codeForm.register('newPassword')} />
          </Field>
          {change.isError ? <p role="alert" className="text-sm text-danger">{errorMessage(change.error)}</p> : null}
          <button type="submit" disabled={change.isPending} className="btn-primary w-full">{t('reset')}</button>
        </form>
        <button type="button" onClick={() => { change.reset(); codeForm.reset(); ask.reset(); }} className="link mt-4 block w-full text-center text-sm">{t('newCode')}</button>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t('forgotTitle')} intro={t('forgotIntro')}>
      <form onSubmit={emailForm.handleSubmit((v) => ask.mutate(v))} noValidate className="space-y-4">
        <Field label={t('email')} id="email" error={emailForm.formState.errors.email}>
          <IconField icon={<MailIcon size={18} />}><input id="email" type="email" autoComplete="email" placeholder={t('emailPlaceholder')} className="field" {...emailForm.register('email')} /></IconField>
        </Field>
        {ask.isError ? <p role="alert" className="text-sm text-danger">{errorMessage(ask.error)}</p> : null}
        <button type="submit" disabled={ask.isPending} className="btn-primary w-full">{t('send')}</button>
      </form>
    </AuthCard>
  );
}

export function VerifyEmail() {
  const t = useTranslations('auth');
  const token = useSearchParams().get('token') ?? '';
  const [state, setState] = useState<'pending' | 'ok' | 'ko'>(token ? 'pending' : 'ko');
  const once = useRef(false);
  useEffect(() => {
    if (!token || once.current) return;
    once.current = true;
    api('POST', '/auth/email/verify', { body: { token } })
      .then(() => setState('ok'))
      .catch(() => setState('ko'));
  }, [token]);
  return (
    <AuthCard title={t('verifyTitle')}>
      <p role="status" className={state === 'ko' ? 'text-sm text-danger' : 'text-sm text-navy'}>
        {state === 'pending' ? t('verifyPending') : state === 'ok' ? t('verifyDone') : t('verifyFailed')}
      </p>
      {state !== 'pending' ? <Link href="/account" className="btn-primary mt-6 w-full">{t('login')}</Link> : null}
    </AuthCard>
  );
}
