/**
 * Moteur de prix — fonctions pures, sans accès base, entièrement testées.
 *
 * Règles de cumul (explicites, exigence 16) :
 *  1. Remises "article" (scope PRODUCT / CATEGORY, sans code) : on retient la meilleure promotion
 *     applicable à chaque ligne. Si plusieurs promotions applicables sont TOUTES cumulables
 *     (stackable), elles s'additionnent. La remise ne peut jamais dépasser le prix.
 *  2. Remise "commande" (scope ORDER, automatique ou par code) : appliquée sur le sous-total après
 *     remises article. Une promotion commande NON cumulable ne s'applique qu'aux lignes sans remise
 *     article. Un seul code promo par panier.
 *  3. Livraison offerte : met les frais de livraison à 0 si ses conditions sont remplies.
 *  4. Les taxes sont calculées après remises, sur le montant réellement payé.
 */
import { applyBps } from '@novavox/shared';

export type PromoType = 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING';
export type PromoScope = 'ORDER' | 'PRODUCT' | 'CATEGORY';

export interface PromoRule {
  id: string;
  label: string;
  type: PromoType;
  scope: PromoScope;
  /** bps pour PERCENTAGE, unités mineures pour FIXED_AMOUNT. */
  value: number;
  currency?: string | null;
  productIds: ReadonlySet<string>;
  categoryIds: ReadonlySet<string>;
  stackable: boolean;
  priority: number;
  minSubtotal?: number | null;
  minQuantity?: number | null;
  endsAt?: Date | null;
  code?: string | null;
}

export interface PricedItemInput {
  productId: string;
  /** Catégorie du produit et tous ses ancêtres. */
  categoryPath: readonly string[];
  unitPrice: number;
  quantity: number;
}

export interface ItemDiscount {
  unitDiscount: number;
  promos: PromoRule[];
}

function appliesToItem(p: PromoRule, item: PricedItemInput, currency: string): boolean {
  if (p.type === 'FREE_SHIPPING') return false;
  if (p.type === 'FIXED_AMOUNT' && p.currency && p.currency !== currency) return false;
  if (p.minQuantity && item.quantity < p.minQuantity) return false;
  if (p.scope === 'PRODUCT') return p.productIds.has(item.productId);
  if (p.scope === 'CATEGORY') return item.categoryPath.some((c) => p.categoryIds.has(c));
  return false;
}

function unitDiscountOf(p: PromoRule, unitPrice: number): number {
  return p.type === 'PERCENTAGE' ? applyBps(unitPrice, p.value) : Math.min(p.value, unitPrice);
}

/** Meilleure remise unitaire automatique pour un article. */
export function itemDiscount(item: PricedItemInput, promos: readonly PromoRule[], currency: string): ItemDiscount {
  const applicable = promos.filter((p) => !p.code && p.scope !== 'ORDER' && appliesToItem(p, item, currency));
  if (applicable.length === 0) return { unitDiscount: 0, promos: [] };

  if (applicable.length > 1 && applicable.every((p) => p.stackable)) {
    const total = applicable.reduce((sum, p) => sum + unitDiscountOf(p, item.unitPrice), 0);
    return { unitDiscount: Math.min(total, item.unitPrice), promos: applicable };
  }
  let best: PromoRule | undefined;
  let bestValue = -1;
  for (const p of applicable) {
    const v = unitDiscountOf(p, item.unitPrice);
    if (v > bestValue || (v === bestValue && best && p.priority > best.priority)) {
      best = p;
      bestValue = v;
    }
  }
  return { unitDiscount: Math.min(bestValue, item.unitPrice), promos: best ? [best] : [] };
}

export interface CartLineResult extends PricedItemInput {
  unitDiscount: number;
  lineSubtotal: number;
  lineDiscount: number;
  itemPromos: PromoRule[];
}

export interface OrderPricingResult {
  lines: CartLineResult[];
  subtotal: number;
  itemDiscountTotal: number;
  orderDiscount: number;
  orderPromo?: PromoRule;
  discountTotal: number;
  freeShipping: boolean;
  freeShippingPromo?: PromoRule;
  codeError?: 'promotion.not_applicable' | 'promotion.min_subtotal';
}

