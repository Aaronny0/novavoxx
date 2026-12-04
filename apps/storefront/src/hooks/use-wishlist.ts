'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api-client';
import { useLocalLists } from '@/stores/local-lists';
import { useUi } from '@/stores/ui';
import { useSession } from './use-session';
import { useErrorMessage } from './use-error-message';

export const wishlistIdsKey = ['wishlist', 'ids'] as const;

/** Favoris unifiés : serveur si connecté, stockage local sinon. */
export function useWishlist() {
  const { data: user } = useSession();
  const local = useLocalLists((s) => s.guestWishlist);
  const toggleLocal = useLocalLists((s) => s.toggleGuestWishlist);
  const qc = useQueryClient();
  const notify = useUi((s) => s.notify);
  const errorMessage = useErrorMessage();

  const remote = useQuery({ queryKey: wishlistIdsKey, queryFn: () => api<string[]>('GET', '/wishlist/ids'), enabled: !!user, staleTime: 60_000 });
  const ids = user ? (remote.data ?? []) : local;

  const toggleRemote = useMutation({
    mutationFn: async (productId: string) => {
      const has = (qc.getQueryData<string[]>(wishlistIdsKey) ?? []).includes(productId);
      if (has) await api('DELETE', `/wishlist/items/${productId}`);
      else await api('POST', '/wishlist/items', { body: { productId } });
      return { productId, has };
    },
    onMutate: (productId) => {
      const prev = qc.getQueryData<string[]>(wishlistIdsKey) ?? [];
      qc.setQueryData(wishlistIdsKey, prev.includes(productId) ? prev.filter((x) => x !== productId) : [...prev, productId]);
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx) qc.setQueryData(wishlistIdsKey, ctx.prev);
      notify('error', errorMessage(e));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['wishlist'] }),
  });

  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => (user ? toggleRemote.mutate(id) : toggleLocal(id)),
    isGuest: !user,
  };
}
