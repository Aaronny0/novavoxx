// Donne un prix ESTIMÉ aux produits MDA qui n'en ont aucun (ni MDA, ni prix_trouves.json) :
// médiane des produits comparables (même sous-rayon, et même marque / même taille quand il y en a
// au moins trois), arrondie en x,99 €.
//
//   node scripts/mda-estimate.mjs                        → écrit prix_estimes.json et prix_estimes.csv
//   node --env-file=.env scripts/sync-mda.mjs            → applique ces prix et publie
//
// Le CSV liste les produits dont le prix est à corriger.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'mda-collecte');
const products = new Map();
for (const line of readFileSync(join(SRC, 'products.jsonl'), 'utf8').split('\n')) {
  try { const p = JSON.parse(line); products.set(p.url, p); } catch { /* ligne incomplète */ }
}
const foundFile = join(SRC, 'prix_trouves.json');
const found = existsSync(foundFile) ? JSON.parse(readFileSync(foundFile, 'utf8')) : {};

const refOf = (p) => `MDA-${createHash('sha1').update(p.url).digest('hex').slice(0, 12)}`;
const path = (p) => p.categorie.split(' > ').slice(1, -1);
const brandOf = (p) => (p.titre.match(/\b[A-Z][A-Z0-9&'-]{1,}\b/) ?? [''])[0];
// Ce qui fait le plus varier le prix à l'intérieur d'un rayon.
const sizeOf = (p) => {
  const c = p.caracteristiques ?? {};
  const key = Object.keys(c).find((k) => /^(Taille de l'écran|Diagonale|Capacité de stockage|Stockage|Capacité de lavage|Volume total|Capacité \()/i.test(k));
  return key ? `${key}=${String(c[key]).trim()}` : '';
};

const known = [];
const missing = [];
for (const p of products.values()) {
  const price = /^\d+(\.\d{1,2})?$/.test(p.prix) ? Number(p.prix) : (found[refOf(p)]?.price ?? 0) / 100;
  const item = { p, ref: refOf(p), path: path(p), brand: brandOf(p), size: sizeOf(p), price };
  (price > 0 ? known : missing).push(item);
}

const median = (list) => {
  const v = list.map((x) => x.price).sort((a, b) => a - b);
  return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
};

const estimates = {};
const csv = ['référence;produit;rayon;prix estimé (€);basé sur'];
for (const m of missing) {
  let hit;
  // Du sous-rayon exact jusqu'au grand rayon.
  for (let depth = m.path.length; depth > 0 && !hit; depth--) {
    const key = m.path.slice(0, depth).join(' > ');
    const same = known.filter((k) => k.path.slice(0, depth).join(' > ') === key);
    const levels = [
      ['même marque et même taille', same.filter((k) => m.size && k.size === m.size && k.brand === m.brand)],
      ['même taille', same.filter((k) => m.size && k.size === m.size)],
      ['même marque', same.filter((k) => k.brand === m.brand)],
      ['même rayon', same],
    ];
    const level = levels.find(([, l]) => l.length >= 3);
    if (level) hit = { list: level[1], basis: `${level[1].length} produits, ${level[0]} (${m.path[depth - 1]})` };
  }
  hit ??= { list: known, basis: 'tout le catalogue' };
  const euros = Math.max(1, Math.ceil(median(hit.list))) - 0.01;
  estimates[m.ref] = { price: Math.round(euros * 100), basis: hit.basis };
  const cell = (s) => String(s).replace(/[;\r\n"]+/g, ' ');
  csv.push([m.ref, cell(m.p.titre), cell(m.path.join(' > ')), euros.toFixed(2).replace('.', ','), cell(hit.basis)].join(';'));
}

writeFileSync(join(SRC, 'prix_estimes.json'), JSON.stringify(estimates, null, 1));
writeFileSync(join(SRC, 'prix_estimes.csv'), '﻿' + csv.join('\r\n'));
console.log(`Prix connus : ${known.length} · estimés : ${missing.length}`);
for (let i = 1; i < csv.length; i += Math.ceil(csv.length / 15)) console.log(csv[i]);
