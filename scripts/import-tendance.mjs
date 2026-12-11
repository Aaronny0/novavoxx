// Importe le catalogue Tendance Parfums dans la boutique LOCALE, en brouillon.
//   node --env-file=.env scripts/import-tendance.mjs --dry-run
//   node --env-file=.env scripts/import-tendance.mjs --limit 20
//   node --env-file=.env scripts/import-tendance.mjs
// Source : TENDANCE_DATA, sinon le dossier « Tendance Parfums » du projet ou voisin. Photos à extraire dans apps/storefront/public/catalog/tendance/
// (ou présentes dans le dossier img de la source : elles sont alors copiées).
// Clé : `k` (référence TP-<k>) ; chaque contenance est une variante identifiée par son EAN. Relançable sans doublon.
// Les prix barrés ne sont pas repris (aucun champ équivalent). Données à usage privé : ne pas mettre en ligne.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { args, htmlToMarkdown, importAll, norm, oneLine, openCatalog, openLocalDb, sample } from './lib/import-catalog.mjs';
import { refineCategory, wanted } from './lib/rayons.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.env.TENDANCE_DATA ?? [join(ROOT, 'Tendance Parfums'), join(ROOT, '..', 'Tendance Parfums')].find((d) => existsSync(join(d, 'tendance_parfums_produits.json')));
if (!SRC) throw new Error('Dossier « Tendance Parfums » introuvable (voir TENDANCE_DATA).');
const MEDIA = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'tendance');
const { dry, limit } = args();
const products = JSON.parse(readFileSync(join(SRC, 'tendance_parfums_produits.json'), 'utf8').replace(/^﻿/, ''));

// ── Catégorie : une seule par produit, d'après son rayon et ses chemins de catégories ──
const first = (text, rules, fallback) => rules.find(([re]) => re.test(text))?.[1] ?? fallback;
function categoryOf(p) {
  // Chemins du rayon du produit ; les regroupements commerciaux (best-sellers, offres) sont ignorés.
  const own = p.c.filter((c) => c.startsWith(p.ray) && !/best ?seller|meilleures ventes/i.test(c));
  const t = norm((own.length ? own : p.c).map((c) => c.slice(c.indexOf('/') + 1)).join(' | '));
  const all = norm(p.c.join(' | '));
  const name = norm(`${p.n} ${p.ch}`);
  switch (p.ray) {
    case 'Parfum Femme':
    case 'Parfum Homme': {
      const men = p.ray === 'Parfum Homme';
      if (/parfum (feminin|masculin)|parfum rare/.test(t)) return men ? 'perfume-men' : 'perfume-women';
      return first(`${t} ${name}`, [
        [/coffret/, 'perfume-sets'], [/deodorant/, 'body-deodorants'], [/rasage/, 'men-beard'], [/bougie/, 'perfume-home'],
        [/bain|douche|savon|lait|creme|huile|corps/, men ? 'men-body' : 'perfume-body'],
      ], men ? 'perfume-men' : 'perfume-women');
    }
    case 'Parfum Enfant':
      return 'perfume-kids';
    case 'Coffret':
      if (/maquillage/.test(all)) return 'makeup-palettes';
      if (/parfum (femme|homme|enfant)|parfum (feminin|masculin)/.test(all) || /eau de|parfum/.test(name)) return 'perfume-sets';
      return /soin/.test(all) ? 'face-sets' : 'perfume-sets';
    case 'Maquillage':
      return first(t, [
        [/coffret/, 'makeup-palettes'], [/pinceau|accessoire/, 'makeup-brushes'], [/ongle|vernis/, 'beauty-nails'],
        [/teint/, 'makeup-face'], [/yeux|mascara|sourcil/, 'makeup-eyes'], [/levres/, 'makeup-lips'],
      ], 'beauty-makeup');
    case 'Soin':
      if (/soin homme/.test(t)) return first(t, [[/rasage/, 'men-beard'], [/deodorant/, 'men-body']], 'men-face');
      if (/solaire/.test(t)) return 'beauty-sun';
      if (/cheveux/.test(t)) return first(t, [[/apres shampoing|soin capillaire/, 'hair-masks'], [/shampoing/, 'hair-shampoo']], 'beauty-hair');
      if (/corps/.test(t) && !/visage/.test(t)) {
        return first(t, [
          [/deodorant/, 'body-deodorants'], [/bain|douche/, 'body-shower'], [/exfoliant/, 'body-scrubs'], [/main|pieds|jambes/, 'body-hands-feet'],
          [/amincissant|raffermissant|buste/, 'body-firming'], [/hydratant|eau de soin/, 'body-moisturizers'],
        ], 'beauty-body');
      }
      return first(t, [
        [/coffret/, 'face-sets'], [/serum/, 'face-serums'], [/soin yeux/, 'face-eyes'], [/soin levres/, 'face-lips'], [/masque|exfoliant/, 'face-masks'],
        [/demaquillant|lotion|tonique/, 'face-cleansers'], [/anti age|anti taches|raffermissant|cou decollete/, 'face-antiaging'],
        [/hydratant|soin jour|soin nuit|creme teintee/, 'face-moisturizers'],
      ], 'beauty-skin');
    default:
      throw new Error(`Rayon non prévu : ${p.ray}`);
  }
}

