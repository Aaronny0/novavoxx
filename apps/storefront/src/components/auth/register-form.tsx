'use client';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { registerSchema, type SessionUser } from '@novavox/shared';
import { Link } from '@/i18n/navigation';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useAuthSuccess } from '@/hooks/use-auth-success';
import { Field } from '@/components/checkout/checkout-form';
import { AuthCard } from './auth-card';
import { PasswordInput } from './password-input';
import { IconField } from './icon-field';
import { LockIcon, MailIcon, UserIcon } from '@/components/ui/icons';

const schema = registerSchema.extend({ privacy: z.literal(true) });
type Values = z.input<typeof schema>;

export function RegisterForm() {
  const t = useTranslations('auth');
  const tv = useTranslations('validation');
  const locale = useLocale() as 'fr' | 'es';
  const next = useSearchParams().get('next');
  const errorMessage = useErrorMessage();
  const done = useAuthSuccess();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { locale, marketingOptIn: false } });
  const m = useMutation({ mutationFn: ({ privacy: _p, ...v }: Values) => api<SessionUser>('POST', '/auth/register', { body: v }), onSuccess: (u) => done(u, next) });
  const e = form.formState.errors;
  return (
    <AuthCard title={t('registerTitle')}>
      <form onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('firstName')} id="firstName" error={e.firstName}>
            <IconField icon={<UserIcon size={18} />}><input id="firstName" autoComplete="given-name" className="field" aria-invalid={!!e.firstName} {...form.register('firstName')} /></IconField>
          </Field>
          <Field label={t('lastName')} id="lastName" error={e.lastName}>
            <IconField icon={<UserIcon size={18} />}><input id="lastName" autoComplete="family-name" className="field" aria-invalid={!!e.lastName} {...form.register('lastName')} /></IconField>
          </Field>
        </div>
        <Field label={t('email')} id="email" error={e.email}>
          <IconField icon={<MailIcon size={18} />}><input id="email" type="email" autoComplete="email" placeholder={t('emailPlaceholder')} className="field" aria-invalid={!!e.email} {...form.register('email')} /></IconField>
        </Field>
        <Field label={t('password')} id="password" error={e.password} hint={t('passwordHint')}>
          <PasswordInput icon={<LockIcon size={18} />} placeholder="••••••••" id="password" autoComplete="new-password" aria-invalid={!!e.password} {...form.register('password')} />
        </Field>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-navy" {...form.register('privacy')} aria-invalid={!!e.privacy} />
          <span>{t.rich('acceptPrivacy', { privacy: (c) => <Link href={{ pathname: '/page/[slug]', params: { slug: 'privacy' } }} target="_blank" className="link">{c}</Link> })}</span>
        </label>
        {e.privacy ? <p className="-mt-2 text-xs text-danger">{tv('required')}</p> : null}
        <label className="flex items-start gap-2.5 text-sm text-muted">
          <input type="checkbox" className="mt-0.5 size-4 accent-navy" {...form.register('marketingOptIn')} />
          {t('marketing')}
        </label>
        {m.isError ? <p role="alert" className="rounded-md bg-danger-soft/10 px-3 py-2 text-sm text-danger">{errorMessage(m.error)}</p> : null}
        <button type="submit" disabled={m.isPending} className="btn-primary w-full">{t('register')}</button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {t('haveAccount')} <Link href={{ pathname: '/login', query: next ? { next } : {} }} className="link">{t('login')}</Link>
      </p>
    </AuthCard>
  );
}
