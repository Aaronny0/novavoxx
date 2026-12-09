// Exporte le catalogue et les réglages de la boutique dans data/catalog/ (versionné dans git).
//   node --env-file=.env scripts/export-public-catalog.mjs
// Le dépôt est public : seules les tables ci-dessous sortent. Comptes, sessions, commandes, paiements,
// journaux, fournisseurs, prix d'achat et codes promo restent hors du dépôt (sauvegarde complète : db-export.mjs).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import pg from 'pg';

const TABLES = [
  'markets', 'tax_rates', 'shipping_zones', 'shipping_methods', 'settings',
  'categories', 'category_translations', 'brands',
  'attributes', 'attribute_translations', 'attribute_options', 'attribute_option_translations', 'category_attributes',
  'products', 'product_translations', 'product_variants', 'product_images', 'attribute_values', 'inventories',
  'collections', 'collection_products',
  'content_pages', 'home_sections', 'announcements', 'campaigns', 'search_synonyms',
  'permissions', 'roles', 'role_permissions',
];
const out = 'data/catalog';
mkdirSync(out, { recursive: true });

const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
await db.query('begin transaction isolation level repeatable read read only');
const manifest = {};
for (const t of TABLES) {
  const { rows } = await db.query(`select row_to_json(x)::text j from "${t}" x`);
  writeFileSync(join(out, `${t}.jsonl.gz`), gzipSync(rows.map((r) => r.j).join('\n'), { level: 9 }));
  manifest[t] = rows.length;
}
await db.query('commit');
await db.end();
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`${TABLES.length} tables, ${manifest.products} produits, ${manifest.product_images} images référencées → ${out}`);
