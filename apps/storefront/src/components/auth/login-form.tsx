'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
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
import { LockIcon, MailIcon } from '@/components/ui/icons';

export function LoginForm() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const next = useSearchParams().get('next');
  const errorMessage = useErrorMessage();
  const done = useAuthSuccess();
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const m = useMutation({ mutationFn: (v: LoginInput) => api<SessionUser>('POST', '/auth/login', { body: v }), onSuccess: (u) => done(u, next) });
  const e = form.formState.errors;
  // Sur mobile, la connexion se fait en deux temps : l'e-mail, puis le mot de passe. Sur ordinateur, les deux champs restent visibles.
  const [step, setStep] = useState<'email' | 'password'>('email');
  const atEmail = step === 'email';
  // Le focus est donné après l'affichage du champ mot de passe (masqué tant qu'on est à l'étape e-mail).
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    form.setFocus(atEmail ? 'email' : 'password');
  }, [atEmail, form]);
  const isMobile = () => window.matchMedia('(max-width: 639px)').matches;
  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    if (atEmail && isMobile()) {
      ev.preventDefault();
      if (await form.trigger('email')) {
        moved.current = true;
        setStep('password');
      }
      return;
    }
    return form.handleSubmit((v) => m.mutate(v))(ev);
  }
  return (
    <AuthCard title={t('loginTitle')} intro={t('loginIntro')}>
      <form onSubmit={onSubmit} noValidate className="space-y-4 sm:space-y-5">
        {atEmail ? <p className="-mt-1 text-[15px] leading-6 text-stone sm:hidden">{t('emailStep')}</p> : null}
        <div className={atEmail ? undefined : 'max-sm:hidden'}>
        <Field label={t('email')} id="email" error={e.email}>
          <IconField icon={<MailIcon size={18} />}><input id="email" type="email" autoComplete="email" placeholder={t('emailPlaceholder')} className="field" aria-invalid={!!e.email} {...form.register('email')} /></IconField>
        </Field>
        </div>
        {!atEmail ? (
          <div className="flex items-center justify-between gap-3 rounded-full bg-snow py-1.5 pl-5 pr-1.5 text-sm sm:hidden">
            <span className="min-w-0 truncate text-black">{form.getValues('email')}</span>
            <button type="button" onClick={() => { moved.current = true; setStep('email'); }} className="tap shrink-0 rounded-full px-3 text-[13px] font-semibold text-slate underline-offset-4 hover:underline">{t('changeEmail')}</button>
          </div>
        ) : null}
        <div className={atEmail ? 'max-sm:hidden space-y-4 sm:space-y-5' : 'space-y-4 sm:space-y-5'}>
        <Field label={t('password')} id="password" error={e.password}>
          <PasswordInput icon={<LockIcon size={18} />} placeholder="••••••••" id="password" autoComplete="current-password" aria-invalid={!!e.password} {...form.register('password')} />
        </Field>
        <div className="-mt-1 text-right text-[13px]">
          <Link href="/forgot-password" className="tap inline-flex items-center justify-end font-medium text-stone underline-offset-4 hover:text-black hover:underline">{t('forgot')}</Link>
        </div>
        </div>
        {m.isError ? <p role="alert" className="rounded-2xl bg-danger-soft/10 px-4 py-2.5 text-sm text-danger">{errorMessage(m.error)}</p> : null}
        <button type="submit" disabled={m.isPending} className="btn-primary w-full">{atEmail ? <><span className="sm:hidden">{tc('continue')}</span><span className="max-sm:hidden">{t('login')}</span></> : t('login')}</button>
      </form>
      <p className="mt-6 text-center text-sm text-black sm:hidden">
        <span className="font-semibold">{t('noAccount')}</span>{' '}
        <Link href={{ pathname: '/register', query: next ? { next } : {} }} className="font-medium text-slate underline underline-offset-4">{t('createAccount')}</Link>
      </p>
      <div className="mb-3 mt-3 hidden items-center gap-4 text-xs sm:flex sm:mb-7 sm:mt-7 uppercase tracking-[0.2em] text-stone" aria-hidden>
        <span className="h-px flex-1 bg-black/10" />
        {t('or')}
        <span className="h-px flex-1 bg-black/10" />
      </div>
      <p className="mb-2 hidden text-center text-[13px] text-stone sm:mb-3 sm:block">{t('newHere')}</p>
      <Link
        href={{ pathname: '/register', query: next ? { next } : {} }}
        className="hidden h-12 w-full items-center justify-center sm:flex rounded-full text-[15px] font-semibold text-black ring-1 ring-black/15 transition-colors hover:bg-snow hover:ring-black/30"
      >
        {t('register')}
      </Link>
    </AuthCard>
  );
}
