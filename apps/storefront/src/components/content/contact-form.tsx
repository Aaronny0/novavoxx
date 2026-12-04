'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { contactSchema } from '@novavox/shared';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useSession } from '@/hooks/use-session';
import { Field } from '@/components/checkout/checkout-form';

type Values = z.infer<typeof contactSchema>;

export function ContactForm() {
  const t = useTranslations('contact');
  const ta = useTranslations('auth');
  const errorMessage = useErrorMessage();
  const { data: user } = useSession();
  const [result, setResult] = useState<{ delivered: boolean } | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(contactSchema),
    values: user ? { name: `${user.firstName} ${user.lastName}`.trim(), email: user.email, subject: '', message: '' } : undefined,
  });
  const send = useMutation({ mutationFn: (v: Values) => api<{ ok: boolean; delivered: boolean }>('POST', '/content/contact', { body: v }), onSuccess: (r) => setResult(r ?? { delivered: false }) });
  const e = form.formState.errors;

  if (result) {
    return (
      <div role="status" className="card p-6">
        <p className="font-semibold text-navy">{t('sent')}</p>
        {!result.delivered ? <p className="mt-2 text-sm text-muted">{t('notConfigured')}</p> : null}
      </div>
    );
  }
  return (
    <form onSubmit={form.handleSubmit((v) => send.mutate(v))} noValidate className="card grid gap-4 p-6 sm:grid-cols-2">
      <Field label={t('name')} id="c-name" error={e.name}><input id="c-name" className="field" autoComplete="name" {...form.register('name')} /></Field>
      <Field label={ta('email')} id="c-email" error={e.email}><input id="c-email" type="email" className="field" autoComplete="email" {...form.register('email')} /></Field>
      <div className="sm:col-span-2"><Field label={t('subject')} id="c-subject" error={e.subject}><input id="c-subject" className="field" {...form.register('subject')} /></Field></div>
      <div className="sm:col-span-2"><Field label={t('message')} id="c-message" error={e.message}><textarea id="c-message" rows={6} className="field h-auto py-3" {...form.register('message')} /></Field></div>
      {send.isError ? <p role="alert" className="text-sm text-danger sm:col-span-2">{errorMessage(send.error)}</p> : null}
      <div className="sm:col-span-2"><button type="submit" className="btn-primary" disabled={send.isPending}>{t('send')}</button></div>
    </form>
  );
}
