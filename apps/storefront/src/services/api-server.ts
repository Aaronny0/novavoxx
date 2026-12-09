import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { ApiError, toApiError } from './api-error';
import { API_MISSING } from '@/lib/api-availability';
import { snapshotKey, snapshotLookup } from './snapshot';

const BASE = process.env.API_INTERNAL_URL ?? 'http://localhost:4000/api/v1';
const BASE_PATH = new URL(BASE).pathname;
const apiPath = (url: URL) => url.pathname.slice(BASE_PATH.length) || '/';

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
  // Vitrine sans API : lecture dans la capture du catalogue ; pages personnelles indisponibles.
  if (API_MISSING) {
    if (opts.withSession) throw new ApiError(401, 'auth.unauthenticated', 'Read-only showcase');
    const hit = await snapshotLookup(apiPath(url), url.searchParams, opts.locale);
    if (!hit.found) throw new ApiError(404, 'http.404', 'Not in snapshot');
    return hit.body as T;
  }
  const headers: Record<string, string> = { accept: 'application/json', 'x-locale': opts.locale };
  if (opts.withSession) headers.cookie = (await cookies()).toString();
  const res = await fetch(url, {
    headers,
    ...(opts.withSession || opts.revalidate === false ? { cache: 'no-store' as const } : { next: { revalidate: opts.revalidate ?? 60, tags: opts.tags } }),
  });
  if (!res.ok) throw await toApiError(res);
  const body = (await res.json()) as T;
  if (process.env.NOVAVOX_SNAPSHOT_RECORD === '1' && !opts.withSession) await recordSnapshot(snapshotKey(apiPath(url), url.searchParams, opts.locale), body);
  return body;
}

/** Mode capture (local uniquement) : chaque réponse publique lue est ajoutée à la capture du catalogue. */
// Fichier de travail : `pnpm --filter @novavox/storefront snapshot` le fusionne ensuite dans src/data/catalog-snapshot.json.
// Il est écrit au plus toutes les 30 secondes : le réécrire en entier à chaque lecture (plusieurs dizaines de Mo)
// ralentissait chaque page de plusieurs dizaines de secondes. Repris au rechargement du module pour ne rien perdre.
let recorded: Record<string, unknown> | undefined;
let flushTimer: ReturnType<typeof setTimeout> | undefined;
async function recordSnapshot(key: string, body: unknown) {
  if (!/^(fr|es):/.test(key)) return;
  const fs = await import('node:fs');
  const file = `${process.cwd()}/.snapshot-recording.json`;
  if (!recorded) {
    try {
      recorded = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    } catch {
      recorded = {};
    }
  }
  recorded[key] = body;
  flushTimer ??= setTimeout(() => {
    flushTimer = undefined;
    fs.writeFileSync(file, JSON.stringify(recorded));
  }, 30_000);
}

/** Variante qui renvoie `null` sur 404 (pour `notFound()`). */
export async function apiGetOrNull<T>(path: string, opts: ServerFetchOptions): Promise<T | null> {
  try {
    return await apiGet<T>(path, opts);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