/**
 * Calcule les remises d'un panier. `codePromo` est la promotion correspondant au code saisi
 * (déjà validée pour dates / limites d'usage par l'appelant), ou undefined.
 */
export function priceOrder(
  items: readonly PricedItemInput[],
  automaticPromos: readonly PromoRule[],
  currency: string,
  codePromo?: PromoRule,
): OrderPricingResult {
  const lines: CartLineResult[] = items.map((it) => {
    const d = itemDiscount(it, automaticPromos, currency);
    return {
      ...it,
      unitDiscount: d.unitDiscount,
      lineSubtotal: it.unitPrice * it.quantity,
      lineDiscount: d.unitDiscount * it.quantity,
      itemPromos: d.promos,
    };
  });
  const subtotal = lines.reduce((s, l) => s + l.lineSubtotal, 0);
  const itemDiscountTotal = lines.reduce((s, l) => s + l.lineDiscount, 0);
  const afterItems = subtotal - itemDiscountTotal;

  // Remise commande : meilleure automatique OU le code saisi (le code prime s'il est valide).
  const orderCandidates: PromoRule[] = automaticPromos.filter((p) => !p.code && p.scope === 'ORDER' && p.type !== 'FREE_SHIPPING');
  let codeError: OrderPricingResult['codeError'];
  let orderPromo: PromoRule | undefined;
  let orderDiscount = 0;

  const evalOrderPromo = (p: PromoRule): number => {
    if (p.type === 'FIXED_AMOUNT' && p.currency && p.currency !== currency) return -1;
    if (p.minSubtotal && afterItems < p.minSubtotal) return -2;
    // Base : lignes éligibles (non cumulable → lignes sans remise article).
    const eligible = lines.filter((l) => {
      if (!p.stackable && l.lineDiscount > 0) return false;
      if (p.scope === 'PRODUCT') return p.productIds.has(l.productId);
      if (p.scope === 'CATEGORY') return l.categoryPath.some((c) => p.categoryIds.has(c));
      return true;
    });
    const base = eligible.reduce((s, l) => s + l.lineSubtotal - l.lineDiscount, 0);
    if (base <= 0) return -1;
    return p.type === 'PERCENTAGE' ? applyBps(base, p.value) : Math.min(p.value, base);
  };

  if (codePromo && codePromo.type !== 'FREE_SHIPPING') {
    const v = evalOrderPromo(codePromo);
    if (v === -2) codeError = 'promotion.min_subtotal';
    else if (v <= 0) codeError = 'promotion.not_applicable';
    else {
      orderPromo = codePromo;
      orderDiscount = v;
    }
  } else {
    for (const p of orderCandidates) {
      const v = evalOrderPromo(p);
      if (v > orderDiscount) {
        orderDiscount = v;
        orderPromo = p;
      }
    }
  }

  const shippingPromos = [...automaticPromos.filter((p) => !p.code && p.type === 'FREE_SHIPPING'), ...(codePromo?.type === 'FREE_SHIPPING' ? [codePromo] : [])];
  const freeShippingPromo = shippingPromos.find((p) => !p.minSubtotal || afterItems - orderDiscount >= p.minSubtotal);
  if (codePromo?.type === 'FREE_SHIPPING' && freeShippingPromo !== codePromo) codeError = 'promotion.min_subtotal';

  return {
    lines,
    subtotal,
    itemDiscountTotal,
    orderDiscount,
    orderPromo,
    discountTotal: itemDiscountTotal + orderDiscount,
    freeShipping: !!freeShippingPromo,
    freeShippingPromo,
    codeError,
  };
}

/** Répartit une remise commande sur les lignes au prorata (pour l'instantané et les taxes). */
export function allocate(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const floored = raw.map(Math.floor);
  let rest = total - floored.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (rest <= 0) break;
    floored[i]! += 1;
    rest -= 1;
  }
  return floored;
}

/** Taxe contenue dans (TTC) ou ajoutée à (HT) un montant. */
export function taxFor(amount: number, rateBps: number, included: boolean): number {
  if (rateBps <= 0 || amount <= 0) return 0;
  return included ? amount - Math.round((amount * 10_000) / (10_000 + rateBps)) : applyBps(amount, rateBps);
}
