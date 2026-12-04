import { Injectable } from '@nestjs/common';
import { convertAmount, pickI18n, type Locale, type PriceView } from '@novavox/shared';
import { PrismaService } from '../../database';
import { MarketsService, type ResolvedMarket } from '../markets/markets.service';
import { CategoryTreeService } from '../categories/category-tree.service';
import { itemDiscount, type PromoRule } from './pricing.engine';

export interface PricingContext {
  market: ResolvedMarket;
  locale: Locale;
  catalogCurrency: string;
  /** Devise et taux d'affichage. */
  displayCurrency: string;
  displayRate: number;
  /** Devise et taux de débit réel. */
  chargeCurrency: string;
  chargeRate: number;
  rateSnapshot: { id: string; base: string; quote: string; rate: number; effectiveAt: string; source: string } | null;
  promos: PromoRule[];
}

/**
 * Calcul serveur de tous les prix exposés. Les prix du catalogue sont dans la devise de référence ;
 * les remises automatiques sont appliquées ici, puis la conversion éventuelle vers la devise du marché.
 */
@Injectable()
export class PricingService {
  private promoCache: { at: number; rules: PromoRule[]; locale: string } | null = null;

  constructor(private readonly prisma: PrismaService, private readonly markets: MarketsService, private readonly tree: CategoryTreeService) {}

  invalidate() {
    this.promoCache = null;
  }

  async context(marketCode: string | undefined, locale: Locale): Promise<PricingContext> {
    const market = await this.markets.resolve(marketCode);
    const catalogCurrency = await this.markets.catalogCurrency();
    const display = await this.markets.rate(catalogCurrency, market.displayCurrency);
    const charge = await this.markets.rate(catalogCurrency, market.transactionCurrency);
    return {
      market,
      locale,
      catalogCurrency,
      displayCurrency: market.displayCurrency,
      displayRate: display?.rate ?? 1,
      chargeCurrency: market.transactionCurrency,
      chargeRate: charge?.rate ?? 1,
      rateSnapshot: charge ? { id: charge.id, base: charge.base, quote: charge.quote, rate: charge.rate, effectiveAt: charge.effectiveAt.toISOString(), source: charge.source } : null,
      promos: await this.activePromotions(locale),
    };
  }

  /** Promotions actives à l'instant serveur. */
  async activePromotions(locale: Locale): Promise<PromoRule[]> {
    if (this.promoCache && this.promoCache.locale === locale && Date.now() - this.promoCache.at < 15_000) return this.promoCache.rules;
    const now = new Date();
    const rows = await this.prisma.promotion.findMany({
      where: { status: 'ACTIVE', startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      include: { products: { select: { productId: true } }, categories: { select: { categoryId: true } } },
    });
    const rules = rows
      .filter((p) => p.usageLimit == null || p.usageCount < p.usageLimit)
      .map((p) => this.toRule(p, locale));
    this.promoCache = { at: Date.now(), rules, locale };
    return rules;
  }

  toRule(
    p: { id: string; name: string; translations: unknown; type: PromoRule['type']; scope: PromoRule['scope']; value: number; currency: string | null; stackable: boolean; priority: number; minSubtotal: number | null; minQuantity: number | null; endsAt: Date | null; code: string | null; products: { productId: string }[]; categories: { categoryId: string }[] },
    locale: Locale,
  ): PromoRule {
    const t = pickI18n<{ label?: string }>(p.translations, locale).value;
    return {
      id: p.id, label: t?.label ?? p.name, type: p.type, scope: p.scope, value: p.value, currency: p.currency,
      productIds: new Set(p.products.map((x) => x.productId)), categoryIds: new Set(p.categories.map((x) => x.categoryId)),
      stackable: p.stackable, priority: p.priority, minSubtotal: p.minSubtotal, minQuantity: p.minQuantity, endsAt: p.endsAt, code: p.code,
    };
  }

  /** Convertit un montant catalogue vers la devise d'affichage. */
  display(ctx: PricingContext, amount: number) {
    return convertAmount(amount, ctx.catalogCurrency, ctx.displayCurrency, ctx.displayRate);
  }
  charge(ctx: PricingContext, amount: number) {
    return convertAmount(amount, ctx.catalogCurrency, ctx.chargeCurrency, ctx.chargeRate);
  }

  /** Prix unitaire affiché d'une variante (quantité 1). */
  async priceView(ctx: PricingContext, productId: string, categoryId: string, basePrice: number): Promise<PriceView> {
    const path = await this.tree.ancestorIds(categoryId);
    const d = itemDiscount({ productId, categoryPath: path, unitPrice: basePrice, quantity: 1 }, ctx.promos, ctx.catalogCurrency);
    const current = this.display(ctx, basePrice - d.unitDiscount);
    const view: PriceView = {
      current: { amount: current, currency: ctx.displayCurrency },
      isConverted: ctx.displayCurrency !== ctx.chargeCurrency,
      chargeCurrency: ctx.chargeCurrency,
      taxIncluded: ctx.market.pricesIncludeTax,
    };
    if (d.unitDiscount > 0) {
      const promo = d.promos[0]!;
      view.original = { amount: this.display(ctx, basePrice), currency: ctx.displayCurrency };
      view.discountPercent = Math.round((d.unitDiscount / basePrice) * 100);
      view.promotionLabel = promo.label;
      if (promo.endsAt) view.promotionEndsAt = promo.endsAt.toISOString();
    }
    return view;
  }
}

/** Exprime les seuils et montants fixes des promotions dans la devise cible (taux identifié). */
export function rulesIn(rules: PromoRule[], from: string, to: string, rate: number): PromoRule[] {
  if (from === to) return rules;
  const c = (v: number | null | undefined) => (v == null ? v : convertAmount(v, from, to, rate));
  return rules.map((r) => ({
    ...r,
    value: r.type === 'FIXED_AMOUNT' && (!r.currency || r.currency === from) ? (c(r.value) as number) : r.value,
    currency: r.type === 'FIXED_AMOUNT' && (!r.currency || r.currency === from) ? to : r.currency,
    minSubtotal: c(r.minSubtotal),
  }));
}
