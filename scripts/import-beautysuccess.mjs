// Importe le catalogue Beauty Success (beautysuccess-collecte/data.js) dans la boutique LOCALE, en brouillon.
//   node --env-file=.env scripts/import-beautysuccess.mjs --dry-run
//   node --env-file=.env scripts/import-beautysuccess.mjs --limit 20
//   node --env-file=.env scripts/import-beautysuccess.mjs
// Clé : le sku source (référence BS-<sku>). Relançable sans doublon.
// Les prix barrés ne sont pas repris (aucun champ équivalent). Données à usage privé : ne pas mettre en ligne.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { args, htmlToMarkdown, importAll, oneLine, openCatalog, openLocalDb, sample } from './lib/import-catalog.mjs';
import { BEAUTY, refineCategory, wanted } from './lib/rayons.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'beautysuccess-collecte');
const MEDIA = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'beautysuccess');
const { dry, limit } = args();

const raw = readFileSync(join(SRC, 'data.js'), 'utf8').trim();
const products = JSON.parse(raw.slice(raw.indexOf('=') + 1).replace(/;$/, ''));
const cents = (n) => Math.round(Number(n) * 100);
let missingImages = 0;

const items = sample(products, limit).map((p) => {
  const aisle = BEAUTY[`${p.R} > ${p.C}`];
  if (!aisle) throw new Error(`Rayon non prévu : ${p.R} > ${p.C}`);
  const images = [];
  for (let i = 0; i < p.im; i++) {
    const file = `${p.k}_${i}.jpg`;
    const target = join(MEDIA, file);
    if (!existsSync(target)) {
      const from = join(SRC, 'img', file);
      if (!existsSync(from)) { missingImages++; continue; }
      if (!dry) { mkdirSync(MEDIA, { recursive: true }); copyFileSync(from, target); }
    }
    images.push(`/catalog/beautysuccess/${file}`);
  }
  // Certaines descriptions arrivent entourées de guillemets.
  const html = p.h.trim().replace(/^"([\s\S]*)"$/, '$1');
  return {
    ref: `BS-${p.sku}`,
    category: refineCategory(oneLine(p.n), aisle[0]),
    tree: wanted,
    brand: oneLine(p.b) || null,
    name: oneLine(p.n),
    description: htmlToMarkdown(html),
    variants: p.vr.length > 1
      ? p.vr.map((v) => ({ sku: `NV-BS-V-${v.s}`, label: String(v.l), price: cents(v.p) }))
      : [{ sku: `NV-BS-${p.sku}`, label: null, price: cents(p.p) }],
    images,
    sourceUrl: p.u,
  };
});

// Un même sku de variante sur deux produits : on le distingue par le sku du produit.
const seen = new Set();
for (const it of items) {
  for (const v of it.variants) {
    if (seen.has(v.sku)) v.sku = `${v.sku}-${it.ref}`;
    seen.add(v.sku);
  }
}

console.log(`Produits : ${items.length} · variantes : ${items.reduce((n, i) => n + i.variants.length, 0)} · images : ${items.reduce((n, i) => n + i.images.length, 0)} · marques : ${new Set(items.map((i) => i.brand).filter(Boolean)).size} · sous-catégories : ${new Set(items.map((i) => i.category)).size}`);
console.log(`Sans image : ${items.filter((i) => !i.images.length).length} · fichiers image introuvables : ${missingImages}`);

const db = await openLocalDb({ readOnly: dry });
if (dry) {
  console.log('Exemples :', items.slice(0, 2).map((i) => ({ ...i, tree: undefined, description: i.description.slice(0, 200), images: i.images.slice(0, 2) })));
} else {
  const catalog = await openCatalog(db);
  const supplier = await catalog.supplierId('Beauty Success (collecte)', 'https://www.beautysuccess.fr');
  await importAll(catalog, items.map((i) => ({ ...i, supplier })));
  if (limit) {
    console.table(await catalog.q(`
      select p.reference, left(t.name, 40) nom, p.status, c.code categorie,
             (select count(*)::int from product_variants v where v."productId"=p.id) variantes,
             (select to_char(min("priceAmount")/100.0, 'FM999990.00') from product_variants v where v."productId"=p.id) prix,
             (select count(*)::int from product_images i where i."productId"=p.id) images
      from products p join product_translations t on t."productId"=p.id and t.locale='fr' join categories c on c.id=p."categoryId"
      where p.reference = any($1) order by p.reference`, [items.map((i) => i.ref)]));
  }
}
await db.end();
