# Rapport de tests — passe 1 (2026-12-11)

Seules les commandes ci-dessous ont été exécutées. Tout ce qui n'y figure pas n'est **pas** testé.

| Test | Commande | Résultat | Preuve |
|---|---|---|---|
| Audit dépendances (avant) | `pnpm audit` | 1 vulnérabilité *high* : `effect` ≤ 3.22.0 (GHSA-7589-6fvf-x4pw) via `@prisma/config` | sortie pnpm |
| Correctif | override `effect: 3.22.6` + `pnpm install --no-frozen-lockfile` | lockfile modifié de 11 lignes (effect uniquement) | `git show 767dbbef9` |
| Audit (après) | `pnpm audit` | *No known vulnerabilities found* | sortie pnpm |
| Génération Prisma | `pnpm db:generate` | Prisma Client 7.10.1 généré | sortie |
| Typecheck | `pnpm typecheck` | `shared`, `api`, `storefront` : OK | sortie |
| Unitaires | `pnpm test` | shared 9/9, api 28/28 (5 fichiers), storefront 20/20 (6 fichiers) = **57/57** | sortie vitest |
| Garde-fous e2e | `NOVAVOX_ENV=production`, `E2E_DB_NAME=novavox_app`, hôte `db.example.com`, `playwright` direct | 4 refus attendus | messages « REFUS » / erreur de config |
| Isolation e2e | `pnpm e2e` | base `novavox_e2e` recréée, 11 migrations appliquées, seed référence + démo OK ; serveurs sur 4100/3100 ; la base `novavox_app` n'a pas été touchée ; `novavox_e2e` supprimée ensuite | log `novavoxx-backups\e2e-run-1.log` |
| Suite e2e Playwright | idem | **4/12 réussis, 8 échecs.** Réussis : 2 tests admin × 2 projets (redirection visiteur, API admin refuse l'anonyme). Échecs : tous les tests boutique, qui visitent `/fr/…` redirigé vers `/es` (constat C1). Le run a ensuite été **interrompu manuellement** (il ne se terminait pas). | log |

## Non exécutés
Tests d'intégration API (`pnpm --filter @novavox/api test:integration`), build complet, tests responsive, tests de sécurité, parcours client complet (20 scénarios demandés), erreurs (webhook invalide/rejoué, montant modifié…). Les échecs e2e ne sont **pas** attribuables à l'isolation : cause identifiée = redirection `/fr` → `/es`, à confirmer en rejouant après la décision sur la langue.

## Anomalie notée
Les logs montrent des `ECONNRESET` / `ECONNREFUSED` vers l'API e2e pendant la suite : l'API de dev tourne avec `node --watch` et peut redémarrer ; à vérifier en rejouant avec l'API construite (`pnpm build` puis `start`) pour des e2e stables.
