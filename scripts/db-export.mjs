// Export logique complet de la base : un fichier JSON Lines par table + manifest.json (nombre de lignes).
//   node --env-file=.env scripts/db-export.mjs <dossier-de-sortie>
// Lecture seule, dans une seule transaction (instantané cohérent).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const out = process.argv[2];
if (!out) throw new Error('Dossier de sortie manquant.');
mkdirSync(out, { recursive: true });

const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
await db.query('begin transaction isolation level repeatable read read only');
const tables = (await db.query(`select tablename from pg_tables where schemaname='public' order by 1`)).rows.map((r) => r.tablename);
const manifest = {};
for (const t of tables) {
  const { rows } = await db.query(`select row_to_json(x)::text j from "${t}" x`);
  writeFileSync(join(out, `${t}.jsonl`), rows.map((r) => r.j).join('\n'), 'utf8');
  manifest[t] = rows.length;
}
await db.query('commit');
await db.end();
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`${tables.length} tables, ${Object.values(manifest).reduce((a, b) => a + b, 0)} lignes → ${out}`);
