import { Injectable } from '@nestjs/common';
import { convertAmount, pickI18n, type Locale, type ShippingOptionView } from '@novavox/shared';
import { PrismaService } from '../../database';
import { MarketsService, type ResolvedMarket } from '../markets/markets.service';

export interface ShippingQuote extends ShippingOptionView {
  amount: number;
  currency: string;
  snapshot: Record<string, unknown>;
}

/** Livraison : uniquement les zones et méthodes réellement configurées (jamais de livraison fictive). */
@Injectable()
export class ShippingService {
  constructor(private readonly prisma: PrismaService, private readonly markets: MarketsService) {}

  async quotes(market: ResolvedMarket, countryCode: string | undefined, amountAfterDiscount: number, currency: string, locale: Locale, freeShipping: boolean): Promise<ShippingQuote[]> {
    const methods = await this.prisma.shippingMethod.findMany({
      where: {
        status: 'ACTIVE',
        zone: { marketId: market.id, status: 'ACTIVE', ...(countryCode ? { countryCodes: { has: countryCode.toUpperCase() } } : {}) },
      },
      orderBy: [{ position: 'asc' }, { priceAmount: 'asc' }],
    });
    const out: ShippingQuote[] = [];
    for (const m of methods) {
      const rate = m.currency === currency ? null : await this.markets.rate(m.currency, currency);
      const conv = (v: number) => (rate ? convertAmount(v, m.currency, currency, rate.rate) : v);
      const freeOver = m.freeOverAmount != null ? conv(m.freeOverAmount) : null;
      // La promotion « livraison offerte » ne couvre que le mode standard : l’express reste payant.
      const isFree = (freeShipping && m.code === 'standard') || (freeOver != null && amountAfterDiscount >= freeOver);
      const amount = isFree ? 0 : conv(m.priceAmount);
      const name = pickI18n<{ name: string }>(m.translations, locale).value?.name ?? m.code;
      out.push({
        id: m.id, name, carrier: m.carrier, minDays: m.minDays, maxDays: m.maxDays, isFree,
        price: { amount, currency }, amount, currency,
        snapshot: { id: m.id, code: m.code, name, carrier: m.carrier, minDays: m.minDays, maxDays: m.maxDays, amount, currency, isFree, trackingUrlTemplate: m.trackingUrlTemplate },
      });
    }
    return out;
  }
}
