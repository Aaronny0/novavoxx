// Synchronise les fiches collectées par amazon-es-collecte vers la boutique NOVAVOX (dev local).
//
//   node --env-file=.env scripts/sync-amazon-es.mjs            → importe et publie les nouvelles fiches
//   node --env-file=.env scripts/sync-amazon-es.mjs --dry-run  → montre ce qui serait importé
//
// Incrémental : seules les fiches `statut=ok` avec un prix, et absentes du catalogue (référence AMZ-<ASIN>),
// sont importées. À relancer pendant / après la collecte. Passe par l'import du back-office
// (prévisualisation → brouillon → contrôle de publication), comme les autres imports.
//
// Choix :
//  - photos copiées dans apps/storefront/public/catalog/amazon/ et servies par la boutique ;
//  - texte : titre et attributs factuels courts (« Marca: Apple ») ; les textes marketing d'Amazon ne sont pas repris ;
//  - notes et avis Amazon non importés (ce ne sont pas des avis de la boutique) ;
//  - seules les fiches classées dans une catégorie NOVAVOX sont importées ; appareils Amazon et cartes cadeaux exclus ;
//  - mode DROPSHIP : pas de stock local, disponibilité « sur commande » ;
//  - titres en espagnol : utilisés pour fr et es tant qu'aucune traduction n'existe.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { execFileSync } from 'node:child_process';
import pg from 'pg';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'amazon-es-collecte');
// Collecte partagée : Copilot écrit dans amazon-es-collecte/, Antigravity dans amazon-es-collecte-antigravity/.
// Chaque dossier peut contenir fiches.csv et des fichiers par collecteur (fiches_bs_*.csv).
const SOURCES = [SRC, join(ROOT, 'amazon-es-collecte-antigravity')].filter((d) => existsSync(d));
const filesIn = (d) => readdirSync(d).filter((n) => /^fiches(_bs_\w+)?\.csv$/.test(n)).map((n) => join(d, n));
const PUBLIC_DIR = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'amazon');
const OUT_CSV = join(SRC, 'import_novavox_amazon.csv');
const API = process.env.SYNC_API_URL ?? 'http://localhost:4000/api/v1';
const DRY = process.argv.includes('--dry-run');

// ── Périmètre ───────────────────────────────────────────────────────────────
// La colonne `categorie` doit contenir un code de catégorie NOVAVOX (ex. « smartphones ») ;
// les fiches de l'ancienne collecte par rayon Amazon sont hors périmètre et ignorées.
// Les appareils de marque Amazon (Kindle, Echo, Fire TV, Ring, Blink…) sont exclus.
const AMAZON_DEVICE = /(kindle|echo (?:dot|show|spot|pop|studio|time)|fire tv|fire hd|amazon kids|ring (?:video|intercom|c[áa]mara|indoor|stick)|blink)/i;
const numericCode = new Set(['gift-cards']);

