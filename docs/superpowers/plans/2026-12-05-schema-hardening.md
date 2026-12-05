# Durcissement du schéma PostgreSQL — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corriger les défauts du schéma relevés en revue (index de recherche perdu, « un seul par défaut » non garanti, montants sans garde-fous) par de nouvelles migrations, sans toucher aux migrations déjà écrites.

**Architecture:** Les index exprimables en Prisma sont déclarés dans `prisma/schema.prisma` : sinon `prisma migrate dev` les voit comme une dérive et les supprime, ce qui est arrivé à l'index trigramme. Les contraintes `CHECK`, que Prisma 7 ne sait pas déclarer mais ne supprime pas non plus, sont écrites en SQL dans une migration créée avec `--create-only`. Chaque garantie est prouvée par un test d'intégration sur une base PostgreSQL éphémère.

**Tech Stack:** PostgreSQL 18 (service Windows, port 5434), Prisma 7.10 (`partialIndexes` en préversion), NestJS 12, Vitest.

**Spec:** la revue du schéma du 2026-12-05, résumée dans la section Revue ci-dessous.

## Revue (résumé)

| # | Constat | Gravité | Traité par |
|---|---|---|---|
| R1 | La migration `20261204021822_payment_redirect_url` supprime `product_translations_search_trgm` : l'index n'était pas déclaré dans le schéma. La recherche tolérante aux fautes parcourt donc toute la table. | Bug | Tâche 1 |
| R2 | `isDefault` et `isPrimary` (adresses, listes de favoris, marchés, variantes, sources fournisseur) ne sont garantis que par le code. Deux requêtes simultanées peuvent créer deux valeurs par défaut (`WishlistService` : `findFirst` puis `create`). | Moyenne | Tâche 2 |
| R3 | Montants et taux sans contrainte en base : totaux de commande, lignes, paiements, remboursements, taux de TVA, promotions, livraison, taux de change. Les contrôles Zod existent, mais un script ou un `$executeRaw` peut écrire n'importe quoi. | Moyenne | Tâche 3 |
| R4 | La tâche d'expiration des réservations tourne chaque minute (`status = PENDING_PAYMENT AND reservationExpiresAt < now`) sans index adapté. | Faible | Tâche 2 |
| R5 | `HomeSection.productIds` est un tableau sans clé étrangère, `StockMovement.actorId` et `AuditLog.entityId` n'ont pas de FK. | Accepté | Choix volontaire (historique conservé après suppression) |
| R6 | Recherches admin en `contains` insensible à la casse sur `orders.email` et `users.email` : parcours complet de la table. | Plus tard | À reprendre au-delà de ~50 000 commandes |
| R7 | Pas de purge des sessions expirées ni des paniers abandonnés. | Plus tard | Hors schéma (tâche planifiée à écrire) |

## Global Constraints

- Ne jamais modifier une migration existante : uniquement de nouvelles migrations (`prisma/migrations/<horodatage>_<nom>`).
- Montants en unités mineures (`Int`) ; pourcentages et taux en points de base (10 000 = 100 %).
- Base locale : `DATABASE_URL` du `.env` (service PostgreSQL 18, port 5434). Pas de Docker.
- Après chaque tâche, `pnpm exec prisma migrate dev` doit répondre « Already in sync » : aucune dérive.
- Commandes : `pnpm` uniquement.

## Review Focus

1. Changer la variante par défaut vers une variante de position inférieure : l'enregistrement admin doit réussir (aujourd'hui la boucle passerait brièvement par deux défauts et violerait le nouvel index). Test en tâche 2.
2. Deux appels simultanés à « ajouter aux favoris » pour un nouvel utilisateur : une seule liste par défaut, aucune erreur 500. Test en tâche 2.
3. Le seed `--demo` doit passer sur les nouvelles contraintes (variantes par défaut, sources primaires, marché par défaut). Vérifié en tâche 4.
4. Une source fournisseur primaire sans variante (`variantId` NULL) : une seule par produit, malgré NULL ≠ NULL en SQL. Test en tâche 2.
5. Un remboursement total d'un paiement (`refundedAmount = amount`) doit rester valide. Test en tâche 3.

---

### Task 0: Les tests d'intégration trouvent la base locale

**Files:**
- Modify: `apps/api/test/setup-db.ts:10`

