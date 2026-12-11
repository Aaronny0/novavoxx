// Importe les collectes « beautysuccess-collecte » et « gamecash-collecte » dans la boutique LOCALE.
//   node --env-file=.env scripts/import-collectes.mjs --dry-run
//   node --env-file=.env scripts/import-collectes.mjs          (reprend où il s'est arrêté)
//
// Photos à extraire au préalable dans apps/storefront/public/catalog/{beautysuccess,gamecash}/ (non versionnées).
// Données d'usage privé (conditions des sites sources) : à ne pas mettre en ligne. Textes en français aussi en version es.
// Les prix barrés ne sont pas repris. Les articles sans prix ou sans photo sont écartés.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { BEAUTY, PLATFORMS, wanted } from './lib/rayons.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry-run');

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '-');
const load = (dir) => {
  const s = readFileSync(join(ROOT, dir, 'data.js'), 'utf8').trim();
  return JSON.parse(s.replace(/^window\.PRODUCTS=/, '').replace(/;$/, ''));
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', times: '×', deg: '°', laquo: '«', raquo: '»' };
const toMarkdown = (html) => String(html ?? '')
  .replace(/\s+/g, ' ')
  .replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(ul|ol)>/gi, '\n\n').replace(/<br[^>]*>/gi, '\n').replace(/<\/(p|div|h\d)>/gi, '\n\n')
  .replace(/<[^>]*>/g, '')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&([a-z]+);/gi, (m, e) => ENTITIES[e] ?? m)
  .split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n')
  .replace(/\n{3,}/g, '\n\n').trim();

// ── Articles ─────────────────────────────────────────────────────────────────
const SOURCES = [];
const skipped = { 'sans prix': 0, 'sans photo': 0 };
const add = (item) => {
  if (!item.variants.every((v) => v.price > 0)) return skipped['sans prix']++;
  const images = Array.from({ length: item.imageCount }, (_, i) => `${item.imagePrefix}_${i}.jpg`)
    .filter((f) => DRY || existsSync(join(ROOT, 'apps', 'storefront', 'public', 'catalog', item.folder, f)));
  if (!images.length) return skipped['sans photo']++;
  SOURCES.push({ ...item, images: images.map((f) => `/catalog/${item.folder}/${f}`) });
};

for (const p of load('beautysuccess-collecte')) {
  const aisle = BEAUTY[`${p.R} > ${p.C}`];
  if (!aisle) throw new Error(`Rayon non prévu : ${p.R} > ${p.C}`);
  add({
    ref: `BS-${p.k}`, id: slug(p.k), folder: 'beautysuccess', imagePrefix: p.k, imageCount: p.im,
    cat: aisle[0], name: p.n.trim(), brand: p.b?.trim() || null, description: toMarkdown(p.h), short: null,
    variants: p.vr.length > 1 ? p.vr.map((v) => ({ label: String(v.l).trim(), price: v.p })) : [{ label: null, price: p.p }],
  });
}
for (const p of load('gamecash-collecte')) {
  const [cat, platform] = PLATFORMS[p.b] ?? ['games-other', p.b || null];
  const description = toMarkdown(p.d).replace(/ · (Meilleures ventes Gamecash|Grand succès du marché)/g, '');
  add({
    ref: `GC-${p.id}`, id: `gc${p.id}`, folder: 'gamecash', imagePrefix: String(p.id).padStart(3, '0'), imageCount: p.im,
    cat, name: platform ? `${p.t.trim()} (${platform})` : p.t.trim(),
    brand: description.match(/Édition : ([^·\n]+)/)?.[1].trim() || null, description,
    short: { fr: ['Jeu d’occasion', platform].filter(Boolean).join(' · '), es: ['Juego de segunda mano', platform].filter(Boolean).join(' · ') },
    variants: [{ label: null, price: p.a ? p.p : 0 }],
  });
}

const count = {};
for (const s of SOURCES) count[s.cat] = (count[s.cat] ?? 0) + 1;
console.log(`Articles retenus : ${SOURCES.length}`, 'écartés :', skipped);
if (DRY) { console.log(count); process.exit(0); }

// ── Base ─────────────────────────────────────────────────────────────────────
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? '')) throw new Error('Import réservé à une base locale.');
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const q = async (sql, args) => (await db.query(sql, args)).rows;

const loadCategories = async () => new Map((await q(`
  select c.code, c.id, f.name fr, e.name es from categories c
  join category_translations f on f."categoryId" = c.id and f.locale = 'fr'
  join category_translations e on e."categoryId" = c.id and e.locale = 'es'`)).map((r) => [r.code, r]));
let categories = await loadCategories();
const usedSlugs = new Set((await q('select locale, slug from category_translations')).map((r) => `${r.locale}:${r.slug}`));
const freeSlug = (locale, base) => { let s = base; let n = 2; while (usedSlugs.has(`${locale}:${s}`)) s = `${base}-${n++}`; usedSlugs.add(`${locale}:${s}`); return s; };

