import 'server-only';
import { cache } from 'react';
import type { CategoryNode, MarketView, Money } from '@novavox/shared';
import { apiGet } from './api-server';

/** Requêtes serveur dédupliquées par rendu (React.cache) et mises en cache partagé (revalidate). */

export const getCategories = cache((locale: string) => apiGet<CategoryNode[]>('/categories', { locale, revalidate: 300, tags: ['categories'] }));
export const getMarkets = cache((locale: string) => apiGet<MarketView[]>('/markets', { locale, revalidate: 300 }));
export const getAnnouncements = cache((locale: string) => apiGet<Array<{ id: string; text: string; linkUrl: string | null }>>('/content/announcements', { locale, revalidate: 120 }));

export interface TrustView {
  paymentMethods: Array<{ label: Record<string, string>; method: string; provider: string; testMode: boolean }>;
  delivery: { minDays: number; maxDays: number; fromPrice: Money; freeOver?: Money } | null;
  returns: { days: number; demo?: boolean } | null;
  support: { email: string; hours?: Record<string, string> } | null;
}
export const getTrust = cache((locale: string) => apiGet<TrustView>('/content/trust', { locale, revalidate: 300 }));
export const getCollections = cache((locale: string) => apiGet<Array<{ slug: string; imageUrl: string | null; name: string; description?: string }>>('/content/collections', { locale, revalidate: 300 }));
