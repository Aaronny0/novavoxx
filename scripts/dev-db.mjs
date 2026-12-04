// Base PostgreSQL locale de DÉVELOPPEMENT (binaires embarqués, aucune installation système).
// Ne jamais utiliser en préproduction/production : utiliser un PostgreSQL managé.
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';

const dataDir = new URL('../.pgdata', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'nivora',
  password: 'nivora_dev',
  port: Number(process.env.PGPORT ?? 54329),
  persistent: true,
  // UTF-8 obligatoire (sinon Windows initialise en WIN1252 et refuse des caractères comme « − »).
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

const fresh = !existsSync(dataDir);
if (fresh) await pg.initialise();
await pg.start();
// Bases UTF-8 explicites (idempotent).
const client = pg.getPgClient();
await client.connect();
for (const db of ['nivora_app', 'nivora_test']) {
  const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [db]);
  if (!rowCount) await client.query(`CREATE DATABASE ${db} ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
}
await client.end();
void fresh;
console.log(`PostgreSQL dev prêt sur le port ${process.env.PGPORT ?? 54329} (Ctrl+C pour arrêter)`);
const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
