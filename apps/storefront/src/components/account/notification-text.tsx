'use client';
import { useTranslations } from 'next-intl';

/** Les notifications sont stockées sous forme de clé + paramètres : traduites à l'affichage dans la langue courante. */
export function useNotificationText() {
  const t = useTranslations('notifications');
  const to = useTranslations('order.statuses');
  const tr = useTranslations('account.returnStatuses');
  return (key: string, params: Record<string, unknown>) => {
    const [kind, , status] = key.split('.');
    if (kind === 'order' && status && to.has(status)) return t('order', { orderNumber: String(params.orderNumber ?? ''), status: to(status) });
    if (kind === 'review' && status && t.has(`review.${status}`)) return t(`review.${status}`);
    if (kind === 'return' && status && tr.has(status)) return t('return', { status: tr(status) });
    if (kind === 'account') return t('account');
    return t('generic');
  };
}
