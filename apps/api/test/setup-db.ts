/**
 * Base de TEST éphémère : une base dédiée est créée pour chaque exécution
 * (nivora_it_<horodatage>), migrée, alimentée (référence + démo), puis supprimée à la fin.
 * Aucune base existante n'est jamais réinitialisée.
 */
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Client } from 'pg';

const ADMIN_URL = process.env.TEST_ADMIN_DATABASE_URL ?? 'postgresql://nivora:nivora_dev@localhost:54329/postgres';

export default async function setup() {
  const root = resolve(__dirname, '../../..');
  const name = `nivora_it_${Date.now()}`;
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}" ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
  await admin.end();

  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  process.env.TEST_DATABASE_URL = url.toString();
  const env = { ...process.env, DATABASE_URL: url.toString(), NODE_ENV: 'test', SEED_OWNER_EMAIL: 'owner@test.local', SEED_OWNER_PASSWORD: 'OwnerTest2026-secure' };
  execSync('pnpm exec prisma migrate deploy', { cwd: root, env, stdio: 'inherit' });
  execSync('pnpm exec tsx prisma/seed/index.ts --demo', { cwd: root, env, stdio: 'inherit' });

  return async () => {
    if (process.env.KEEP_TEST_DB) return;
    const c = new Client({ connectionString: ADMIN_URL });
    await c.connect();
    await c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await c.end();
  };
}
