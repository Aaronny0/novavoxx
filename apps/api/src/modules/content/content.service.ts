import { Injectable } from '@nestjs/common';
import { pickI18n, PREMIUM_MIN_AMOUNT, PREMIUM_SHOWCASE_MAX_AMOUNT, type Locale } from '@novavox/shared';
import { PrismaService } from '../../database';
import { CategoryTreeService } from '../categories/category-tree.service';
import { ProductsService } from '../catalog/products.service';
import type { PricingContext } from '../pricing/pricing.service';

/** Sélection d'accueil : nombre de places, et seuil des articles haut de gamme (centimes d'euro). */
const SHOWCASE_SIZE = 12;
const HIGH_END_MIN_AMOUNT = 100_000;

/** Rangée « maison et jardin » de l'accueil : un article par rayon, dans cet ordre. `name` cible un type d'article dans un rayon mixte. */
const HOME_GARDEN_PICKS: Array<{ slug: string; name?: string }> = [
  { slug: 'aspiradoras-escoba', name: 'aspirad' },
  { slug: 'herramientas-a-motor', name: 'motosierra' },
  { slug: 'planchado-y-costura', name: 'planchado' },
  { slug: 'robots-aspiradores', name: 'robot' },
  { slug: 'cafeteras', name: 'cafetera' },
  { slug: 'freidoras', name: 'freidora' },
  { slug: 'herramientas-electricas', name: 'taladro' },
  { slug: 'robots-de-cocina', name: 'robot' },
  { slug: 'microondas', name: 'microondas' },
  { slug: 'aspiradoras-de-trineo', name: 'aspirador' },
  { slug: 'barbacoas-y-planchas', name: 'barbacoa' },
  { slug: 'lavadoras', name: 'lavadora' },
];
/** Sous ce prix (centimes d'euro), on tombe surtout sur des accessoires. */
const HOME_GARDEN_MIN_AMOUNT = 5_000;

const activeWindow = (now: Date) => ({
  AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
});

