/** Nombre de décimales par devise (ISO 4217). Par défaut 2. */
const MINOR_UNITS: Record<string, number> = { XOF: 0, XAF: 0, JPY: 0, KRW: 0, CLP: 0, COP: 2, MXN: 2, EUR: 2, USD: 2, GBP: 2, MAD: 2 };

export function minorUnits(currency: string): number {
  return MINOR_UNITS[currency.toUpperCase()] ?? 2;
}

export interface Money {
  /** Montant en unités mineures (centimes). */
  amount: number;
  currency: string;
}

export function toMajor(amount: number, currency: string): number {
  return amount / 10 ** minorUnits(currency);
}

export function formatMoney(money: Money, locale: string): string {
  const digits = minorUnits(money.currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: money.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(toMajor(money.amount, money.currency));
}

/**
 * Convertit un montant entre devises à partir d'un taux identifié.
 * Arrondi bancaire à l'unité mineure de la devise cible.
 */
export function convertAmount(amount: number, from: string, to: string, rate: number): number {
  if (from === to) return amount;
  const major = toMajor(amount, from) * rate;
  return Math.round(major * 10 ** minorUnits(to));
}

/** Pourcentage exprimé en points de base appliqué à un montant (arrondi au plus proche). */
export function applyBps(amount: number, bps: number): number {
  return Math.round((amount * bps) / 10_000);
}
