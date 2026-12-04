# Architecture

## Vue d'ensemble

```
Navigateur ──► Next.js (apps/storefront)  ──rewrite /api/v1──►  NestJS (apps/api)  ──►  PostgreSQL
               • pages boutique /fr /es                          • modules métier
               • back-office /admin (FR)                         • Prisma 7 + adapter-pg
               • SSR via API_INTERNAL_URL                        • webhooks paiement
```

Le navigateur appelle uniquement `/api/v1/*` sur l'origine de la boutique. Next.js réécrit ces appels vers l'API. Les cookies de session (`nv_at` pour le jeton d'accès, `nv_rt` pour le rafraîchissement) sont donc `httpOnly`, `SameSite=Lax` et propres à la même origine. Pour le rendu serveur, Next.js appelle directement `API_INTERNAL_URL`.

## API (`apps/api/src`)

| Module | Rôle |
|---|---|
| `auth`, `users` | Inscription, connexion, rotation des jetons de rafraîchissement, sessions, vérification d'e-mail, mot de passe oublié, profil, adresses. |
| `catalog`, `categories`, `search` | Produits, variantes, attributs, marques, collections, recherche tolérante aux fautes et synonymes, sitemap. |
| `pricing`, `markets`, `shipping` | Marchés, devises, taux de change, TVA par pays, zones et modes de livraison. Tous les prix sont recalculés côté serveur. |
| `cart`, `checkout`, `orders`, `payments` | Panier invité ou connecté, réservation de stock, commande, machine à états (`orders/order-status.ts`), paiements par prestataire. |
| `inventory` | Mouvements de stock tracés (RECEIPT, ADJUSTMENT, RESERVATION, RELEASE, SALE, RETURN, CORRECTION), fournisseurs, imports CSV. |
| `returns`, `reviews`, `wishlist`, `notifications` | Après-vente, avis vérifiés, listes d'envies, alertes de prix et de retour en stock. |
| `content` | Campagnes, sections d'accueil, bandeaux, pages légales en Markdown, formulaire de contact. |
| `admin`, `audit` | Back-office protégé par permissions (`RequirePermissions`). Chaque écriture est enregistrée dans le journal d'audit. |
| `mail` | Envoi d'e-mails. Seul le transport `log` existe pour l'instant (voir QUESTIONS.md). |

Conventions :

- Validation Zod sur chaque entrée. Une erreur de validation renvoie un 422 avec `details: [{path, message, code}]`.
- Les erreurs métier passent par `AppError(code, message, status, details)`. Le front les traduit à partir du `code`.
- Protection CSRF : `OriginGuardMiddleware` refuse les écritures venant d'origines inconnues et exige du JSON.
- Sécurité HTTP : helmet ; limitation de débit globale (300 requêtes/min par IP) avec des limites plus strictes sur l'authentification.
- Montants en unités mineures (centimes, en entiers). Pourcentages de promotion en points de base.

## Storefront (`apps/storefront/src`)

- `app/[locale]/(shop)` : pages publiques et espace client. Les URL sont localisées via `i18n/routing.ts`, par exemple `/fr/produit/…` et `/es/producto/…`.
- `app/admin` : back-office, avec son propre layout racine. Il est hors du routage par langue, en français seulement, et non indexé.
- `services/api-client.ts` : appels depuis le navigateur. En cas de 401, la session est rafraîchie une seule fois, puis la requête est rejouée.
- `components/admin/kit.tsx` : briques génériques du back-office (tableaux, formulaires, requêtes et mutations).
- `src/proxy.ts` : détection de la langue (exclut `api`, `admin`, `_next`, `demo` et les fichiers).
- SEO : `sitemap.ts` (URL par langue avec alternates hreflang), `robots.ts` (indexation autorisée seulement si `NOVAVOX_ENV=production`), JSON-LD sur les fiches produit.

## Données

Schéma : `prisma/schema.prisma` (67 modèles). Migrations : `prisma/migrations`. Seed : `prisma/seed` (`reference.ts` pour les données de référence, `demo.ts` pour la démonstration, marquée `isDemo`).
