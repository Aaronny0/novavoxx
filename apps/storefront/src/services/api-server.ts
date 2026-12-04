import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { ApiError, toApiError } from './api-error';
import { API_MISSING } from '@/lib/api-availability';

const BASE = process.env.API_INTERNAL_URL ?? 'http://localhost:4000/api/v1';

export interface ServerFetchOptions {
  locale: string;
  /** Secondes de cache partagé (contenu public). `false` = toujours frais. */
  revalidate?: number | false;
  /** Transmet les cookies de session (pages personnelles rendues côté serveur). */
  withSession?: boolean;
  tags?: string[];
}

/** Marché choisi par le visiteur (cookie lisible) — passé en paramètre pour un cache par marché. */
export const currentMarket = cache(async () => {
  const c = (await cookies()).get('nv_market')?.value;
  return c && /^[A-Z0-9_-]{2,20}$/.test(c) ? c : undefined;
});

/**
 * Appel serveur → API interne. Le marché et la langue font partie de l'URL : le cache partagé
 * ne peut donc jamais servir un prix d'un autre marché.
 */
export async function apiGet<T>(path: string, opts: ServerFetchOptions): Promise<T> {
  const market = await currentMarket();
  const url = new URL(BASE + path);
  url.searchParams.set('locale', opts.locale);
  if (market) url.searchParams.set('market', market);
  const headers: Record<string, string> = { accept: 'application/json', 'x-locale': opts.locale };
  if (opts.withSession) headers.cookie = (await cookies()).toString();
  const res = await fetch(url, {
    headers,
    ...(opts.withSession || opts.revalidate === false ? { cache: 'no-store' as const } : { next: { revalidate: opts.revalidate ?? 60, tags: opts.tags } }),
  });
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}

/** Variante qui renvoie `null` sur 404 (pour `notFound()`). */
export async function apiGetOrNull<T>(path: string, opts: ServerFetchOptions): Promise<T | null> {
  if (API_MISSING) return null;
  try {
    return await apiGet<T>(path, opts);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
