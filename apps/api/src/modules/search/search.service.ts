import { Inject, Injectable } from '@nestjs/common';
import { normalizeSearchText } from '@novavox/shared';
import { PrismaService } from '../../database';
import { CategoryTreeService } from '../categories/category-tree.service';
import type { PricingContext } from '../pricing/pricing.service';
import { ProductsService } from '../catalog/products.service';
import { SEARCH_ENGINE, type SearchEngine } from './search.engine';

@Injectable()
export class SearchService {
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

  async suggest(q: string, ctx: PricingContext) {
    const norm = normalizeSearchText(q);
    if (norm.length < 2) return { products: [], categories: [], brands: [], popular: await this.popular(ctx.locale), didYouMean: null };
    let hits = await this.engine.search(q, { limit: 6 });
    let didYouMean: string | null = null;
    if (hits.length === 0) {
      hits = await this.engine.search(q, { limit: 3, threshold: 0.15 });
      if (hits[0]) {
        const t = await this.prisma.productTranslation.findFirst({ where: { productId: hits[0].productId, locale: ctx.locale } });
        didYouMean = t?.name ?? null;
      }
    }
    const flat: { id: string; name: string; slug: string }[] = [];
    const walk = (nodes: Awaited<ReturnType<CategoryTreeService['tree']>>) => nodes.forEach((n) => { flat.push(n); walk(n.children); });
    walk(await this.tree.tree(ctx.locale));
    const categories = flat.filter((c) => normalizeSearchText(c.name).includes(norm)).slice(0, 4).map((c) => ({ name: c.name, slug: c.slug }));
    const brands = (await this.prisma.brand.findMany({ where: { status: 'ACTIVE' }, select: { name: true, slug: true } }))
      .filter((b) => normalizeSearchText(b.name).includes(norm))
      .slice(0, 4);
    return {
      products: await this.products.cardsByIds(hits.map((h) => h.productId), ctx),
      categories,
      brands,
      popular: await this.popular(ctx.locale),
      didYouMean,
      isAlternative: didYouMean != null,
    };
  }
}
