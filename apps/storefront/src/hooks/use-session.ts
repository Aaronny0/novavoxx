'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SessionUser } from '@novavox/shared';
import { api } from '@/services/api-client';
import { ApiError } from '@/services/api-error';

export const sessionKey = ['session'] as const;

export function useSession() {
  return useQuery({
    queryKey: sessionKey,
    queryFn: async () => {
      try {
        return await api<SessionUser>('GET', '/auth/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
  });
}

/** À appeler après connexion / déconnexion : toutes les données personnelles sont rechargées. */
export function useRefreshSessionData() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}
