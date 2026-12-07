// Collecte de fiches produits sur eMAG.ro (collecte autorisée par eMAG) vers emag-ro-collecte/.
//
//   node scripts/collect-emag-ro.mjs                                   → essai : 20 smartphones
//   node scripts/collect-emag-ro.mjs --categorie smartphones --url https://www.emag.ro/telefoane-mobile/c --limit 20
//
// --categorie : code de catégorie NOVAVOX ; --url : page de rayon eMAG ; --limit : nombre de fiches à collecter.
//
// Sortie : emag-ro-collecte/fiches.csv (« ; », UTF-8 avec BOM) et emag-ro-collecte/images/<id>_<n>.jpg.
// Incrémental : une fiche déjà collectée avec statut=ok n'est pas refaite.
//
// Règles de politesse : robots.txt respecté (pages /pd/ et rayons /c autorisés), une requête à la fois,
// ~2,5 s entre deux pages, agent utilisateur identifiable. Les avis et questions des clients ne sont pas collectés.
// Le prix est relevé en RON avec le taux BCE du jour (conversion en euros faite par sync-emag-ro).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'emag-ro-collecte');
const IMG = join(OUT, 'images');
const CSV = join(OUT, 'fiches.csv');

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const CATEGORY = arg('categorie', 'smartphones');
const LIST_URL = arg('url', 'https://www.emag.ro/telefoane-mobile/c');
const LIMIT = Number(arg('limit', '20'));
const MAX_IMAGES = 6;
const UA = 'NovavoxCatalogue/0.1 (collecte autorisee par eMAG)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pause = () => sleep(5000 + Math.random() * 2000);
// Le site refuse (403, 429, 511 = contrôle anti-robot) : on arrête la collecte, sans contourner.
const BLOCKED = new Set([403, 429, 511]);
class Blocked extends Error {}
async function get(url, as = 'text') {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'ro-RO,ro;q=0.9' } });
    if (res.ok) return as === 'buffer' ? Buffer.from(await res.arrayBuffer()) : res.text();
    if (BLOCKED.has(res.status)) throw new Blocked(`${url} → ${res.status}`);
    if (attempt >= 3 || ![500, 502, 503, 504].includes(res.status)) throw new Error(`${url} → ${res.status}`);
    await sleep(10000 * attempt);
  }
}

// ── Fiches existantes ───────────────────────────────────────────────────────
const COLUMNS = ['id', 'url', 'categorie', 'titre', 'marque', 'mpn', 'prix', 'devise', 'taux_eur', 'disponibilite', 'vendeur', 'etat', 'rayon_emag', 'caracteristiques', 'images_locales', 'statut', 'collecte_le'];
mkdirSync(IMG, { recursive: true });
const fiches = new Map();
if (existsSync(CSV)) for (const f of parse(readFileSync(CSV, 'utf8'), { columns: true, delimiter: ';', bom: true, skip_empty_lines: true })) fiches.set(f.id, f);
const esc = (v) => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const save = () => writeFileSync(CSV, '﻿' + [COLUMNS.join(';'), ...[...fiches.values()].map((f) => COLUMNS.map((c) => esc(f[c])).join(';'))].join('\n'), 'utf8');

// ── Taux BCE du jour (1 EUR = x RON) ────────────────────────────────────────
const ecb = await get('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml');
const rate = Number(/currency='RON' rate='([\d.]+)'/.exec(ecb)?.[1]);
if (!rate) throw new Error('Taux RON introuvable dans le flux BCE');
console.log(`Taux BCE : 1 EUR = ${rate} RON`);

