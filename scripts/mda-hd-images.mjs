// Remplace les photos MDA en 486 px par leur version 1458 px (variante « _3x » du même site).
//
//   node scripts/mda-hd-images.mjs
//
// Les photos HD sont gardées dans mda-collecte/images_hd (les originales ne sont pas touchées), puis
// copiées sur celles du site. Relançable : rien n'est téléchargé deux fois.
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, statSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'mda-collecte');
const PUBLIC_DIR = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'mda');

const products = new Map();
for (const line of readFileSync(join(SRC, 'products.jsonl'), 'utf8').split('\n')) {
  try { const p = JSON.parse(line); products.set(p.url, p); } catch { /* ligne en cours d'écriture */ }
}

const jobs = [];
for (const p of products.values()) {
  const slug = basename(p.url);
  const ref = `MDA-${createHash('sha1').update(p.url).digest('hex').slice(0, 12)}`;
  const urls = new Map(p.images.filter((u) => u.includes('/blank_product_main_image/')).map((u) => [basename(u), u]));
  // Même sélection et même ordre que sync-mda.mjs, pour retomber sur les mêmes numéros de fichier.
  const names = [...urls.keys()]
    .filter((n) => { const f = join(SRC, 'images', slug, n); return existsSync(f) && statSync(f).size > 500; })
    .slice(0, 40);
  names.forEach((n, i) => jobs.push({
    position: i,
    url: urls.get(n).replace('/blank_product_main_image/', '/blank_product_main_image_3x/'),
    hd: join(SRC, 'images_hd', slug, n),
    site: join(PUBLIC_DIR, ref, `${i + 1}.${n.split('.').pop().toLowerCase()}`),
  }));
}
// La photo principale de chaque produit d'abord : c'est celle des listes.
jobs.sort((a, b) => a.position - b.position);
console.log(`Photos à traiter : ${jobs.length}`);

const done = { telechargees: 0, deja: 0, appliquees: 0, echecs: 0 };
let next = 0, refused = false;
async function worker() {
  while (next < jobs.length && !refused) {
    const j = jobs[next++];
    try {
      if (existsSync(j.hd)) done.deja++;
      else {
        const res = await fetch(j.url, { signal: AbortSignal.timeout(30000) });
        if (res.status === 403 || res.status === 429) { refused = true; console.log(`Arrêt : le site refuse les requêtes (${res.status}).`); return; }
        if (!res.ok) throw new Error(String(res.status));
        const data = Buffer.from(await res.arrayBuffer());
        if (data.length < 500 || data.toString('ascii', 0, 4) !== 'RIFF') throw new Error('réponse non image');
        mkdirSync(dirname(j.hd), { recursive: true });
        writeFileSync(`${j.hd}.part`, data);
        renameSync(`${j.hd}.part`, j.hd);
        done.telechargees++;
      }
      if (existsSync(j.site)) { copyFileSync(j.hd, j.site); done.appliquees++; }
    } catch { done.echecs++; }
    if (next % 1000 === 0) console.log(`${next}/${jobs.length}`, JSON.stringify(done));
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log('Terminé', JSON.stringify(done));
