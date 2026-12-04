// Build de l'API sur Vercel (projet « API », Root Directory = apps/api).
// Génère Prisma, applique les migrations, charge les données si demandé, puis compile shared + API.
import { execSync } from 'node:child_process';

const run = (cmd) => {
  console.log(`\n▶ ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
};

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquante : reliez la base Postgres au projet Vercel de l’API.');

run('npx prisma generate');
run('npx prisma migrate deploy');
// SEED_DEMO=true : données de référence + catalogue de démonstration (idempotent). Sinon, référence seule.
run('npx tsx prisma/seed/index.ts');
run('npm run build -w @novavox/shared');
run('npm run build -w @novavox/api');
