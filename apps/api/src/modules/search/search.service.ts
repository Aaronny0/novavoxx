import { Inject, Injectable } from '@nestjs/common';
import { MID_RANGE_MIN_AMOUNT, normalizeSearchText, PREMIUM_MIN_AMOUNT, PREMIUM_SHOWCASE_MAX_AMOUNT } from '@novavox/shared';
import { PrismaService, type Prisma } from '../../database';
import { CategoryTreeService } from '../categories/category-tree.service';
import type { PricingContext } from '../pricing/pricing.service';
import { ProductsService } from '../catalog/products.service';
import { SEARCH_ENGINE, type SearchEngine } from './search.engine';

/** Nombre de produits par rangée (tendances, nouveautés, résultats). */
const SHELF_SIZE = 8;
/** Rayons dont les arrivages éveillent la curiosité (évite par ex. les vieux jeux d'occasion). */
const NEWS_DEPARTMENTS = ['electronica', 'electrodomesticos', 'deportes-y-ocio'];

@Injectable()
export class SearchService {
  private shelves: { at: number; trending: string[]; newest: string[] } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tree: CategoryTreeService,
    private readonly products: ProductsService,
    @Inject(SEARCH_ENGINE) private readonly engine: SearchEngine,
  ) {}

  /** Recherches populaires réelles : requêtes ayant produit des résultats sur 30 jours. */
  async popular(locale: string, limit = 6) {
    const rows = await this.prisma.searchQueryLog.groupBy({
      by: ['query'],
      where: { locale, resultCount: { gt: 0 }, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
      _count: { query: true },
      orderBy: { _count: { query: 'desc' } },
      take: limit,
    });
    return rows.map((r) => r.query);
  }

  /**
   * Produits à proposer sans attendre de saisie, un seul par rayon pour varier :
   * les plus demandés (volume de ventes) et les arrivages récents qui font envie.
   */
  private async discoveryIds() {
    if (this.shelves && Date.now() - this.shelves.at < 5 * 60_000) return this.shelves;
    const shelf = async (where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[]) =>
      (await this.prisma.product.findMany({
        where: { status: 'PUBLISHED', images: { some: {} }, ...where },
        orderBy: [...orderBy, { id: 'asc' }],
        distinct: ['categoryId'],
        take: SHELF_SIZE,
        select: { id: true },
      })).map((r) => r.id);
    const departments = (await this.tree.tree('es')).filter((c) => NEWS_DEPARTMENTS.includes(c.slug));
    const newsCategoryIds = (await Promise.all(departments.map((c) => this.tree.descendantIds(c.id)))).flat();
    const [trending, newest] = await Promise.all([
      shelf({ salesCount: { gt: 0 }, variants: { some: { status: 'PUBLISHED', priceAmount: { gte: MID_RANGE_MIN_AMOUNT } } } }, [{ salesCount: 'desc' }]),
      shelf({ categoryId: { in: newsCategoryIds }, publishedAt: { gte: new Date(Date.now() - 60 * 86_400_000) }, variants: { some: { status: 'PUBLISHED', priceAmount: { gte: PREMIUM_MIN_AMOUNT, lte: PREMIUM_SHOWCASE_MAX_AMOUNT } } } }, [{ publishedAt: 'desc' }]),
    ]);
    this.shelves = { at: Date.now(), trending, newest };
    return this.shelves;
  }

  async suggest(q: string, ctx: PricingContext) {
    const norm = normalizeSearchText(q);
    const flat: { id: string; name: string; slug: string }[] = [];
    const walk = (nodes: Awaited<ReturnType<CategoryTreeService['tree']>>) => nodes.forEach((n) => { flat.push(n); walk(n.children); });
    walk(await this.tree.tree(ctx.locale));

    const shelves = await this.discoveryIds();
    const [trending, newest, searched] = await Promise.all([
      this.products.cardsByIds(shelves.trending, ctx),
      this.products.cardsByIds(shelves.newest, ctx),
      this.popular(ctx.locale, 8),
    ]);
    // Tant que l'historique de recherche est mince, on complète avec les rayons des produits les plus vendus.
    const demanded = await this.categoryIdsOf(shelves.trending);
    const popular = [...new Set([...searched, ...demanded.flatMap((id) => flat.find((c) => c.id === id)?.name ?? [])].map((t) => t.toLowerCase()))].slice(0, 8);

    if (norm.length < 2) return { products: [], categories: [], brands: [], popular, trending, newest, didYouMean: null, isAlternative: false };

    let hits = await this.engine.search(q, { limit: SHELF_SIZE });
    let didYouMean: string | null = null;
    if (hits.length === 0) {
      hits = await this.engine.search(q, { limit: SHELF_SIZE, threshold: 0.3 });
      if (hits[0]) {
        const t = await this.prisma.productTranslation.findFirst({ where: { productId: hits[0].productId, locale: ctx.locale } });
        didYouMean = t?.name ?? null;
      }
    }
    const hitIds = hits.map((h) => h.productId);
    // Rayons dont le nom correspond, puis ceux des produits trouvés.
    const named = flat.filter((c) => normalizeSearchText(c.name).includes(norm));
    const related = (await this.categoryIdsOf(hitIds)).flatMap((id) => flat.find((c) => c.id === id) ?? []);
    const categories = [...new Map([...named, ...related].map((c) => [c.slug, { name: c.name, slug: c.slug }])).values()].slice(0, 6);
    const brands = (await this.prisma.brand.findMany({ where: { status: 'ACTIVE' }, select: { name: true, slug: true } }))
      .filter((b) => normalizeSearchText(b.name).includes(norm))
      .slice(0, 6);
    return {
      products: await this.products.cardsByIds(hitIds, ctx),
      categories,
      brands,
      popular,
      trending,
      newest,
      didYouMean,
      isAlternative: didYouMean != null,
    };
  }

  /** Rayons des produits donnés, dans le même ordre, sans doublon. */
  private async categoryIdsOf(productIds: string[]): Promise<string[]> {
    const rows = await this.prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true, categoryId: true } });
    const byId = new Map(rows.map((r) => [r.id, r.categoryId]));
    return [...new Set(productIds.flatMap((id) => byId.get(id) ?? []))];
  }
}