**Interfaces:**
- Produces: `pnpm --filter @novavox/api test:integration` utilisable sans variable à passer à la main.

- [ ] **Step 1:** En tête de `setup-db.ts`, `import 'dotenv/config'` avec le chemin du `.env` racine (`resolve(__dirname, '../../../.env')`). `ADMIN_URL` vaut `TEST_ADMIN_DATABASE_URL` si défini, sinon `DATABASE_URL` avec le chemin remplacé par `/postgres`. Supprimer le repli codé en dur vers `nivora@54329`.
- [ ] **Step 2:** Run `pnpm --filter @novavox/api test:integration`. Expected: les tests existants passent (base de référence avant changement).
- [ ] **Step 3:** Commit `test(api): base d'intégration lue depuis .env`.

### Task 1: Rétablir l'index trigramme de la recherche (R1)

**Files:**
- Modify: `prisma/schema.prisma` (modèle `ProductTranslation`)
- Create: `prisma/migrations/<ts>_restore_search_trgm_index/migration.sql` (généré)
- Create: `apps/api/test/schema.e2e-spec.ts`

**Interfaces:**
- Produces: `schema.e2e-spec.ts` avec un helper `indexDef(name: string): Promise<string | null>`, qui lit `indexdef` dans `pg_indexes`. Les tâches 2 et 3 y ajoutent leurs tests.

- [ ] **Step 1: test** `it('index trigramme de recherche présent')` : `expect(await indexDef('product_translations_search_trgm')).toMatch(/USING gin \("searchText" gin_trgm_ops\)/)`.
- [ ] **Step 2:** Run `pnpm --filter @novavox/api test:integration -- schema`. Expected: FAIL (`null`).
- [ ] **Step 3:** Dans `ProductTranslation` : `@@index([searchText(ops: raw("gin_trgm_ops"))], type: Gin, map: "product_translations_search_trgm")`. Puis `pnpm exec prisma migrate dev --name restore_search_trgm_index`.
- [ ] **Step 4:** Run le test. Expected: PASS. Puis `pnpm exec prisma migrate dev` répond « Already in sync ».
- [ ] **Step 5:** Commit.

### Task 2: Une seule valeur par défaut, garantie en base (R2, R4)

**Files:**
- Modify: `prisma/schema.prisma` (generator : `previewFeatures = ["partialIndexes"]` ; modèles `Address`, `WishlistList`, `Market`, `ProductVariant`, `ProductSource`, `Order`)
- Modify: `apps/api/src/modules/admin/admin-products.service.ts` (enregistrement des variantes)
- Modify: `apps/api/src/modules/wishlist/wishlist.service.ts:14-15` (`defaultList`)
- Create: migration `<ts>_default_flags_unique` (générée)
- Test: `apps/api/test/schema.e2e-spec.ts`

**Interfaces:**
- Consumes: `indexDef` (tâche 1).

Index partiels, avec les noms imposés :

| Table | Index | Colonnes | Condition |
|---|---|---|---|
| addresses | `addresses_one_default` (unique) | userId | `"isDefault"` |
| wishlist_lists | `wishlist_lists_one_default` (unique) | userId | `"isDefault"` |
| markets | `markets_one_default` (unique) | isDefault | `"isDefault"` |
| product_variants | `product_variants_one_default` (unique) | productId | `"isDefault"` |
| product_sources | `product_sources_one_primary_product` (unique) | productId | `"isPrimary" AND "variantId" IS NULL` |
| product_sources | `product_sources_one_primary_variant` (unique) | productId, variantId | `"isPrimary" AND "variantId" IS NOT NULL` |
| orders | `orders_pending_reservation` | reservationExpiresAt | `status = 'PENDING_PAYMENT'` |

- [ ] **Step 1: tests** (insertion directe par Prisma sur un utilisateur ou produit créé dans le test) :
  - `it('refuse une deuxième adresse par défaut')` : le 2e `address.create` avec `isDefault: true` est rejeté avec `{ code: 'P2002' }`.
  - `it('refuse deux sources primaires sans variante')` : idem sur `productSource`, `variantId: null`.
  - `it('changer la variante par défaut vers la position 0')` : produit à 2 variantes, défaut en position 1. `PUT /api/v1/admin/products/:id` (via `loginOwner`) avec le défaut en position 0 → 200, et exactement une variante `isDefault`.
  - `it('ajouts simultanés aux favoris : une seule liste par défaut')` : nouvel utilisateur, `Promise.all` de 2 `POST /wishlist/items`. Les deux répondent 2xx et `count({ userId, isDefault: true }) === 1`.
