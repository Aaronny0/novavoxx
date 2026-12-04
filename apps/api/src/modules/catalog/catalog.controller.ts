import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { Locale } from '@novavox/shared';
import { Lang, MarketCode, Public } from '../../common/request-context';
import { ZQuery, ZodPipe } from '../../common/zod';
import { NotFound } from '../../common/errors';
import { PrismaService } from '../../database';
import { CategoryTreeService } from '../categories/category-tree.service';
import { PricingService } from '../pricing/pricing.service';
import { MarketsService } from '../markets/markets.service';
import { ProductsService } from './products.service';
import { productListQuery, type ProductListQuery } from './product-query';
import { SearchService } from '../search/search.service';

@ApiTags('catalog')
@Public()
@Controller()
export class CatalogController {
  constructor(
    private readonly products: ProductsService,
    private readonly tree: CategoryTreeService,
    private readonly pricing: PricingService,
    private readonly markets: MarketsService,
    private readonly prisma: PrismaService,
    private readonly searchService: SearchService,
  ) {}

  @Get('markets')
  marketsList() {
    return this.markets.list();
  }

  @Get('categories')
  @ApiQuery({ name: 'depth', required: false })
  categories(@Lang() locale: Locale, @Query('depth') depth?: string) {
    return this.tree.tree(locale, Math.min(Number(depth) || 10, 10));
  }

  @Get('categories/:slug')
  async category(@Param('slug') slug: string, @Lang() locale: Locale) {
    const c = await this.tree.bySlug(slug, locale);
    if (!c) throw NotFound('category');
    return c;
  }

  @Get('brands')
  brands() {
    return this.prisma.brand.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true, logoUrl: true } });
  }

  @Get('products')
  async list(@ZQuery(productListQuery) q: ProductListQuery, @Lang() locale: Locale, @MarketCode() market?: string) {
    return this.products.list(q, await this.pricing.context(market, locale));
  }

  @Get('products/compare')
  async compare(@Query('ids', new ZodPipe(z.string().max(400))) ids: string, @Lang() locale: Locale, @MarketCode() market?: string) {
    const list = ids.split(',').filter((s) => z.string().uuid().safeParse(s).success);
    const limitSetting = await this.prisma.setting.findUnique({ where: { key: 'compare.max' } });
    const max = Number(limitSetting?.value ?? 4);
    return { max, ...(await this.products.compare(list.slice(0, max), await this.pricing.context(market, locale))) };
  }

  @Get('products/:slug')
  async detail(@Param('slug') slug: string, @Lang() locale: Locale, @MarketCode() market?: string) {
    return this.products.detail(slug, await this.pricing.context(market, locale));
  }

  @Get('products/:id/related')
  async related(@Param('id', ParseUUIDPipe) id: string, @Lang() locale: Locale, @MarketCode() market?: string) {
    return this.products.related(id, await this.pricing.context(market, locale));
  }

  @Get('search/suggest')
  async suggest(@Query('q') q: string | undefined, @Lang() locale: Locale, @MarketCode() market?: string) {
    return this.searchService.suggest(String(q ?? '').slice(0, 120), await this.pricing.context(market, locale));
  }

  /** Données du plan de site : uniquement les contenus publiés et actifs, avec leurs slugs par langue. */
  @Get('sitemap')
  async sitemap() {
    const [products, categories, collections, pages] = await Promise.all([
      this.prisma.product.findMany({ where: { status: 'PUBLISHED', category: { status: 'ACTIVE' } }, select: { updatedAt: true, translations: { select: { locale: true, slug: true } } }, take: 50_000 }),
      this.prisma.category.findMany({ where: { status: 'ACTIVE' }, select: { updatedAt: true, translations: { select: { locale: true, slug: true } } } }),
      this.prisma.collection.findMany({ where: { status: 'ACTIVE' }, select: { slug: true, createdAt: true } }),
      this.prisma.contentPage.findMany({ where: { isPublished: true }, select: { translations: true, updatedAt: true } }),
    ]);
    const slugs = (trs: Array<{ locale: string; slug: string }>) => Object.fromEntries(trs.map((t) => [t.locale, t.slug]));
    return {
      products: products.map((p) => ({ slugs: slugs(p.translations), updatedAt: p.updatedAt })),
      categories: categories.map((c) => ({ slugs: slugs(c.translations), updatedAt: c.updatedAt })),
      collections: collections.map((c) => ({ slug: c.slug, updatedAt: c.createdAt })),
      pages: pages.map((p) => ({ slugs: Object.fromEntries(Object.entries((p.translations ?? {}) as Record<string, { slug?: string }>).filter(([, v]) => v?.slug).map(([l, v]) => [l, v.slug as string])), updatedAt: p.updatedAt })),
    };
  }
}
