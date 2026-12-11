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
import { IconField } from './icon-field';
import { GoogleButton } from './google-button';
import { LockIcon, MailIcon } from '@/components/ui/icons';

export function LoginForm() {
  const t = useTranslations('auth');
  const next = useSearchParams().get('next');
  const errorMessage = useErrorMessage();
  const done = useAuthSuccess();
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const m = useMutation({ mutationFn: (v: LoginInput) => api<SessionUser>('POST', '/auth/login', { body: v }), onSuccess: (u) => done(u, next) });
  const e = form.formState.errors;
  return (
    <AuthCard title={t('loginTitle')} intro={t('loginIntro')}>
      <form onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate className="space-y-4 sm:space-y-5">
        <Field label={t('email')} id="email" error={e.email}>
          <IconField icon={<MailIcon size={18} />}><input id="email" type="email" autoComplete="email" placeholder={t('emailPlaceholder')} className="field" aria-invalid={!!e.email} {...form.register('email')} /></IconField>
        </Field>
        <Field label={t('password')} id="password" error={e.password}>
          <PasswordInput icon={<LockIcon size={18} />} placeholder="••••••••" id="password" autoComplete="current-password" aria-invalid={!!e.password} {...form.register('password')} />
        </Field>
        <div className="-mt-1 text-right text-[13px]">
          <Link href="/forgot-password" className="tap inline-flex items-center justify-end font-medium text-stone underline-offset-4 hover:text-black hover:underline">{t('forgot')}</Link>
        </div>
        {m.isError ? <p role="alert" className="rounded-2xl bg-danger-soft/10 px-4 py-2.5 text-sm text-danger">{errorMessage(m.error)}</p> : null}
        <button type="submit" disabled={m.isPending} className="btn-primary w-full">{t('login')}</button>
      </form>
      <div className="my-5 flex items-center gap-4 text-xs uppercase tracking-[0.2em] text-stone" aria-hidden>
        <span className="h-px flex-1 bg-black/10" />
        {t('or')}
        <span className="h-px flex-1 bg-black/10" />
      </div>
      <GoogleButton next={next} />
      <p className="mt-3 text-center text-xs text-stone">
        {t.rich('googleConsent', { privacy: (c) => <Link href={{ pathname: '/page/[slug]', params: { slug: 'privacy' } }} target="_blank" className="link">{c}</Link> })}
      </p>
      <p className="mt-6 text-center text-sm text-black">
        <span className="font-semibold">{t('noAccount')}</span>{' '}
        <Link href={{ pathname: '/register', query: next ? { next } : {} }} className="font-medium text-slate underline underline-offset-4">{t('createAccount')}</Link>
      </p>
    </AuthCard>
  );
}
