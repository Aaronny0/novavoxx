import { z } from 'zod';

export const SORTS = ['relevance', 'price_asc', 'price_desc', 'newest', 'best_sellers', 'top_rated', 'promotions'] as const;
export type SortKey = (typeof SORTS)[number];

/**
 * Paramètres de liste. Les filtres d'attributs dynamiques arrivent sous la forme
 * `a.<code>=val1,val2` (options), `a.<code>=min..max` (nombres/mesures) ou `a.<code>=true` (booléens).
 */
export const productListQuery = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    pageSize: z.coerce.number().int().min(1).max(60).default(24),
    q: z.string().trim().max(120).optional(),
    category: z.string().trim().max(160).optional(),
    collection: z.string().trim().max(160).optional(),
    brand: z.string().trim().max(400).optional(),
    priceMin: z.coerce.number().int().min(0).optional(),
    priceMax: z.coerce.number().int().min(0).optional(),
    inStock: z.enum(['true', 'false']).optional(),
    ratingMin: z.coerce.number().int().min(1).max(5).optional(),
    onSale: z.enum(['true', 'false']).optional(),
    sort: z.enum(SORTS).default('relevance'),
    ids: z.string().max(4000).optional(),
  })
  .passthrough();

export type ProductListQuery = z.infer<typeof productListQuery>;

export interface AttributeFilter {
  code: string;
  options?: string[];
  min?: number;
  max?: number;
  bool?: boolean;
}

export function parseAttributeFilters(raw: Record<string, unknown>): AttributeFilter[] {
  const out: AttributeFilter[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (!key.startsWith('a.') || typeof value !== 'string') continue;
    const code = key.slice(2);
    if (!/^[a-z0-9_]{1,60}$/.test(code)) continue;
    const range = /^(-?\d+(?:\.\d+)?)?\.\.(-?\d+(?:\.\d+)?)?$/.exec(value);
    if (range) {
      out.push({ code, min: range[1] ? Number(range[1]) : undefined, max: range[2] ? Number(range[2]) : undefined });
    } else if (value === 'true' || value === 'false') {
      out.push({ code, bool: value === 'true' });
    } else {
      const options = value.split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9_-]{1,60}$/i.test(s)).slice(0, 30);
      if (options.length) out.push({ code, options });
    }
  }
  return out.slice(0, 15);
}