// ── Lecture des fiches ─────────────────────────────────────────────────────
const parsePrice = (s) => {
  const m = /([\d.]+(?:,\d{1,2})?)/.exec((s ?? '').replace(/\s/g, ''));
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const json = (s) => { try { return JSON.parse(s || '[]'); } catch { return []; } };

// « Amazon Renewed » est le magasin du reconditionné, pas la marque du produit.
const STORE_NAMES = /^amazon renewed$/i;
// Marques traduites par Amazon.es (« Marca: Manzana »).
const BRAND_ALIASES = { manzana: 'Apple' };
const brandOf = (fiche, bullets) => { const b = rawBrandOf(fiche, bullets); return BRAND_ALIASES[b.toLowerCase()] ?? b; };
const rawBrandOf = (fiche, bullets) => {
  let m;
  for (const b of bullets) if ((m = /^(?:Marca|Brand)\s*:\s*(.{1,60})$/i.exec(b))) return m[1].trim();
  const shown = json(fiche.caracteristiques).find((c) => c.libelle === 'Marque affichée')?.valeur ?? '';
  m = /^(?:Visita la tienda de |Visita la tienda |Visit the |Marca: |Brand: )(.+?)(?: Store)?$/i.exec(shown.trim());
  if (m && !STORE_NAMES.test(m[1].trim())) return m[1].trim();
  // Reconditionné : la marque est le premier mot du titre (« Apple iPhone 13… », « Samsung Galaxy… »).
  if (m) return /^[A-Z][\w-]+/.exec(fiche.titre.trim())?.[0] ?? '';
  return '';
};

/** Puces factuelles courtes « Clé: valeur » — les phrases marketing sont écartées. */
const factsOf = (bullets) => bullets
  .filter((b) => b.length <= 90 && /^[^:]{2,40}:\s*\S/.test(b))
  .map((b) => b.replace(/\s+/g, ' ').trim());

const fiches = SOURCES.flatMap((dir) => filesIn(dir).flatMap((file) => parse(readFileSync(file, 'utf8'), { columns: true, delimiter: ';', bom: true, relax_quotes: true, skip_empty_lines: true }).map((f) => ({ ...f, dir }))));

// ── Base : catégories et produits déjà importés ─────────────────────────────
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const catIds = new Map((await db.query('select id, code from categories')).rows.map((r) => [r.code, r.id]));
const existing = new Set((await db.query(`select reference from products where reference like 'AMZ-%'`)).rows.map((r) => r.reference));

// ── Sélection et préparation ────────────────────────────────────────────────
const skipped = { deja: 0, statut: 0, hors_categories: 0, numerique: 0, amazon: 0, sans_prix: 0, sans_image: 0 };
const rows = [];
const seen = new Set();
for (const f of fiches) {
  const ref = `AMZ-${f.asin}`;
  if (existing.has(ref) || seen.has(ref)) { skipped.deja++; continue; }
  if (f.statut !== 'ok' || !f.titre) { skipped.statut++; continue; }
  if (!catIds.has(f.categorie)) { skipped.hors_categories++; continue; }
  if (numericCode.has(f.categorie)) { skipped.numerique++; continue; }
  if (AMAZON_DEVICE.test(f.titre)) { skipped.amazon++; continue; }
  const price = parsePrice(f.prix);
  if (!price) { skipped.sans_prix++; continue; }
  const images = json(f.images_locales).map((p) => join(f.dir, p.replace(/\\/g, '/'))).filter((p) => existsSync(p));
  if (images.length === 0) { skipped.sans_image++; continue; }
  const cat = f.categorie;
  seen.add(ref);

  const bullets = json(f.puces).map(String);
  const brand = brandOf(f, bullets);
  const facts = factsOf(bullets).filter((b) => !/^(marca|brand)\s*:/i.test(b));
  const renewed = /reacondicionad|renewed/i.test(f.titre) || f.categorie === 'Amazon Renewed';
  const title = f.titre.replace(/\s+/g, ' ').trim().slice(0, 200);
  const list = (label, cond, items) => [
    ...(brand ? [`- **${label[0]}** : ${brand}`] : []),
    `- **${label[1]}** : ${renewed ? cond[1] : cond[0]}`,
    ...items.map((x) => `- ${x}`),
  ].join('\n');
  const descFr = list(['Marque', 'État'], ['Neuf', 'Reconditionné'], facts);
  const descEs = list(['Marca', 'Estado'], ['Nuevo', 'Reacondicionado'], facts);
  const shortFr = [brand, renewed ? 'Reconditionné' : null].filter(Boolean).join(' · ');
  const shortEs = [brand, renewed ? 'Reacondicionado' : null].filter(Boolean).join(' · ');
  const urls = images.slice(0, 8).map((p) => `/catalog/amazon/${basename(p)}`);
  rows.push({ f, ref, cat, brand, price, title, descFr, descEs, shortFr, shortEs, images: images.slice(0, 8), urls });
}

console.log(`Fiches lues : ${fiches.length} · à importer : ${rows.length} · ignorées :`, skipped);
const byCat = {};
for (const r of rows) byCat[r.cat] = (byCat[r.cat] ?? 0) + 1;
console.log('Répartition :', byCat);
if (DRY) { await db.end(); process.exit(0); }

// ── Photos ──────────────────────────────────────────────────────────────────
mkdirSync(PUBLIC_DIR, { recursive: true });
let copied = 0;
for (const r of rows) for (const p of r.images) {
  const dest = join(PUBLIC_DIR, basename(p));
  if (!existsSync(dest)) { copyFileSync(p, dest); copied++; }
}
console.log(`Photos copiées : ${copied}`);

// ── CSV d'import ────────────────────────────────────────────────────────────
const esc = (v) => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const header = ['reference', 'sku', 'category_code', 'name_fr', 'name_es', 'brand', 'price', 'short_description_fr', 'short_description_es', 'description_fr', 'description_es', 'image_urls', 'supplier_reference', 'mode'];
const lines = [header.join(';'), ...rows.map((r) => [r.ref, `NV-AMZ-${r.f.asin}`, r.cat, r.title, r.title, r.brand, r.price.toFixed(2), r.shortFr, r.shortEs, r.descFr, r.descEs, r.urls.join('|'), r.f.asin, 'DROPSHIP'].map(esc).join(';'))];
writeFileSync(OUT_CSV, '﻿' + lines.join('\n'), 'utf8');

// ── Import via l'API du back-office, puis publication ───────────────────────
const creds = readFileSync(join(ROOT, '.seed-credentials.local'), 'utf8');
let cookie = '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// L'API locale coupe parfois une connexion (ECONNRESET) et limite le débit (429) : on réessaie.
const call = async (path, opts = {}) => {
  let res;
  for (let attempt = 1; ; attempt++) {
    try {
      res = await fetch(API + path, { ...opts, headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie } });
    } catch (e) {
      if (attempt >= 5) throw e;
      await wait(2000 * attempt);
      continue;
    }
    if (res.status === 429 && attempt < 8) { await res.text(); await wait(15000); continue; }
    break;
  }
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw Object.assign(new Error(`${path} → ${res.status} ${text.slice(0, 300)}`), { body });
  return body;
};
await call('/auth/login', { method: 'POST', body: JSON.stringify({ email: /email:\s*(\S+)/.exec(creds)[1], password: /password:\s*(\S+)/.exec(creds)[1] }) });

