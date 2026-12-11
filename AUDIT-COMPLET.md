# Audit NOVAVOX — passe 1 (inventaire, sécurité des dépendances, tests)

Date : 2026-12-11 · Branche : `chore/audit-consolidation-20261211` · Point de restauration : tag `restore/pre-audit-20261211`.

**Portée de cette passe.** Ce document ne contient que ce qui a été **lu ou exécuté** pendant la passe 1. Les domaines non encore audités sont listés en section 7 : ils ne sont ni validés ni déclarés conformes.

## 1. Point de restauration

| Élément | Où | Contenu |
|---|---|---|
| Tag Git | `restore/pre-audit-20261211` | HEAD au début de l'audit |
| Branche de travail | `chore/audit-consolidation-20261211` | tous les changements de l'audit |
| Sauvegarde base | `C:\Users\PC\Documents\novavoxx-backups\novavox_app-20261211.dump` (80 Mo, format custom) | `novavox_app` : 49 706 produits, 59 993 variantes, 208 197 images, 25 utilisateurs, 0 commande |
| Diff non commité | `novavoxx-backups\uncommitted-tracked-20261211.patch` | `scripts/sync-amazon-es.mjs`, `scripts/traduction/traducteur.py` (travail antérieur, **non commité par l'audit**) |
| Fichiers non suivis | `novavoxx-backups\untracked-list-20261211.txt` | 132 entrées au moment de la sauvegarde (images, CSV de collecte) |

Les fichiers non suivis ne sont **pas** couverts par Git : le tag ne les protège pas. Aucun n'a été touché.

## 2. Architecture réelle (vérifiée dans le code)

- Monorepo pnpm 11 (`nodeLinker: hoisted`) : `apps/api` (NestJS), `apps/storefront` (Next.js 16, boutique + `/admin`), `packages/shared`, `prisma/` (1 477 lignes, 11 migrations, seed `reference` + `demo`).
- 186 routes API détectées dans 17 contrôleurs (voir `ROUTES-MATRIX.md`). Accès par `@Public()` / `@RequirePermissions('x.y')`, validation Zod via `@ZBody/@ZQuery`.
- Le navigateur n'appelle que `/api/v1/*` sur l'origine de la boutique (réécriture Next → API). Cookies `nv_at` / `nv_rt` httpOnly.
- Docs existantes lues : `README`, `QUESTIONS.md`, `docs/ARCHITECTURE.md`, `docs/PAYMENTS.md`, `docs/DEPLOYMENT.md`. Elles décrivent encore Vercel/Netlify et un « catalogue de démonstration » ; `CLAUDE.md` indique qu'ils ne sont plus maintenus (cible : VPS).

## 3. Constats (classés)

### Critiques / à décider
| # | Constat | Preuve | Conséquence |
|---|---|---|---|
| C1 | **Le français est désactivé dans le code.** `routing.ts` : `locales: [DEFAULT_LOCALE]` ; `next.config.ts` redirige `/fr/*` → `/es`. Le cahier des charges demande FR + ES. | `apps/storefront/src/i18n/routing.ts:10`, `next.config.ts` (redirects) | Les 12 tests e2e visitent `/fr/…` : 8 échouent (voir TEST-REPORT). **Décision propriétaire** : réactiver le FR ou acter ES seul. |
| C2 | **Un processus automatique commite des lots de photos sur la branche courante.** Les commits `Photos produits : lot-0NN` sont passés de lot-009 à lot-017 pendant l'audit et atterrissent sur la branche checkoutée. | `git log` | Mélange de l'historique de l'audit et de milliers d'images. À arrêter ou à rediriger vers sa propre branche. |
| C3 | **Dépôt obèse.** `.git` ≈ 3,1 Go (pack 2,13 Go + 1,01 Go de fichiers `tmp_pack`/`tmp_obj` orphelins). 76 465 fichiers de `mda-collecte/` et ~51 000 images de `apps/storefront/public/catalog/{amazon,mda}` sont **suivis par Git**. | `git count-objects -vH`, `git ls-files` | Clone lent, sauvegarde coûteuse, contraire au principe « pas d'images dans Git ». Exige stockage objet + migration des références (phase 7). |
| C4 | Paiement réel absent, facturation absente, e-mail réel non configuré, textes légaux non fournis. | `docs/PAYMENTS.md`, `QUESTIONS.md` | Blocants externes pour l'ouverture (comptes/décisions du propriétaire). |

### Sécurité / dépendances
| # | Constat | État |
|---|---|---|
| S1 | `effect` 3.20.0 (GHSA-7589-6fvf-x4pw, ReDoS, high) tiré par `prisma → @prisma/config`, **exactement** 3.20.0 | **Corrigé** : `overrides: effect: 3.22.6` (`pnpm-workspace.yaml`). `pnpm audit` : *No known vulnerabilities*. `prisma generate`, typecheck, tests unitaires OK après correction. Surveiller : à retirer quand `@prisma/config` embarquera ≥ 3.22.1. |
| S2 | Tests e2e Playwright sur la base courante | **Corrigé** : `apps/storefront/scripts/e2e.mjs` (base `novavox_e2e` recréée à chaque run, refus si production / hôte distant / nom non `*_e2e`, ports 4100/3100, jamais de réutilisation des serveurs de dev). 4 refus testés. Les tests d'intégration API utilisaient déjà une base éphémère (`apps/api/test/setup-db.ts`). |
| S3 | `@parcel/watcher` : `allowBuilds: false` | **Non modifié.** Tiré uniquement par `next-intl` (2.6.0), usage : watcher de dev pour les messages. Le repli existe ; aucun besoin en production. Recommandation : laisser `false` (pas de script natif en prod). À tester : `pnpm dev:web` modifiant un fichier de messages. |
| S4 | Avertissement `pg` | **Non résolu.** `pg` 8.23.1 via `@prisma/adapter-pg` 7.10.1. Le texte exact de l'avertissement n'a pas été capturé : à relever (`node --trace-deprecation`) avant de choisir un correctif. |

### Cohérence données / config
- `.env.example` contient encore l'ancien nom `nivora` (utilisateur, base) et le port 54329 ; le projet réel utilise `novavox_app` / port 5434 (CLAUDE.md). Les préfixes de bases de test API sont aussi `nivora_it_…`. À normaliser.
- Variables présentes dans `.env` : 26 noms (API, JWT, cookies, paiement test, SMTP, VAPID, admin e-mails, DB, `POSTGRES_ADMIN_URL`). `.env.example` mentionne en plus `GOOGLE_CLIENT_ID` et `NEXT_PUBLIC_GA_ID` absents de `.env`. Comparaison exhaustive code ⇄ `.env.example` ⇄ docs : **à faire** (ENVIRONMENT.md).
- Sélecteur de produits admin : `catalog-config.tsx:240` résout les produits sélectionnés avec une page limitée (QUESTIONS.md n°15 : 100 premiers). Catalogue réel : ~49 700 produits → défaut **confirmé par QUESTIONS.md**, correction à faire (recherche serveur paginée).
- Fichiers parasites à la racine : `check.txt`, `kill_result.txt`, `ping_result.txt`, `procs.txt`, `raw_count.txt`, `status.txt`, `stop_result.txt` (suivis par Git), `plan.md`/`progression.md`/`rapport.md` (docs de reprise historiques, à fusionner dans `docs/`).

### Frontend ⇄ backend (analyse statique)
- 186 routes ; 23 sans consommateur détecté, dont la plupart sont en réalité appelées via des chemins dynamiques (`/admin/${def.path}`, `/admin/products/${id}/${action}`, `/auth/refresh` dans un gabarit) ou n'ont pas à l'être (`/health`, webhooks, `/sitemap`, `/analytics/track`). **Aucun appel frontend vers une route inexistante n'a été trouvé** par cette analyse ; les « orphelins » restants sont des URL de pages `/admin/*`.
- Limite : ceci n'est pas une preuve de bon fonctionnement. Les formats de réponse, les noms de champs et la gestion d'erreur n'ont pas été comparés champ par champ.

## 4. Ce qui est implémenté (d'après le code et les docs, non testé ici sauf mention)
Catalogue/variantes/marques/collections, recherche tolérante, marchés/TVA/livraison, panier invité+connecté, checkout, commandes (machine à états), paiement via prestataire `test` + webhook signé idempotent, remboursements plafonnés, inventaire à mouvements tracés, retours, avis, favoris, notifications, back-office à permissions + journal d'audit, SEO (sitemap, robots, JSON-LD), PWA admin + push, analytics internes.

## 5. Ce qui est absent ou partiel (selon le code et QUESTIONS.md)
Prestataire de paiement réel ; envoi d'e-mails réel (transport `log` seul par défaut, SMTP prévu) ; facturation PDF/avoirs ; fiscalité Canaries (IGIC) / Ceuta-Melilla (IPSI) ; téléversement média ; import XLSX/FTP/API ; export RGPD et suppression de compte en libre-service ; réseaux sociaux (mention « bientôt » prévue) ; file de traitement des commandes « à confirmer fournisseur » ; documents de déploiement VPS.

## 6. Règle commerciale « En stock » affiché systématiquement
Non implémentée ni modifiée. Risque à instruire avant toute activation : en droit espagnol et européen, annoncer une disponibilité non vérifiée peut constituer une pratique commerciale trompeuse (directive 2005/29/CE, Ley General para la Defensa de los Consumidores y Usuarios) et engage des obligations de délai de livraison (30 jours par défaut). **À valider avec un professionnel** ; proposition transparente : afficher « Disponible sur commande — expédition sous X jours » tant que la disponibilité n'est pas confirmée, avec file opérationnelle de confirmation fournisseur. Aucune quantité physique fictive ne sera créée.

## 7. Non encore audité (phases suivantes)
Contrôle d'accès par rôle (matrice permissions réelle), CSRF/XSS/injections, rate limiting, upload, webhooks (tests d'abus), CORS/cookies en domaine réel, panier/commande/stock concurrent (double vente), RGPD, e-mails, SEO/perf mesurés, responsive, accessibilité, back-office écran par écran, scripts d'import (logique à préserver), variables d'environnement exhaustives, dépendances hors `effect`.
