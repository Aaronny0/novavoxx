#!/usr/bin/env node
/**
 * Lance les tests e2e Playwright sur une base PostgreSQL DÉDIÉE (`novavox_e2e` par défaut).
 *
 * Garanties :
 *  - la base cible doit se terminer par `_e2e` et différer de DATABASE_URL (développement) ;
 *  - refus si NOVAVOX_ENV/NODE_ENV valent `production` ou si l'hôte n'est pas local
 *    (sauf E2E_ALLOW_REMOTE_DB=1, à n'utiliser que pour une base de CI jetable) ;
 *  - la base est supprimée puis recréée, migrée et alimentée (référence + démo) avant chaque exécution ;
 *  - l'API et la boutique de test tournent sur d'autres ports (4100 / 3100) et ne réutilisent jamais
 *    les serveurs de développement.
 * Aucun secret n'est affiché.
 */
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { config as loadDotenv } from 'dotenv';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
loadDotenv({ path: resolve(root, '.env'), quiet: true });
const require = createRequire(resolve(root, 'package.json'));
const { Client } = require('pg');

const fail = (msg) => {
  console.error(`\n[e2e] REFUS : ${msg}\n`);
  process.exit(1);
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const API_PORT = process.env.E2E_API_PORT ?? '4100';
const WEB_PORT = process.env.E2E_WEB_PORT ?? '3100';

// ── Garde-fous d'environnement ──────────────────────────────────────────────
if (process.env.NOVAVOX_ENV === 'production' || process.env.NODE_ENV === 'production') {
  fail('NOVAVOX_ENV/NODE_ENV = production : les tests e2e détruisent et recréent leur base.');
}
const devUrl = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const adminSrc = process.env.E2E_ADMIN_DATABASE_URL ?? process.env.POSTGRES_ADMIN_URL;
if (!adminSrc) fail('POSTGRES_ADMIN_URL (ou E2E_ADMIN_DATABASE_URL) est requis pour créer la base e2e.');

const e2eUrl = new URL(adminSrc);
const e2eName = process.env.E2E_DB_NAME ?? 'novavox_e2e';
if (!/^[a-z0-9_]+_e2e$/.test(e2eName)) fail(`nom de base e2e invalide « ${e2eName} » (attendu : [a-z0-9_]+_e2e).`);
if (!LOCAL_HOSTS.has(e2eUrl.hostname) && process.env.E2E_ALLOW_REMOTE_DB !== '1') {
  fail(`hôte PostgreSQL non local (${e2eUrl.hostname}).`);
}
if (devUrl && devUrl.hostname === e2eUrl.hostname && devUrl.port === e2eUrl.port && devUrl.pathname.replace('/', '') === e2eName) {
  fail('la base e2e est identique à DATABASE_URL.');
}
const adminUrl = new URL(adminSrc);
adminUrl.pathname = '/postgres';
e2eUrl.pathname = `/${e2eName}`;

// ── Recréation contrôlée de la base ─────────────────────────────────────────
const admin = new Client({ connectionString: adminUrl.toString() });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${e2eName}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${e2eName}" ENCODING 'UTF8' TEMPLATE template0`);
await admin.end();
console.log(`[e2e] base « ${e2eName} » recréée sur ${e2eUrl.hostname}:${e2eUrl.port}.`);

const env = {
  ...process.env,
  DATABASE_URL: e2eUrl.toString(),
  NODE_ENV: 'development',
  NOVAVOX_ENV: 'development',
  API_PORT,
  API_INTERNAL_URL: `http://localhost:${API_PORT}/api/v1`,
  CORS_ORIGINS: `http://localhost:${WEB_PORT}`,
  STOREFRONT_URL: `http://localhost:${WEB_PORT}`,
  NEXT_PUBLIC_SITE_URL: `http://localhost:${WEB_PORT}`,
  NEXT_DIST_DIR: '.next-e2e',
  COOKIE_SECURE: 'false',
  PAYMENT_PROVIDERS: 'test',
  MAIL_TRANSPORT: 'log',
  E2E_DB_ISOLATED: '1',
  E2E_API_PORT: API_PORT,
  E2E_WEB_PORT: WEB_PORT,
  E2E_BASE_URL: `http://localhost:${WEB_PORT}`,
  SEED_OWNER_EMAIL: process.env.SEED_OWNER_EMAIL ?? 'owner@test.local',
  SEED_OWNER_PASSWORD: process.env.SEED_OWNER_PASSWORD ?? 'OwnerTest2026-secure',
};

const run = (cmd, args, cwd = root) => {
  const r = spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error(`[e2e] échec : ${cmd} ${args.join(' ')}`);
    process.exit(r.status ?? 1);
  }
};

run('pnpm', ['exec', 'prisma', 'migrate', 'deploy']);
run('pnpm', ['exec', 'tsx', 'prisma/seed/index.ts', '--demo']);

const pw = spawnSync('pnpm', ['exec', 'playwright', 'test', ...process.argv.slice(2)], { cwd: resolve(here, '..'), env, stdio: 'inherit', shell: true });

if (!process.env.E2E_KEEP_DB) {
  const a = new Client({ connectionString: adminUrl.toString() });
  await a.connect();
  await a.query(`DROP DATABASE IF EXISTS "${e2eName}" WITH (FORCE)`);
  await a.end();
  console.log(`[e2e] base « ${e2eName} » supprimée.`);
}
process.exit(pw.status ?? 1);
