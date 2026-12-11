// Importe les produits collectés sur mda-electromenager.com (mda-collecte/) dans la boutique NOVAVOX.
//
//   node --env-file=.env scripts/sync-mda.mjs --dry-run   → montre ce qui serait importé
//   node --env-file=.env scripts/sync-mda.mjs             → importe et publie (API lancée sur le port 4000)
//   … --limit=20                                          → seulement les 20 premiers
//
// Relançable : référence MDA-<empreinte de l'adresse> ; un produit déjà présent n'est pas recréé.
//  - prix : seul le prix structuré de la page (« 549.99 ») est fiable. Les autres valeurs collectées
//    (« 0,15 » = numéro d'aide, « 89,00 » = extension de garantie) sont ignorées : produit gardé en brouillon ;
//  - photos : seulement les photos de l'article (ni logos de marque ni bandeaux de navigation) ;
//  - textes fr / es rédigés à partir de la fiche technique ; mode DROPSHIP.
import { readFileSync, mkdirSync, copyFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import pg from 'pg';
import { RAYONS, LABELS_ES, VALUES_ES } from './mda-mapping.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'mda-collecte');
const PUBLIC_DIR = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'mda');
const API = process.env.SYNC_API_URL ?? 'http://localhost:4000/api/v1';
const DRY = process.argv.includes('--dry-run');
const LIMIT = Number(process.argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? Infinity);