- [ ] **Step 2:** Run. Expected: les 4 tests FAIL (les deux premiers parce que l'insertion passe).
- [ ] **Step 3:** Déclarer les index du tableau avec `where: raw("...")` (`@@unique` ou `@@index` selon la colonne « unique »). Puis `pnpm exec prisma migrate dev --name default_flags_unique`.
- [ ] **Step 4:** `AdminProductsService` : dans la transaction, avant la boucle des variantes, `tx.productVariant.updateMany({ where: { productId }, data: { isDefault: false } })`.
- [ ] **Step 5:** `WishlistService.defaultList` : sur `P2002` au `create`, relire avec `findFirstOrThrow({ where: { userId, isDefault: true } })`.
- [ ] **Step 6:** Run les tests + `pnpm exec prisma migrate dev` (« Already in sync »). Expected: PASS.
- [ ] **Step 7:** Commit.

### Task 3: Garde-fous sur les montants et les taux (R3)

**Files:**
- Create: `prisma/migrations/<ts>_amount_checks/migration.sql` (via `pnpm exec prisma migrate dev --create-only --name amount_checks`, puis SQL écrit à la main)
- Test: `apps/api/test/schema.e2e-spec.ts`

Contraintes (nom `<table>_<règle>`, `ALTER TABLE … ADD CONSTRAINT … CHECK (…)`) :

| Table | Règle |
|---|---|
| orders | `subtotal`, `"discountTotal"`, `"shippingTotal"`, `"taxTotal"`, `total` ≥ 0 |
| order_lines | `"unitPrice"` ≥ 0 ; `"unitDiscount"` entre 0 et `"unitPrice"` ; `"taxAmount"` ≥ 0 ; `total` ≥ 0 |
| payments | `amount` > 0 ; `"refundedAmount"` ≥ 0 (le plafond `≤ amount` existe déjà) |
| refunds | `amount` > 0 |
| return_lines | `quantity` > 0 |
| tax_rates | `"rateBps"` entre 0 et 10000 |
| shipping_methods | `"priceAmount"` ≥ 0 ; `"freeOverAmount"` NULL ou ≥ 0 ; `"minDays"` ≥ 0 et `"maxDays"` ≥ `"minDays"` |
| promotions | `value` ≥ 0 ; `type <> 'PERCENTAGE' OR value <= 10000` ; `"endsAt" IS NULL OR "endsAt" > "startsAt"` |
| exchange_rates | `rate` > 0 |
| inventories | `"alertThreshold"` ≥ 0 |
| product_sources | `"costAmount"` NULL ou ≥ 0 |
| promotion_redemptions | `amount` ≥ 0 |
| wishlist_items | `"priceAtAdd"` ≥ 0 |

- [ ] **Step 1: tests** (via `prisma.$executeRawUnsafe`, l'erreur PostgreSQL attendue a le code `23514`) :
  - `it('refuse un total de commande négatif')` : `UPDATE orders SET total = -1` sur une commande de démo → rejeté.
  - `it('refuse une promotion à plus de 100 %')` : `value = 10001`, `type = 'PERCENTAGE'` → rejeté.
  - `it('accepte un remboursement total')` : `UPDATE payments SET "refundedAmount" = amount` → accepté (Review Focus 5).
- [ ] **Step 2:** Run. Expected: les deux premiers FAIL, le troisième PASS.
- [ ] **Step 3:** Écrire la migration SQL du tableau.
- [ ] **Step 4:** `pnpm exec prisma migrate dev` (applique, puis « Already in sync »). Run les tests. Expected: PASS.
- [ ] **Step 5:** Commit.

### Task 4: Vérification d'ensemble

- [ ] **Step 1:** `pnpm exec prisma migrate reset --force` sur `novavox_app`, puis `pnpm db:seed:demo`. Expected: seed sans erreur (Review Focus 3).
- [ ] **Step 2:** `pnpm typecheck`, `pnpm test`, `pnpm --filter @novavox/api test:integration`. Expected: tout passe.
- [ ] **Step 3:** Commit si un ajustement a été nécessaire.
