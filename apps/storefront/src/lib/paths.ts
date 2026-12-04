import { ROUTE_SEGMENTS, type Locale } from '@novavox/shared';

/**
 * Les contenus administrables stockent des liens relatifs comme « /categorie/mode » ou « /promotions ».
 * On les traduit vers l'URL publique de la langue courante (le slug est résolu côté serveur, toutes langues confondues).
 */
export function localizeContentUrl(url: string | null | undefined, locale: Locale): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  const parts = url.replace(/^\/+/, '').split('/');
  const first = parts[0] ?? '';
  for (const seg of Object.values(ROUTE_SEGMENTS)) {
    if (Object.values(seg).includes(first as never)) {
      parts[0] = seg[locale];
      break;
    }
  }
  return `/${locale}/${parts.join('/')}`.replace(/\/$/, '') || `/${locale}`;
}

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
