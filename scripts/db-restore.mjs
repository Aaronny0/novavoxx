// Restaure un export de scripts/db-export.mjs dans une base VIDE dont le schéma est déjà créé.
//   1. DATABASE_URL=<cible> npx prisma migrate deploy
//   2. TARGET_DATABASE_URL=<cible> node scripts/db-restore.mjs <dossier-export>
// Refuse d'écrire dans une base qui contient déjà des produits ou des comptes. Tout ou rien (une transaction).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const dir = process.argv[2];
const url = process.env.TARGET_DATABASE_URL;
if (!dir || !url) throw new Error('Usage : TARGET_DATABASE_URL=… node scripts/db-restore.mjs <dossier-export>');
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));

const db = new pg.Client(url);
await db.connect();
for (const t of ['products', 'users']) {
  const { rows } = await db.query(`select count(*)::int n from "${t}"`);
  if (rows[0].n > 0) throw new Error(`La base cible contient déjà ${rows[0].n} lignes dans « ${t} » : restauration refusée.`);
}

// Ordre d'insertion : une table après celles qu'elle référence.
const deps = (await db.query(`
  select c.conrelid::regclass::text child, c.confrelid::regclass::text parent
  from pg_constraint c join pg_namespace n on n.oid = c.connamespace
  where c.contype = 'f' and n.nspname = 'public'`)).rows.map((r) => ({ child: r.child.replaceAll('"', ''), parent: r.parent.replaceAll('"', '') }));
const tables = Object.keys(manifest).filter((t) => t !== '_prisma_migrations');
const order = [];
const placed = new Set();
while (order.length < tables.length) {
  const ready = tables.filter((t) => !placed.has(t) && deps.every((d) => d.child !== t || d.parent === t || placed.has(d.parent)));
  if (!ready.length) throw new Error(`Dépendances circulaires : ${tables.filter((t) => !placed.has(t)).join(', ')}`);
  for (const t of ready) { order.push(t); placed.add(t); }
}

await db.query('begin');
try {
  // Les données de référence créées par les migrations sont remplacées par celles de l'export.
  await db.query(`truncate ${tables.map((t) => `"${t}"`).join(', ')} cascade`);
  for (const t of order) {
    const lines = readFileSync(join(dir, `${t}.jsonl`), 'utf8').split('\n').filter(Boolean);
    // Colonnes calculées exclues ; une table qui se référence (catégories) est insérée en une seule instruction.
    const cols = (await db.query(`select column_name from information_schema.columns where table_schema='public' and table_name=$1 and is_generated='NEVER' order by ordinal_position`, [t])).rows.map((r) => `"${r.column_name}"`).join(', ');
    const selfRef = deps.some((d) => d.child === t && d.parent === t);
    const size = selfRef ? lines.length || 1 : 500;
    for (let i = 0; i < lines.length; i += size) {
      await db.query(`insert into "${t}" (${cols}) select ${cols} from json_populate_recordset(null::"${t}", $1::json)`, [`[${lines.slice(i, i + size).join(',')}]`]);
    }
  }
  // Séquences recalées sur les valeurs restaurées.
  const seqs = (await db.query(`select table_name t, column_name c, pg_get_serial_sequence(format('%I', table_name), column_name) s from information_schema.columns where table_schema='public'`)).rows.filter((r) => r.s);
  for (const { t, c, s } of seqs) await db.query(`select setval($1, coalesce((select max("${c}") from "${t}"), 0) + 1, false)`, [s]);

  const diff = [];
  for (const t of tables) {
    const n = (await db.query(`select count(*)::int n from "${t}"`)).rows[0].n;
    if (n !== manifest[t]) diff.push(`${t} : ${n} au lieu de ${manifest[t]}`);
  }
  if (diff.length) throw new Error(`Écarts de volume : ${diff.join(' ; ')}`);
  await db.query('commit');
} catch (e) {
  await db.query('rollback');
  throw e;
} finally {
  await db.end();
}
console.log(`Restauration vérifiée : ${tables.length} tables, ${tables.reduce((a, t) => a + manifest[t], 0)} lignes.`);
