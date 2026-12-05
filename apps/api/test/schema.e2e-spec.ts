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
