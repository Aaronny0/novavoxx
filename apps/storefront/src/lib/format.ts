import { formatMoney, type Money } from '@novavox/shared';

export const money = (m: Money | null | undefined, locale: string) => (m ? formatMoney(m, locale) : '');

export function formatDate(iso: string | Date, locale: string, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  return new Intl.DateTimeFormat(locale, { timeZone: 'Europe/Paris', ...opts }).format(typeof iso === 'string' ? new Date(iso) : iso);
}

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

/** Nom du pays d'un marché dans la langue affichée (le nom enregistré peut être dans une autre langue). */
export function countryName(market: { code: string; name: string }, locale: string): string {
  return new Intl.DisplayNames([locale], { type: 'region' }).of(market.code) ?? market.name;
}