if (rows.length) {
  const job = await call('/admin/imports', { method: 'POST', body: JSON.stringify({ fileName: basename(OUT_CSV), content: readFileSync(OUT_CSV, 'utf8'), delimiter: ';' }) });
  console.log(`Import ${job.id} : ${job.validRows}/${job.totalRows} lignes valides`);
  for (const r of job.rows.filter((x) => x.status !== 'VALID').slice(0, 10)) console.log(`  ligne ${r.rowNumber} ${r.status} : ${(r.errors ?? []).join(', ')}`);
  if (job.validRows > 0) {
    const done = await call(`/admin/imports/${job.id}/commit`, { method: 'POST' });
    console.log(`Créés en brouillon : ${done.importedRows}`);
  }
}

// Fiche technique, descriptions fr/es et poids (dont le processeur exigé pour publier un PC portable).
// Seuls les produits importés par ce lancement sont enrichis et publiés : les brouillons plus anciens restent tels quels.
const newRefs = rows.map((r) => r.ref);
if (!newRefs.length) { await db.end(); process.exit(0); }
execFileSync(process.execPath, ['--env-file=' + join(ROOT, '.env'), join(ROOT, 'scripts', 'enrich-amazon-es.mjs')], { stdio: 'inherit', env: { ...process.env, ENRICH_REFS: newRefs.join(',') } });

const drafts = (await db.query(`select id from products where reference = any($1) and status='DRAFT'`, [newRefs])).rows;
let published = 0; const why = {};
for (const { id } of drafts) {
  try { await call(`/admin/products/${id}/publish`, { method: 'POST' }); published++; }
  catch (e) { for (const i of e.body?.error?.details ?? e.body?.details ?? [e.message.slice(0, 120)]) why[i] = (why[i] ?? 0) + 1; }
}
console.log(`Publiés : ${published}/${drafts.length}`, Object.keys(why).length ? why : '');
await db.end();
