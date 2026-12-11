/**
 * Écrit les textes espagnols encore en français ou en anglais (noms et descriptions libres), les plus vendus d'abord.
 *   node scripts/traduction/exporter-textes.mjs <sortie.jsonl> [nombre maximal de produits]
 */
import { createWriteStream } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(join(here, '../../.env'));
const [file, max] = process.argv.slice(2);

const db = new pg.Client({ connectionString: process.env.DATABASE_URL.split('?')[0] });
await db.connect();
// Un nom identique au nom français n'a jamais été traduit ; une description libre non plus quand elle est identique.
const { rows } = await db.query(
  `select e."productId" id, e.name, f.name fr_name, e.description, f.description fr_description
   from product_translations e
   join product_translations f on f."productId" = e."productId" and f.locale = 'fr'
   join products p on p.id = e."productId"
   where e.locale = 'es' and p.status = 'PUBLISHED'
   order by p."salesCount" desc, p."publishedAt" desc, p.id
   ${max ? `limit ${Number(max)}` : ''}`,
);
const out = createWriteStream(file);
let n = 0;
for (const r of rows) {
  if (r.name === r.fr_name) out.write(JSON.stringify({ k: `${r.id}|name`, t: r.name }) + '\n'), n++;
  if (r.description && r.description === r.fr_description && !r.description.includes('### Características')) out.write(JSON.stringify({ k: `${r.id}|description`, t: r.description }) + '\n'), n++;
}
out.end();
await db.end();
console.log(`${n} textes exportés pour ${rows.length} produits`);
