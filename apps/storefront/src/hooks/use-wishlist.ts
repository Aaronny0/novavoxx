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

  // `has` est figé au clic : onMutate met le cache à jour (optimiste) avant mutationFn,
  // qui ne doit donc pas relire le cache (sinon un ajout part en suppression).
  const toggleRemote = useMutation({
    mutationFn: async ({ productId, has }: { productId: string; has: boolean }) => {
      if (has) await api('DELETE', `/wishlist/items/${productId}`);
      else await api('POST', '/wishlist/items', { body: { productId } });
      return { productId, has };
    },
    onMutate: ({ productId, has }) => {
      const prev = qc.getQueryData<string[]>(wishlistIdsKey) ?? [];
      qc.setQueryData(wishlistIdsKey, has ? prev.filter((x) => x !== productId) : [...prev.filter((x) => x !== productId), productId]);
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
    toggle: (id: string) => (user ? toggleRemote.mutate({ productId: id, has: ids.includes(id) }) : toggleLocal(id)),
    isGuest: !user,
  };
}