await db.query('begin');
// L'ordre d'insertion garantit qu'un parent existe avant ses enfants ; les rayons vides ne sont pas créés.
const needed = new Set(Object.keys(count));
for (const code of [...needed]) for (let c = wanted.get(code); c; c = wanted.get(c.parent)) needed.add(c.code).add(c.parent);
let position = 0;
for (const c of wanted.values()) {
  if (!needed.has(c.code) || categories.has(c.code)) continue;
  const parent = categories.get(c.parent);
  if (!parent) throw new Error(`Rayon parent introuvable : ${c.parent}`);
  const id = randomUUID();
  await db.query(`insert into categories (id, code, "parentId", position, status, "showOnHome", "updatedAt") values ($1,$2,$3,$4,'ACTIVE',false,now())`, [id, c.code, parent.id, c.code === 'video-game-titles' ? 0 : 10 + position++]);
  for (const locale of ['fr', 'es']) {
    await db.query('insert into category_translations ("categoryId", locale, slug, name) values ($1,$2,$3,$4)', [id, locale, freeSlug(locale, slug(c[locale])), c[locale]]);
  }
  categories.set(c.code, { code: c.code, id, fr: c.fr, es: c.es });
}
await db.query('commit');
categories = await loadCategories();

const existing = new Set((await q(`select reference from products where reference like 'BS-%' or reference like 'GC-%'`)).map((r) => r.reference));
const todo = SOURCES.filter((s) => !existing.has(s.ref));
console.log(`À importer : ${todo.length} (déjà présents : ${SOURCES.length - todo.length})`);

const brandIds = new Map((await q('select slug, id from brands')).map((r) => [r.slug, r.id]));
const brandId = async (name) => {
  const s = name && slug(name);
  if (!s) return null;
  if (!brandIds.has(s)) {
    const id = randomUUID();
    await db.query('insert into brands (id, name, slug) values ($1,$2,$3)', [id, name, s]);
    brandIds.set(s, id);
  }
  return brandIds.get(s);
};

let versionAttr = (await q(`select id from attributes where code = 'version'`))[0]?.id;
if (!versionAttr) throw new Error('Attribut « version » introuvable (créé par import-boutique.mjs).');
const optionSlug = (label) => slug(label.replace(/\//g, ' sur ')) || 'standard';
const options = new Map((await q('select id, code from attribute_options where "attributeId" = $1', [versionAttr])).map((r) => [r.code, r.id]));

async function insert(s) {
  const category = categories.get(s.cat);
  const id = randomUUID();
  const sku = `NV-${s.ref}`;
  const brand = await brandId(s.brand);
  const created = [];
  await db.query('begin');
  try {
    await db.query(`insert into products (id, "categoryId", "brandId", reference, status, "fulfillmentMode", "publishedAt", "updatedAt")
      values ($1,$2,$3,$4,'PUBLISHED','DROPSHIP',now(),now())`, [id, category.id, brand, s.ref]);
    for (const locale of ['fr', 'es']) {
      const short = s.short?.[locale] ?? [s.brand, category[locale]].filter(Boolean).join(' · ');
      const search = norm([s.name, s.brand, s.ref, sku, category[locale], short].filter(Boolean).join(' '));
      await db.query(`insert into product_translations ("productId", locale, slug, name, "shortDescription", description, "searchText") values ($1,$2,$3,$4,$5,$6,$7)`,
        [id, locale, `${slug(s.name).slice(0, 80).replace(/-+$/, '')}-${s.id}`, s.name, short, s.description || null, search]);
    }
    const seen = new Set();
    let position = 0;
    for (const v of s.variants) {
      const code = v.label === null ? null : optionSlug(v.label);
      if (code && seen.has(code)) continue; // libellés identiques : indistinguables à l'achat
      seen.add(code);
      const variantId = randomUUID();
      await db.query(`insert into product_variants (id, "productId", sku, "priceAmount", position, "isDefault", "fulfillmentMode", "updatedAt") values ($1,$2,$3,$4,$5,$6,'DROPSHIP',now())`,
        [variantId, id, code ? `${sku}-${position + 1}` : sku, Math.round(v.price * 100), position, position === 0]);
      await db.query(`insert into inventories ("variantId", "updatedAt") values ($1, now())`, [variantId]);
      if (code) {
        if (!options.has(code)) {
          const optionId = randomUUID();
          await db.query('insert into attribute_options (id, "attributeId", code, position) values ($1,$2,$3,(select count(*) + 1 from attribute_options where "attributeId" = $2))', [optionId, versionAttr, code]);
          await db.query(`insert into attribute_option_translations ("optionId", locale, label) values ($1,'fr',$2),($1,'es',$2)`, [optionId, v.label]);
          options.set(code, optionId);
          created.push(code);
        }
        await db.query('insert into attribute_values (id, "attributeId", "variantId", "optionId") values ($1,$2,$3,$4)', [randomUUID(), versionAttr, variantId, options.get(code)]);
      }
      position++;
    }
    for (const [i, url] of s.images.entries()) await db.query('insert into product_images (id, "productId", url, position) values ($1,$2,$3,$4)', [randomUUID(), id, url, i]);
    await db.query('commit');
  } catch (e) {
    await db.query('rollback');
    for (const code of created) options.delete(code);
    throw e;
  }
}

let ok = 0;
const failures = {};
for (const s of todo) {
  try {
    await insert(s);
    if (++ok % 500 === 0) console.log(`${ok}/${todo.length}`);
  } catch (e) {
    const why = e.message.slice(0, 120);
    failures[why] = (failures[why] ?? 0) + 1;
  }
}
console.log(`Importés : ${ok}/${todo.length}`, Object.keys(failures).length ? failures : '');
await db.end();
