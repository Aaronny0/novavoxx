// Cherche le prix des produits MDA sans tarif sur le site officiel de la marque (Bosch, Siemens,
// Neff : prix de vente conseillé affiché sur la fiche). Gratuit, sans clé.
//
//   node scripts/mda-prices.mjs                          → complète mda-collecte/prix_trouves.json
//   node --env-file=.env scripts/sync-mda.mjs            → applique ces prix et publie
//
// Un prix n'est retenu que s'il est rattaché à la référence exacte. Relançable : les références
// déjà trouvées sont ignorées. Les prix relevés à la main dans le même fichier sont conservés.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'mda-collecte');
const OUT = join(SRC, 'prix_trouves.json');
const SITES = {
  BOSCH: 'https://www.bosch-home.fr/fr/product/',
  SIEMENS: 'https://www.siemens-home.bsh-group.com/fr/fr/product/',
  NEFF: 'https://www.neff-home.com/fr/product/',
};

const found = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const products = new Map();
for (const line of readFileSync(join(SRC, 'products.jsonl'), 'utf8').split('\n')) {
  try { const p = JSON.parse(line); products.set(p.url, p); } catch { /* ligne en cours d'écriture */ }
}

const todo = [];
for (const p of products.values()) {
  if (/^\d+(\.\d{1,2})?$/.test(p.prix)) continue;
  const m = p.titre.match(/\b(BOSCH|SIEMENS|NEFF)\b\s*(.+)$/);
  const model = m?.[2].replace(/\s+/g, '').toUpperCase();
  const ref = `MDA-${createHash('sha1').update(p.url).digest('hex').slice(0, 12)}`;
  if (model && /^[A-Z0-9]{6,14}$/.test(model) && /\d/.test(model) && !found[ref]) todo.push({ ref, model, brand: m[1], name: p.titre });
}
console.log(`Références à chercher : ${todo.length}`);

let ok = 0;
const missed = {};
for (const t of todo) {
  const res = await fetch(SITES[t.brand] + t.model, { signal: AbortSignal.timeout(30000) }).catch((e) => ({ ok: false, status: e.name }));
  if (res.status === 403 || res.status === 429) { console.log(`Arrêt : le site ${t.brand} refuse les requêtes (${res.status}).`); break; }
  const html = res.ok ? await res.text() : '';
  const price = html.match(new RegExp(`\\\\"productId\\\\":\\\\"${t.model}\\\\",\\\\"price\\\\":\\\\"(\\d+(?:\\.\\d+)?)\\\\"`));
  const cents = price ? Math.round(Number(price[1]) * 100) : 0;
  if (cents > 0) {
    found[t.ref] = { price: cents, name: t.name, source: new URL(SITES[t.brand]).hostname, date: new Date().toISOString().slice(0, 10) };
    writeFileSync(OUT, JSON.stringify(found, null, 1));
    ok++;
  } else {
    const why = res.ok ? 'sans prix sur la fiche' : `réponse ${res.status}`;
    missed[why] = (missed[why] ?? 0) + 1;
  }
  await new Promise((s) => setTimeout(s, 1000));
}
console.log(`Prix trouvés : ${ok}`, missed);
console.log(`Total dans ${OUT} : ${Object.keys(found).length}`);
