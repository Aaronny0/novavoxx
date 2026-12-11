import { Inject, Injectable } from '@nestjs/common';
import { pickI18n, MID_RANGE_MIN_AMOUNT, PREMIUM_MIN_AMOUNT, type Availability, type FacetView, type Locale, type ProductCardView, type ProductDetailView, type ProductListView, type VariantView } from '@novavox/shared';
import { PrismaService, Prisma } from '../../database';
import { NotFound } from '../../common/errors';
import { paginate } from '../../common/pagination';
import { CategoryTreeService } from '../categories/category-tree.service';
import { PricingService, type PricingContext } from '../pricing/pricing.service';
import { itemDiscount } from '../pricing/pricing.engine';
import { SEARCH_ENGINE, type SearchEngine } from '../search/search.engine';
import { parseAttributeFilters, type AttributeFilter, type ProductListQuery } from './product-query';

const IN_MEMORY_SORT_CAP = 2000;
const FACET_BASE_CAP = 5000;

type CardRow = Prisma.ProductGetPayload<{
  include: {
    translations: true;
    brand: true;
    images: true;
    variants: { include: { inventory: true } };
  };
}>;

function cardInclude(locale: Locale) {
  return {
    translations: { where: { locale: { in: [locale, 'fr'] } } },
    brand: true,
    images: { orderBy: { position: 'asc' as const }, take: 2 },
    variants: {
      where: { status: 'PUBLISHED' as const },
      orderBy: [{ isDefault: 'desc' as const }, { position: 'asc' as const }],
      include: { inventory: true },
    },
  } satisfies Prisma.ProductInclude;
}

export function availabilityOf(
  variants: Array<{ inventory: { quantity: number; reserved: number; alertThreshold: number } | null; fulfillmentMode?: string | null }>,
  productMode: string,
): { availability: Availability; available: number } {
  const available = variants.reduce((s, v) => s + Math.max(0, (v.inventory?.quantity ?? 0) - (v.inventory?.reserved ?? 0)), 0);
  if (available > 0) {
    const threshold = Math.max(...variants.map((v) => v.inventory?.alertThreshold ?? 0), 0);
    return { availability: available <= threshold ? 'low_stock' : 'in_stock', available };
  }
  if (productMode === 'MADE_TO_ORDER' || productMode === 'DROPSHIP' || productMode === 'HYBRID') return { availability: 'made_to_order', available: 0 };
  return { availability: 'out_of_stock', available: 0 };
}

function translation<T extends { locale: string }>(list: T[], locale: Locale): { t: T | undefined; missing: boolean } {
  const t = list.find((x) => x.locale === locale);
  return t ? { t, missing: false } : { t: list.find((x) => x.locale === 'fr') ?? list[0], missing: true };
}

