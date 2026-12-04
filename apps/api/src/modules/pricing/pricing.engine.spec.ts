import { describe, expect, it } from 'vitest';
import { allocate, itemDiscount, priceOrder, taxFor, type PromoRule } from './pricing.engine';

const promo = (p: Partial<PromoRule>): PromoRule => ({
  id: p.id ?? 'p', label: 'P', type: 'PERCENTAGE', scope: 'PRODUCT', value: 1000,
  productIds: new Set(), categoryIds: new Set(), stackable: false, priority: 0, ...p,
});
const item = (over: Partial<{ productId: string; categoryPath: string[]; unitPrice: number; quantity: number }> = {}) => ({
  productId: 'A', categoryPath: ['cat-child', 'cat-root'], unitPrice: 10_000, quantity: 1, ...over,
});

describe('itemDiscount', () => {
  it('aucune promotion → aucune remise', () => {
    expect(itemDiscount(item(), [], 'EUR').unitDiscount).toBe(0);
  });
  it('promotion produit en pourcentage', () => {
    expect(itemDiscount(item(), [promo({ productIds: new Set(['A']), value: 1500 })], 'EUR').unitDiscount).toBe(1500);
  });
  it('promotion catégorie héritée par les sous-catégories', () => {
    const p = promo({ scope: 'CATEGORY', categoryIds: new Set(['cat-root']), value: 2000 });
    expect(itemDiscount(item(), [p], 'EUR').unitDiscount).toBe(2000);
  });
  it('non cumulables : la meilleure seule est retenue', () => {
    const a = promo({ id: 'a', productIds: new Set(['A']), value: 1000 });
    const b = promo({ id: 'b', scope: 'CATEGORY', categoryIds: new Set(['cat-root']), type: 'FIXED_AMOUNT', value: 2500 });
    const r = itemDiscount(item(), [a, b], 'EUR');
    expect(r.unitDiscount).toBe(2500);
    expect(r.promos.map((p) => p.id)).toEqual(['b']);
  });
  it('toutes cumulables : addition plafonnée au prix', () => {
    const a = promo({ id: 'a', productIds: new Set(['A']), value: 6000, stackable: true });
    const b = promo({ id: 'b', productIds: new Set(['A']), value: 6000, stackable: true });
    expect(itemDiscount(item(), [a, b], 'EUR').unitDiscount).toBe(10_000);
  });
  it('promotion quantité : exige la quantité minimale', () => {
    const p = promo({ productIds: new Set(['A']), minQuantity: 3 });
    expect(itemDiscount(item({ quantity: 2 }), [p], 'EUR').unitDiscount).toBe(0);
    expect(itemDiscount(item({ quantity: 3 }), [p], 'EUR').unitDiscount).toBe(1000);
  });
  it('montant fixe dans une autre devise ignoré', () => {
    const p = promo({ productIds: new Set(['A']), type: 'FIXED_AMOUNT', value: 500, currency: 'USD' });
    expect(itemDiscount(item(), [p], 'EUR').unitDiscount).toBe(0);
  });
  it('les promotions à code ne sont jamais automatiques', () => {
    expect(itemDiscount(item(), [promo({ productIds: new Set(['A']), code: 'X' })], 'EUR').unitDiscount).toBe(0);
  });
});

describe('priceOrder', () => {
  it('code commande appliqué après remises article', () => {
    const code = promo({ id: 'c', scope: 'ORDER', code: 'WELCOME', value: 1000, stackable: true });
    const auto = promo({ id: 'a', productIds: new Set(['A']), value: 2000 });
    const r = priceOrder([item(), item({ productId: 'B' })], [auto], 'EUR', code);
    expect(r.subtotal).toBe(20_000);
    expect(r.itemDiscountTotal).toBe(2000);
    expect(r.orderDiscount).toBe(1800); // 10 % de 18 000
    expect(r.discountTotal).toBe(3800);
  });
  it('code non cumulable : uniquement sur lignes sans remise', () => {
    const code = promo({ id: 'c', scope: 'ORDER', code: 'X', value: 1000 });
    const auto = promo({ id: 'a', productIds: new Set(['A']), value: 2000 });
    const r = priceOrder([item(), item({ productId: 'B' })], [auto], 'EUR', code);
    expect(r.orderDiscount).toBe(1000);
  });
  it('sous-total minimum non atteint → erreur explicite', () => {
    const code = promo({ scope: 'ORDER', code: 'X', minSubtotal: 50_000 });
    const r = priceOrder([item()], [], 'EUR', code);
    expect(r.orderDiscount).toBe(0);
    expect(r.codeError).toBe('promotion.min_subtotal');
  });
  it('livraison offerte au-delà d’un seuil', () => {
    const fs = promo({ type: 'FREE_SHIPPING', scope: 'ORDER', minSubtotal: 15_000 });
    expect(priceOrder([item()], [fs], 'EUR').freeShipping).toBe(false);
    expect(priceOrder([item({ quantity: 2 })], [fs], 'EUR').freeShipping).toBe(true);
  });
  it('remise fixe commande plafonnée au montant éligible', () => {
    const code = promo({ scope: 'ORDER', code: 'X', type: 'FIXED_AMOUNT', value: 50_000 });
    expect(priceOrder([item()], [], 'EUR', code).orderDiscount).toBe(10_000);
  });
});

describe('allocate / taxFor', () => {
  it('répartition exacte au centime', () => {
    const parts = allocate(1000, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(parts).toEqual([334, 333, 333]);
  });
  it('TVA incluse 20 %', () => {
    expect(taxFor(12_000, 2000, true)).toBe(2000);
  });
  it('TVA ajoutée 21 %', () => {
    expect(taxFor(10_000, 2100, false)).toBe(2100);
  });
});
