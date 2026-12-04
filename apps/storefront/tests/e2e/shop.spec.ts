import { expect, test, type APIRequestContext } from '@playwright/test';

/** Produit publié, en stock et sans choix de variante (données de démonstration). */
async function simpleProduct(request: APIRequestContext) {
  const res = await request.get('/api/v1/products?pageSize=48&locale=fr');
  expect(res.ok()).toBeTruthy();
  const { items } = (await res.json()) as { items: Array<{ slug: string; name: string; availability: string; variantCount: number }> };
  const p = items.find((x) => x.variantCount === 1 && x.availability === 'in_stock');
  expect(p, 'un produit simple en stock est nécessaire (seed de démo)').toBeTruthy();
  return p!;
}

test.describe('boutique', () => {
  test('accueil, langue et 404', async ({ page }) => {
    await page.goto('/fr');
    await expect(page).toHaveTitle(/NOVAVOX/);
    await expect(page.locator('h1').first()).toBeVisible();
    await page.goto('/es');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    const res = await page.goto('/fr/cette-page-n-existe-pas');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
  });

  test('recherche tolérante aux fautes et fiche produit', async ({ page, request }) => {
    const p = await simpleProduct(request);
    await page.goto(`/fr/recherche?q=${encodeURIComponent(p.name.split(' ')[0]!)}`);
    await expect(page.getByRole('link', { name: new RegExp(p.name.split(' ')[0]!, 'i') }).first()).toBeVisible();
    await page.goto(`/fr/produit/${p.slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.name);
    await expect(page.locator('script[type="application/ld+json"]').first()).toBeAttached();
  });

  test('achat invité complet avec le prestataire de test', async ({ page, request }) => {
    const p = await simpleProduct(request);
    await page.goto(`/fr/produit/${p.slug}`);
    await page.getByRole('button', { name: 'Ajouter au panier' }).first().click();
    await page.goto('/fr/commande');

    await page.getByLabel('Adresse e-mail').fill(`e2e${Date.now()}@test.local`);
    await page.getByLabel('Prénom').first().fill('Léa');
    await page.getByLabel('Nom', { exact: true }).first().fill('Test');
    await page.getByLabel('Rue').first().fill('Rue de Rivoli');
    await page.getByLabel('Numéro').first().fill('10');
    await page.getByLabel('Code postal').first().fill('75001');
    await page.getByLabel('Ville').first().fill('Paris');
    await page.getByLabel(/Téléphone/).first().fill('+33612345678');
    await page.locator('input[name="shippingMethodId"]').first().check();
    await page.locator('input[name="paymentProvider"]').first().check();
    await page.locator('input[name="acceptTerms"]').check();
    await page.getByRole('button', { name: /Commander et payer/ }).click();

    await expect(page).toHaveURL(/test-payment/);
    await page.getByRole('button', { name: 'Simuler un paiement accepté' }).click();
    await expect(page).toHaveURL(/payment-result/);
    await expect(page.getByText('Paiement confirmé, merci !')).toBeVisible({ timeout: 20_000 });
  });

  test('le panier refuse une quantité supérieure au stock (contrôle serveur)', async ({ request }) => {
    const res = await request.get('/api/v1/products/norr-polar-x?locale=fr');
    expect(res.ok()).toBeTruthy();
    const { variants } = (await res.json()) as { variants: Array<{ id: string; availableQuantity: number }> };
    const v = variants.find((x) => x.availableQuantity > 0)!;
    const add = await request.post('/api/v1/cart/items?locale=fr', { data: { variantId: v.id, quantity: v.availableQuantity + 1 }, headers: { origin: 'http://localhost:3000' } });
    expect(add.status()).toBe(409);
    expect((await add.json()).code).toBe('stock.insufficient');
  });
});

test.describe('administration', () => {
  test('redirige un visiteur non connecté vers la connexion', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Administration NOVAVOX' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Se connecter' })).toHaveAttribute('href', /next=\/admin/);
  });
  test('l’API admin refuse un appel anonyme', async ({ request }) => {
    const res = await request.get('/api/v1/admin/dashboard');
    expect(res.status()).toBe(401);
  });
});
