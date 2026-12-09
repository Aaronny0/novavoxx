// Crée les rayons de la Mission Gaming (mission-gaming.md) dans le catalogue, sous « Univers gaming » (gaming-pc).
// Idempotent : un code déjà présent est laissé tel quel.
//   node --env-file=.env scripts/create-gaming-categories.mjs
import { randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PARENT = 'gaming-pc';

const RAYONS = [
  ['monitor-arms', 'Supports d’écrans', 'Soportes de monitor'],
  ['vr-headsets', 'Casques VR', 'Gafas de realidad virtual'],
  ['controllers', 'Manettes', 'Mandos'],
  ['console-accessories', 'Accessoires console', 'Accesorios de consola'],
  ['keyboards', 'Claviers', 'Teclados'],
  ['keyboard-accessories', 'Accessoires de clavier', 'Accesorios de teclado'],
  ['mice', 'Souris', 'Ratones'],
  ['mouse-accessories', 'Accessoires souris', 'Accesorios de ratón'],
  ['mousepads', 'Tapis de souris', 'Alfombrillas de ratón'],
  ['streaming', 'Streaming', 'Streaming'],
  ['gaming-chairs', 'Sièges gaming', 'Sillas gaming'],
  ['gaming-desks', 'Bureaux gaming', 'Escritorios gaming'],
  ['chair-accessories', 'Accessoires sièges', 'Accesorios de silla'],
  ['desk-accessories', 'Accessoires bureaux', 'Accesorios de escritorio'],
  ['headset-accessories', 'Accessoires casques & IEM', 'Accesorios de auriculares'],
];

const slugify = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, '-').replace(/&/g, 'et').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Écrit directement en base, comme le seed : l'API refuse les tirets dans les codes
// (alors que les rayons existants en contiennent, ex. gaming-pc) et sync-amazon-es.mjs
// relie les fiches par ce code exact.
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const cats = new Map((await db.query('select id, code from categories')).rows.map((r) => [r.code, r.id]));
if (!cats.has(PARENT)) throw new Error(`Catégorie parente ${PARENT} introuvable`);
const parentId = cats.get(PARENT);
const maxPos = Number((await db.query('select coalesce(max(position),0) m from categories where "parentId" = $1', [parentId])).rows[0].m);
const usedSlugs = new Set((await db.query('select locale, slug from category_translations')).rows.map((r) => r.locale + ':' + r.slug));
const freeSlug = (locale, base) => { let s = base; let n = 2; while (usedSlugs.has(locale + ':' + s)) s = `${base}-${n++}`; usedSlugs.add(locale + ':' + s); return s; };

let created = 0;
await db.query('begin');
try {
  for (const [i, [code, fr, es]] of RAYONS.entries()) {
    if (cats.has(code)) { console.log(`= ${code} existe déjà`); continue; }
    const id = randomUUID();
    await db.query('insert into categories (id, code, "parentId", position, status, "showOnHome", "updatedAt") values ($1,$2,$3,$4,$5,false,now())', [id, code, parentId, maxPos + 1 + i, 'ACTIVE']);
    for (const [locale, name] of [['fr', fr], ['es', es]]) {
      await db.query('insert into category_translations ("categoryId", locale, slug, name) values ($1,$2,$3,$4)', [id, locale, freeSlug(locale, slugify(name)), name]);
    }
    created++;
    console.log(`+ ${code} (${fr})`);
  }
  await db.query('commit');
} catch (e) { await db.query('rollback'); throw e; }
await db.end();
console.log(`Rayons créés : ${created}`);