const SECTIONS = [['h', null], ['hi', 'L’histoire'], ['es', 'En savoir plus'], ['cu', 'Conseils d’utilisation'], ['ig', 'Ingrédients']];
const NOTES = [
  ['olfactive_family', 'Famille olfactive', 'Familia olfativa', (o) => o.families],
  ['notes_top', 'Notes de tête', 'Notas de salida', (o) => o.notes_top],
  ['notes_heart', 'Notes de cœur', 'Notas de corazón', (o) => o.notes_heart],
  ['notes_base', 'Notes de fond', 'Notas de fondo', (o) => o.notes_base],
  ['perfumer', 'Parfumeur', 'Perfumista', (o) => o.perfumers],
  ['launch_year', 'Année de création', 'Año de creación', (o) => (o.year ? [o.year] : [])],
];

const cents = (n) => Math.round(Number(n) * 100);
const skus = new Set();
let missingImages = 0;
const skipped = [];
const items = [];
for (const p of sample(products, limit)) {
  const variants = p.vr.filter((v) => Number(v.p) > 0).map((v, i) => {
    const ean = oneLine(v.e);
    let sku = ean ? `NV-TP-${ean}` : `NV-TP-${p.k}-${i + 1}`;
    if (skus.has(sku)) sku = `${sku}-${p.k}`;
    skus.add(sku);
    return { sku, label: p.vr.length > 1 || oneLine(v.l) ? oneLine(v.l) || `Option ${i + 1}` : null, price: cents(v.p), source: ean ? `EAN ${ean}` : null, inStock: v.s === true };
  });
  if (!variants.length) { skipped.push(`${p.k} : aucun prix`); continue; }
  const images = [];
  for (let i = 0; i < p.im; i++) {
    const file = `${p.k}_${i}.jpg`;
    const target = join(MEDIA, file);
    if (!existsSync(target)) {
      const from = join(SRC, 'img', file);
      if (!existsSync(from)) { missingImages++; continue; }
      if (!dry) { mkdirSync(MEDIA, { recursive: true }); copyFileSync(from, target); }
    }
    images.push(`/catalog/tendance/${file}`);
  }
  const name = oneLine(p.n);
  const type = oneLine(p.ch);
  items.push({
    ref: `TP-${p.k}`,
    category: refineCategory(name, categoryOf(p)),
    tree: wanted,
    brand: oneLine(p.b) || null,
    baseName: name,
    // Le type distingue les homonymes (eau de toilette / eau de parfum).
    name: type && !norm(name).includes(norm(type)) ? `${name} ${type}` : name,
    description: SECTIONS.map(([field, title]) => {
      const text = htmlToMarkdown(p[field]);
      return text ? (title ? `### ${title}\n\n${text}` : text) : '';
    }).filter(Boolean).join('\n\n'),
    variants,
    images,
    sourceUrl: p.u,
    availability: p.st ? 1 : 0,
    attributes: NOTES.map(([code, fr, es, get]) => ({ code, type: 'TEXT', fr, es, value: p.o ? (get(p.o) ?? []).join(', ') || null : null })),
  });
}

const byCategory = items.reduce((m, i) => ({ ...m, [i.category]: (m[i.category] ?? 0) + 1 }), {});
console.log(`Produits : ${items.length} · variantes : ${items.reduce((n, i) => n + i.variants.length, 0)} · images : ${items.reduce((n, i) => n + i.images.length, 0)} (introuvables : ${missingImages}) · marques : ${new Set(items.map((i) => i.brand).filter(Boolean)).size} · ignorés : ${skipped.length}`);
for (const s of skipped.slice(0, 20)) console.log(`  ${s}`);

const db = await openLocalDb({ readOnly: dry });
if (dry) {
  console.log('Par catégorie :', byCategory);
  const e = items.find((i) => i.variants.length > 1);
  console.log('Exemple :', { ...e, tree: undefined, description: e.description.slice(0, 300), images: e.images.slice(0, 2) });
} else {
  const catalog = await openCatalog(db);
  const supplier = await catalog.supplierId('Tendance Parfums (collecte)', 'https://www.tendance-parfums.com');
  await importAll(catalog, items.map((i) => ({ ...i, supplier })));
  if (limit) {
    console.table(await catalog.q(`
      select left(p.reference, 34) reference, left(t.name, 36) nom, p.status, c.code categorie,
             (select count(*)::int from product_variants v where v."productId"=p.id) variantes,
             (select to_char(min("priceAmount")/100.0, 'FM999990.00') from product_variants v where v."productId"=p.id) prix_min,
             (select count(*)::int from product_images i where i."productId"=p.id) images
      from products p join product_translations t on t."productId"=p.id and t.locale='fr' join categories c on c.id=p."categoryId"
      where p.reference = any($1) order by p.reference`, [items.map((i) => i.ref)]));
  } else {
    // Doublons probables avec Beauty Success (même marque et même nom) : signalés, pas fusionnés.
    const others = new Map((await catalog.q(`
      select b.name marque, t.name nom, p.reference from products p join brands b on b.id=p."brandId"
      join product_translations t on t."productId"=p.id and t.locale='fr' where p.reference like 'BS-%'`))
      .map((r) => [`${norm(r.marque)}|${norm(r.nom)}`, r.reference]));
    const twins = items.flatMap((i) => {
      const other = [i.name, i.baseName].map((n) => others.get(`${norm(i.brand ?? '')}|${norm(n)}`)).find(Boolean);
      return other ? [[i.brand, i.name, i.ref, other]] : [];
    });
    const csv = ['marque;nom;reference_tendance;reference_beauty_success', ...twins.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))].join('\n');
    writeFileSync(join(ROOT, 'doublons-tendance-beautysuccess.csv'), `﻿${csv}\n`, 'utf8');
    console.log(`Doublons probables avec Beauty Success : ${twins.length} → doublons-tendance-beautysuccess.csv`);
  }
}
await db.end();