const slugify = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clean = (s) => String(s ?? '').replace(/&#0?39;|&#039;/g, '’').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const md = (s) => clean(s).replace(/([*_`[\]<>#|])/g, '\\$1');

// ── Lecture (dernière ligne gagnante : le fichier contient des doublons) ─────
const byUrl = new Map();
for (const line of readFileSync(join(SRC, 'products.jsonl'), 'utf8').split('\n')) {
  try { const p = JSON.parse(line); if (p.url) byUrl.set(p.url, p); } catch { /* ligne tronquée */ }
}
const all = [...byUrl.values()];

const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const catIds = new Map((await db.query('select id, code from categories')).rows.map((r) => [r.code, r.id]));
const knownBrands = new Map((await db.query('select id, name, slug from brands')).rows.map((r) => [r.slug, r]));

// ── Marques : base existante + logos de marque présents sur les pages ────────
const logos = new Set();
for (const p of all) for (const u of p.images) if (u.includes('/blank_brand_logo/')) logos.add(slugify(basename(u).replace(/\.\w+$/, '')));
const NOT_BRAND = new Set(['tv', 'pc', 'usb', 'led', 'oled', 'qled', 'hdmi', 'tnt', 'dvd', 'cd', 'xxl', 'xl', 'cm', 'hd', 'uhd', '4k', 'dj', 'gps', 'nfc', 'ssd', 'wifi', 'wi-fi', 'hifi', 'lcd', 'rj45', '3d', 'mp3', 'fm']);
function brandOf(p) {
  const words = clean(p.titre).split(' ');
  const upper = (w) => /[A-Z]/.test(w) && w === w.toUpperCase() && !NOT_BRAND.has(w.toLowerCase());
  for (let i = 0; i < words.length; i++) {
    if (!upper(words[i])) continue;
    for (let n = 3; n >= 1; n--) {
      const name = words.slice(i, i + n).join(' ');
      const s = slugify(name);
      if (s && (knownBrands.has(s) || logos.has(s))) return { name, at: i };
    }
  }
  const logo = p.images.find((u) => u.includes('/blank_brand_logo/'));
  // « Type MARQUE REFERENCE » : le premier mot en majuscules suivi d'une référence.
  const i = words.findIndex((w, k) => k > 0 && k < words.length - 1 && upper(w) && /^[A-Z&'.-]{2,}$/.test(w));
  if (i > 0) return { name: words[i], at: i };
  if (logo) { const s = basename(logo).replace(/\.\w+$/, '').replace(/-/g, ' ').toUpperCase(); return { name: s, at: -1 }; }
  return null;
}

// ── Préparation d'une fiche ──────────────────────────────────────────────────
const prettyTitle = (t) => {
  let s = clean(t);
  // Titres bruts du fournisseur : « tapis xxl.900x400x4mm.blanc. »
  if (s === s.toLowerCase()) s = s.replace(/(?<!\d)\.|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  return (s.charAt(0).toUpperCase() + s.slice(1)).slice(0, 200);
};
function categoryOf(p) {
  const parts = p.categorie.split(' > ').slice(1, -1);
  const t = p.titre.toLowerCase();
  const hit = RAYONS.get(parts.join('>'));
  if (hit) {
    let [code, es] = hit;
    if (parts[2] === 'Accessoires gaming') code = /tapis/.test(t) ? 'mousepads' : /manette/.test(t) ? 'controllers' : code;
    if (parts[2] === 'Fauteuil gaming' && /bureau/.test(t)) return { code: 'gaming-desks', es: 'Escritorio gaming' };
    return { code, es };
  }
  // Pages « En ce moment ! » : classées d'après le titre.
  const guess = [[/lave-vaisselle|lave-linge|sèche-linge/, 'laundry', ''], [/réfrigérateur|congélateur/, 'cooling', ''], [/cuisinière|four|plaque|hotte|micro-ondes/, 'cooking', '']].find(([re]) => re.test(t));
  return guess ? { code: guess[1], es: guess[2] } : null;
}
const specsOf = (p) => Object.entries(p.caracteristiques ?? {})
  .map(([k, v]) => [clean(k), clean(v)])
  .filter(([k, v]) => k && v && !/^(n\/c|non communiqu|nc$|-$)/i.test(v) && k !== 'Date d\'effet' && v.length <= 300);
const priceOf = (p) => (/^\d+(\.\d{1,2})?$/.test(p.prix) ? Math.round(Number(p.prix) * 100) : 0);
const weightOf = (p) => {
  const c = p.caracteristiques ?? {};
  const kg = Number(String(c['Poids (kg)'] ?? '').replace(',', '.'));
  const g = Number(String(c['Poids (g)'] ?? '').replace(',', '.'));
  const w = Math.round(kg > 0 ? kg * 1000 : g > 0 ? g : 0);
  return w > 0 && w < 2_000_000 ? w : undefined;
};
const photosOf = (p) => {
  const dir = join(SRC, 'images', basename(p.url));
  const names = [...new Set(p.images.filter((u) => u.includes('/blank_product_main_image/')).map((u) => basename(u)))];
  return names.map((n) => join(dir, n)).filter((f) => existsSync(f) && statSync(f).size > 500).slice(0, 40);
};

// Prix trouvés ailleurs pour les produits sans tarif (scripts/mda-prices.mjs).
const foundFile = join(SRC, 'prix_trouves.json');
const found = existsSync(foundFile) ? JSON.parse(readFileSync(foundFile, 'utf8')) : {};

// En dernier recours, prix estimés d’après les produits comparables (scripts/mda-estimate.mjs).
const estFile = join(SRC, 'prix_estimes.json');
const estimated = existsSync(estFile) ? JSON.parse(readFileSync(estFile, 'utf8')) : {};

const rows = [];
const unmapped = {};
for (const p of all) {
  const cat = categoryOf(p);
  if (!cat || !catIds.has(cat.code)) { const k = cat?.code ?? p.categorie.split(' > ').slice(1, -1).join(' > '); unmapped[k] = (unmapped[k] ?? 0) + 1; continue; }
  const ref = `MDA-${createHash('sha1').update(p.url).digest('hex').slice(0, 12)}`;
  const brand = brandOf(p);
  const nameFr = prettyTitle(p.titre);
  const nameEs = brand && brand.at > 0 && cat.es ? `${cat.es} ${clean(p.titre).split(' ').slice(brand.at).join(' ')}`.slice(0, 200) : nameFr;
  rows.push({ p, ref, cat, brand, nameFr, nameEs, price: priceOf(p) || found[ref]?.price || estimated[ref]?.price || 0, photos: photosOf(p), specs: specsOf(p) });
}

const count = (f) => rows.filter(f).length;
console.log(`Produits lus : ${all.length} · classés : ${rows.length} · non classés :`, unmapped);
console.log(`Publiables : ${count((r) => r.price > 0 && r.photos.length)} · sans prix fiable : ${count((r) => !r.price)} · sans photo : ${count((r) => !r.photos.length)} · sans marque : ${count((r) => !r.brand)}`);
console.log('Répartition :', Object.fromEntries(Object.entries(rows.reduce((a, r) => ({ ...a, [r.cat.code]: (a[r.cat.code] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])));
if (DRY) {
  for (const r of rows.filter((_, i) => i % 800 === 0)) console.log(`  ${r.cat.code} | ${r.brand?.name ?? '—'} | ${r.nameFr} | ${r.nameEs} | ${r.price / 100} € | ${r.photos.length} photo(s)`);
  await db.end();
  process.exit(0);
}

// ── API du back-office ───────────────────────────────────────────────────────
const creds = readFileSync(join(ROOT, '.seed-credentials.local'), 'utf8');
let cookie = '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const login = () => call('/auth/login', { method: 'POST', body: JSON.stringify({ email: /email:\s*(\S+)/.exec(creds)[1], password: /password:\s*(\S+)/.exec(creds)[1] }) }, false);
async function call(path, opts = {}, relogin = true) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try { res = await fetch(API + path, { ...opts, headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie } }); }
    catch (e) { if (attempt >= 10) throw e; await wait(3000 * attempt); continue; }
    if (res.status === 429 && attempt < 12) { await res.text(); await wait(10000); continue; }
    if (res.status === 401 && relogin && attempt < 3) { await res.text(); await call('/auth/refresh', { method: 'POST' }, false); continue; }
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) throw Object.assign(new Error(`${path} → ${res.status} ${text.slice(0, 300)}`), { body, status: res.status });
    return body;
  }
}
await login();
// Second facteur du back-office : le code est envoyé par e-mail (en local, il s’affiche dans le journal
// de l’API). Le saisir au clavier, ou l’écrire dans le fichier désigné par NV_CODE_FILE.
await call('/auth/admin-code', { method: 'POST' });
let code = '';
if (process.env.NV_CODE_FILE) {
  console.log('Code demandé, en attente du fichier…');
  for (let i = 0; i < 300 && !existsSync(process.env.NV_CODE_FILE); i++) await wait(1000);
  code = readFileSync(process.env.NV_CODE_FILE, 'utf8').trim();
} else {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  code = (await rl.question('Code reçu : ')).trim();
  rl.close();
}
await call('/auth/admin-code/verify', { method: 'POST', body: JSON.stringify({ code }) });

// ── Processeur : attribut obligatoire des ordinateurs portables ──────────────
const procId = (await db.query(`select id from attributes where code='processor'`)).rows[0]?.id;
const procOptions = (await db.query(`select o.id, o.code, t.label from attribute_options o join attribute_option_translations t on t."optionId"=o.id and t.locale='fr' where o."attributeId"=$1`, [procId])).rows;
async function processorOption(r) {
  const c = r.p.caracteristiques ?? {};
  const label = clean(c['Modèle processeur'] || c['Processeur'] || c['Type processeur']).replace(/^(processeur|puce)\s+/i, '').slice(0, 60);
  if (!label || /^n\/c/i.test(label)) return null;
  const code = slugify(label).slice(0, 60);
  let o = procOptions.find((x) => x.code === code || x.label.toLowerCase() === label.toLowerCase());
  if (!o) {
    o = { id: randomUUID(), code, label };
    await db.query('insert into attribute_options (id, "attributeId", code, position) values ($1,$2,$3,$4)', [o.id, procId, code, procOptions.length]);
    await db.query(`insert into attribute_option_translations ("optionId", locale, label) values ($1,'fr',$2),($1,'es',$2)`, [o.id, label]);
    procOptions.push(o);
  }
  return o.id;
}

async function brandId(name) {
  const s = slugify(name);
  if (!s) return null;
  if (!knownBrands.has(s)) knownBrands.set(s, await call('/admin/brands', { method: 'POST', body: JSON.stringify({ name: name.slice(0, 120), slug: s }) }));
  return knownBrands.get(s).id;
}

const TXT = {
  fr: { intro: (n) => `${n}, neuf.`, order: 'Disponible sur commande : le délai de livraison est indiqué au moment de l’achat.', keys: 'Caractéristiques', photos: '*Photos non contractuelles.*' },
  es: { intro: (n) => `${n}, nuevo.`, order: 'Disponible bajo pedido: el plazo de entrega se indica en el momento de la compra.', keys: 'Características', photos: '*Fotos no contractuales.*' },
};
const KEY_SPECS = ['Type', 'Capacité de lavage (kg)', 'Volume total (L)', 'Volume (L)', 'Taille de l\'écran (pouces)', 'Puissance (W)', 'Classe d\'efficacité énergétique', 'Couleur'];
function translation(r, locale) {
  const es = locale === 'es';
  const label = (k) => (es ? LABELS_ES[k] ?? k : k);
  const value = (v) => (es ? VALUES_ES[v.toLowerCase()] ?? v : v);
  const name = es ? r.nameEs : r.nameFr;
  const short = r.specs.filter(([k]) => KEY_SPECS.includes(k) && k !== 'Type').slice(0, 3).map(([k, v]) => `${label(k)} : ${value(v)}`);
  const lines = r.specs.map(([k, v]) => `- **${md(label(k))}** : ${md(value(v))}`);
  const t = TXT[locale];
  const description = [t.intro(md(name)), t.order, ...(lines.length ? [`### ${t.keys}`, lines.join('\n')] : []), t.photos].join('\n\n').slice(0, 20000);
  return {
    locale, name, slug: `${slugify(name).slice(0, 140).replace(/-$/, '')}-${r.ref.slice(4, 10)}`,
    shortDescription: ([r.brand?.name, ...short].filter(Boolean).join(' · ') || name).slice(0, 600),
    description, seoTitle: name.slice(0, 70), seoDescription: `${name}. ${short.join(', ')}`.slice(0, 170),
  };
}

const existing = new Map((await db.query(`select id, reference, status from products where reference like 'MDA-%'`)).rows.map((r) => [r.reference, r]));
const done = { crees: 0, publies: 0, brouillons: 0, deja: 0, echecs: 0 };
const failures = [];
const todo = rows.slice(0, LIMIT);
for (const [n, r] of todo.entries()) {
  try {
    let prod = existing.get(r.ref);
    if (prod) done.deja++;
    else {
      const dir = join(PUBLIC_DIR, r.ref);
      if (r.photos.length) mkdirSync(dir, { recursive: true });
      const images = r.photos.map((src, i) => {
        const file = `${i + 1}.${src.split('.').pop().toLowerCase()}`;
        copyFileSync(src, join(dir, file));
        return { url: `/catalog/mda/${r.ref}/${file}`, alt: { fr: `${r.nameFr} – photo ${i + 1}`.slice(0, 500), es: `${r.nameEs} – foto ${i + 1}`.slice(0, 500) } };
      });
      const proc = r.cat.code === 'laptops' ? await processorOption(r) : null;
      prod = await call('/admin/products', { method: 'POST', body: JSON.stringify({
        reference: r.ref, categoryId: catIds.get(r.cat.code), brandId: r.brand ? await brandId(r.brand.name) : null,
        fulfillmentMode: 'DROPSHIP', translations: [translation(r, 'fr'), translation(r, 'es')],
        attributes: proc ? [{ attributeId: procId, optionIds: [proc] }] : [],
        variants: [{ sku: `NV-${r.ref}`, priceAmount: r.price, weightGrams: weightOf(r.p), isDefault: true }],
        images,
      }) });
      done.crees++;
    }
    if (existing.has(r.ref) && prod.status === 'DRAFT' && r.price > 0) {
      await db.query('update product_variants set "priceAmount"=$1 where "productId"=$2 and "priceAmount"=0', [r.price, prod.id]);
    }
    if (prod.status === 'DRAFT' && r.price > 0 && r.photos.length) {
      await call(`/admin/products/${prod.id}/publish`, { method: 'POST' });
      done.publies++;
    } else if (prod.status === 'DRAFT') done.brouillons++;
  } catch (e) {
    done.echecs++;
    failures.push(`${r.ref};${r.p.url};${(e.body?.error?.details ? JSON.stringify(e.body.error.details) : e.message).replace(/[\r\n;]+/g, ' ').slice(0, 300)}`);
    if (done.echecs <= 5) console.error(failures.at(-1));
    if (done.echecs > 100 && done.echecs > done.crees) throw new Error('Trop d’échecs : arrêt.');
  }
  if ((n + 1) % 250 === 0) console.log(`${n + 1}/${todo.length}`, JSON.stringify(done));
}
writeFileSync(join(SRC, 'echecs_import.csv'), ['reference;url;raison', ...failures].join('\n'));
console.log('Terminé :', JSON.stringify(done));
await db.end();
