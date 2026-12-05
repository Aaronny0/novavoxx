# Déploiement, exploitation et sauvegardes

## Environnements

| Variable | Développement | Préproduction | Production |
|---|---|---|---|
| `NODE_ENV` | development | production | production |
| `NOVAVOX_ENV` | development | staging (indexation interdite) | production |
| `COOKIE_SECURE` | false | true | true (obligatoire, sinon l'API refuse de démarrer) |
| `PAYMENT_PROVIDERS` | test | test autorisé seulement si `NODE_ENV≠production` | prestataire réel (le prestataire `test` est refusé) |
| `JWT_ACCESS_SECRET` | valeur d'exemple | secret aléatoire de 32 caractères ou plus | secret aléatoire distinct |

Toutes les variables sont décrites dans `.env.example`. L'API valide sa configuration au démarrage (`apps/api/src/config/env.ts`) et refuse de démarrer si elle est invalide.

## Procédure

```powershell
pnpm install --frozen-lockfile
pnpm db:generate
pnpm db:deploy          # migrations (jamais `migrate dev` ni `reset` en production)
pnpm db:seed            # données de référence seulement (pas --demo en production)
pnpm build
pnpm --filter @novavox/api start       # API (port API_PORT)
pnpm --filter @novavox/storefront start   # Next.js (port 3000)
```

### Base existante : vérifier avant `pnpm db:deploy`

Les migrations du 2026-12-05 ajoutent des index « une seule valeur par défaut » et des contraintes sur les montants. Sur une base neuve, rien à faire. Sur une base qui contient déjà des données, lancez d'abord cette requête : chaque ligne renvoyée bloquerait la migration et doit être corrigée à la main.

```sql
SELECT 'addresses' AS t, "userId"::text AS k FROM addresses WHERE "isDefault" GROUP BY 1, 2 HAVING count(*) > 1
UNION ALL SELECT 'wishlist_lists', "userId"::text FROM wishlist_lists WHERE "isDefault" GROUP BY 1, 2 HAVING count(*) > 1
UNION ALL SELECT 'markets', 'default' FROM markets WHERE "isDefault" GROUP BY 1, 2 HAVING count(*) > 1
UNION ALL SELECT 'product_variants', "productId"::text FROM product_variants WHERE "isDefault" GROUP BY 1, 2 HAVING count(*) > 1
UNION ALL SELECT 'product_sources', concat("productId", '/', "variantId") FROM product_sources WHERE "isPrimary" GROUP BY 1, 2 HAVING count(*) > 1
UNION ALL SELECT 'orders', id::text FROM orders WHERE least(subtotal, "discountTotal", "shippingTotal", "taxTotal", total) < 0
UNION ALL SELECT 'order_lines', id::text FROM order_lines WHERE "unitPrice" < 0 OR "unitDiscount" < 0 OR "unitDiscount" > "unitPrice" OR "taxAmount" < 0 OR total < 0
UNION ALL SELECT 'payments', id::text FROM payments WHERE amount < 0 OR "refundedAmount" < 0
UNION ALL SELECT 'refunds', id::text FROM refunds WHERE amount <= 0
UNION ALL SELECT 'promotions', id::text FROM promotions WHERE value < 0 OR (type = 'PERCENTAGE' AND value > 10000) OR "endsAt" <= "startsAt"
UNION ALL SELECT 'shipping_methods', id::text FROM shipping_methods WHERE "priceAmount" < 0 OR "minDays" < 0 OR "maxDays" < "minDays";
```

À prévoir :

- PostgreSQL managé, avec TLS. Le serveur embarqué `scripts/dev-db.mjs` sert **uniquement** au développement.
- Reverse proxy en HTTPS devant Next.js. L'API peut rester privée, puisque Next.js la joint via `API_INTERNAL_URL`. Seul le chemin des webhooks doit être joignable par les prestataires : soit directement, soit via la réécriture `/api/v1`.
- `CORS_ORIGINS` et `STOREFRONT_URL` doivent correspondre au domaine public. `NEXT_PUBLIC_SITE_URL` sert au sitemap et aux URL canoniques.
- Sonde de santé : `GET /api/v1/health`.

## Sauvegarde et restauration

Sauvegarde quotidienne, avec au minimum 30 jours de rétention et une copie hors site :

```powershell
pg_dump --format=custom --no-owner --file=novavox-YYYYMMDD.dump "$env:DATABASE_URL"
```

Restauration dans une base **vide**, après avoir arrêté l'API :

```powershell
pg_restore --no-owner --clean --if-exists --dbname="$env:DATABASE_URL" novavox-YYYYMMDD.dump
pnpm db:deploy   # applique les migrations postérieures à la sauvegarde
```

Testez une restauration au moins une fois par trimestre, dans une base jetable. Vérifiez ensuite `/health`, une fiche produit et la connexion au back-office.

## Données de démonstration

Le catalogue de démonstration (`isDemo = true`) ne doit pas être chargé en production. Si une base en contient, ces produits s'affichent avec un badge « Démo ». Le back-office permet de les archiver.

## Vitrine en ligne en lecture seule (sans API)

Quand la boutique est déployée sur Vercel ou Netlify sans `API_INTERNAL_URL`, elle sert une **capture du catalogue** (`apps/storefront/src/data/catalog-snapshot.json`) :

- **Fonctionne :** pages, catégories, fiches produits, avis, recherche, tri par prix, filtre de marque.
- **Désactivé :** panier, compte, connexion et commandes. Les écritures renvoient le code `read_only`, avec un message clair pour le visiteur.

Mettre la capture à jour après un changement de catalogue :

```powershell
pnpm dev:api                                   # API locale + base
pnpm --filter @novavox/storefront dev:snapshot       # boutique en mode capture (port 3000)
pnpm --filter @novavox/storefront snapshot           # parcourt toutes les pages et écrit la capture
```

Pour tester la vitrine en local, API arrêtée : `pnpm --filter @novavox/storefront dev:readonly`. Commitez et poussez ensuite `catalog-snapshot.json`.

## Vercel (boutique + API + Postgres)

Deux projets Vercel sur le même dépôt :

1. **API** — Root Directory `apps/api`. `apps/api/vercel.json` lance `scripts/vercel-api-build.mjs` : `prisma generate`, `prisma migrate deploy`, seed, puis compilation. `api/index.js` sert l'API NestJS compilée comme fonction.
   - Base : Postgres managé (par exemple Neon via le Marketplace Vercel), relié au projet pour fournir `DATABASE_URL`.
   - Variables : `JWT_ACCESS_SECRET` (32 caractères ou plus), `COOKIE_SECURE=true`, `NOVAVOX_ENV=staging`, `PAYMENT_PROVIDERS=test`, `CORS_ORIGINS` et `STOREFRONT_URL` (URL de la boutique), `SEED_DEMO=true` pour charger le catalogue de démonstration, et `SEED_OWNER_PASSWORD` (mot de passe du compte propriétaire, sinon il est généré puis perdu).
   - `NOVAVOX_ENV=staging` autorise le paiement de test malgré `NODE_ENV=production`. Avec `NOVAVOX_ENV=production`, il reste refusé.
2. **Boutique** — Root Directory `apps/storefront`. Variable `API_INTERNAL_URL=https://<projet-api>.vercel.app/api/v1`, puis redéploiement : sans elle, la boutique affiche « catalogue bientôt disponible ».

## Netlify (boutique seule)

`netlify.toml` compile uniquement la boutique (`apps/storefront`). L'API et la base ne tournent pas sur Netlify : tant que la variable Netlify `API_INTERNAL_URL` ne pointe pas vers une API joignable (`https://…/api/v1`), les pages qui lisent le catalogue affichent une erreur serveur. Après avoir défini la variable, relancez un déploiement : la réécriture `/api/v1` est figée au build.
