/**
 * Enregistre en base les textes traduits par traducteur.py, après sauvegarde des textes d'origine.
 *   node scripts/traduction/importer-traductions.mjs <traduit.jsonl> [--appliquer]
 * Sans --appliquer : simple contrôle. Un texte est refusé s'il perd un nombre ou une référence du texte d'origine,
 * ou si sa longueur est incohérente : l'original reste alors en place.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(join(here, '../../.env'));
const [file, flag] = process.argv.slice(2);
const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const codes = (s) => (s.match(/[\p{L}\p{N}.\-/]*\p{N}[\p{L}\p{N}.\-/]*/gu) ?? []).map((c) => c.toLowerCase().replace(/[.,]+$/, ''));

function valid(original, translated) {
  if (!translated.trim()) return false;
  const ratio = translated.length / Math.max(original.length, 1);
  if (ratio > 2.5 || ratio < 0.3) return false;
  const lower = translated.toLowerCase();
  // Nombres et références (« RTX 5060 », « 550ml », « R20 ») : aucun ne doit disparaître.
  return codes(original).every((c) => lower.includes(c) || lower.includes(c.replace(/ml\b/, ' ml')));
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL.split('?')[0] });
await db.connect();
const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const folder = join(here, 'sauvegarde');
const backup = join(folder, `libres-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`);
if (flag === '--appliquer') {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, '.gitignore'), '*\n');
  writeFileSync(backup, '');
}

let ok = 0;
let refused = 0;
let unchanged = 0;
for (let i = 0; i < lines.length; i += 500) {
  const batch = lines.slice(i, i + 500);
  await db.query('begin');
  for (const { k, t } of batch) {
    const [id, field] = k.split('|');
    const { rows } = await db.query(`select "productId", name, description, "searchText" from product_translations where locale = 'es' and "productId" = $1`, [id]);
    const row = rows[0];
    if (!row) continue;
    const original = row[field];
    if (original === t) { unchanged++; continue; }
    if (!valid(original, t)) { refused++; continue; }
    ok++;
    if (flag !== '--appliquer') continue;
    appendFileSync(backup, JSON.stringify({ productId: row.productId, name: row.name, description: row.description, searchText: row.searchText }) + '\n');
    if (field === 'name') {
      await db.query(`update product_translations set name = $2, "searchText" = $3 where locale = 'es' and "productId" = $1`, [id, t, row.searchText.replace(normalize(row.name), normalize(t))]);
    } else {
      await db.query(`update product_translations set description = $2 where locale = 'es' and "productId" = $1`, [id, t]);
    }
  }
  await db.query('commit');
}
await db.end();
console.log(`${ok} textes ${flag === '--appliquer' ? 'enregistrés' : 'valides'}, ${refused} refusés (original conservé), ${unchanged} identiques${flag === '--appliquer' ? `. Sauvegarde : ${backup}` : ''}`);