/** Contenus éditoriaux administrables : annonces, campagnes (hero), sections d'accueil, pages. */
@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService, private readonly products: ProductsService, private readonly tree: CategoryTreeService) {}

  async announcements(locale: Locale) {
    const now = new Date();
    const rows = await this.prisma.announcement.findMany({ where: { isActive: true, ...activeWindow(now) }, orderBy: { position: 'asc' } });
    return rows
      .map((a) => ({ id: a.id, text: pickI18n<{ text: string }>(a.translations, locale).value?.text, linkUrl: a.linkUrl }))
      .filter((a) => a.text);
  }

  async campaigns(locale: Locale) {
    const now = new Date();
    const rows = await this.prisma.campaign.findMany({ where: { status: 'ACTIVE', ...activeWindow(now) }, orderBy: { position: 'asc' } });
    return rows.map((c) => {
      const t = pickI18n<Record<string, string>>(c.translations, locale);
      return { id: c.id, key: c.key, theme: c.theme, season: c.season, imageUrl: c.imageUrl, primaryUrl: c.primaryUrl, secondaryUrl: c.secondaryUrl, ...t.value, missingTranslation: t.missing };
    });
  }

  /** Produits d'une section selon sa source — toutes calculées sur données réelles. */
  private async sectionProductIds(s: { source: string; collectionId: string | null; productIds: string[]; maxItems: number }, ctx: PricingContext): Promise<string[]> {
    const take = Math.min(s.maxItems, 24);
    const published = { status: 'PUBLISHED' as const };
    switch (s.source) {
      case 'BEST_SELLERS':
        return this.products.premiumFirstIds({ ...published, salesCount: { gt: 0 } }, [{ salesCount: 'desc' }], 0, take);
      case 'NEW_ARRIVALS':
        // Un seul article par rayon : sinon un gros arrivage (ex. des sièges) occupe toute la rangée.
        return (await this.prisma.product.findMany({
          where: { ...published, publishedAt: { gte: new Date(Date.now() - 60 * 86_400_000) }, variants: { some: { status: 'PUBLISHED', priceAmount: { gte: PREMIUM_MIN_AMOUNT, lte: PREMIUM_SHOWCASE_MAX_AMOUNT } } } },
          orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
          distinct: ['categoryId'],
          take,
          select: { id: true },
        })).map((r) => r.id);
      case 'TOP_RATED':
        return this.products.premiumFirstIds({ ...published, ratingCount: { gte: 1 } }, [{ ratingAverage: 'desc' }, { ratingCount: 'desc' }], 0, take);
      case 'TRENDING': {
        // Produits les plus consultés sur 14 jours (historique réel des consultations clients).
        const rows = await this.prisma.productView.groupBy({ by: ['productId'], where: { viewedAt: { gte: new Date(Date.now() - 14 * 86_400_000) } }, _count: { productId: true }, orderBy: { _count: { productId: 'desc' } }, take: take * 10 });
        return this.products.premiumFirstIds({ ...published, id: { in: rows.map((r) => r.productId) } }, [{ viewCount: 'desc' }], 0, take);
      }
      case 'PROMOTIONS': {
        const list = await this.products.list({ page: 1, pageSize: take, sort: 'promotions', onSale: 'true' }, ctx);
        return list.items.map((i) => i.id);
      }
      case 'COLLECTION':
        if (!s.collectionId) return [];
        return (await this.prisma.collectionProduct.findMany({ where: { collectionId: s.collectionId, product: published }, orderBy: { position: 'asc' }, take, select: { productId: true } })).map((r) => r.productId);
      default:
        return s.productIds.slice(0, take);
    }
  }

  private async homeGardenSection(ctx: PricingContext) {
    const picks = await Promise.all(
      HOME_GARDEN_PICKS.map(async ({ slug, name }) => {
        const category = await this.tree.bySlug(slug, 'es');
        if (!category) return null;
        return this.prisma.product.findFirst({
          where: {
            status: 'PUBLISHED',
            categoryId: { in: await this.tree.descendantIds(category.node.id) },
            variants: { some: { status: 'PUBLISHED', priceAmount: { gte: HOME_GARDEN_MIN_AMOUNT } } },
            ...(name ? { translations: { some: { locale: 'es', name: { contains: name, mode: 'insensitive' as const } } } } : {}),
          },
          orderBy: [{ salesCount: 'desc' }, { ratingCount: 'desc' }, { publishedAt: 'desc' }, { id: 'asc' }],
          select: { id: true },
        });
      }),
    );
    return {
      key: 'home_garden',
      source: 'HOME_GARDEN',
      title: ctx.locale === 'es' ? 'Para tu casa y jardín' : 'Pour la maison et le jardin',
      subtitle: undefined,
      collectionSlug: undefined,
      products: await this.products.cardsByIds(picks.flatMap((p) => p?.id ?? []), ctx),
    };
  }

  async home(ctx: PricingContext) {
    const now = new Date();
    const sections = await this.prisma.homeSection.findMany({ where: { isVisible: true, ...activeWindow(now) }, orderBy: { position: 'asc' }, include: { collection: true } });
    const built = await Promise.all(
      sections.map(async (s) => {
        const t = pickI18n<{ title: string; subtitle?: string }>(s.translations, ctx.locale).value;
        const products = await this.products.cardsByIds(await this.sectionProductIds(s, ctx), ctx);
        return { key: s.key, source: s.source, title: t?.title ?? s.key, subtitle: t?.subtitle, collectionSlug: s.collection?.slug, products };
      }),
    );
    // La moitié des places va aux articles à 1 000 € et plus, qui ouvrent la rangée.
    // Un seul article par marque, pour que la sélection reste variée.
    const pickShowcase = (priceAmount: { gte: number; lt?: number }, take: number, skipBrandIds: string[] = []) =>
      this.prisma.product.findMany({
        where: { status: 'PUBLISHED', variants: { some: { status: 'PUBLISHED', priceAmount } }, ...(skipBrandIds.length ? { brandId: { notIn: skipBrandIds } } : {}) },
        orderBy: [{ salesCount: 'desc' }, { ratingCount: 'desc' }, { publishedAt: 'desc' }, { id: 'asc' }],
        distinct: ['brandId'],
        take,
        select: { id: true, brandId: true },
      });
    const highEnd = await pickShowcase({ gte: HIGH_END_MIN_AMOUNT }, SHOWCASE_SIZE / 2);
    const others = await pickShowcase({ gte: PREMIUM_MIN_AMOUNT, lt: HIGH_END_MIN_AMOUNT }, SHOWCASE_SIZE - highEnd.length, highEnd.flatMap((r) => r.brandId ?? []));
    const showcaseIds = [...highEnd, ...others].map((r) => r.id);
    const showcase = { key: 'premium', source: 'PREMIUM', title: ctx.locale === 'es' ? 'Selección premium' : 'Sélection premium', subtitle: undefined, collectionSlug: undefined, products: await this.products.cardsByIds(showcaseIds, ctx) };
    return {
      campaigns: await this.campaigns(ctx.locale),
      categories: await this.tree.homeCategories(ctx.locale),
      // Une section vide n'est pas affichée : jamais de contenu de remplissage.
      sections: [showcase, await this.homeGardenSection(ctx), ...built].filter((s) => s.products.length > 0),
      trust: await this.trust(ctx),
    };
  }

  /** Éléments de confiance strictement dérivés de la configuration effective. */
  async trust(ctx: PricingContext) {
    const delivery = await this.products.deliveryEstimate(ctx);
    const returns = await this.prisma.setting.findUnique({ where: { key: 'returns.policy' } });
    const support = await this.prisma.setting.findUnique({ where: { key: 'support.contact' } });
    return {
      paymentMethods: await this.paymentMethods(),
      delivery,
      returns: (returns?.value as { days?: number } | null) ?? null,
      support: (support?.value as Record<string, string> | null) ?? null,
    };
  }

  async paymentMethods() {
    const s = await this.prisma.setting.findUnique({ where: { key: 'payments.methods' } });
    return (s?.value as Array<{ provider: string; method: string; label: Record<string, string>; testMode: boolean }> | null) ?? [];
  }

  /** Résolution par slug (toutes langues) ou par clé stable (liens du pied de page indépendants de la langue). */
  async page(slug: string, locale: Locale) {
    const pages = await this.prisma.contentPage.findMany({ where: { isPublished: true } });
    for (const p of pages) {
      const t = pickI18n<{ slug: string; title: string; body: string }>(p.translations, locale);
      const all = p.translations as Record<string, { slug: string }>;
      if (p.key === slug || t.value?.slug === slug || Object.values(all).some((x) => x?.slug === slug)) {
        return { key: p.key, ...t.value, slugs: Object.fromEntries(Object.entries(all).map(([l, x]) => [l, x.slug])), updatedAt: p.updatedAt, missingTranslation: t.missing };
      }
    }
    return null;
  }

  /** Actualités, uniquement dans la langue du visiteur. Hors production, les brouillons sont visibles (relecture locale). */
  private visibleArticles(locale: Locale) {
    return process.env.NODE_ENV === 'production' ? { locale, status: 'PUBLISHED' as const } : { locale, status: { not: 'ARCHIVED' as const } };
  }

  async articles(page: number, locale: Locale) {
    const pageSize = 24;
    const where = this.visibleArticles(locale);
    const [total, rows] = await Promise.all([
      this.prisma.article.count({ where }),
      this.prisma.article.findMany({ where, orderBy: [{ publishedAt: 'desc' }, { slug: 'asc' }], skip: (page - 1) * pageSize, take: pageSize, select: { slug: true, title: true, imageUrl: true, publishedAt: true, status: true } }),
    ]);
    return { items: rows, page, totalPages: Math.max(1, Math.ceil(total / pageSize)), total };
  }

  article(slug: string, locale: Locale) {
    return this.prisma.article.findFirst({ where: { slug, ...this.visibleArticles(locale) }, select: { slug: true, title: true, body: true, imageUrl: true, publishedAt: true, status: true } });
  }

  async collections(locale: Locale) {
    const rows = await this.prisma.collection.findMany({ where: { status: 'ACTIVE' }, orderBy: { position: 'asc' } });
    return rows.map((c) => ({ slug: c.slug, imageUrl: c.imageUrl, ...pickI18n<{ name: string; description?: string }>(c.translations, locale).value }));
  }
}
