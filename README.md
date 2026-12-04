# NOVAVOX

Boutique en ligne internationale, à vendeur unique (spécification v2.0 « Arctic Prestige »).

| Partie | Technologie | Dossier |
|---|---|---|
| Boutique et back-office | Next.js 16, React, TypeScript strict, Tailwind, next-intl (fr / es), TanStack Query, Zustand, React Hook Form, Zod | `apps/storefront` |
| API | NestJS, Zod, Prisma 7 (adaptateur `pg`) | `apps/api` |
| Types et schémas partagés | TypeScript | `packages/shared` |
| Base de données | PostgreSQL : schéma, migrations, seed | `prisma/` |

Pour les détails, voir [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/PAYMENTS.md](docs/PAYMENTS.md) et les questions encore ouvertes dans [QUESTIONS.md](QUESTIONS.md).

## Démarrage local

Prérequis : Node 22 ou plus récent. Aucune installation de PostgreSQL n'est nécessaire en local, car un serveur embarqué est fourni.

```powershell
npm install
copy .env.example .env
npm run db:start          # PostgreSQL embarqué sur le port 54329 (laisser tourner)
npm run db:deploy         # applique les migrations
npm run db:seed:demo      # données de référence + catalogue de démonstration
npm run dev:api           # API sur http://localhost:4000/api/v1 (Swagger : /api/docs)
npm run dev:web           # boutique sur http://localhost:3000, back-office sur /admin
```

Le seed crée un compte propriétaire. Si `SEED_OWNER_PASSWORD` n'est pas défini, un mot de passe aléatoire est généré et écrit dans `.seed-credentials.local`, un fichier ignoré par git. Changez ce mot de passe après la première connexion.

`npm run db:seed` charge seulement les données de référence (marchés, rôles, réglages). `npm run db:seed:demo` ajoute le catalogue de démonstration. Chaque élément de démonstration porte `isDemo = true` et s'affiche avec un badge « Démo ».

## Tests

```powershell
npm run typecheck
npm test                                  # tests unitaires (API + storefront)
npm run test:integration -w @novavox/api   # tests d'intégration API (base requise)
npm run e2e -w @novavox/storefront         # Playwright, desktop + mobile
```

Les tests e2e utilisent le navigateur Edge déjà installé (`PW_CHANNEL=chrome` pour Chrome). Ils réutilisent les serveurs déjà lancés, ou les démarrent eux-mêmes. Attention : ils passent de vraies commandes de test dans la base courante, avec des e-mails `e2e…@test.local`.

## Règles du projet

- **Aucune fausse fonctionnalité.** Une page n'est livrée que lorsque son API fonctionne réellement. Un service non configuré (paiement réel, transport d'e-mails…) l'indique clairement au lieu de faire semblant.
- **Tout calcul sensible est fait côté serveur** : prix, taxes, promotions, frais de port, stock et statuts de paiement. Le navigateur n'envoie que des identifiants et des quantités.
- **Un paiement n'est confirmé que par un webhook signé**, jamais par une redirection du navigateur.
- **Les données de démonstration restent séparées** (`isDemo`). Le prestataire de paiement `test` est refusé au démarrage en production.
