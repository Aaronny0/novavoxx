/**
 * Garanties portées par le schéma PostgreSQL lui-même (index, contraintes),
 * indépendamment des validations de l'API.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/database';
import { WishlistService } from '../src/modules/wishlist/wishlist.service';
import { agent, api, getApp, loginOwner, ORIGIN, registerCustomer } from './helpers';

let prisma: PrismaService;

beforeAll(async () => {
  prisma = (await getApp()).get(PrismaService);
});
afterAll(async () => {
  await (await getApp()).close();
});

async function indexDef(name: string): Promise<string | null> {
  const rows = await prisma.$queryRaw<Array<{ indexdef: string }>>`SELECT indexdef FROM pg_indexes WHERE indexname = ${name}`;
  return rows[0]?.indexdef ?? null;
}

describe('Recherche', () => {
  it('index trigramme de recherche présent', async () => {
    expect(await indexDef('product_translations_search_trgm')).toMatch(/USING gin \("searchText" gin_trgm_ops\)/);
  });
});

describe('Une seule valeur par défaut', () => {
  const newUser = () => prisma.user.create({ data: { email: `u-${randomUUID().slice(0, 8)}@test.local`, firstName: 'T', lastName: 'U' } });
  const address = (userId: string) => ({ userId, firstName: 'T', lastName: 'U', countryCode: 'FR', city: 'Paris', street: 'Rue', phone: '+33600000000', isDefault: true });

  it('refuse une deuxième adresse par défaut', async () => {
    const u = await newUser();
    await prisma.address.create({ data: address(u.id) });
    await expect(prisma.address.create({ data: address(u.id) })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuse deux sources primaires sans variante', async () => {
    const src = await prisma.productSource.findFirstOrThrow({ where: { isPrimary: true, variantId: null } });
    await expect(
      prisma.productSource.create({ data: { productId: src.productId, supplierId: src.supplierId, currency: 'EUR', isPrimary: true } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('changer la variante par défaut vers la position 0', async () => {
    const o = await agent();
    await loginOwner(o);
    const s = randomUUID().slice(0, 6);
    const category = await prisma.category.findFirstOrThrow();
    const payload = {
      reference: `DEF-${s}`, categoryId: category.id,
      translations: [{ locale: 'fr', name: `Défaut ${s}` }, { locale: 'es', name: `Defecto ${s}` }],
      variants: [{ sku: `A-${s}`, priceAmount: 1000 }, { sku: `B-${s}`, priceAmount: 2000, isDefault: true }],
    };
    const created = await o.post(api('/admin/products')).set('Origin', ORIGIN).send(payload);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const ids = (await prisma.productVariant.findMany({ where: { productId: created.body.id }, orderBy: { position: 'asc' } })).map((v) => v.id);
    const res = await o.put(api(`/admin/products/${created.body.id}`)).set('Origin', ORIGIN).send({
      ...payload,
      variants: [{ id: ids[0], sku: `A-${s}`, priceAmount: 1000, isDefault: true }, { id: ids[1], sku: `B-${s}`, priceAmount: 2000 }],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const defaults = await prisma.productVariant.findMany({ where: { productId: created.body.id, isDefault: true } });
    expect(defaults.map((v) => v.id)).toEqual([ids[0]]);
  });

  it('ajouts simultanés aux favoris : une seule liste par défaut', async () => {
    const a = await agent();
    const email = await registerCustomer(a); // l'inscription crée déjà la liste par défaut
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const product = await prisma.product.findFirstOrThrow({ where: { status: 'PUBLISHED' } });
    // Course simulée de façon déterministe : la requête concurrente vient de créer la liste, la lecture ne l'a pas encore vue.
    const spy = vi.spyOn(prisma.wishlistList, 'findFirst').mockResolvedValueOnce(null);
    try {
      await (await getApp()).get(WishlistService).add(user.id, product.id);
    } finally {
      spy.mockRestore();
    }
    expect(await prisma.wishlistList.count({ where: { userId: user.id, isDefault: true } })).toBe(1);
    expect(await prisma.wishlistItem.count({ where: { productId: product.id, list: { userId: user.id } } })).toBe(1);
  });
});

describe('Garde-fous sur les montants', () => {
  const CHECK_VIOLATION = /check constraint|23514/i;

  async function makeOrder() {
    const market = await prisma.market.findFirstOrThrow();
    const key = randomUUID();
    return prisma.order.create({
      data: {
        orderNumber: `T-${key.slice(0, 8)}`, email: 'check@test.local', marketId: market.id, locale: 'fr', currency: 'EUR',
        subtotal: 1000, discountTotal: 0, shippingTotal: 0, taxTotal: 0, total: 1000, pricesIncludeTax: true,
        customerSnapshot: {}, shippingAddress: {}, shippingMethod: {}, idempotencyKey: key,
      },
    });
  }

  it('refuse un total de commande négatif', async () => {
    const order = await makeOrder();
    await expect(prisma.$executeRawUnsafe(`UPDATE orders SET total = -1 WHERE id = $1::uuid`, order.id)).rejects.toThrow(CHECK_VIOLATION);
  });

  it('refuse une promotion à plus de 100 %', async () => {
    const promo = await prisma.promotion.create({ data: { name: 'Test', translations: {}, type: 'PERCENTAGE', scope: 'ORDER', value: 1000, startsAt: new Date() } });
    await expect(prisma.$executeRawUnsafe(`UPDATE promotions SET value = 10001 WHERE id = $1::uuid`, promo.id)).rejects.toThrow(CHECK_VIOLATION);
  });

  it('accepte un remboursement total', async () => {
    const order = await makeOrder();
    const payment = await prisma.payment.create({ data: { orderId: order.id, provider: 'test', amount: 1000, currency: 'EUR', idempotencyKey: randomUUID() } });
    await expect(prisma.$executeRawUnsafe(`UPDATE payments SET "refundedAmount" = amount WHERE id = $1::uuid`, payment.id)).resolves.toBe(1);
  });
});

describe('Régressions relevées en revue', () => {
  it('accepte un paiement à 0 pour une commande gratuite', async () => {
    const market = await prisma.market.findFirstOrThrow();
    const key = randomUUID();
    const order = await prisma.order.create({
      data: {
        orderNumber: `F-${key.slice(0, 8)}`, email: 'free@test.local', marketId: market.id, locale: 'fr', currency: 'EUR',
        subtotal: 0, discountTotal: 0, shippingTotal: 0, taxTotal: 0, total: 0, pricesIncludeTax: true,
        customerSnapshot: {}, shippingAddress: {}, shippingMethod: {}, idempotencyKey: key,
      },
    });
    await expect(prisma.payment.create({ data: { orderId: order.id, provider: 'test', amount: 0, currency: 'EUR', idempotencyKey: randomUUID() } })).resolves.toMatchObject({ amount: 0 });
  });

  it('passer une source existante en principale depuis le formulaire de modification', async () => {
    const o = await agent();
    await loginOwner(o);
    const primary = await prisma.productSource.findFirstOrThrow({ where: { isPrimary: true, variantId: null } });
    const other = await prisma.productSource.create({ data: { productId: primary.productId, supplierId: primary.supplierId, externalReference: `ALT-${randomUUID().slice(0, 6)}`, currency: 'EUR' } });
    const res = await o.put(api(`/admin/sources/${other.id}`)).set('Origin', ORIGIN).send({
      productId: other.productId, supplierId: other.supplierId, externalReference: other.externalReference, currency: 'EUR', mode: 'STOCKED', isPrimary: true,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const primaries = await prisma.productSource.findMany({ where: { productId: primary.productId, isPrimary: true, variantId: null } });
    expect(primaries.map((s) => s.id)).toEqual([other.id]);
  });
});

describe('Points mineurs de la relecture', () => {
  it('refuse en 422 deux variantes par défaut envoyées à l’API', async () => {
    const o = await agent();
    await loginOwner(o);
    const s = randomUUID().slice(0, 6);
    const category = await prisma.category.findFirstOrThrow();
    const res = await o.post(api('/admin/products')).set('Origin', ORIGIN).send({
      reference: `DD-${s}`, categoryId: category.id, translations: [{ locale: 'fr', name: `Double ${s}` }],
      variants: [{ sku: `DA-${s}`, priceAmount: 1000, isDefault: true }, { sku: `DB-${s}`, priceAmount: 2000, isDefault: true }],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(422);
    expect(res.body.code).toBe('validation.failed');
  });

  it('ajout d’adresse concurrent : la seconde n’échoue pas', async () => {
    const a = await agent();
    const email = await registerCustomer(a);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const body = { firstName: 'T', lastName: 'U', countryCode: 'FR', city: 'Paris', street: 'Rue', phone: '+33600000000' };
    // Double envoi du formulaire : les deux requêtes voient « aucune adresse » et veulent la marquer par défaut.
    const results = await Promise.all([1, 2, 3, 4].map(() => a.post(api('/account/addresses')).set('Origin', ORIGIN).send(body)));
    expect(results.map((r) => r.status), JSON.stringify(results.map((r) => r.body))).toEqual([201, 201, 201, 201]);
    expect(await prisma.address.count({ where: { userId: user.id, isDefault: true } })).toBe(1);
    expect(await prisma.address.count({ where: { userId: user.id } })).toBe(4);
  });

  it('refuse deux sources primaires pour la même variante', async () => {
    const variant = await prisma.productVariant.findFirstOrThrow();
    const supplier = await prisma.supplier.findFirstOrThrow();
    const data = { productId: variant.productId, variantId: variant.id, supplierId: supplier.id, currency: 'EUR', isPrimary: true };
    await prisma.productSource.create({ data });
    await expect(prisma.productSource.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  });
});
