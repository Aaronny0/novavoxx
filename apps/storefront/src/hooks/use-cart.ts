'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { CartView } from '@novavox/shared';
import { api } from '@/services/api-client';
import { useUi } from '@/stores/ui';
import { useErrorMessage } from './use-error-message';

export const cartKey = ['cart'] as const;
export type CartData = (CartView & { chargeTotal?: { amount: number; currency: string } }) | null;

export function useCart() {
  return useQuery({ queryKey: cartKey, queryFn: () => api<CartData>('GET', '/cart'), staleTime: 30_000 });
}

/** Toutes les mutations renvoient le panier recalculé par le serveur : c'est la seule source de vérité des montants. */
export function useCartMutations() {
  const qc = useQueryClient();
  const notify = useUi((s) => s.notify);
  const errorMessage = useErrorMessage();
  const t = useTranslations('product');
  const onSuccess = (cart: CartData) => qc.setQueryData(cartKey, cart);
  const onError = (e: unknown) => notify('error', errorMessage(e));

  const add = useMutation({
    mutationFn: (v: { variantId: string; quantity: number }) => api<CartData>('POST', '/cart/items', { body: v }),
    onSuccess: (cart) => {
      onSuccess(cart);
      notify('success', t('addedToCart'));
    },
    onError,
  });
  const update = useMutation({
    mutationFn: (v: { variantId: string; quantity: number }) => api<CartData>('PATCH', `/cart/items/${v.variantId}`, { body: { quantity: v.quantity } }),
    onSuccess,
    onError,
  });
  const remove = useMutation({ mutationFn: (variantId: string) => api<CartData>('DELETE', `/cart/items/${variantId}`), onSuccess, onError });
  const applyCode = useMutation({ mutationFn: (code: string) => api<CartData>('PUT', '/cart/promotion', { body: { code } }), onSuccess });
  const removeCode = useMutation({ mutationFn: () => api<CartData>('DELETE', '/cart/promotion'), onSuccess, onError });
  return { add, update, remove, applyCode, removeCode };
}
