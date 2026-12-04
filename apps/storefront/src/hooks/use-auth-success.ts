'use client';
import { useQueryClient } from '@tanstack/react-query';
import type { SessionUser } from '@novavox/shared';
import { useRouter } from '@/i18n/navigation';
import { routing, type AppPathname } from '@/i18n/routing';
import { api } from '@/services/api-client';
import { useLocalLists } from '@/stores/local-lists';
import { sessionKey } from './use-session';

/** Après connexion : fusion des favoris locaux (sans doublon, côté serveur), rechargement des données, redirection. */
export function useAuthSuccess() {
  const qc = useQueryClient();
  const router = useRouter();
  const guest = useLocalLists((s) => s.guestWishlist);
  const clear = useLocalLists((s) => s.clearGuestWishlist);
  return async (user: SessionUser, next?: string | null) => {
    qc.setQueryData(sessionKey, user);
    if (guest.length) {
      try {
        await api('POST', '/auth/merge', { body: { guestWishlist: guest } });
        clear();
      } catch {
        /* les favoris locaux restent disponibles ; nouvelle tentative à la prochaine connexion */
      }
    }
    await qc.invalidateQueries();
    if (next === 'checkout') router.replace('/checkout');
    else if (user.isStaff && (next === 'admin' || next?.startsWith('/admin'))) window.location.assign(/^\/admin(\/[\w/-]*)?$/.test(next) ? next : '/admin');
    // Retour vers une page interne connue sans paramètre (jamais une URL externe).
    else if (next && next in routing.pathnames && !next.includes('[')) router.replace(next as Exclude<AppPathname, `${string}[${string}`>);
    else router.replace('/account');
  };
}
