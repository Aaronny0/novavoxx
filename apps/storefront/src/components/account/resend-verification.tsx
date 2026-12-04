'use client';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/services/api-client';

export function ResendVerification() {
  const t = useTranslations('auth');
  const m = useMutation({ mutationFn: () => api('POST', '/auth/email/resend') });
  if (m.isSuccess) return <p role="status" className="text-sm text-success">{t('resent')}</p>;
  return <button type="button" className="btn-secondary btn-sm" disabled={m.isPending} onClick={() => m.mutate()}>{t('resend')}</button>;
}
