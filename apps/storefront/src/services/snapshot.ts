/**
 * Vitrine en lecture seule : quand la boutique est déployée sans API (NOVAVOX_API_MISSING),
 * les lectures sont servies depuis une capture du catalogue (src/data/catalog-snapshot.json),
 * enregistrée en local avec `pnpm --filter @novavox/storefront snapshot`.
 */
type Snapshot = Record<string, unknown>;

let data: Promise<Snapshot> | null = null;
const load = () => (data ??= import('@/data/catalog-snapshot.json').then((m) => (m.default ?? m) as Snapshot));

/** Paramètres qui ne changent pas la réponse capturée (la langue fait partie de la clé). */
const IGNORED = new Set(['locale', 'market']);

export function snapshotKey(path: string, params: URLSearchParams, locale: string): string {
  const rest = [...params.entries()].filter(([k]) => !IGNORED.has(k)).sort(([a], [b]) => a.localeCompare(b));
  const qs = new URLSearchParams(rest).toString();
  return `${locale}:${path}${qs ? `?${qs}` : ''}`;
}

/** Réponse capturée : clé exacte, sinon même chemin sans paramètres. Les listes de produits sont recalculées. */
export async function snapshotLookup(path: string, params: URLSearchParams, locale: string): Promise<{ found: true; body: unknown } | { found: false }> {
  const snap = await load();
  const exact = snapshotKey(path, params, locale);
  if (exact in snap) return { found: true, body: snap[exact] };
  if (path === '/products') return { found: true, body: productList(snap, params, locale) };
  const bare = `${locale}:${path}`;
  return bare in snap ? { found: true, body: snap[bare] } : { found: false };
}

interface Item {
  name: string;
  brand?: { slug: string; name: string } | null;
  availability?: string;
  price: { current: { amount: number } };
}
interface List {
  items: Item[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: unknown[];
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Liste de produits hors capture exacte (recherche, tri, filtres) : on part du périmètre capturé
 * (catégorie, collection, promotions, sinon tout le catalogue) puis on filtre et trie en mémoire.
 */
function productList(snap: Snapshot, params: URLSearchParams, locale: string): List {
  const scope = new URLSearchParams();
  for (const k of ['category', 'collection', 'onSale']) if (params.get(k)) scope.set(k, params.get(k)!);
  scope.set('pageSize', '24');
  const base = (snap[snapshotKey('/products', scope, locale)] ?? snap[`${locale}:/products?pageSize=24`] ?? { items: [], facets: [] }) as List;

  let items = [...base.items];
  const q = norm(params.get('q') ?? '').trim();
  if (q) items = items.filter((i) => q.split(/\s+/).every((w) => norm(`${i.name} ${i.brand?.name ?? ''}`).includes(w)));
  const brands = params.get('brand')?.split(',').filter(Boolean);
  if (brands?.length) items = items.filter((i) => i.brand && brands.includes(i.brand.slug));
  if (params.get('inStock') === 'true') items = items.filter((i) => i.availability !== 'out_of_stock');
  const sort = params.get('sort');
  if (sort === 'price_asc') items.sort((a, b) => a.price.current.amount - b.price.current.amount);
  if (sort === 'price_desc') items.sort((a, b) => b.price.current.amount - a.price.current.amount);

  return { ...base, items, total: items.length, page: 1, pageSize: 24, totalPages: 1 };
}
