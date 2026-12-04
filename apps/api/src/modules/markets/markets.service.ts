import { Injectable } from '@nestjs/common';
import type { MarketView } from '@novavox/shared';
import { PrismaService } from '../../database';
import { AppError } from '../../common/errors';

export interface ResolvedMarket {
  id: string;
  code: string;
  name: string;
  countryCodes: string[];
  displayCurrency: string;
  transactionCurrency: string;
  defaultLocale: string;
  locales: string[];
  timezone: string;
  pricesIncludeTax: boolean;
  isDefault: boolean;
  taxRates: Map<string, number>;
}

export interface RateInfo { rate: number; base: string; quote: string; effectiveAt: Date; source: string; id: string }

const TTL = 30_000;

/** Marchés, devises et taux de change. Résultats mis en cache quelques secondes. */
@Injectable()
export class MarketsService {
  private cache: { at: number; markets: ResolvedMarket[]; catalogCurrency: string } | null = null;
  constructor(private readonly prisma: PrismaService) {}

  invalidate() {
    this.cache = null;
  }

  private async load() {
    if (this.cache && Date.now() - this.cache.at < TTL) return this.cache;
    const [rows, setting] = await Promise.all([
      this.prisma.market.findMany({ where: { status: 'ACTIVE' }, include: { taxRates: true }, orderBy: { name: 'asc' } }),
      this.prisma.setting.findUnique({ where: { key: 'catalog.currency' } }),
    ]);
    const markets = rows.map<ResolvedMarket>((m) => ({
      id: m.id, code: m.code, name: m.name, countryCodes: m.countryCodes, displayCurrency: m.displayCurrency,
      transactionCurrency: m.transactionCurrency, defaultLocale: m.defaultLocale, locales: m.locales, timezone: m.timezone,
      pricesIncludeTax: m.pricesIncludeTax, isDefault: m.isDefault,
      taxRates: new Map(m.taxRates.map((t) => [t.taxCategory, t.rateBps])),
    }));
    this.cache = { at: Date.now(), markets, catalogCurrency: (setting?.value as string) ?? 'EUR' };
    return this.cache;
  }

  async catalogCurrency() {
    return (await this.load()).catalogCurrency;
  }

  async list(): Promise<MarketView[]> {
    return (await this.load()).markets.map((m) => ({
      code: m.code, name: m.name, countryCodes: m.countryCodes, displayCurrency: m.displayCurrency,
      transactionCurrency: m.transactionCurrency, locales: m.locales, defaultLocale: m.defaultLocale, isDefault: m.isDefault,
    }));
  }

  /** Résout le marché demandé ; retombe sur le marché par défaut. Erreur explicite si aucun marché n'est configuré. */
  async resolve(code?: string): Promise<ResolvedMarket> {
    const { markets } = await this.load();
    const found = (code && markets.find((m) => m.code === code)) || markets.find((m) => m.isDefault) || markets[0];
    if (!found) throw new AppError('market.none_configured', 'Aucun marché commercial n’est configuré', 503);
    return found;
  }

  async byId(id: string) {
    const { markets } = await this.load();
    const m = markets.find((x) => x.id === id);
    if (!m) throw new AppError('market.inactive', 'Ce marché n’est plus disponible', 409);
    return m;
  }

  /** Taux identifié et daté le plus récent (déjà effectif) ; null si même devise. Erreur si non configuré. */
  async rate(base: string, quote: string): Promise<RateInfo | null> {
    if (base === quote) return null;
    const r = await this.prisma.exchangeRate.findFirst({
      where: { base, quote, effectiveAt: { lte: new Date() } },
      orderBy: { effectiveAt: 'desc' },
    });
    if (!r) throw new AppError('currency.rate_missing', `Aucun taux de change ${base}/${quote} configuré`, 503);
    return { id: r.id, rate: Number(r.rate), base, quote, effectiveAt: r.effectiveAt, source: r.source };
  }

  taxRate(market: ResolvedMarket, taxCategory: string) {
    return market.taxRates.get(taxCategory) ?? market.taxRates.get('standard') ?? 0;
  }
}
