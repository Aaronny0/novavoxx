// Importe les produits collectés sur maxesport.gg (Documents/scrapper/maxesport-scraper) dans la boutique NOVAVOX (dev local).
//
//   node --env-file=.env scripts/sync-maxesport.mjs            → importe, enrichit et publie
//   node --env-file=.env scripts/sync-maxesport.mjs --dry-run  → montre ce qui serait importé
//
// Même chemin que la synchro Amazon : prévisualisation → brouillon → contrôle de publication via l'API du back-office.
// Incrémental : référence MXS-<id Shopify> ; un produit déjà présent n'est pas réimporté (mais il est réenrichi).
//
// Choix :
//  - photos téléchargées dans apps/storefront/public/catalog/maxesport/ et servies par la boutique ;
//  - textes rédigés par NOVAVOX à partir de la fiche technique ; les textes marketing de Maxesport ne sont pas repris ;
//  - catégorie : écrans → monitors, tout le reste (souris, claviers, tapis, manettes) → peripherals ;
//  - mode DROPSHIP, disponibilité « sur commande » ; un produit en rupture chez Maxesport reste en brouillon ;
//  - EAN (quand il est connu) et poids enregistrés.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.env.MAXESPORT_DATA ?? join(ROOT, '..', 'scrapper', 'maxesport-scraper', 'maxesport_data');
const PUBLIC_DIR = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'maxesport');
const OUT_CSV = join(SRC, 'import_novavox_maxesport.csv');
const API = process.env.SYNC_API_URL ?? 'http://localhost:4000/api/v1';
const DRY = process.argv.includes('--dry-run');

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '-');
const val = (s) => String(s ?? '').replace(/\s*\n\s*,\s*/g, ', ').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();

// ── Lecture des produits collectés ──────────────────────────────────────────
const products = readFileSync(join(SRC, 'products.jsonl'), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));

