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
npm ci
npm run db:generate
npm run db:deploy          # migrations (jamais `migrate dev` ni `reset` en production)
npm run db:seed            # données de référence seulement (pas --demo en production)
npm run build
npm run start -w @novavox/api       # API (port API_PORT)
npm run start -w @novavox/storefront   # Next.js (port 3000)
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
npm run db:deploy   # applique les migrations postérieures à la sauvegarde
```

Testez une restauration au moins une fois par trimestre, dans une base jetable. Vérifiez ensuite `/health`, une fiche produit et la connexion au back-office.

## Données de démonstration

Le catalogue de démonstration (`isDemo = true`) ne doit pas être chargé en production. Si une base en contient, ces produits s'affichent avec un badge « Démo ». Le back-office permet de les archiver.

## Netlify (boutique seule)

`netlify.toml` compile uniquement la boutique (`apps/storefront`). L'API et la base ne tournent pas sur Netlify : tant que la variable Netlify `API_INTERNAL_URL` ne pointe pas vers une API joignable (`https://…/api/v1`), les pages qui lisent le catalogue affichent une erreur serveur. Après avoir défini la variable, relancez un déploiement : la réécriture `/api/v1` est figée au build.
