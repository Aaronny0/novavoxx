'use client';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { forgotPasswordSchema, passwordSchema } from '@novavox/shared';
import { z } from 'zod';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { Field } from '@/components/checkout/checkout-form';
import { AuthCard } from './auth-card';
import { PasswordInput } from './password-input';
import { IconField } from './icon-field';
import { LockIcon, MailIcon } from '@/components/ui/icons';

export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const errorMessage = useErrorMessage();
  const form = useForm<z.infer<typeof forgotPasswordSchema>>({ resolver: zodResolver(forgotPasswordSchema) });
  const m = useMutation({ mutationFn: (v: { email: string }) => api('POST', '/auth/password/forgot', { body: v }) });
  return (
    <AuthCard title={t('forgotTitle')} intro={t('forgotIntro')}>
      {m.isSuccess ? (
        <p role="status" className="rounded-md bg-frost px-4 py-3 text-sm text-navy">{t('forgotSent')}</p>
      ) : (
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate className="space-y-4">
          <Field label={t('email')} id="email" error={form.formState.errors.email}>
            <IconField icon={<MailIcon size={18} />}><input id="email" type="email" autoComplete="email" placeholder={t('emailPlaceholder')} className="field" {...form.register('email')} /></IconField>
          </Field>
          {m.isError ? <p role="alert" className="text-sm text-danger">{errorMessage(m.error)}</p> : null}
          <button type="submit" disabled={m.isPending} className="btn-primary w-full">{t('send')}</button>
        </form>
      )}
    </AuthCard>
  );
}

const resetSchema = z.object({ newPassword: passwordSchema });

export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const token = useSearchParams().get('token') ?? '';
  const errorMessage = useErrorMessage();
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });
  const m = useMutation({ mutationFn: (v: { newPassword: string }) => api('POST', '/auth/password/reset', { body: { token, newPassword: v.newPassword } }) });
  if (!token) return <AuthCard title={t('resetTitle')}><p className="text-sm text-danger">{t('invalidLink')}</p></AuthCard>;
  return (
    <AuthCard title={t('resetTitle')}>
      {m.isSuccess ? (
        <>
          <p role="status" className="rounded-md bg-frost px-4 py-3 text-sm text-navy">{t('resetDone')}</p>
          <Link href="/login" className="btn-primary mt-5 w-full">{t('login')}</Link>
        </>
      ) : (
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate className="space-y-4">
          <Field label={t('password')} id="newPassword" error={form.formState.errors.newPassword} hint={t('passwordHint')}>
            <PasswordInput icon={<LockIcon size={18} />} placeholder="••••••••" id="newPassword" autoComplete="new-password" {...form.register('newPassword')} />
          </Field>
          {m.isError ? <p role="alert" className="text-sm text-danger">{errorMessage(m.error)}</p> : null}
          <button type="submit" disabled={m.isPending} className="btn-primary w-full">{t('reset')}</button>
        </form>
      )}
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