const categoryOf = (p) => (/\b(?:monitor|g-master|\d{2}" .*hz)\b/i.test(p.title) ? 'monitors' : 'peripherals');
const kindOf = (p) => {
  const s = p.specs ?? {};
  if (categoryOf(p) === 'monitors') return ['Écran gaming', 'Monitor gaming'];
  if (s.Layout || s['Switches type'] || /\b(?:ANSI|ISO|magnetic)\b/i.test(p.title)) return ['Clavier gaming', 'Teclado gaming'];
  if (/gamesir|controller|manette/i.test(p.title)) return ['Manette de jeu', 'Mando de juego'];
  if (/ptfe dots|skates|feet/i.test(p.title)) return ['Patins pour souris', 'Patines para ratón'];
  if (/pad|x-raypad|esptiger|slimflex|heavy claw|aqua control/i.test(p.title) || /mouse pad/i.test(p.title)) return ['Tapis de souris', 'Alfombrilla de ratón'];
  return ['Souris gaming', 'Ratón gaming'];
};
const weightOf = (p) => {
  const m = /([\d.,]+)\s*(kg|g)\b/i.exec(val(p.specs?.Weight));
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return Math.round(m[2].toLowerCase() === 'kg' ? n * 1000 : n) || null;
};

// Libellés de la fiche technique Maxesport (anglais) → fr / es. Les autres libellés sont gardés tels quels.
const LABELS = {
  Sensor: ['Capteur', 'Sensor'], DPI: ['Résolution', 'Resolución'], Size: ['Taille', 'Tamaño'], Backlight: ['Rétroéclairage', 'Retroiluminación'],
  'Max refresh rate': ['Fréquence max.', 'Frecuencia máx.'], 'Wired / Wireless': ['Liaison', 'Conexión'], Connectivity: ['Connectique', 'Conectividad'],
  Software: ['Logiciel', 'Software'], Color: ['Couleur', 'Color'], Weight: ['Poids', 'Peso'], 'Form factor': ['Format', 'Formato'], Layout: ['Disposition', 'Distribución'],
  Features: ['Fonctions', 'Funciones'], 'Frame material': ['Matériau du châssis', 'Material del chasis'], 'Switches type': ['Type de switchs', 'Tipo de interruptores'],
  'Switches name': ['Switchs', 'Interruptores'], 'Keycaps material': ['Matériau des touches', 'Material de las teclas'], 'Hot-swappable': ['Hot-swap', 'Hot-swap'],
  'Response time': ['Temps de réponse', 'Tiempo de respuesta'], Brightness: ['Luminosité', 'Brillo'], Contrast: ['Contraste', 'Contraste'],
  'Mounting style': ['Montage', 'Montaje'], Feeling: ['Ressenti', 'Sensación'], 'Total travel': ['Course totale', 'Recorrido total'],
  'Min operating force': ['Force d’actionnement', 'Fuerza de activación'], Battery: ['Batterie', 'Batería'], Thickness: ['Épaisseur', 'Grosor'],
  Dimensions: ['Dimensions', 'Dimensiones'], Material: ['Matière', 'Material'], Surface: ['Surface', 'Superficie'], Base: ['Base', 'Base'],
  'Low profile': ['Profil bas', 'Perfil bajo'], 'Anti-ghosting': ['Anti-ghosting', 'Anti-ghosting'], 'Roll-over': ['Roll-over', 'Roll-over'],
  Stabilizers: ['Stabilisateurs', 'Estabilizadores'], 'Acoustic sheets': ['Mousses acoustiques', 'Espumas acústicas'], Knob: ['Molette', 'Rueda'],
  'Noise level': ['Niveau sonore', 'Nivel de ruido'], 'Pre travel': ['Pré-course', 'Pre-recorrido'], 'Reset point': ['Point de réinitialisation', 'Punto de reinicio'],
  'Pin number': ['Nombre de broches', 'Número de pines'], 'Pre lubed': ['Pré-lubrifiés', 'Prelubricados'], 'Switches brand': ['Marque des switchs', 'Marca de los interruptores'],
  'Keycaps profile': ['Profil des touches', 'Perfil de las teclas'], 'Keycaps opacity': ['Opacité des touches', 'Opacidad de las teclas'],
  'Keycaps color': ['Couleur des touches', 'Color de las teclas'], 'Removable cable': ['Câble amovible', 'Cable extraíble'], 'Wrist rest': ['Repose-poignets', 'Reposamuñecas'],
  Feets: ['Pieds', 'Patas'], 'Switches lifespan': ['Durée de vie des switchs', 'Vida útil de los interruptores'], Shape: ['Forme', 'Forma'], Grip: ['Prise en main', 'Agarre'], Buttons: ['Boutons', 'Botones'], Switches: ['Switchs', 'Interruptores'],
  Compatibility: ['Compatibilité', 'Compatibilidad'], Platform: ['Plateforme', 'Plataforma'], Resolution: ['Définition', 'Resolución'], Panel: ['Dalle', 'Panel'],
  'Screen size': ['Taille d’écran', 'Tamaño de pantalla'], Ports: ['Ports', 'Puertos'], Speed: ['Vitesse', 'Velocidad'], Glide: ['Glisse', 'Deslizamiento'],
};
// Valeurs courtes (oui / non…) → fr / es ; les autres valeurs (noms, mesures) restent telles quelles.
const VALUES = {
  yes: ['Oui', 'Sí'], no: ['Non', 'No'], with: ['Oui', 'Sí'], without: ['Non', 'No'], wired: ['Filaire', 'Con cable'], wireless: ['Sans fil', 'Inalámbrico'],
  'wired wireless': ['Filaire et sans fil', 'Con cable e inalámbrico'], linear: ['Linéaire', 'Lineal'], tactile: ['Tactile', 'Táctil'], clicky: ['Clicky', 'Clicky'],
  low: ['Faible', 'Bajo'], medium: ['Moyen', 'Medio'], high: ['Élevé', 'Alto'], adjustable: ['Réglable', 'Ajustable'], magnetic: ['Magnétique', 'Magnético'],
  black: ['Noir', 'Negro'], white: ['Blanc', 'Blanco'], pink: ['Rose', 'Rosa'], gray: ['Gris', 'Gris'], grey: ['Gris', 'Gris'], blue: ['Bleu', 'Azul'],
  silver: ['Argent', 'Plata'], mini: ['Mini', 'Mini'], small: ['Petite', 'Pequeña'], large: ['Grande', 'Grande'], 'with fixed': ['Fixe', 'Fijo'],
};
const specLines = (p, i) => Object.entries(p.specs ?? {})
  .map(([k, v]) => [k, val(v)])
  .filter(([k, v]) => v && v !== k && !/^(poids|weight|dimensions)$/i.test(v) && v.length <= 160)
  .map(([k, v]) => `- **${LABELS[k]?.[i] ?? k}** : ${VALUES[norm(v)]?.[i] ?? v}`);

// ── Base ────────────────────────────────────────────────────────────────────
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const catIds = new Map((await db.query('select id, code from categories')).rows.map((r) => [r.code, r.id]));
const existing = new Set((await db.query(`select reference from products where reference like 'MXS-%'`)).rows.map((r) => r.reference));

const skipped = { deja: 0, sans_prix: 0, sans_image: 0 };
const rows = [];
for (const p of products) {
  const ref = `MXS-${p.id}`;
  const v = p.variants?.[0] ?? {};
  const price = Number(v.price_cents);
  const r = { p, ref, cat: categoryOf(p), price, available: v.available !== false, ean: p.ean || v.barcode || '', weight: weightOf(p) };
  if (existing.has(ref)) { skipped.deja++; rows.push({ ...r, already: true }); continue; }
  if (!(price > 0)) { skipped.sans_prix++; continue; }
  if (!p.images?.length) { skipped.sans_image++; continue; }
  rows.push(r);
}
const fresh = rows.filter((r) => !r.already);
console.log(`Produits lus : ${products.length} · à importer : ${fresh.length} · ignorés :`, skipped);
console.log('Répartition :', fresh.reduce((a, r) => ({ ...a, [r.cat]: (a[r.cat] ?? 0) + 1 }), {}), `· en rupture chez Maxesport : ${fresh.filter((r) => !r.available).length}`);
if (DRY) { await db.end(); process.exit(0); }

// ── Photos ──────────────────────────────────────────────────────────────────
mkdirSync(PUBLIC_DIR, { recursive: true });
let downloaded = 0;
for (const r of fresh) {
  r.urls = [];
  for (const [n, url] of r.p.images.slice(0, 8).entries()) {
    const ext = (/\.(jpe?g|png|webp)(?:\?|$)/i.exec(url)?.[1] ?? 'jpg').toLowerCase();
    const name = `${slug(r.p.handle)}-${n + 1}.${ext}`;
    const dest = join(PUBLIC_DIR, name);
    if (!existsSync(dest)) {
      const res = await fetch(url);
      if (!res.ok) { console.warn(`photo ${url} → ${res.status}`); continue; }
      writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      downloaded++;
    }
    r.urls.push(`/catalog/maxesport/${name}`);
  }
}
console.log(`Photos téléchargées : ${downloaded}`);

// ── CSV d'import ────────────────────────────────────────────────────────────
const esc = (v) => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const header = ['reference', 'sku', 'category_code', 'name_fr', 'name_es', 'brand', 'price', 'short_description_fr', 'short_description_es', 'description_fr', 'description_es', 'image_urls', 'supplier_reference', 'mode'];
const brandName = (p) => (p.vendor === 'ASUS ROG' ? 'ASUS' : p.vendor === 'IIyama' ? 'iiyama' : p.vendor === 'Gamesir' ? 'GameSir' : p.vendor === 'Monsgeek' ? 'MonsGeek' : p.vendor);
const lines = [header.join(';'), ...fresh.filter((r) => r.urls.length).map((r) => {
  const [kfr, kes] = kindOf(r.p);
  const b = brandName(r.p);
  return [r.ref, `NV-MXS-${r.p.id}`, r.cat, r.p.title.slice(0, 200), r.p.title.slice(0, 200), b, r.price.toFixed(2),
    `${b} · ${kfr}`, `${b} · ${kes}`, '', '', r.urls.join('|'), r.p.handle, 'DROPSHIP'].map(esc).join(';');
})];
writeFileSync(OUT_CSV, '﻿' + lines.join('\n'), 'utf8');

// ── API du back-office ──────────────────────────────────────────────────────
const creds = readFileSync(join(ROOT, '.seed-credentials.local'), 'utf8');
let cookie = '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (path, opts = {}) => {
  let res;
  for (let attempt = 1; ; attempt++) {
    try { res = await fetch(API + path, { ...opts, headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie } }); }
    catch (e) { if (attempt >= 5) throw e; await wait(2000 * attempt); continue; }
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

if (lines.length > 1) {
  const job = await call('/admin/imports', { method: 'POST', body: JSON.stringify({ fileName: 'import_novavox_maxesport.csv', content: readFileSync(OUT_CSV, 'utf8'), delimiter: ';' }) });
  console.log(`Import ${job.id} : ${job.validRows}/${job.totalRows} lignes valides`);
  for (const r of job.rows.filter((x) => x.status !== 'VALID').slice(0, 10)) console.log(`  ligne ${r.rowNumber} ${r.status} : ${(r.errors ?? []).join(', ')}`);
  if (job.validRows > 0) console.log(`Créés en brouillon : ${(await call(`/admin/imports/${job.id}/commit`, { method: 'POST' })).importedRows}`);
}

// ── Enrichissement : fiche technique, textes fr / es, poids, EAN ─────────────
const ATTRS = [['ean', 'TEXT', 'EAN', 'EAN', 74]];
const attrId = new Map((await db.query('select id, code from attributes')).rows.map((r) => [r.code, r.id]));
for (const [code, type, fr, es, position] of ATTRS) {
  if (attrId.has(code)) continue;
  const id = randomUUID();
  await db.query(`insert into attributes (id, code, "dataType", unit, "isFilterable", "isComparable", "isVariantAxis", position) values ($1,$2,$3,null,false,false,false,$4)`, [id, code, type, position]);
  await db.query(`insert into attribute_translations ("attributeId", locale, name) values ($1,'fr',$2),($1,'es',$3)`, [id, fr, es]);
  attrId.set(code, id);
}
const T = [
  { intro: (k, b, c) => `${k} neuf de la marque ${b}, proposé dans notre rayon « ${c} ».`, order: 'Disponible sur commande : le délai de livraison est indiqué au moment de l’achat.', keys: 'Caractéristiques principales', photos: '*Photos non contractuelles.*' },
  { intro: (k, b, c) => `${k} nuevo de la marca ${b}, disponible en nuestra sección «${c}».`, order: 'Disponible bajo pedido: el plazo de entrega se indica en el momento de la compra.', keys: 'Características principales', photos: '*Fotos no contractuales.*' },
];
const byRef = new Map(rows.map((r) => [r.ref, r]));
const inDb = (await db.query(`
  select p.id, p.reference, p.status, b.name brand,
         (select name from category_translations where "categoryId"=c.id and locale='fr') cat_fr,
         (select name from category_translations where "categoryId"=c.id and locale='es') cat_es
  from products p join categories c on c.id=p."categoryId" left join brands b on b.id=p."brandId"
  where p.reference like 'MXS-%' and p.status <> 'ARCHIVED'`)).rows;
let enriched = 0;
for (const d of inDb) {
  const r = byRef.get(d.reference);
  if (!r) continue;
  const kind = kindOf(r.p);
  await db.query('begin');
  try {
    await db.query(`delete from attribute_values where "productId"=$1 and "attributeId" = any($2)`, [d.id, [attrId.get('ean')]]);
    if (/^\d{8,14}$/.test(r.ean)) await db.query(`insert into attribute_values (id, "attributeId", "productId", "valueText") values ($1,$2,$3,$4)`, [randomUUID(), attrId.get('ean'), d.id, r.ean]);
    if (r.weight) await db.query('update product_variants set "weightGrams"=$1 where "productId"=$2', [r.weight, d.id]);
    for (const [locale, i, cat] of [['fr', 0, d.cat_fr], ['es', 1, d.cat_es]]) {
      const specs = specLines(r.p, i);
      const description = [T[i].intro(kind[i], d.brand ?? brandName(r.p), cat ?? ''), T[i].order, ...(specs.length ? [`### ${T[i].keys}`, specs.join('\n')] : []), T[i].photos].join('\n\n');
      await db.query(`update product_translations set description=$1 where "productId"=$2 and locale=$3`, [description, d.id, locale]);
    }
    await db.query('commit');
    enriched++;
  } catch (e) { await db.query('rollback'); console.error(`${d.reference} : ${e.message}`); }
}
console.log(`Produits enrichis : ${enriched}/${inDb.length}`);

// ── Publication (les produits en rupture chez Maxesport restent en brouillon) ─
let published = 0, held = 0; const why = {};
for (const d of inDb.filter((x) => x.status === 'DRAFT')) {
  if (!byRef.get(d.reference)?.available) { held++; continue; }
  try { await call(`/admin/products/${d.id}/publish`, { method: 'POST' }); published++; }
  catch (e) { for (const i of e.body?.error?.details ?? e.body?.details ?? [e.message.slice(0, 120)]) why[i] = (why[i] ?? 0) + 1; }
}
console.log(`Publiés : ${published} · gardés en brouillon (rupture chez Maxesport) : ${held}`, Object.keys(why).length ? why : '');
await db.end();
