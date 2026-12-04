/**
 * Couche d'abstraction du moteur de recherche (exigence 7.3).
 * Implémentation par défaut : PostgreSQL (pg_trgm + unaccent). Un moteur spécialisé
 * (Meilisearch, Typesense) peut être branché en implémentant cette interface et en
 * le fournissant sous le jeton SEARCH_ENGINE.
 */
export interface SearchHit { productId: string; score: number }

export interface SearchEngine {
  /** Identifiants de produits publiés triés par pertinence décroissante. */
  search(query: string, opts: { limit: number; threshold?: number }): Promise<SearchHit[]>;
  /** Réindexe un produit après modification (no-op pour PostgreSQL : index maintenu en base). */
  index(productId: string): Promise<void>;
}

export const SEARCH_ENGINE = Symbol('SEARCH_ENGINE');
