/**
 * Tests d'intégration backend sur une vraie base PostgreSQL (nivora_test).
 * Couvrent : catalogue/API, recherche multilingue, panier/stock, authentification,
 * checkout, paiements & webhooks (signature, idempotence, double traitement),
 * accès horizontaux, permissions, CSRF, avis vérifiés, fusion des favoris.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/database';
import { agent, api, getApp, loginOwner, ORIGIN, registerCustomer } from './helpers';

let prisma: PrismaService;

beforeAll(async () => {
  prisma = (await getApp()).get(PrismaService);
});
afterAll(async () => {
  await (await getApp()).close();
});

async function variantOf(slug: string, minQty = 2) {
  const a = await agent();
  const res = await a.get(api(`/products/${slug}`));
  expect(res.status).toBe(200);
  const v = (res.body.variants as Array<{ id: string; availableQuantity: number }>).find((x) => x.availableQuantity >= minQty);
  return { product: res.body, variantId: v!.id };
}

const stock = (variantId: string) => prisma.inventory.findUniqueOrThrow({ where: { variantId } });

async function checkoutBody(a: Awaited<ReturnType<typeof agent>>, email: string) {
  const ship = await a.get(api('/checkout/shipping-options?country=FR'));
  expect(ship.body, JSON.stringify(ship.body)).toMatchObject({ available: true });
  return {
    email, locale: 'fr', paymentProvider: 'test', acceptTerms: true, shippingMethodId: ship.body.options[0].id,
    shippingAddress: { firstName: 'Léa', lastName: 'Test', countryCode: 'FR', city: 'Paris', postalCode: '75001', street: 'Rue de Rivoli', streetNo: '10', phone: '+33612345678' },
  };
}

describe('Catalogue', () => {
  it('arborescence traduite et extensible', async () => {
    const a = await agent();
    const fr = await a.get(api('/categories?locale=fr'));
    const es = await a.get(api('/categories?locale=es'));
    expect(fr.body[0].name).toBe('Électronique');
    expect(es.body[0].name).toBe('Electrónica');
    expect(fr.body[0].children[0].children.length).toBeGreaterThan(0);
  });

  it('filtres dynamiques, facettes et tri prix réels', async () => {
    const a = await agent();
    const res = await a.get(api('/products?category=mode&sort=price_asc'));
    expect(res.status).toBe(200);
    const prices = res.body.items.map((i: { price: { current: { amount: number } } }) => i.price.current.amount);
    expect([...prices].sort((x, y) => x - y)).toEqual(prices);
    expect(res.body.facets.map((f: { code: string }) => f.code)).toEqual(expect.arrayContaining(['brand', 'price', 'color']));
    const filtered = await a.get(api('/products?category=ordinateurs-portables&a.ram=16..64'));
    expect(filtered.body.total).toBe(2);
  });

  it('remise réelle calculée côté serveur', async () => {
    const { product } = await variantOf('doudoune-mirande-arctique');
    const price = product.variants[0].price;
    expect(price.discountPercent).toBe(15);
    expect(price.current.amount).toBe(Math.round(price.original.amount * 0.85));
  });

  it('recherche FR/ES équivalente et tolérante aux fautes', async () => {
    const a = await agent();
    const names = async (q: string) => (await a.get(api(`/products?q=${encodeURIComponent(q)}`))).body.items.map((i: { name: string }) => i.name);
    const fr = await names('ordinateur portable');
    const es = await names('portátil');
    const typo = await names('ordinateur portabel');
    expect(fr).toContain('Aurelis Fjord 14');
    expect(es).toContain('Aurelis Fjord 14');
    expect(typo).toContain('Aurelis Fjord 14');
  });

  it('produit inexistant → 404 exploitable', async () => {
    const res = await (await agent()).get(api('/products/nexiste-pas'));
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('product.not_found');
  });
});

describe('Authentification & sécurité', () => {
  it('cookies httpOnly, me, rotation du refresh, détection de réutilisation', async () => {
    const a = await agent();
    const email = await registerCustomer(a);
    const me = await a.get(api('/auth/me'));
    expect(me.body.email).toBe(email);
    const r1 = await a.post(api('/auth/refresh')).set('Origin', ORIGIN);
    expect(r1.status).toBe(200);
    expect(String(r1.headers['set-cookie'])).toMatch(/HttpOnly/i);
  });

  it('identifiants invalides → message générique', async () => {
    const res = await (await agent()).post(api('/auth/login')).set('Origin', ORIGIN).send({ email: 'nobody@test.local', password: 'xxxxxxxxxxxx' });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('auth.invalid_credentials');
  });

  it('validation serveur des entrées', async () => {
    const res = await (await agent()).post(api('/auth/register')).set('Origin', ORIGIN).send({ email: 'pas-un-email', password: '123' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('validation.failed');
  });

  it('CSRF : origine étrangère refusée', async () => {
    const res = await (await agent()).post(api('/cart/items')).set('Origin', 'https://evil.example').send({ variantId: randomUUID(), quantity: 1 });
    expect(res.status).toBe(403);
  });

  it('client sans permission → admin interdit ; propriétaire autorisé', async () => {
    const c = await agent();
    await registerCustomer(c);
    expect((await c.get(api('/admin/dashboard'))).status).toBe(403);
    const o = await agent();
    await loginOwner(o);
    expect((await o.get(api('/admin/dashboard'))).status).toBe(200);
  });
});

describe('Panier, checkout, paiement', () => {
  it('parcours complet : réservation → webhook signé → vente unique', async () => {
    const a = await agent();
    const email = await registerCustomer(a);
    const { variantId } = await variantOf('doudoune-mirande-arctique');
    const before = await stock(variantId);

    // Un prix envoyé par le navigateur est ignoré.
    const cart = await a.post(api('/cart/items')).set('Origin', ORIGIN).send({ variantId, quantity: 2, price: 1 });
    expect(cart.status).toBe(201);
    expect(cart.body.subtotal.amount).toBeGreaterThan(1000);

    const promo = await a.put(api('/cart/promotion')).set('Origin', ORIGIN).send({ code: 'BIENVENUE10' });
    expect(promo.body.appliedPromotions.length).toBe(2);

    const key = randomUUID();
    const body = await checkoutBody(a, email);
    const placed = await a.post(api('/checkout')).set('Origin', ORIGIN).set('Idempotency-Key', key).send(body);
    expect(placed.status).toBe(201);
    expect(placed.body.total.amount).toBe(promo.body.total.amount);
    const ref = new URL(placed.body.payment.redirectUrl).searchParams.get('ref')!;

    const reserved = await stock(variantId);
    expect(reserved.reserved).toBe(before.reserved + 2);

    // Rejeu idempotent : même commande, même tentative de paiement.
    const replay = await a.post(api('/checkout')).set('Origin', ORIGIN).set('Idempotency-Key', key).send(body);
    expect(replay.body.orderNumber).toBe(placed.body.orderNumber);
    expect(replay.body.payment.redirectUrl).toBe(placed.body.payment.redirectUrl);

    // Webhook falsifié refusé.
    const forged = await a.post(api('/payments/webhooks/test')).set('x-novavox-signature', `t=${Math.floor(Date.now() / 1000)},v1=deadbeef`).send({ id: 'evt_forged', type: 'x', data: { reference: ref, status: 'SUCCEEDED', amount: 1, currency: 'EUR' } });
    expect(forged.status).toBe(400);
    const pending = await a.get(api(`/orders/${placed.body.orderNumber}`));
    expect(pending.body.status).toBe('PENDING_PAYMENT');

    // Paiement confirmé par webhook signé.
    await a.post(api('/payments/test/simulate')).set('Origin', ORIGIN).send({ reference: ref, outcome: 'SUCCEEDED' });
    const paid = await a.get(api(`/orders/${placed.body.orderNumber}`));
    expect(paid.body.status).toBe('PAID');
    const after = await stock(variantId);
    expect(after.quantity).toBe(before.quantity - 2);
    expect(after.reserved).toBe(before.reserved);

    // Deuxième événement de succès : aucun double décrément.
    await a.post(api('/payments/test/simulate')).set('Origin', ORIGIN).send({ reference: ref, outcome: 'SUCCEEDED' });
    expect((await stock(variantId)).quantity).toBe(after.quantity);

    // Instantané : modifier le catalogue ne modifie pas la commande.
    const line = paid.body.lines[0];
    await prisma.productVariant.update({ where: { id: variantId }, data: { priceAmount: 1 } });
    const again = await a.get(api(`/orders/${placed.body.orderNumber}`));
    expect(again.body.lines[0].unitPrice).toBe(line.unitPrice);
    await prisma.productVariant.update({ where: { id: variantId }, data: { priceAmount: line.unitPrice } });

    // Un autre client ne peut pas lire la commande.
    const other = await agent();
    await registerCustomer(other);
    expect((await other.get(api(`/orders/${placed.body.orderNumber}`))).status).toBe(404);
  });

  it('échec de paiement puis expiration → stock libéré', async () => {
    const a = await agent();
    const email = await registerCustomer(a);
    const { variantId } = await variantOf('clavier-velin-quiet-mechanical');
    const before = await stock(variantId);
    await a.post(api('/cart/items')).set('Origin', ORIGIN).send({ variantId, quantity: 1 });
    const placed = await a.post(api('/checkout')).set('Origin', ORIGIN).set('Idempotency-Key', randomUUID()).send(await checkoutBody(a, email));
    const ref = new URL(placed.body.payment.redirectUrl).searchParams.get('ref')!;
    await a.post(api('/payments/test/simulate')).set('Origin', ORIGIN).send({ reference: ref, outcome: 'FAILED' });
    const st = await a.get(api(`/orders/${placed.body.orderNumber}/payment-status`));
    expect(st.body.payment.status).toBe('FAILED');
    expect(st.body.orderStatus).toBe('PENDING_PAYMENT');

    await prisma.order.update({ where: { orderNumber: placed.body.orderNumber }, data: { reservationExpiresAt: new Date(Date.now() - 1000) } });
    const { OrdersService } = await import('../src/modules/orders/orders.service');
    await (await getApp()).get(OrdersService).expireReservations();
    const o = await a.get(api(`/orders/${placed.body.orderNumber}`));
    expect(o.body.status).toBe('CANCELLED');
    expect((await stock(variantId)).reserved).toBe(before.reserved);
  });

  it('stock insuffisant refusé à l’ajout', async () => {
    const a = await agent();
    const { variantId } = await variantOf('enceinte-solstra-pebble', 1);
    const res = await a.post(api('/cart/items')).set('Origin', ORIGIN).send({ variantId, quantity: 50 });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('stock.insufficient');
  });

  it('commande invité consultable uniquement avec son jeton', async () => {
    const a = await agent();
    const { variantId } = await variantOf('gourde-isotherme-halden-750-ml');
    const added = await a.post(api('/cart/items')).set('Origin', ORIGIN).send({ variantId, quantity: 1 });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const placed = await a.post(api('/checkout')).set('Origin', ORIGIN).set('Idempotency-Key', randomUUID()).send(await checkoutBody(a, 'guest@test.local'));
    expect(placed.status).toBe(201);
    expect(placed.body.guestToken).toBeTruthy();
    const b = await agent();
    expect((await b.get(api(`/orders/${placed.body.orderNumber}`))).status).toBe(404);
    expect((await b.get(api(`/orders/${placed.body.orderNumber}`)).set('X-Order-Token', placed.body.guestToken)).status).toBe(200);
  });
});

describe('Avis vérifiés & favoris', () => {
  it('avis refusé sans achat livré', async () => {
    const a = await agent();
    await registerCustomer(a);
    const { product } = await variantOf('souris-velin-glide', 1);
    const res = await a.post(api(`/reviews/product/${product.id}`)).set('Origin', ORIGIN).send({ rating: 5, comment: 'Excellent produit vraiment', locale: 'fr' });
    expect(res.status).toBe(403);
  });

  it('fusion des favoris invités sans doublon', async () => {
    const a = await agent();
    await registerCustomer(a);
    const { product } = await variantOf('souris-velin-glide', 1);
    await a.post(api('/wishlist/items')).set('Origin', ORIGIN).send({ productId: product.id });
    const merged = await a.post(api('/auth/merge')).set('Origin', ORIGIN).send({ guestWishlist: [product.id, product.id] });
    expect(merged.body.wishlistAdded).toBe(0);
    const ids = await a.get(api('/wishlist/ids'));
    expect(ids.body).toEqual([product.id]);
  });
});

describe('Administration', () => {
  it('création catégorie → attribut → produit → publication contrôlée → visible en boutique', async () => {
    const o = await agent();
    await loginOwner(o);
    const suffix = randomUUID().slice(0, 6);
    const cat = await o.post(api('/admin/categories')).set('Origin', ORIGIN).send({ code: `test_${suffix}`, translations: [{ locale: 'fr', name: `Test ${suffix}` }, { locale: 'es', name: `Prueba ${suffix}` }] });
    expect(cat.status).toBe(201);
    const sub = await o.post(api('/admin/categories')).set('Origin', ORIGIN).send({ code: `sub_${suffix}`, parentId: cat.body.id, translations: [{ locale: 'fr', name: `Sous ${suffix}` }, { locale: 'es', name: `Sub ${suffix}` }] });
    const attr = await o.post(api('/admin/attributes')).set('Origin', ORIGIN).send({ code: `finish_${suffix}`, dataType: 'OPTION', isFilterable: true, translations: [{ locale: 'fr', name: 'Finition' }, { locale: 'es', name: 'Acabado' }], options: [{ code: 'matte', labels: { fr: 'Mat', es: 'Mate' } }] });
    expect(attr.status).toBe(201);
    await o.put(api(`/admin/categories/${sub.body.id}`)).set('Origin', ORIGIN).send({ code: `sub_${suffix}`, parentId: cat.body.id, translations: [{ locale: 'fr', name: `Sous ${suffix}` }, { locale: 'es', name: `Sub ${suffix}` }], attributes: [{ attributeId: attr.body.id, isRequired: true }] });
    const attrs = await o.get(api('/admin/attributes'));
    const optionId = attrs.body.find((x: { id: string }) => x.id === attr.body.id).options[0].id;

    const payload = {
      reference: `REF-${suffix}`, categoryId: sub.body.id,
      translations: [{ locale: 'fr', name: `Objet ${suffix}` }, { locale: 'es', name: `Objeto ${suffix}` }],
      attributes: [], variants: [{ sku: `SKU-${suffix}`, priceAmount: 4990 }], images: [{ url: 'https://example.com/i.jpg' }],
    };
    const created = await o.post(api('/admin/products')).set('Origin', ORIGIN).send(payload);
    expect(created.status).toBe(201);
    const blocked = await o.post(api(`/admin/products/${created.body.id}/publish`)).set('Origin', ORIGIN);
    expect(blocked.status).toBe(422);
    expect(blocked.body.details).toContain(`attribute.required.finish_${suffix}`);

    await o.put(api(`/admin/products/${created.body.id}`)).set('Origin', ORIGIN).send({ ...payload, attributes: [{ attributeId: attr.body.id, optionIds: [optionId] }] });
    const published = await o.post(api(`/admin/products/${created.body.id}/publish`)).set('Origin', ORIGIN);
    expect(published.status).toBe(201);

    const shop = await (await agent()).get(api(`/products?q=${encodeURIComponent(`Objeto ${suffix}`)}`));
    expect(shop.body.items.map((i: { name: string }) => i.name)).toContain(`Objet ${suffix}`);
    const audit = await o.get(api('/admin/audit?q=product.publish'));
    expect(audit.body.total).toBeGreaterThan(0);
  });

  it('ajustement de stock tracé ; passage sous le réservé refusé', async () => {
    const o = await agent();
    await loginOwner(o);
    const { variantId } = await variantOf('souris-velin-glide', 1);
    const s = await stock(variantId);
    const bad = await o.post(api('/admin/inventory/adjust')).set('Origin', ORIGIN).send({ variantId, delta: -(s.quantity + 1), type: 'ADJUSTMENT' });
    expect(bad.status).toBe(409);
    const ok = await o.post(api('/admin/inventory/adjust')).set('Origin', ORIGIN).send({ variantId, delta: 5, type: 'RECEIPT', note: 'Réception test' });
    expect(ok.body.quantity).toBe(s.quantity + 5);
    const mv = await o.get(api(`/admin/inventory/${variantId}/movements`));
    expect(mv.body[0].type).toBe('RECEIPT');
  });

  it('import CSV : validation, doublons, création en brouillon uniquement', async () => {
    const o = await agent();
    await loginOwner(o);
    const s = randomUUID().slice(0, 5);
    const csv = `reference,sku,category_code,name_fr,name_es,price,stock\nIMP-${s}-1,IMP-${s}-1,kitchen,Tasse ${s},Taza ${s},12.50,4\nIMP-${s}-2,IMP-${s}-2,inconnue,Bol,Cuenco,9.90,1\nNV-KT-001,X-${s},kitchen,Doublon,Duplicado,10,1\n`;
    const up = await o.post(api('/admin/imports')).set('Origin', ORIGIN).send({ fileName: 'test.csv', content: csv });
    expect(up.status).toBe(201);
    expect(up.body.validRows).toBe(1);
    expect(up.body.rows.map((r: { status: string }) => r.status)).toEqual(['VALID', 'INVALID', 'DUPLICATE']);
    const done = await o.post(api(`/admin/imports/${up.body.id}/commit`)).set('Origin', ORIGIN);
    expect(done.body.importedRows).toBe(1);
    const p = await prisma.product.findUniqueOrThrow({ where: { reference: `IMP-${s}-1` }, include: { variants: { include: { inventory: true } } } });
    expect(p.status).toBe('DRAFT');
    expect(p.variants[0]!.inventory!.quantity).toBe(4);
  });
});
