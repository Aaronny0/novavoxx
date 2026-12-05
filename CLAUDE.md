# Règles du projet NOVAVOX

- **pnpm uniquement** (pas npm ni yarn). Commandes à la racine : voir `package.json`.
- **`.env` : accès complet.** Claude peut lire et modifier le `.env` local pour lancer, tester et configurer le projet. Ces valeurs servent au développement et sont distinctes de celles des conteneurs de production. Ne jamais commiter `.env` ni recopier ses secrets dans le code, les docs ou les messages.
- **Pas de Docker, sauf nécessité.** En local, on utilise :
  - le service Windows PostgreSQL 18 (`L:\PostgreSQL\18`, port **5434**). Base de l'app : `novavox_app` (utilisateur `novavox`, voir `DATABASE_URL`). Accès super-utilisateur local, pour créer des rôles ou des bases : `POSTGRES_ADMIN_URL` dans `.env` ;
  - le serveur de dev Next.js (`pnpm dev:web`) et l'API (`pnpm dev:api`).
- **Déploiement cible : un VPS.** Les fichiers Vercel et Netlify ne sont plus maintenus.
- **Documentation des bibliothèques : Context7.** Consulter Context7 avant d'écrire du code qui utilise une bibliothèque ou d'affirmer quoi que ce soit sur elle (versions récentes : Next 16, NestJS 12, Prisma 7, Zod 4, pnpm 11).
- **Paiements réels : reportés.** Ne pas les traiter tant que ce n'est pas demandé.
