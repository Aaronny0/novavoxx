import { Injectable } from '@nestjs/common';
import { pickI18n, type Locale } from '@novavox/shared';
import { PrismaService } from '../../database';
import { CategoryTreeService } from '../categories/category-tree.service';
import { ProductsService } from '../catalog/products.service';
import type { PricingContext } from '../pricing/pricing.service';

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
        return (await this.prisma.product.findMany({ where: { ...published, salesCount: { gt: 0 } }, orderBy: [{ salesCount: 'desc' }], take, select: { id: true } })).map((r) => r.id);
      case 'NEW_ARRIVALS':
        return (await this.prisma.product.findMany({ where: { ...published, publishedAt: { gte: new Date(Date.now() - 60 * 86_400_000) } }, orderBy: { publishedAt: 'desc' }, take, select: { id: true } })).map((r) => r.id);
      case 'TOP_RATED':
        return (await this.prisma.product.findMany({ where: { ...published, ratingCount: { gte: 1 } }, orderBy: [{ ratingAverage: 'desc' }, { ratingCount: 'desc' }], take, select: { id: true } })).map((r) => r.id);
      case 'TRENDING': {
        // Produits les plus consultés sur 14 jours (historique réel des consultations clients).
        const rows = await this.prisma.productView.groupBy({ by: ['productId'], where: { viewedAt: { gte: new Date(Date.now() - 14 * 86_400_000) } }, _count: { productId: true }, orderBy: { _count: { productId: 'desc' } }, take });
        return rows.map((r) => r.productId);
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
    return {
      campaigns: await this.campaigns(ctx.locale),
      categories: await this.tree.homeCategories(ctx.locale),
      // Une section vide n'est pas affichée : jamais de contenu de remplissage.
      sections: built.filter((s) => s.products.length > 0),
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

  async collections(locale: Locale) {
    const rows = await this.prisma.collection.findMany({ where: { status: 'ACTIVE' }, orderBy: { position: 'asc' } });
    return rows.map((c) => ({ slug: c.slug, imageUrl: c.imageUrl, ...pickI18n<{ name: string; description?: string }>(c.translations, locale).value }));
  }
}
