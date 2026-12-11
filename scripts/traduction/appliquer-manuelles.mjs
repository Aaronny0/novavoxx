/**
 * Enregistre les traductions rédigées à la main (manuelles.json), après sauvegarde.
 * Restauration : node scripts/traduction/traduire-fiches.mjs --restaurer <fichier.jsonl>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(join(here, '../../.env'));
const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const db = new pg.Client({ connectionString: process.env.DATABASE_URL.split('?')[0] });
await db.connect();
const before = [];
await db.query('begin');
for (const t of JSON.parse(readFileSync(join(here, 'manuelles.json'), 'utf8'))) {
  const { rows } = await db.query(
    `select "productId", name, "shortDescription", description, "seoTitle", "seoDescription", "searchText" from product_translations where locale = 'es' and "productId"::text like $1`,
    [`${t.id}%`],
  );
  if (rows.length !== 1) throw new Error(`${t.id} : ${rows.length} fiche(s) trouvée(s)`);
  const row = rows[0];
  before.push(row);
  const name = t.name ?? row.name;
  await db.query(`update product_translations set name = $2, description = $3, "searchText" = $4 where locale = 'es' and "productId" = $1`, [
    row.productId,
    name,
    t.description ?? row.description,
    row.searchText.replace(normalize(row.name), normalize(name)),
  ]);
}
const folder = join(here, 'sauvegarde');
mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, '.gitignore'), '*\n');
const backup = join(folder, `manuelles-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`);
writeFileSync(backup, before.map((r) => JSON.stringify(r)).join('\n'));
await db.query('commit');
await db.end();
console.log(`${before.length} fiches traduites. Sauvegarde : ${backup}`);
