'use client';
import { useTranslations } from 'next-intl';
import { ApiError } from '@/services/api-error';

/** Traduit un code d'erreur API stable ; à défaut, message serveur puis message générique. */
export function useErrorMessage() {
  const t = useTranslations('errors');
  return (e: unknown): string => {
    if (e instanceof ApiError) {
      if (t.has(e.code)) return t(e.code);
      if (e.status === 429) return t('rate_limited');
      if (e.status === 401) return t('auth.unauthenticated');
      if (e.status === 403) return t('auth.forbidden');
      return e.message || t('generic');
    }
    if (e instanceof TypeError) return t('network');
    return t('generic');
  };
}
