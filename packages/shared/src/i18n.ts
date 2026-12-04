export const LOCALES = ['fr', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'fr';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** Segments d'URL localisés (SEO) : /fr/produit/… et /es/producto/… */
export const ROUTE_SEGMENTS = {
  product: { fr: 'produit', es: 'producto' },
  category: { fr: 'categorie', es: 'categoria' },
  search: { fr: 'recherche', es: 'buscar' },
  collection: { fr: 'collection', es: 'coleccion' },
  promotions: { fr: 'promotions', es: 'ofertas' },
  compare: { fr: 'comparateur', es: 'comparador' },
  cart: { fr: 'panier', es: 'carrito' },
  checkout: { fr: 'commande', es: 'pedido' },
  account: { fr: 'compte', es: 'cuenta' },
  wishlist: { fr: 'favoris', es: 'favoritos' },
  page: { fr: 'page', es: 'pagina' },
  resetPassword: { fr: 'reinitialiser-mot-de-passe', es: 'restablecer-contrasena' },
  verifyEmail: { fr: 'verifier-email', es: 'verificar-email' },
  orderTracking: { fr: 'suivi', es: 'seguimiento' },
} as const satisfies Record<string, Record<Locale, string>>;

export type RouteKey = keyof typeof ROUTE_SEGMENTS;

/** Contenu traduit stocké en JSON { fr: T, es: T }. */
export type I18nJson<T> = Partial<Record<Locale, T>>;

/**
 * Résout un contenu traduit. Une traduction manquante retombe sur la langue par défaut
 * et est signalée via `missing` afin d'être identifiable (exigence 25).
 */
export function pickI18n<T>(value: unknown, locale: Locale): { value: T | null; missing: boolean } {
  const map = (value ?? {}) as I18nJson<T>;
  if (map[locale] != null) return { value: map[locale] as T, missing: false };
  const fallback = map[DEFAULT_LOCALE] ?? Object.values(map)[0] ?? null;
  return { value: (fallback as T) ?? null, missing: true };
}

/** Normalise un texte pour la recherche : minuscules, sans accents, espaces compactés. */
export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function slugify(input: string): string {
  return normalizeSearchText(input).replace(/\s+/g, '-').slice(0, 120);
}