// ── Liens produits du rayon (pages /pN/c si besoin) ─────────────────────────
const links = [];
for (let page = 1; links.length < LIMIT * 2 && page <= 10; page++) {
  const url = page === 1 ? LIST_URL : LIST_URL.replace(/\/c$/, `/p${page}/c`);
  const html = await get(url);
  const found = [...new Set([...html.matchAll(/https:\/\/www\.emag\.ro\/[a-z0-9-]+\/pd\/([A-Z0-9]+)\//g)].map((m) => m[0]))];
  if (!found.length) break;
  for (const l of found) if (!links.includes(l)) links.push(l);
  await pause();
}
console.log(`Liens trouvés : ${links.length}`);

// ── Fiches produits ─────────────────────────────────────────────────────────
function ldOf(html, type) {
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    // Certaines descriptions contiennent des caractères de contrôle bruts : remplacés par des espaces avant lecture.
    try { const j = JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' ')); if (j['@type'] === type) return j; } catch { /* bloc suivant */ }
  }
  return null;
}
const productLd = (html) => ldOf(html, 'Product');
function specs(html, ld) {
  // Groupes (« Caracteristici generale », « Afisare »…) lus dans le tableau ; repli sur le JSON-LD.
  const out = [];
  const body = html.slice(html.indexOf('id="specifications-body"'));
  for (const g of body.matchAll(/<p class="pt-5 text-uppercase strong">([^<]+)<\/p>\s*<table[^>]*>([\s\S]*?)<\/table>/g)) {
    for (const r of g[2].matchAll(/<td class="col-xs-4 text-muted">([\s\S]*?)<\/td>\s*<td class="col-xs-8">([\s\S]*?)<\/td>/g)) {
      const text = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
      const valeur = text(r[2]).split('\n').map((s) => s.trim()).filter(Boolean).join(' | ');
      if (valeur) out.push({ groupe: g[1].trim(), libelle: text(r[1]), valeur });
    }
  }
  if (out.length) return out;
  return (ld.additionalProperty ?? []).filter((p) => p.value).map((p) => ({ groupe: '', libelle: p.name, valeur: String(p.value).split('\n').join(' | ') }));
}

let collected = 0;
for (const url of links) {
  if (collected >= LIMIT) break;
  const id = /\/pd\/([A-Z0-9]+)\//.exec(url)[1];
  if (fiches.get(id)?.statut === 'ok') continue;
  const fiche = { id, url, categorie: CATEGORY, collecte_le: new Date().toISOString(), taux_eur: rate };
  try {
    const html = await get(url);
    const ld = productLd(html);
    if (!ld) throw new Error('JSON-LD Product absent');
    const offer = Array.isArray(ld.offers) ? ld.offers[0] : ld.offers;
    const main = String(Array.isArray(ld.image) ? ld.image[0] : ld.image ?? '');
    const folder = /\/products\/\d+\/\d+\/images\//.exec(main)?.[0];
    const remote = folder
      ? [...new Set([...html.matchAll(/https:\/\/s13emagst\.akamaized\.net\/products\/\d+\/\d+\/images\/res_[a-f0-9]+\.(?:jpg|jpeg|png|webp)/g)].map((m) => m[0]).filter((u) => u.includes(folder)))]
      : [];
    const breadcrumb = (ldOf(html, 'BreadcrumbList')?.itemListElement ?? []).map((e) => e.item?.name).filter(Boolean);
    Object.assign(fiche, {
      titre: ld.name?.trim(),
      marque: ld.brand?.name ?? '',
      mpn: ld.mpn ?? '',
      prix: offer?.price ?? '',
      devise: offer?.priceCurrency ?? '',
      disponibilite: String(offer?.availability ?? '').replace(/^https?:\/\/schema\.org\//, ''),
      vendeur: offer?.seller?.name ?? '',
      etat: String(ld.itemCondition ?? '').replace(/^https?:\/\/schema\.org\//, ''),
      rayon_emag: breadcrumb.join(' > '),
      caracteristiques: JSON.stringify(specs(html, ld)),
    });
    const local = [];
    for (const [n, src] of remote.slice(0, MAX_IMAGES).entries()) {
      const ext = /\.(\w+)$/.exec(src)[1].replace('jpeg', 'jpg');
      const name = `${id}_${n + 1}.${ext}`;
      if (!existsSync(join(IMG, name))) { writeFileSync(join(IMG, name), await get(src, 'buffer')); await sleep(300); }
      local.push(`images/${name}`);
    }
    fiche.images_locales = JSON.stringify(local);
    fiche.statut = fiche.titre && fiche.prix && local.length ? 'ok' : 'incomplet';
    collected += fiche.statut === 'ok' ? 1 : 0;
    console.log(`${fiche.statut.padEnd(9)} ${id} ${fiche.prix} ${fiche.devise} · ${local.length} photo(s) · ${fiche.titre?.slice(0, 70)}`);
  } catch (e) {
    if (e instanceof Blocked) {
      console.log(`Arrêt : eMAG refuse les requêtes (${e.message}). Reprendre plus tard ; les fiches déjà collectées sont gardées.`);
      break;
    }
    fiche.statut = 'erreur';
    console.log(`erreur    ${id} : ${e.message}`);
  }
  fiches.set(id, { ...fiches.get(id), ...fiche });
  save();
  await pause();
}
console.log(`Collectées : ${collected} · fiches au total : ${fiches.size} → ${CSV}`);
