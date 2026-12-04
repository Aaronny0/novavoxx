import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type { CheckoutInput, Locale } from '@novavox/shared';
import { PrismaService, Prisma } from '../../database';
import { AppError } from '../../common/errors';
import { randomToken, sha256 } from '../../common/crypto';
import { CartService, type CartOwner } from '../cart/cart.service';
import { PricingService } from '../pricing/pricing.service';
import { ShippingService } from '../shipping/shipping.service';
import { InventoryService } from '../inventory/inventory.service';
import { PaymentsService } from '../payments/payments.service';
import { MarketsService } from '../markets/markets.service';
import { taxFor } from '../pricing/pricing.engine';
import { MailService } from '../mail/mail.service';

const RESERVATION_MINUTES = 30;

function orderNumber() {
  const d = new Date();
  const ymd = `${d.getUTCFullYear().toString().slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return `NV-${ymd}-${randomInt(100000, 999999)}`;
}

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly carts: CartService,
    private readonly pricing: PricingService,
    private readonly shipping: ShippingService,
    private readonly inventory: InventoryService,
    private readonly payments: PaymentsService,
    private readonly markets: MarketsService,
    private readonly mail: MailService,
  ) {}

  /** Options de livraison réellement configurées pour un pays du marché courant. */
  async shippingOptions(owner: CartOwner, countryCode: string, locale: Locale, marketCode?: string) {
    const ctx = await this.pricing.context(marketCode, locale);
    if (!ctx.market.countryCodes.includes(countryCode.toUpperCase())) {
      return { available: false, reason: 'market.country_not_served', options: [] };
    }
    const cart = await this.carts.find(owner);
    if (!cart || cart.items.length === 0) return { available: false, reason: 'cart.empty', options: [] };
    const priced = await this.carts.price(cart, ctx, ctx.chargeCurrency, ctx.chargeRate, owner.userId);
    const after = priced.pricing.subtotal - priced.pricing.discountTotal;
    const options = await this.shipping.quotes(ctx.market, countryCode, after, ctx.chargeCurrency, locale, priced.pricing.freeShipping);
    return { available: options.length > 0, reason: options.length ? undefined : 'shipping.no_method', options: options.map(({ snapshot: _s, ...o }) => o) };
  }

  /**
   * Création de commande (idempotente par clé) : prix recalculés, stock réservé atomiquement,
   * code promo consommé sous garde, instantané complet, puis initialisation du paiement.
   */
  async placeOrder(input: CheckoutInput, owner: CartOwner, idempotencyKey: string, marketCode?: string) {
    const existing = await this.prisma.order.findUnique({ where: { idempotencyKey } });
    if (existing) {
      if (existing.userId && existing.userId !== owner.userId) throw new AppError('checkout.idempotency_conflict', 'Clé d’idempotence déjà utilisée', 409);
      return { orderNumber: existing.orderNumber, replay: true, payment: existing.status === 'PENDING_PAYMENT' ? await this.payments.activeOrInitiate(existing.id, input.paymentProvider) : null };
    }

    const ctx = await this.pricing.context(marketCode, input.locale);
    const market = ctx.market;
    const country = input.shippingAddress.countryCode.toUpperCase();
    if (!market.countryCodes.includes(country)) throw new AppError('market.country_not_served', 'Ce pays n’est pas desservi par ce marché', 422);
    this.payments.provider(input.paymentProvider);

    const cart = await this.carts.find(owner);
    if (!cart || cart.items.length === 0) throw new AppError('cart.empty', 'Votre panier est vide', 422);
    if (cart.items.some((i) => i.variant.status !== 'PUBLISHED' || i.variant.product.status !== 'PUBLISHED')) {
      throw new AppError('cart.has_unavailable', 'Certains articles ne sont plus disponibles', 409);
    }

    const currency = ctx.chargeCurrency;
    const priced = await this.carts.price(cart, ctx, currency, ctx.chargeRate, owner.userId, input.email);
    if (cart.promotionCode && !priced.codePromo) throw new AppError(priced.codeError ?? 'promotion.invalid_code', 'Le code promotionnel n’est plus valide', 409);
    const after = priced.pricing.subtotal - priced.pricing.discountTotal;
    const quotes = await this.shipping.quotes(market, country, after, currency, input.locale, priced.pricing.freeShipping);
    const ship = quotes.find((q) => q.id === input.shippingMethodId);
    if (!ship) throw new AppError('shipping.method_invalid', 'Mode de livraison indisponible pour cette adresse', 422);

    const shippingTax = taxFor(ship.amount, this.markets.taxRate(market, 'standard'), market.pricesIncludeTax);
    const taxTotal = priced.taxTotal + shippingTax;
    const total = after + ship.amount + (market.pricesIncludeTax ? 0 : taxTotal);
    const guestToken = owner.userId ? null : randomToken();
    const number = orderNumber();
    const promos = [
      ...new Map(priced.pricing.lines.flatMap((l) => l.itemPromos).map((p) => [p.id, p])).values(),
      ...(priced.pricing.orderPromo ? [priced.pricing.orderPromo] : []),
      ...(priced.pricing.freeShippingPromo ? [priced.pricing.freeShippingPromo] : []),
    ];

    const order = await this.prisma.$transaction(async (tx) => {
      // Réservation dans un ordre déterministe (évite les interblocages).
      const sorted = [...priced.cart.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
      for (const i of sorted) await this.inventory.reserve(tx, i.variantId, i.quantity, number);

      if (priced.codePromo) {
        const n = await tx.$executeRaw(Prisma.sql`UPDATE promotions SET "usageCount" = "usageCount" + 1 WHERE id = ${priced.codePromo.id}::uuid AND ("usageLimit" IS NULL OR "usageCount" < "usageLimit")`);
        if (n !== 1) throw new AppError('promotion.exhausted', 'Ce code promotionnel a atteint sa limite d’utilisation', 409);
      }

      const created = await tx.order.create({
        data: {
          orderNumber: number,
          userId: owner.userId ?? null,
          email: input.email,
          marketId: market.id,
          locale: input.locale,
          currency,
          subtotal: priced.pricing.subtotal,
          discountTotal: priced.pricing.discountTotal,
          shippingTotal: ship.amount,
          taxTotal,
          total,
          pricesIncludeTax: market.pricesIncludeTax,
          customerSnapshot: { email: input.email, firstName: input.shippingAddress.firstName, lastName: input.shippingAddress.lastName, phone: input.shippingAddress.phone },
          shippingAddress: input.shippingAddress as Prisma.InputJsonValue,
          billingAddress: (input.billingAddress ?? input.shippingAddress) as Prisma.InputJsonValue,
          shippingMethod: ship.snapshot as Prisma.InputJsonValue,
          promotionsSnapshot: promos.map((p) => ({ id: p.id, label: p.label, type: p.type, scope: p.scope, value: p.value, code: p.code })) as Prisma.InputJsonValue,
          exchangeRateSnapshot: (ctx.rateSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
          guestTokenHash: guestToken ? sha256(guestToken) : null,
          idempotencyKey,
          reservationExpiresAt: new Date(Date.now() + RESERVATION_MINUTES * 60_000),
          lines: {
            create: priced.cart.items.map((i, idx) => {
              const l = priced.pricing.lines[idx]!;
              const p = i.variant.product;
              const t = p.translations.find((x) => x.locale === input.locale) ?? p.translations[0];
              const variantLabel = i.variant.values.map((v) => v.option?.translations.find((x) => x.locale === input.locale)?.label ?? v.option?.code ?? v.valueText).filter(Boolean).join(' · ');
              const lineTotal = l.lineSubtotal - l.lineDiscount - priced.orderDiscountByLine[idx]!;
              return {
                productId: p.id,
                variantId: i.variantId,
                sku: i.variant.sku,
                name: t?.name ?? p.reference,
                variantLabel: variantLabel || null,
                imageUrl: (i.variant.images[0] ?? p.images[0])?.url ?? null,
                productSnapshot: { reference: p.reference, slug: t?.slug, taxCategory: p.taxCategory, catalogPrice: i.variant.priceAmount, catalogCurrency: ctx.catalogCurrency, attributes: i.variant.values.map((v) => ({ code: v.attribute.code, value: v.option?.code ?? v.valueText })) },
                unitPrice: l.unitPrice,
                unitDiscount: l.unitDiscount,
                quantity: i.quantity,
                taxAmount: priced.lineTax[idx]!,
                total: lineTotal,
              };
            }),
          },
          history: { create: { toStatus: 'PENDING_PAYMENT', source: 'SYSTEM', note: 'Commande créée' } },
        },
      });

      if (priced.codePromo) {
        await tx.promotionRedemption.create({ data: { promotionId: priced.codePromo.id, orderId: created.id, userId: owner.userId ?? null, email: input.email, amount: priced.pricing.orderDiscount } });
      }
      await tx.cart.update({ where: { id: cart.id }, data: { status: 'CONVERTED' } });
      return created;
    });

    const payment = await this.payments.initiate(order.id, input.paymentProvider);
    // Accusé de réception avec lien de suivi (invité : lien porteur du jeton, seul moyen d'accès sans compte).
    await this.mail.send(input.email, 'order_received', input.locale, {
      orderNumber: order.orderNumber,
      url: this.mail.localizedLink(input.locale, 'orderTracking', `/${order.orderNumber}`, guestToken ? { token: guestToken } : undefined),
    });
    return { orderNumber: order.orderNumber, guestToken, payment, total: { amount: total, currency } };
  }
}
