'use client';
import { ApiError, toApiError } from './api-error';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

function currentLocale(): string {
  if (typeof document === 'undefined') return 'fr';
  return document.documentElement.lang || 'fr';
}

let refreshing: Promise<boolean> | null = null;

/** Points d'entrée d'authentification pour lesquels un 401 est une réponse métier (pas un jeton expiré). */
const NO_REFRESH = /^\/auth\/(login|register|refresh|logout|password\/forgot|password\/reset|email)\b/;

/** Un seul rafraîchissement de session à la fois, partagé par les requêtes concurrentes. */
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

export interface ClientRequest {
  body?: unknown;
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
}

/**
 * Appel navigateur → API (même origine via la réécriture /api/v1). Cookies httpOnly envoyés automatiquement,
 * session rafraîchie une fois sur 401, erreurs normalisées en `ApiError`.
 */
export async function api<T>(method: Method, path: string, req: ClientRequest = {}, retried = false): Promise<T> {
  const url = new URL('/api/v1' + path, window.location.origin);
  url.searchParams.set('locale', currentLocale());
  for (const [k, v] of Object.entries(req.query ?? {})) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    method,
    credentials: 'include',
    signal: req.signal,
    headers: { accept: 'application/json', 'x-locale': currentLocale(), ...(req.body !== undefined || method !== 'GET' ? { 'content-type': 'application/json' } : {}), ...req.headers },
    body: req.body !== undefined ? JSON.stringify(req.body) : method !== 'GET' ? '{}' : undefined,
  });
  // Jeton d'accès expiré : un seul rafraîchissement puis nouvel essai (y compris /auth/me et /auth/sessions).
  if (res.status === 401 && !retried && !NO_REFRESH.test(path)) {
    if (await refreshSession()) return api<T>(method, path, req, true);
  }
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return null as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export const isApiError = (e: unknown, code?: string): e is ApiError => e instanceof ApiError && (!code || e.code === code);
