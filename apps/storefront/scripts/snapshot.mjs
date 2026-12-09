// Capture du catalogue pour la vitrine en ligne en lecture seule.
// Prérequis : l'API locale (port 4000) et `pnpm --filter @novavox/storefront dev:snapshot` (port 3000).
// Parcourt toutes les pages du plan du site dans chaque langue (le serveur enregistre ses lectures),
// puis ajoute les lectures faites par le navigateur (panier vide, suggestions, avis).
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { addFullLists } from './snapshot-lists.mjs';

const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const API = process.env.API_URL ?? 'http://localhost:4000/api/v1';
const FILE = resolve(import.meta.dirname, '../src/data/catalog-snapshot.json.gz');
const RECORDING = resolve(import.meta.dirname, '../.snapshot-recording.json');
const LOCALES = ['fr', 'es'];

// Une connexion coupée par le serveur de capture (surcharge, recompilation) compte comme un échec passager
// (statut 0), rejoué plus bas, au lieu d'arrêter toute la capture.
const get = async (url) => {
  try {
    const res = await fetch(url, { headers: { accept: 'text/html,application/json' }, signal: AbortSignal.timeout(180_000) });
    return { ok: res.ok, status: res.status, text: await res.text() };
  } catch {
    return { ok: false, status: 0, text: '' };
  }
};

async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await fn(queue.shift()); }));
}

if (process.env.SNAPSHOT_RESUME !== "1") rmSync(RECORDING, { force: true });

// 1. Pages : plan du site + pages sans entrée dans le plan.
const sitemap = await get(`${WEB}/sitemap.xml`);
if (!sitemap.ok) throw new Error(`Plan du site indisponible (${sitemap.status}) : le serveur de capture tourne-t-il ?`);
const pages = new Set([...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname));
for (const l of LOCALES) for (const p of ['', '/recherche', '/buscar', '/comparateur', '/comparador']) pages.add(`/${l}${p}`);

let done = 0;
let failed = [];
await pool([...pages], Number(process.env.SNAPSHOT_CONCURRENCY ?? 4), async (path) => {
  const r = await get(WEB + path);
  if (!r.ok && r.status !== 404) failed.push({ status: r.status, path });
  if (++done % 20 === 0) console.log(`${done}/${pages.size} pages`);
});
// Les erreurs passagères (serveur de capture surchargé) sont rejouées une par une, jusqu'à 3 fois.
for (let attempt = 1; attempt <= 3 && failed.length; attempt++) {
  console.log(`Nouvel essai ${attempt} : ${failed.length} page(s)`);
  await new Promise((r) => setTimeout(r, 2000));
  const again = [];
  for (const { path } of failed) {
    const r = await get(WEB + path);
    if (!r.ok && r.status !== 404) again.push({ status: r.status, path });
  }
  failed = again;
}
failed = failed.map(({ status, path }) => `${status} ${path}`);
console.log(`${done} pages parcourues${failed.length ? ` — en échec : ${failed.join(', ')}` : ''}`);

// 2. Lectures faites côté navigateur, directement depuis l'API.
await new Promise((r) => setTimeout(r, 40_000)); // laisse le serveur terminer ses dernières écritures
const snap = Object.fromEntries(Object.entries(JSON.parse(readFileSync(RECORDING, 'utf8'))).filter(([k]) => LOCALES.some((l) => k.startsWith(`${l}:`))));
const apiJson = async (path, locale) => {
  const r = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}locale=${locale}`, { headers: { accept: 'application/json', 'x-locale': locale } });
  if (!r.ok) return undefined;
  const text = await r.text();
  return text ? JSON.parse(text) : null; // ex. panier anonyme : corps vide
};
const sm = await (await fetch(`${API}/sitemap`)).json();
snap['fr:/sitemap'] = sm;
for (const l of LOCALES) {
  for (const p of ['/cart', '/search/suggest', '/products/compare']) {
    const body = await apiJson(p, l);
    if (body !== undefined) snap[`${l}:${p}`] = body;
  }
  const ids = new Set(Object.entries(snap).filter(([k]) => k.startsWith(`${l}:/products/`)).map(([, v]) => v?.id).filter(Boolean));
  for (const id of ids) {
    const body = await apiJson(`/reviews/product/${id}`, l);
    if (body !== undefined) snap[`${l}:/reviews/product/${id}`] = body;
  }
}
await addFullLists(snap, API, LOCALES);
const json = JSON.stringify(snap);
const packed = gzipSync(json, { level: 9 });
writeFileSync(FILE, packed);
console.log(`Capture : ${Object.keys(snap).length} réponses, ${(json.length / 1048576).toFixed(0)} Mo (${(packed.length / 1048576).toFixed(1)} Mo compressés) → ${FILE}`);
