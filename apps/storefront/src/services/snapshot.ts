/**
 * Vitrine en lecture seule : quand la boutique est déployée sans API (NOVAVOX_API_MISSING),
 * les lectures sont servies depuis une capture compressée du catalogue (src/data/catalog-snapshot.json.gz),
 * enregistrée en local avec `pnpm --filter @novavox/storefront snapshot`.
 */
import { PREMIUM_MIN_AMOUNT, PREMIUM_SHOWCASE_MAX_AMOUNT } from '@novavox/shared';

type Snapshot = Record<string, unknown>;

let data: Promise<Snapshot> | null = null;
// Compressée : le JSON dépasse la limite de 100 Mo par fichier de GitHub. Lue une fois par instance.
const load = () =>
  (data ??= (async () => {
    const [{ readFile }, { gunzipSync }, { join }] = await Promise.all([import('node:fs/promises'), import('node:zlib'), import('node:path')]);
    const raw = await readFile(join(process.cwd(), 'src/data/catalog-snapshot.json.gz'));
    return JSON.parse(gunzipSync(raw).toString('utf8')) as Snapshot;
  })());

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
  if (path === '/content/home' && exact in snap) return { found: true, body: premiumHome(snap, snap[exact] as Home, locale) };
  // Tri par défaut : la liste est recalculée pour que les articles premium passent devant.
  if (path === '/products' && isDefaultSort(params) && !params.get('ids') && `${locale}:#cards` in snap) return { found: true, body: productList(snap, params, locale) };
  if (exact in snap) return { found: true, body: snap[exact] };
  if (path === '/products') return { found: true, body: productList(snap, params, locale) };
  const bare = `${locale}:${path}`;
  return bare in snap ? { found: true, body: snap[bare] } : { found: false };
}

interface Item {
  id: string;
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

const isDefaultSort = (params: URLSearchParams) => !params.get('q') && (params.get('sort') ?? 'relevance') === 'relevance';
const isPremium = (i: Item) => i.price.current.amount >= PREMIUM_MIN_AMOUNT;
const premiumFirst = <T extends Item>(items: T[]) => [...items].sort((a, b) => Number(isPremium(b)) - Number(isPremium(a)));

interface Home {
  sections: Array<{ key: string; source: string; title: string; products: Item[] }>;
}

/** Accueil capturé, précédé d'une « Sélection premium » : un article par marque, pris à intervalles réguliers dans le catalogue. */
function premiumHome(snap: Snapshot, home: Home, locale: string): Home {
  const pool = ((snap[`${locale}:#cards`] as Item[] | undefined) ?? []).filter(
    (i) => isPremium(i) && i.price.current.amount <= PREMIUM_SHOWCASE_MAX_AMOUNT && i.availability !== 'out_of_stock',
  );
  const perBrand = [...new Map(pool.map((i) => [i.brand?.slug ?? i.id, i])).values()];
  const step = Math.max(1, Math.floor(perBrand.length / 12));
  const products = perBrand.filter((_, n) => n % step === 0).slice(0, 12);
  const sections = home.sections.filter((s) => s.key !== 'premium').map((s) => ({ ...s, products: premiumFirst(s.products) }));
  if (!products.length) return { ...home, sections };
  return { ...home, sections: [{ key: 'premium', source: 'PREMIUM', title: locale === 'es' ? 'Selección premium' : 'Sélection premium', products }, ...sections] };
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Liste de produits hors capture exacte (recherche, tri, filtres) : on part du périmètre capturé
 * (catégorie, collection, promotions, sinon tout le catalogue) puis on filtre et trie en mémoire.
 */
function productList(snap: Snapshot, params: URLSearchParams, locale: string): List {
  const scope = new URLSearchParams();
  const wanted = ['category', 'collection', 'onSale'].filter((k) => params.get(k) && params.get(k) !== 'false');
  for (const k of wanted) scope.set(k, params.get(k)!);
  scope.set('pageSize', '24');
  const base = (snap[snapshotKey('/products', scope, locale)] ?? snap[`${locale}:/products?pageSize=24`] ?? { items: [], facets: [] }) as List;

  // Liste complète du catalogue, restreinte au rayon, à la collection ou aux promotions demandés.
  let items = [...((snap[`${locale}:#cards`] as Item[] | undefined) ?? base.items)];
  for (const k of wanted) {
    const ids = new Set((snap[`${locale}:#${k}:${params.get(k)}`] as string[] | undefined) ?? []);
    items = items.filter((i) => ids.has(i.id));
  }
  const q = norm(params.get('q') ?? '').trim();
  if (q) items = items.filter((i) => q.split(/\s+/).every((w) => norm(`${i.name} ${i.brand?.name ?? ''}`).includes(w)));
  const brands = params.get('brand')?.split(',').filter(Boolean);
  if (brands?.length) items = items.filter((i) => i.brand && brands.includes(i.brand.slug));
  if (params.get('inStock') === 'true') items = items.filter((i) => i.availability !== 'out_of_stock');
  const sort = params.get('sort');
  if (isDefaultSort(params)) items = premiumFirst(items);
  if (sort === 'price_asc') items.sort((a, b) => a.price.current.amount - b.price.current.amount);
  if (sort === 'price_desc') items.sort((a, b) => b.price.current.amount - a.price.current.amount);

  const pageSize = Math.min(Math.max(Number(params.get('pageSize')) || 24, 1), 100);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.max(Number(params.get('page')) || 1, 1);
  return { ...base, items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize, totalPages };
}
