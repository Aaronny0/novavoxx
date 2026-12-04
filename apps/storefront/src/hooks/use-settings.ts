'use client';
/** Limite du comparateur : valeur par défaut du cahier des charges (paramètre `compare.max` côté serveur). */
export const COMPARE_MAX_DEFAULT = 4;

import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api-client';

/** Limite réelle du comparateur lue depuis le paramétrage serveur. */
export function useCompareMax() {
  const q = useQuery({ queryKey: ['compare', 'max'], queryFn: () => api<{ max: number }>('GET', '/products/compare', { query: { ids: '' } }), staleTime: 10 * 60_000 });
  return q.data?.max ?? COMPARE_MAX_DEFAULT;
}