function altOf(alt: unknown, locale: Locale, fallback: string) {
  return pickI18n<string>(alt, locale).value ?? fallback;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tree: CategoryTreeService,
    private readonly pricing: PricingService,
    @Inject(SEARCH_ENGINE) private readonly search: SearchEngine,
  ) {}

  // ─────────────────────────────── CARTES ───────────────────────────────

  async toCards(rows: CardRow[], ctx: PricingContext): Promise<ProductCardView[]> {
    return Promise.all(
      rows.map(async (p) => {
        const { t } = translation(p.translations, ctx.locale);
        const name = t?.name ?? p.reference;
        // Variante la moins chère après remises : prix "à partir de".
        let best: { variant: (typeof p.variants)[number]; effective: number } | undefined;
        const path = await this.tree.ancestorIds(p.categoryId);
        for (const v of p.variants) {
          const d = itemDiscount({ productId: p.id, categoryPath: path, unitPrice: v.priceAmount, quantity: 1 }, ctx.promos, ctx.catalogCurrency);
          const eff = v.priceAmount - d.unitDiscount;
          if (!best || eff < best.effective) best = { variant: v, effective: eff };
        }
        const priceVariant = best?.variant ?? p.variants[0];
        const price = await this.pricing.priceView(ctx, p.id, p.categoryId, priceVariant?.priceAmount ?? 0);
        const [img1, img2] = p.images;
        const defaultVariant = p.variants.find((v) => v.isDefault) ?? p.variants[0];
        return {
          id: p.id,
          slug: t?.slug ?? p.reference,
          name,
          brand: p.brand ? { name: p.brand.name, slug: p.brand.slug } : undefined,
          image: img1 ? { url: img1.url, alt: altOf(img1.alt, ctx.locale, name) } : undefined,
          secondaryImage: img2 ? { url: img2.url, alt: altOf(img2.alt, ctx.locale, name) } : undefined,
          price,
          rating: { average: Math.round(p.ratingAverage * 10) / 10, count: p.ratingCount },
          availability: availabilityOf(p.variants, p.fulfillmentMode).availability,
          defaultVariantId: p.variants.length === 1 ? defaultVariant?.id : undefined,
          variantCount: p.variants.length,
          isDemo: p.isDemo,
        };
      }),
    );
  }

  async cardsByIds(ids: string[], ctx: PricingContext): Promise<ProductCardView[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.product.findMany({ where: { id: { in: ids }, status: 'PUBLISHED' }, include: cardInclude(ctx.locale) });
    const order = new Map(ids.map((id, i) => [id, i]));
    rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    return this.toCards(rows, ctx);
  }

  // ─────────────────────────────── LISTE ────────────────────────────────

  private async attributeWhere(filters: AttributeFilter[]): Promise<Prisma.ProductWhereInput[]> {
    if (filters.length === 0) return [];
    const attrs = await this.prisma.attribute.findMany({ where: { code: { in: filters.map((f) => f.code) } } });
    const byCode = new Map(attrs.map((a) => [a.code, a]));
    const clauses: Prisma.ProductWhereInput[] = [];
    for (const f of filters) {
      const a = byCode.get(f.code);
      if (!a) continue;
      let value: Prisma.AttributeValueWhereInput | null = null;
      if (f.options) value = { attributeId: a.id, option: { code: { in: f.options } } };
      else if (f.bool !== undefined) value = { attributeId: a.id, valueBoolean: f.bool };
      else if (f.min !== undefined || f.max !== undefined) value = { attributeId: a.id, valueNumber: { gte: f.min, lte: f.max } };
      if (value) clauses.push({ OR: [{ values: { some: value } }, { variants: { some: { status: 'PUBLISHED', values: { some: value } } } }] });
    }
    return clauses;
  }

  private async onSaleIds(ctx: PricingContext): Promise<string[]> {
    const productIds = new Set<string>();
    const categoryIds = new Set<string>();
    for (const p of ctx.promos) {
      if (p.code || p.type === 'FREE_SHIPPING' || p.minQuantity) continue;
      if (p.scope === 'PRODUCT') p.productIds.forEach((id) => productIds.add(id));
      if (p.scope === 'CATEGORY') for (const c of p.categoryIds) (await this.tree.descendantIds(c)).forEach((id) => categoryIds.add(id));
    }
    if (categoryIds.size) {
      const rows = await this.prisma.product.findMany({ where: { categoryId: { in: [...categoryIds] }, status: 'PUBLISHED' }, select: { id: true } });
      rows.forEach((r) => productIds.add(r.id));
    }
    return [...productIds];
  }

  async list(query: ProductListQuery, ctx: PricingContext): Promise<ProductListView & { didYouMean?: string; category?: unknown }> {
    const base: Prisma.ProductWhereInput[] = [{ status: 'PUBLISHED' }];
    let categoryId: string | undefined;
    let hits: Map<string, number> | undefined;
    let didYouMean: string | undefined;

    if (query.category) {
      const cat = await this.tree.bySlug(query.category, ctx.locale);
      if (!cat) throw NotFound('category');
      categoryId = cat.node.id;
      base.push({ categoryId: { in: await this.tree.descendantIds(cat.node.id) } });
    }
    if (query.collection) base.push({ collections: { some: { collection: { slug: query.collection, status: 'ACTIVE' } } } });
    if (query.brand) base.push({ brand: { slug: { in: query.brand.split(',').slice(0, 30) } } });
    if (query.ids) base.push({ id: { in: query.ids.split(',').filter((s) => /^[0-9a-f-]{36}$/i.test(s)).slice(0, 100) } });
    if (query.q) {
      let found = await this.search.search(query.q, { limit: IN_MEMORY_SORT_CAP });
      if (found.length === 0) {
        // Correction : on relâche le seuil pour proposer une alternative.
        const loose = await this.search.search(query.q, { limit: 1, threshold: 0.15 });
        if (loose[0]) {
          const t = await this.prisma.productTranslation.findFirst({ where: { productId: loose[0].productId, locale: ctx.locale } });
          didYouMean = t?.name;
        }
      }
      hits = new Map(found.map((h) => [h.productId, h.score]));
      base.push({ id: { in: [...hits.keys()] } });
      void this.prisma.searchQueryLog.create({ data: { query: query.q.slice(0, 120).toLowerCase(), locale: ctx.locale, resultCount: found.length } }).catch(() => undefined);
      found = [];
    }

    // Filtres "secondaires" (ceux qui ne définissent pas la base des facettes).
    const refine: Prisma.ProductWhereInput[] = [];
    const toCatalog = (v: number) => Math.round(v / (ctx.displayRate || 1));
    if (query.priceMin !== undefined || query.priceMax !== undefined) {
      refine.push({ variants: { some: { status: 'PUBLISHED', priceAmount: { gte: query.priceMin !== undefined ? toCatalog(query.priceMin) : undefined, lte: query.priceMax !== undefined ? toCatalog(query.priceMax) : undefined } } } });
    }
    if (query.inStock === 'true') {
      refine.push({
        OR: [
          { variants: { some: { status: 'PUBLISHED', inventory: { quantity: { gt: this.prisma.inventory.fields.reserved } } } } },
          { fulfillmentMode: { in: ['MADE_TO_ORDER', 'DROPSHIP', 'HYBRID'] } },
        ],
      });
    }
    if (query.ratingMin) refine.push({ ratingAverage: { gte: query.ratingMin }, ratingCount: { gt: 0 } });
    if (query.onSale === 'true') refine.push({ id: { in: await this.onSaleIds(ctx) } });
    const attrFilters = parseAttributeFilters(query as Record<string, unknown>);
    refine.push(...(await this.attributeWhere(attrFilters)));

    const where: Prisma.ProductWhereInput = { AND: [...base, ...refine] };
    const total = await this.prisma.product.count({ where });
    const { page, pageSize } = query;

    let pageIds: string[];
    const needsMemorySort = query.sort === 'price_asc' || query.sort === 'price_desc' || query.sort === 'promotions' || (query.sort === 'relevance' && hits);
    if (needsMemorySort) {
      // Au-delà du plafond, on présélectionne par prix en base : sinon les extrêmes du tri manquent.
      let candidates = where;
      if ((query.sort === 'price_asc' || query.sort === 'price_desc') && total > IN_MEMORY_SORT_CAP) {
        const cheapestVariant = await this.prisma.productVariant.groupBy({
          by: ['productId'],
          where: { status: 'PUBLISHED', product: where },
          orderBy: [{ _min: { priceAmount: query.sort === 'price_asc' ? 'asc' : 'desc' } }, { productId: 'asc' }],
          take: IN_MEMORY_SORT_CAP,
        });
        candidates = { id: { in: cheapestVariant.map((v) => v.productId) } };
      }
      const light = await this.prisma.product.findMany({
        where: candidates,
        take: IN_MEMORY_SORT_CAP,
        select: { id: true, categoryId: true, salesCount: true, variants: { where: { status: 'PUBLISHED' }, select: { priceAmount: true } } },
      });
      const scored = await Promise.all(
        light.map(async (p) => {
          const path = await this.tree.ancestorIds(p.categoryId);
          let min = Number.POSITIVE_INFINITY;
          let disc = 0;
          for (const v of p.variants) {
            const d = itemDiscount({ productId: p.id, categoryPath: path, unitPrice: v.priceAmount, quantity: 1 }, ctx.promos, ctx.catalogCurrency);
            min = Math.min(min, v.priceAmount - d.unitDiscount);
            disc = Math.max(disc, v.priceAmount ? d.unitDiscount / v.priceAmount : 0);
          }
          return { id: p.id, price: min, disc, sales: p.salesCount, score: hits?.get(p.id) ?? 0 };
        }),
      );
      const cmp: Record<string, (a: (typeof scored)[number], b: (typeof scored)[number]) => number> = {
        price_asc: (a, b) => a.price - b.price,
        price_desc: (a, b) => b.price - a.price,
        promotions: (a, b) => b.disc - a.disc || b.sales - a.sales,
        relevance: (a, b) => b.score - a.score || b.sales - a.sales,
      };
      scored.sort(cmp[query.sort] ?? cmp['relevance']);
      pageIds = scored.slice((page - 1) * pageSize, page * pageSize).map((s) => s.id);
    } else {
      // Hors tri par prix, les articles les plus chers passent devant (voir premiumFirstIds).
      const orderBy: Prisma.ProductOrderByWithRelationInput[] =
        query.sort === 'newest' ? [{ publishedAt: 'desc' }]
        : query.sort === 'best_sellers' ? [{ salesCount: 'desc' }, { publishedAt: 'desc' }]
        : query.sort === 'top_rated' ? [{ ratingAverage: 'desc' }, { ratingCount: 'desc' }]
        : [{ salesCount: 'desc' }, { ratingCount: 'desc' }, { publishedAt: 'desc' }];
      pageIds = await this.premiumFirstIds(where, orderBy, (page - 1) * pageSize, pageSize);
    }

    const items = await this.cardsByIds(pageIds, ctx);
    const facets = await this.facets({ AND: base }, categoryId, ctx);
    return { ...paginate(items, total, page, pageSize), facets, didYouMean };
  }

  /** Identifiants paginés par palier de prix (premium, milieu de gamme, petits prix), chaque palier trié par `orderBy`. */
  async premiumFirstIds(where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[], skip: number, take: number): Promise<string[]> {
    const atLeast = (amount: number): Prisma.ProductWhereInput => ({ variants: { some: { status: 'PUBLISHED', priceAmount: { gte: amount } } } });
    const tiers: Prisma.ProductWhereInput[] = [
      atLeast(PREMIUM_MIN_AMOUNT),
      { AND: [atLeast(MID_RANGE_MIN_AMOUNT), { NOT: atLeast(PREMIUM_MIN_AMOUNT) }] },
      { NOT: atLeast(MID_RANGE_MIN_AMOUNT) },
    ];
    const ids: string[] = [];
    let offset = skip;
    for (const tier of tiers) {
      if (ids.length >= take) break;
      const tierWhere: Prisma.ProductWhereInput = { AND: [where, tier] };
      const count = await this.prisma.product.count({ where: tierWhere });
      if (offset < count) {
        const rows = await this.prisma.product.findMany({ where: tierWhere, orderBy: [...orderBy, { id: 'asc' }], skip: offset, take: take - ids.length, select: { id: true } });
        ids.push(...rows.map((r) => r.id));
      }
      offset = Math.max(0, offset - count);
    }
    return ids;
  }

  // ────────────────────────────── FACETTES ──────────────────────────────

  private async facets(baseWhere: Prisma.ProductWhereInput, categoryId: string | undefined, ctx: PricingContext): Promise<FacetView[]> {
    const baseRows = await this.prisma.product.findMany({ where: baseWhere, select: { id: true, brandId: true }, take: FACET_BASE_CAP });
    const ids = baseRows.map((r) => r.id);
    if (ids.length === 0) return [];
    const facets: FacetView[] = [];

    // Marques
    const brandCounts = new Map<string, number>();
    for (const r of baseRows) if (r.brandId) brandCounts.set(r.brandId, (brandCounts.get(r.brandId) ?? 0) + 1);
    if (brandCounts.size) {
      const brands = await this.prisma.brand.findMany({ where: { id: { in: [...brandCounts.keys()] } }, orderBy: { name: 'asc' } });
      facets.push({
        code: 'brand', name: ctx.locale === 'es' ? 'Marca' : 'Marque', type: 'options',
        options: brands.map((b) => ({ value: b.slug, label: b.name, count: brandCounts.get(b.id) ?? 0 })),
      });
    }

    // Prix (bornes réelles, devise d'affichage)
    const agg = await this.prisma.productVariant.aggregate({ where: { productId: { in: ids }, status: 'PUBLISHED' }, _min: { priceAmount: true }, _max: { priceAmount: true } });
    if (agg._min.priceAmount != null && agg._max.priceAmount != null) {
      facets.push({ code: 'price', name: ctx.locale === 'es' ? 'Precio' : 'Prix', type: 'range', min: this.pricing.display(ctx, agg._min.priceAmount), max: this.pricing.display(ctx, agg._max.priceAmount), unit: ctx.displayCurrency });
    }

    // Attributs filtrables de la catégorie et de ses ancêtres
    if (categoryId) {
      const path = await this.tree.ancestorIds(categoryId);
      const links = await this.prisma.categoryAttribute.findMany({
        where: { categoryId: { in: path }, attribute: { isFilterable: true } },
        include: { attribute: { include: { translations: true, options: { include: { translations: true }, orderBy: { position: 'asc' } } } } },
      });
      const attrs = [...new Map(links.map((l) => [l.attributeId, l.attribute])).values()].sort((a, b) => a.position - b.position);
      if (attrs.length) {
        const counts = await this.prisma.$queryRaw<{ attributeId: string; optionId: string | null; bool: boolean | null; cnt: bigint; min: Prisma.Decimal | null; max: Prisma.Decimal | null }[]>(Prisma.sql`
          SELECT av."attributeId", av."optionId", av."valueBoolean" AS bool,
                 COUNT(DISTINCT COALESCE(av."productId", v."productId")) AS cnt,
                 MIN(av."valueNumber") AS min, MAX(av."valueNumber") AS max
          FROM attribute_values av
          LEFT JOIN product_variants v ON v.id = av."variantId"
          WHERE av."attributeId" = ANY(${attrs.map((a) => a.id)}::uuid[])
            AND COALESCE(av."productId", v."productId") = ANY(${ids}::uuid[])
          GROUP BY av."attributeId", av."optionId", av."valueBoolean"
        `);
        for (const a of attrs) {
          const name = a.translations.find((t) => t.locale === ctx.locale)?.name ?? a.translations[0]?.name ?? a.code;
          const rows = counts.filter((c) => c.attributeId === a.id);
          if (rows.length === 0) continue;
          if (a.dataType === 'OPTION' || a.dataType === 'MULTI_OPTION') {
            const options = a.options
              .map((o) => ({ value: o.code, label: o.translations.find((t) => t.locale === ctx.locale)?.label ?? o.code, swatch: o.swatch ?? undefined, count: Number(rows.find((r) => r.optionId === o.id)?.cnt ?? 0) }))
              .filter((o) => o.count > 0);
            if (options.length) facets.push({ code: a.code, name, type: 'options', options });
          } else if (a.dataType === 'NUMBER' || a.dataType === 'MEASURE') {
            const mins = rows.map((r) => (r.min != null ? Number(r.min) : Infinity));
            const maxs = rows.map((r) => (r.max != null ? Number(r.max) : -Infinity));
            facets.push({ code: a.code, name, type: 'range', unit: a.unit ?? undefined, min: Math.min(...mins), max: Math.max(...maxs) });
          } else if (a.dataType === 'BOOLEAN') {
            const yes = Number(rows.find((r) => r.bool === true)?.cnt ?? 0);
            if (yes > 0) facets.push({ code: a.code, name, type: 'boolean', options: [{ value: 'true', label: name, count: yes }] });
          }
        }
      }
    }
    return facets;
  }

  // ─────────────────────────────── DÉTAIL ───────────────────────────────

  async detail(slug: string, ctx: PricingContext): Promise<ProductDetailView> {
    const tr = await this.prisma.productTranslation.findFirst({
      where: { slug, product: { status: 'PUBLISHED' } },
      orderBy: { locale: ctx.locale === 'fr' ? 'asc' : 'desc' },
      select: { productId: true },
    });
    if (!tr) throw NotFound('product');
    const p = await this.prisma.product.findUniqueOrThrow({
      where: { id: tr.productId },
      include: {
        translations: true,
        brand: true,
        images: { orderBy: { position: 'asc' } },
        values: { include: { attribute: { include: { translations: true } }, option: { include: { translations: true } } } },
        variants: {
          where: { status: 'PUBLISHED' },
          orderBy: [{ isDefault: 'desc' }, { position: 'asc' }],
          include: {
            inventory: true,
            images: { select: { id: true } },
            values: { include: { attribute: { include: { translations: true } }, option: { include: { translations: true } } } },
          },
        },
      },
    });
    const { t, missing } = translation(p.translations, ctx.locale);
    const name = t?.name ?? p.reference;
    const label = (trs: { locale: string; name?: string; label?: string }[], fb: string) => {
      const x = trs.find((y) => y.locale === ctx.locale) ?? trs[0];
      return (x?.name ?? x?.label ?? fb) as string;
    };
    const formatValue = (v: (typeof p.values)[number]): { text: string; raw: string | number | boolean | null } => {
      if (v.option) return { text: label(v.option.translations, v.option.code), raw: v.option.code };
      if (v.valueBoolean != null) return { text: v.valueBoolean ? (ctx.locale === 'es' ? 'Sí' : 'Oui') : ctx.locale === 'es' ? 'No' : 'Non', raw: v.valueBoolean };
      if (v.valueNumber != null) {
        const n = Number(v.valueNumber);
        return { text: `${new Intl.NumberFormat(ctx.locale).format(n)}${v.attribute.unit ? ` ${v.attribute.unit}` : ''}`, raw: n };
      }
      if (v.valueDate) return { text: new Intl.DateTimeFormat(ctx.locale, { dateStyle: 'medium' }).format(v.valueDate), raw: v.valueDate.toISOString() };
      const i18n = pickI18n<string>(v.valueI18n, ctx.locale).value;
      return { text: i18n ?? v.valueText ?? '', raw: i18n ?? v.valueText ?? null };
    };

    // Axes de variantes (ex. couleur, taille)
    const axes = new Map<string, { code: string; name: string; position: number; options: Map<string, { value: string; label: string; swatch?: string }> }>();
    const variants: VariantView[] = [];
    for (const v of p.variants) {
      const vAxes: VariantView['axes'] = {};
      for (const val of v.values) {
        const code = val.attribute.code;
        const f = formatValue(val as never);
        const value = val.option?.code ?? String(f.raw);
        vAxes[code] = { value, label: f.text };
        const axis = axes.get(code) ?? { code, name: label(val.attribute.translations, code), position: val.attribute.position, options: new Map() };
        axis.options.set(value, { value, label: f.text, swatch: val.option?.swatch ?? undefined });
        axes.set(code, axis);
      }
      const avail = availabilityOf([v], v.fulfillmentMode ?? p.fulfillmentMode);
      variants.push({
        id: v.id,
        sku: v.sku,
        price: await this.pricing.priceView(ctx, p.id, p.categoryId, v.priceAmount),
        availability: avail.availability,
        availableQuantity: avail.available,
        axes: vAxes,
        imageIds: v.images.map((i) => i.id),
      });
    }

    const distributionRows = await this.prisma.review.groupBy({ by: ['rating'], where: { productId: p.id, status: 'APPROVED' }, _count: { _all: true } });
    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of distributionRows) distribution[r.rating] = r._count._all;

    const delivery = await this.deliveryEstimate(ctx);

    return {
      id: p.id,
      reference: p.reference,
      slug: t?.slug ?? slug,
      slugs: Object.fromEntries(p.translations.map((x) => [x.locale, x.slug])),
      name,
      shortDescription: t?.shortDescription ?? undefined,
      description: t?.description ?? undefined,
      seoTitle: t?.seoTitle ?? undefined,
      seoDescription: t?.seoDescription ?? undefined,
      brand: p.brand ? { name: p.brand.name, slug: p.brand.slug } : undefined,
      category: await this.tree.nameAndSlug(p.categoryId, ctx.locale),
      breadcrumb: await this.tree.breadcrumb(p.categoryId, ctx.locale),
      images: p.images.map((i) => ({ id: i.id, url: i.url, kind: i.kind, alt: altOf(i.alt, ctx.locale, name), variantId: i.variantId ?? undefined })),
      variants,
      variantAxes: [...axes.values()].sort((a, b) => a.position - b.position).map((a) => ({ code: a.code, name: a.name, options: [...a.options.values()] })),
      attributes: p.values
        .sort((a, b) => a.attribute.position - b.attribute.position)
        .map((v) => {
          const f = formatValue(v);
          return { code: v.attribute.code, name: label(v.attribute.translations, v.attribute.code), dataType: v.attribute.dataType, unit: v.attribute.unit ?? undefined, value: f.text, raw: f.raw };
        }),
      rating: { average: Math.round(p.ratingAverage * 10) / 10, count: p.ratingCount, distribution },
      delivery,
      isDemo: p.isDemo,
      missingTranslation: missing,
    };
  }

  /** Estimation basée uniquement sur les méthodes de livraison réellement configurées pour le marché. */
  async deliveryEstimate(ctx: PricingContext) {
    const methods = await this.prisma.shippingMethod.findMany({ where: { status: 'ACTIVE', zone: { marketId: ctx.market.id, status: 'ACTIVE' } } });
    if (methods.length === 0) return null;
    const cheapest = methods.reduce((a, b) => (a.priceAmount <= b.priceAmount ? a : b));
    const free = methods.filter((m) => m.freeOverAmount != null).map((m) => m.freeOverAmount!) ;
    return {
      minDays: Math.min(...methods.map((m) => m.minDays)),
      maxDays: Math.max(...methods.map((m) => m.maxDays)),
      fromPrice: { amount: cheapest.priceAmount, currency: cheapest.currency },
      freeOver: free.length ? { amount: Math.min(...free), currency: cheapest.currency } : undefined,
    };
  }

  async related(productId: string, ctx: PricingContext) {
    const p = await this.prisma.product.findUnique({ where: { id: productId }, select: { categoryId: true, brandId: true } });
    if (!p) throw NotFound('product');
    const similar = await this.prisma.product.findMany({
      where: { status: 'PUBLISHED', categoryId: p.categoryId, id: { not: productId } },
      orderBy: [{ salesCount: 'desc' }, { ratingAverage: 'desc' }],
      take: 8,
      include: cardInclude(ctx.locale),
    });
    const complementary = p.brandId
      ? await this.prisma.product.findMany({
          where: { status: 'PUBLISHED', brandId: p.brandId, categoryId: { not: p.categoryId } },
          orderBy: { salesCount: 'desc' },
          take: 8,
          include: cardInclude(ctx.locale),
        })
      : [];
    return { similar: await this.toCards(similar, ctx), complementary: await this.toCards(complementary, ctx) };
  }

  /** Comparateur : produits + attributs comparables alignés (exigence 10). */
  async compare(ids: string[], ctx: PricingContext) {
    const cards = await this.cardsByIds(ids, ctx);
    const values = await this.prisma.attributeValue.findMany({
      where: { productId: { in: ids }, attribute: { isComparable: true } },
      include: { attribute: { include: { translations: true } }, option: { include: { translations: true } } },
    });
    const products = await this.prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, categoryId: true } });
    const rows = new Map<string, { code: string; name: string; position: number; values: Record<string, string> }>();
    for (const v of values) {
      const row = rows.get(v.attribute.code) ?? { code: v.attribute.code, name: v.attribute.translations.find((t) => t.locale === ctx.locale)?.name ?? v.attribute.code, position: v.attribute.position, values: {} };
      const text = v.option
        ? (v.option.translations.find((t) => t.locale === ctx.locale)?.label ?? v.option.code)
        : v.valueNumber != null ? `${new Intl.NumberFormat(ctx.locale).format(Number(v.valueNumber))}${v.attribute.unit ? ` ${v.attribute.unit}` : ''}`
        : v.valueBoolean != null ? (v.valueBoolean ? '✓' : '—')
        : (pickI18n<string>(v.valueI18n, ctx.locale).value ?? v.valueText ?? '');
      row.values[v.productId!] = text;
      rows.set(v.attribute.code, row);
    }
    const attributes = [...rows.values()]
      .sort((a, b) => a.position - b.position)
      .map((r) => ({ ...r, differs: new Set(ids.map((id) => r.values[id] ?? '')).size > 1 }));
    const families = new Set((await Promise.all(products.map((p) => this.tree.ancestorIds(p.categoryId)))).map((path) => path[path.length - 1]));
    return { products: cards, attributes, mixedFamilies: families.size > 1 };
  }
}
