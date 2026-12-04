'use client';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { loginSchema, type LoginInput, type SessionUser } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useAuthSuccess } from '@/hooks/use-auth-success';
import { Field } from '@/components/checkout/checkout-form';
import { AuthCard } from './auth-card';
import { PasswordInput } from './password-input';

export function LoginForm() {
  const t = useTranslations('auth');
  const next = useSearchParams().get('next');
  const errorMessage = useErrorMessage();
  const done = useAuthSuccess();
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const m = useMutation({ mutationFn: (v: LoginInput) => api<SessionUser>('POST', '/auth/login', { body: v }), onSuccess: (u) => done(u, next) });
  const e = form.formState.errors;
  return (
    <AuthCard title={t('loginTitle')}>
      <form onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate className="space-y-4">
        <Field label={t('email')} id="email" error={e.email}>
          <input id="email" type="email" autoComplete="email" className="field" aria-invalid={!!e.email} {...form.register('email')} />
        </Field>
        <Field label={t('password')} id="password" error={e.password}>
          <PasswordInput id="password" autoComplete="current-password" aria-invalid={!!e.password} {...form.register('password')} />
        </Field>
        <div className="text-right text-sm"><Link href="/forgot-password" className="link">{t('forgot')}</Link></div>
        {m.isError ? <p role="alert" className="rounded-md bg-danger-soft/10 px-3 py-2 text-sm text-danger">{errorMessage(m.error)}</p> : null}
        <button type="submit" disabled={m.isPending} className="btn-primary w-full">{t('login')}</button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {t('noAccount')} <Link href={{ pathname: '/register', query: next ? { next } : {} }} className="link">{t('register')}</Link>
      </p>
    </AuthCard>
  );
}
