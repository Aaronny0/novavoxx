import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { convertAmount, type CartView, type Locale } from '@novavox/shared';
import { PrismaService, Prisma } from '../../database';
import { AppError, NotFound } from '../../common/errors';
import { randomToken, sha256 } from '../../common/crypto';
import { baseCookie, CART_COOKIE } from '../auth/cookies';
import { CategoryTreeService } from '../categories/category-tree.service';
import { PricingService, rulesIn, type PricingContext } from '../pricing/pricing.service';
import { priceOrder, taxFor, allocate, type PromoRule, type OrderPricingResult } from '../pricing/pricing.engine';
import { availabilityOf } from '../catalog/products.service';
import { ShippingService } from '../shipping/shipping.service';
import { MarketsService } from '../markets/markets.service';

const MAX_QTY = 999;

const cartInclude = {
  items: {
    orderBy: { addedAt: 'asc' },
    include: {
      variant: {
        include: {
          inventory: true,
          values: { include: { attribute: { include: { translations: true } }, option: { include: { translations: true } } } },
          images: { take: 1, orderBy: { position: 'asc' } },
          product: { include: { translations: true, images: { take: 1, orderBy: { position: 'asc' } } } },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

export type CartWithItems = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

export interface PricedCart {
  cart: CartWithItems;
  currency: string;
  pricing: OrderPricingResult;
  codePromo?: PromoRule;
  codeError?: string;
  lineTax: number[];
  orderDiscountByLine: number[];
  taxTotal: number;
  taxIncluded: boolean;
}

export interface CartOwner { userId?: string; token?: string }

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly tree: CategoryTreeService,
    private readonly shipping: ShippingService,
    private readonly markets: MarketsService,
  ) {}

  // ─────────────────────────── identification ───────────────────────────

  async find(owner: CartOwner): Promise<CartWithItems | null> {
    if (owner.userId) return this.prisma.cart.findFirst({ where: { userId: owner.userId, status: 'ACTIVE' }, include: cartInclude, orderBy: { updatedAt: 'desc' } });
    if (owner.token) return this.prisma.cart.findFirst({ where: { tokenHash: sha256(owner.token), status: 'ACTIVE', userId: null }, include: cartInclude });
    return null;
  }

  byId(id: string): Promise<CartWithItems> {
    return this.prisma.cart.findUniqueOrThrow({ where: { id }, include: cartInclude });
  }

  async getOrCreate(owner: CartOwner, ctx: PricingContext, res: Response): Promise<CartWithItems> {
    const existing = await this.find(owner);
    if (existing) {
      if (existing.marketId !== ctx.market.id) {
        return this.prisma.cart.update({ where: { id: existing.id }, data: { marketId: ctx.market.id, currency: ctx.chargeCurrency }, include: cartInclude });
      }
      return existing;
    }
    if (owner.userId) {
      return this.prisma.cart.create({ data: { userId: owner.userId, marketId: ctx.market.id, currency: ctx.chargeCurrency }, include: cartInclude });
    }
    const token = randomToken();
    res.cookie(CART_COOKIE, token, { ...baseCookie(), maxAge: 60 * 86_400_000 });
    return this.prisma.cart.create({ data: { tokenHash: sha256(token), marketId: ctx.market.id, currency: ctx.chargeCurrency }, include: cartInclude });
  }

  /** Fusionne le panier invité dans le panier du compte après connexion (quantités additionnées, plafonnées). */
  async mergeGuestCart(userId: string, token: string | undefined, res: Response) {
    if (!token) return;
    const guest = await this.prisma.cart.findFirst({ where: { tokenHash: sha256(token), status: 'ACTIVE', userId: null }, include: { items: true } });
    res.clearCookie(CART_COOKIE, baseCookie());
    if (!guest) return;
    await this.prisma.$transaction(async (tx) => {
      let target = await tx.cart.findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } });
      if (!target) {
        await tx.cart.update({ where: { id: guest.id }, data: { userId, tokenHash: null } });
        return;
      }
      for (const item of guest.items) {
        const cur = await tx.cartItem.findUnique({ where: { cartId_variantId: { cartId: target.id, variantId: item.variantId } } });
        await tx.cartItem.upsert({
          where: { cartId_variantId: { cartId: target.id, variantId: item.variantId } },
          create: { cartId: target.id, variantId: item.variantId, quantity: Math.min(item.quantity, MAX_QTY) },
          update: { quantity: Math.min((cur?.quantity ?? 0) + item.quantity, MAX_QTY) },
        });
      }
      if (!target.promotionCode && guest.promotionCode) target = await tx.cart.update({ where: { id: target.id }, data: { promotionCode: guest.promotionCode } });
      await tx.cart.update({ where: { id: guest.id }, data: { status: 'MERGED', tokenHash: null } });
    });
  }

  // ───────────────────────────── mutations ─────────────────────────────

  async addItem(cart: CartWithItems, variantId: string, quantity: number) {
    const variant = await this.prisma.productVariant.findUnique({ where: { id: variantId }, include: { product: true, inventory: true } });
    if (!variant || variant.status !== 'PUBLISHED' || variant.product.status !== 'PUBLISHED') throw new AppError('cart.variant_unavailable', 'Cette variante n’est pas disponible', 409);
    const current = cart.items.find((i) => i.variantId === variantId)?.quantity ?? 0;
    const target = Math.min(current + quantity, MAX_QTY);
    const avail = availabilityOf([{ inventory: variant.inventory, fulfillmentMode: variant.fulfillmentMode }], variant.fulfillmentMode ?? variant.product.fulfillmentMode);
    if (avail.availability === 'out_of_stock') throw new AppError('stock.out_of_stock', 'Produit en rupture de stock', 409);
    if (avail.availability !== 'made_to_order' && target > avail.available) {
      throw new AppError('stock.insufficient', 'Quantité demandée supérieure au stock disponible', 409, { available: avail.available });
    }
    await this.prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId } },
      create: { cartId: cart.id, variantId, quantity: target },
      update: { quantity: target },
    });
    await this.prisma.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
  }

  async setQuantity(cart: CartWithItems, variantId: string, quantity: number) {
    const item = cart.items.find((i) => i.variantId === variantId);
    if (!item) throw NotFound('cart_item');
    if (quantity === 0) {
      await this.prisma.cartItem.delete({ where: { cartId_variantId: { cartId: cart.id, variantId } } });
      return;
    }
    const v = item.variant;
    const avail = availabilityOf([{ inventory: v.inventory, fulfillmentMode: v.fulfillmentMode }], v.fulfillmentMode ?? v.product.fulfillmentMode);
    if (avail.availability !== 'made_to_order' && quantity > avail.available) {
      throw new AppError('stock.insufficient', 'Quantité demandée supérieure au stock disponible', 409, { available: avail.available });
    }
    await this.prisma.cartItem.update({ where: { cartId_variantId: { cartId: cart.id, variantId } }, data: { quantity } });
  }

  async setPromotionCode(cart: CartWithItems, code: string | null, ctx: PricingContext, userId?: string) {
    if (code) {
      const promo = await this.findCodePromotion(code, userId, ctx.locale);
      if (!promo) throw new AppError('promotion.invalid_code', 'Code promotionnel invalide ou expiré', 422);
    }
    await this.prisma.cart.update({ where: { id: cart.id }, data: { promotionCode: code } });
  }

  /** Promotion à code valide à l'heure serveur (dates, statut, limites globale et par client). */
  async findCodePromotion(code: string, userId: string | undefined, locale: Locale, email?: string): Promise<PromoRule | null> {
    const now = new Date();
    const p = await this.prisma.promotion.findFirst({
      where: { code: code.toUpperCase(), status: 'ACTIVE', startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      include: { products: { select: { productId: true } }, categories: { select: { categoryId: true } } },
    });
    if (!p) return null;
    if (p.usageLimit != null && p.usageCount >= p.usageLimit) return null;
    if (p.usageLimitPerUser != null && (userId || email)) {
      const used = await this.prisma.promotionRedemption.count({ where: { promotionId: p.id, OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])] } });
      if (used >= p.usageLimitPerUser) return null;
    }
    return this.pricing.toRule(p, locale);
  }

  // ───────────────────────────── calcul ─────────────────────────────

  /**
   * Prix serveur d'un panier dans une devise donnée (affichage ou débit).
   * Toute somme exposée ou facturée provient de cette fonction — jamais du navigateur.
   */
  async price(cart: CartWithItems, ctx: PricingContext, currency: string, rate: number, userId?: string, email?: string): Promise<PricedCart> {
    const lines = cart.items.filter((i) => i.variant.status === 'PUBLISHED' && i.variant.product.status === 'PUBLISHED');
    const inputs = await Promise.all(
      lines.map(async (i) => ({
        productId: i.variant.productId,
        categoryPath: await this.tree.ancestorIds(i.variant.product.categoryId),
        unitPrice: convertAmount(i.variant.priceAmount, ctx.catalogCurrency, currency, rate),
        quantity: i.quantity,
      })),
    );
    const autos = rulesIn(ctx.promos, ctx.catalogCurrency, currency, rate);
    let codePromo: PromoRule | undefined;
    let codeError: string | undefined;
    if (cart.promotionCode) {
      const found = await this.findCodePromotion(cart.promotionCode, userId, ctx.locale, email);
      if (found) codePromo = rulesIn([found], ctx.catalogCurrency, currency, rate)[0];
      else codeError = 'promotion.invalid_code';
    }
    const pricing = priceOrder(inputs, autos, currency, codePromo);
    if (pricing.codeError) codeError = pricing.codeError;

    const afterItem = pricing.lines.map((l) => l.lineSubtotal - l.lineDiscount);
    const orderDiscountByLine = allocate(pricing.orderDiscount, afterItem);
    const lineTax = pricing.lines.map((l, idx) => {
      const taxCategory = lines[idx]!.variant.product.taxCategory;
      return taxFor(afterItem[idx]! - orderDiscountByLine[idx]!, this.markets.taxRate(ctx.market, taxCategory), ctx.market.pricesIncludeTax);
    });
    return {
      cart: { ...cart, items: lines },
      currency,
      pricing,
      codePromo: pricing.orderPromo === codePromo || pricing.freeShippingPromo === codePromo ? codePromo : undefined,
      codeError,
      lineTax,
      orderDiscountByLine,
      taxTotal: lineTax.reduce((a, b) => a + b, 0),
      taxIncluded: ctx.market.pricesIncludeTax,
    };
  }

  async view(cart: CartWithItems, ctx: PricingContext, userId?: string): Promise<CartView & { chargeTotal?: { amount: number; currency: string } }> {
    const priced = await this.price(cart, ctx, ctx.displayCurrency, ctx.displayRate, userId);
    const { pricing } = priced;
    const after = pricing.subtotal - pricing.discountTotal;
    const quotes = await this.shipping.quotes(ctx.market, undefined, after, ctx.displayCurrency, ctx.locale, pricing.freeShipping);
    const cheapest = quotes.length ? quotes.reduce((a, b) => (a.amount <= b.amount ? a : b)) : null;
    const shippingTax = cheapest ? taxFor(cheapest.amount, this.markets.taxRate(ctx.market, 'standard'), ctx.market.pricesIncludeTax) : 0;
    const tax = priced.taxTotal + shippingTax;
    const total = after + (cheapest?.amount ?? 0) + (ctx.market.pricesIncludeTax ? 0 : tax);
    const money = (amount: number) => ({ amount, currency: ctx.displayCurrency });

    const lines = priced.cart.items.map((i, idx) => {
      const l = pricing.lines[idx]!;
      const p = i.variant.product;
      const t = p.translations.find((x) => x.locale === ctx.locale) ?? p.translations[0];
      const avail = availabilityOf([{ inventory: i.variant.inventory, fulfillmentMode: i.variant.fulfillmentMode }], i.variant.fulfillmentMode ?? p.fulfillmentMode);
      const label = i.variant.values
        .map((v) => v.option?.translations.find((x) => x.locale === ctx.locale)?.label ?? v.option?.code ?? v.valueText)
        .filter(Boolean)
        .join(' · ');
      const img = i.variant.images[0] ?? p.images[0];
      const issue =
        avail.availability === 'out_of_stock' ? ('out_of_stock' as const)
        : avail.availability !== 'made_to_order' && i.quantity > avail.available ? ('insufficient_stock' as const)
        : undefined;
      return {
        variantId: i.variantId,
        productId: p.id,
        slug: t?.slug ?? p.reference,
        name: t?.name ?? p.reference,
        variantLabel: label || undefined,
        sku: i.variant.sku,
        image: img ? { url: img.url, alt: t?.name ?? '' } : undefined,
        quantity: i.quantity,
        unitPrice: money(l.unitPrice - l.unitDiscount),
        originalUnitPrice: l.unitDiscount > 0 ? money(l.unitPrice) : undefined,
        lineTotal: money(l.lineSubtotal - l.lineDiscount),
        availableQuantity: avail.availability === 'made_to_order' ? MAX_QTY : avail.available,
        issue,
      };
    });
    const removed = cart.items.length - priced.cart.items.length;
    const applied: CartView['appliedPromotions'] = [];
    const byPromo = new Map<string, { label: string; amount: number }>();
    pricing.lines.forEach((l) => l.itemPromos.forEach((p) => {
      const cur = byPromo.get(p.id) ?? { label: p.label, amount: 0 };
      cur.amount += Math.round(l.lineDiscount / l.itemPromos.length);
      byPromo.set(p.id, cur);
    }));
    byPromo.forEach((v) => applied.push({ label: v.label, amount: money(v.amount) }));
    if (pricing.orderPromo) applied.push({ label: pricing.orderPromo.label, amount: money(pricing.orderDiscount) });

    let chargeTotal: { amount: number; currency: string } | undefined;
    if (ctx.chargeCurrency !== ctx.displayCurrency) {
      const charged = await this.price(cart, ctx, ctx.chargeCurrency, ctx.chargeRate, userId);
      const a = charged.pricing.subtotal - charged.pricing.discountTotal;
      chargeTotal = { amount: a + (ctx.market.pricesIncludeTax ? 0 : charged.taxTotal), currency: ctx.chargeCurrency };
    }

    return {
      id: cart.id,
      currency: ctx.displayCurrency,
      lines,
      itemCount: lines.reduce((s, l) => s + l.quantity, 0),
      subtotal: money(pricing.subtotal),
      discount: money(pricing.discountTotal),
      shippingEstimate: cheapest ? money(cheapest.amount) : null,
      tax: money(tax),
      taxIncluded: ctx.market.pricesIncludeTax,
      total: money(total),
      promotionCode: cart.promotionCode ?? undefined,
      appliedPromotions: applied,
      promotionError: priced.codeError,
      hasIssues: lines.some((l) => l.issue) || removed > 0,
      chargeTotal,
    };
  }
}
